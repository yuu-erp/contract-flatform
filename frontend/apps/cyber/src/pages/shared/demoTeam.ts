import { createMockBranchStaff, createMockMembers, createMockTeam, type MemberDesk } from '@meta-platform/chain'

/*
 * Kho demo (không ví) dùng chung giữa màn Manager "Ca, vị trí & nhân viên" và màn Staff "Hội viên & OTP",
 * để luồng xếp ca → vào ca → tạo hội viên chạy nối nhau trong một lần mở app.
 */

export const DEMO_BRANCH = 1
/** Ví giả của nhân viên đang dùng màn Staff demo. */
export const DEMO_ME = '0x00000000000000000000000000000000000a1002'

export const demoStaff = createMockBranchStaff([{ id: DEMO_BRANCH, name: 'Cyber Quận 1' }], {
  [DEMO_BRANCH]: [
    { account: DEMO_ME, role: 'staff' },
    { account: '0x00000000000000000000000000000000000a1003', role: 'staff' },
  ],
})

export const demoTeam = createMockTeam(() => DEMO_ME)

let members: Promise<MemberDesk> | null = null
/** Quầy hội viên demo: nhân viên phải đang trực ở vị trí có quyền (như contract). */
export function demoMemberDesk(): Promise<MemberDesk> {
  members ??= createMockMembers({ can: (branchId, bit) => demoTeam.can(branchId, DEMO_ME, 0, bit) }).then((m) => m.desk)
  return members
}
