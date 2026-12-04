import { isAddress, normalizeHexAddress } from './address'
import type { AgentAccessApi, AgentRegistryApi, BranchRegistryApi } from './api'
import { listAgentBranches } from './api/list-agent-branches'
import { Role } from './roles'

/*
 * Chủ agent quản lý nhân sự chi nhánh (AgentAccess): thêm Manager / Staff, thăng, hạ, thu hồi.
 * Luật contract: chủ agent cấp được mọi vai trò; ví chủ agent không được nhận vai trò; mỗi ví một vai trò / chi nhánh.
 * `createChainBranchStaff` gọi contract qua SDK; `createMockBranchStaff` giữ trong bộ nhớ (demo, test).
 */

export type StaffRole = 'manager' | 'staff'

export type BranchStaffBranch = { id: number; name: string }

export type BranchStaffMember = { account: string; role: StaffRole; grantedBy: string; grantedAt: number }

export interface BranchStaff {
  readonly simulated: boolean
  /** Chi nhánh của agent. */
  branches(agentId: number): Promise<BranchStaffBranch[]>
  members(branchId: number): Promise<BranchStaffMember[]>
  /** Thêm mới hoặc đổi vai trò (thăng / hạ). */
  grant(branchId: number, account: string, role: StaffRole): Promise<void>
  revoke(branchId: number, account: string): Promise<void>
}

const ROLE_OF: Record<number, StaffRole> = { [Role.Manager]: 'manager', [Role.Staff]: 'staff' }
const ROLE_CODE: Record<StaffRole, number> = { manager: Role.Manager, staff: Role.Staff }
/** Trần trang `membersOf`. */
const PAGE = 100
const BAD_ADDRESS = 'Địa chỉ ví không hợp lệ (0x + 40 ký tự hex).'
const OWNER_NOT_ALLOWED = 'Ví chủ agent không được gán vai trò Manager / Staff.'

export const STAFF_ROLE_LABEL: Record<StaffRole, string> = { manager: 'Manager', staff: 'Staff' }

/** Kiểm trước khi thêm thành viên mới (`members` = thành viên hiện có của chi nhánh). Trả lỗi hoặc `null`. */
export function validateNewMember(account: string, members: BranchStaffMember[]): string | null {
  const a = account.trim()
  if (!isAddress(a)) return BAD_ADDRESS
  const existing = members.find((m) => normalizeHexAddress(m.account) === normalizeHexAddress(a))
  if (existing) return `Ví đã là ${STAFF_ROLE_LABEL[existing.role]} của chi nhánh — dùng nút thăng / hạ trong danh sách.`
  return null
}

export function createChainBranchStaff(apis: {
  branches: BranchRegistryApi
  access: AgentAccessApi
  agents: AgentRegistryApi
}): BranchStaff {
  return {
    simulated: false,

    async branches(agentId) {
      const rows = await listAgentBranches(apis.branches, agentId)
      return rows.map((r) => ({ id: r.record.branchId, name: r.record.profile.name })).sort((a, b) => a.id - b.id)
    },

    async members(branchId) {
      const total = await apis.access.memberCountOf(branchId)
      const out: BranchStaffMember[] = []
      for (let offset = 0; offset < total; offset += PAGE) {
        for (const m of await apis.access.membersOf(branchId, offset, PAGE)) {
          const role = ROLE_OF[m.role]
          if (role) out.push({ account: m.account, role, grantedBy: m.grantedBy, grantedAt: m.grantedAt })
        }
      }
      return out
    },

    async grant(branchId, account, role) {
      const a = account.trim()
      if (!isAddress(a)) throw new Error(BAD_ADDRESS)
      if ((await apis.agents.agentIdOf(a)) !== 0) throw new Error(OWNER_NOT_ALLOWED)
      await apis.access.grantRole(branchId, normalizeHexAddress(a), ROLE_CODE[role])
    },

    async revoke(branchId, account) {
      await apis.access.revokeRole(branchId, normalizeHexAddress(account))
    },
  }
}

/** Bản giả lập: chi nhánh cố định, thành viên khởi tạo từ `seed`; `agentOwners` không nhận vai trò được. */
export function createMockBranchStaff(
  branches: BranchStaffBranch[],
  seed: Record<number, { account: string; role: StaffRole }[]> = {},
  agentOwners: string[] = [],
  now: () => number = () => Math.floor(Date.now() / 1000),
): BranchStaff {
  const owners = new Set(agentOwners.map(normalizeHexAddress))
  const table = new Map<number, BranchStaffMember[]>(
    branches.map((b) => [
      b.id,
      (seed[b.id] ?? []).map((m) => ({ account: normalizeHexAddress(m.account), role: m.role, grantedBy: '', grantedAt: 0 })),
    ]),
  )
  const listOf = (branchId: number) => {
    const list = table.get(branchId)
    if (!list) throw new Error(`Không có chi nhánh #${branchId}`)
    return list
  }
  return {
    simulated: true,
    async branches() {
      return branches.map((b) => ({ ...b }))
    },
    async members(branchId) {
      return listOf(branchId).map((m) => ({ ...m }))
    },
    async grant(branchId, account, role) {
      const a = account.trim()
      if (!isAddress(a)) throw new Error(BAD_ADDRESS)
      const norm = normalizeHexAddress(a)
      if (owners.has(norm)) throw new Error(OWNER_NOT_ALLOWED)
      const list = listOf(branchId)
      const existing = list.find((m) => m.account === norm)
      if (existing) existing.role = role
      else list.push({ account: norm, role, grantedBy: '', grantedAt: now() })
    },
    async revoke(branchId, account) {
      const norm = normalizeHexAddress(account)
      table.set(
        branchId,
        listOf(branchId).filter((m) => m.account !== norm),
      )
    },
  }
}
