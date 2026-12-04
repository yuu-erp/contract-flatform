import { describe, expect, it } from 'vitest'
import { createChainBranchStaff, createMockBranchStaff, validateNewMember } from '../src/branch-staff'
import type { AgentAccessApi, AgentRegistryApi, BranchRegistryApi } from '../src/api'

const M = '0x00000000000000000000000000000000000000aa'
const S = '0x00000000000000000000000000000000000000bb'
const OWNER = '0x00000000000000000000000000000000000000cc'

describe('validateNewMember', () => {
  it('ví sai, ví đã có vai trò', () => {
    const members = [{ account: M, role: 'manager' as const, grantedBy: '', grantedAt: 0 }]
    expect(validateNewMember('0x12', members)).toMatch(/không hợp lệ/)
    expect(validateNewMember(M.toUpperCase().replace('0X', '0x'), members)).toMatch(/đã là Manager/)
    expect(validateNewMember(S, members)).toBeNull()
  })
})

describe('createMockBranchStaff', () => {
  it('thêm, thăng / hạ, thu hồi; chặn ví chủ agent', async () => {
    const s = createMockBranchStaff([{ id: 1, name: 'Q1' }], { 1: [{ account: S, role: 'staff' }] }, [OWNER], () => 50)
    await s.grant(1, M, 'manager')
    expect(await s.members(1)).toEqual([
      { account: S, role: 'staff', grantedBy: '', grantedAt: 0 },
      { account: M, role: 'manager', grantedBy: '', grantedAt: 50 },
    ])
    await s.grant(1, S, 'manager')
    expect((await s.members(1)).every((m) => m.role === 'manager')).toBe(true)
    await s.revoke(1, M)
    expect((await s.members(1)).map((m) => m.account)).toEqual([S])
    await expect(s.grant(1, OWNER, 'manager')).rejects.toThrow(/chủ agent/)
  })
})

describe('createChainBranchStaff', () => {
  it('đọc thành viên theo trang, gửi grantRole với mã vai trò, chặn ví chủ agent', async () => {
    const calls: unknown[][] = []
    const access = {
      memberCountOf: async () => 2,
      membersOf: async () => [
        { account: M, role: 2, grantedBy: OWNER, grantedAt: 10 },
        { account: S, role: 1, grantedBy: OWNER, grantedAt: 11 },
      ],
      grantRole: async (...a: unknown[]) => void calls.push(['grant', ...a]),
      revokeRole: async (...a: unknown[]) => void calls.push(['revoke', ...a]),
    } as unknown as AgentAccessApi
    const agents = { agentIdOf: async (a: string) => (a.toLowerCase() === OWNER ? 7 : 0) } as unknown as AgentRegistryApi
    const s = createChainBranchStaff({ branches: {} as BranchRegistryApi, access, agents })
    expect((await s.members(3)).map((m) => m.role)).toEqual(['manager', 'staff'])
    await s.grant(3, M, 'manager')
    await s.grant(3, S, 'staff')
    await s.revoke(3, S)
    await expect(s.grant(3, OWNER, 'manager')).rejects.toThrow(/chủ agent/)
    expect(calls).toEqual([
      ['grant', 3, M, 2],
      ['grant', 3, S, 1],
      ['revoke', 3, S],
    ])
  })
})
