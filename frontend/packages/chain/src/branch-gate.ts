import { Role } from './roles'

/*
 * Cổng vào app vận hành tại tiệm (Manager / Staff): domain của tiệm → chi nhánh → vai trò của ví ở chi nhánh đó.
 * Domain lấy từ env app (sau này từ máy chủ tiệm), không cho người dùng chọn chi nhánh.
 */

export type BranchGateReader = {
  branchByDomain(domain: string): Promise<number>
  getBranch(branchId: number): Promise<{ agentId: number; status?: unknown }>
  effectiveRoleOf(branchId: number, account: string): Promise<number>
}

export type BranchGateRole = 'owner' | 'manager' | 'staff'

export type BranchGate =
  | { ok: true; domain: string; branchId: number; agentId: number; role: BranchGateRole }
  | { ok: false; domain: string; branchId: number; reason: 'no-domain' | 'unknown-domain' | 'no-role' }

const ROLE_NAMES: Record<number, BranchGateRole> = {
  [Role.Staff]: 'staff',
  [Role.Manager]: 'manager',
  [Role.Owner]: 'owner',
}

export function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[/:].*$/, '')
}

/** Kiểm ví `account` có vai trò (≥ Staff; chủ agent tính là Owner) ở chi nhánh của `domain`. */
export async function resolveBranchGate(reader: BranchGateReader, domain: string, account: string): Promise<BranchGate> {
  const d = normalizeDomain(domain)
  if (!d) return { ok: false, domain: d, branchId: 0, reason: 'no-domain' }
  const branchId = await reader.branchByDomain(d)
  if (!branchId) return { ok: false, domain: d, branchId: 0, reason: 'unknown-domain' }
  const [branch, role] = await Promise.all([reader.getBranch(branchId), reader.effectiveRoleOf(branchId, account)])
  const name = ROLE_NAMES[role]
  if (!name) return { ok: false, domain: d, branchId, reason: 'no-role' }
  return { ok: true, domain: d, branchId, agentId: branch.agentId, role: name }
}

/** Manager trở lên (Owner cũng vào được màn Manager). */
export function canManage(role: BranchGateRole): boolean {
  return role === 'manager' || role === 'owner'
}
