import { createMockMembers, createMockTeam, toggleBit } from '@meta-platform/chain'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MembersView } from '../src/pages/staff/StaffMembersChain'

afterEach(cleanup)

const ME = '0x00000000000000000000000000000000000a1002'
const HIDDEN = '0x00000000000000000000000000000000000000c1'

describe('/staff/members (bản đọc / ghi qua MemberDesk)', () => {
  it('đăng ký với mật khẩu mặc định = SĐT → danh sách → OTP, đặt lại mật khẩu; khách đổi mật khẩu ở máy trạm', async () => {
    const team = createMockTeam(() => ME)
    const shift = await team.createShift(1, { name: 'Ca sáng', startMin: 0, endMin: 1439, weekdays: 0x7f })
    let masks = toggleBit({}, 0, 0, true)
    masks = toggleBit(masks, 0, 2, true)
    masks = toggleBit(masks, 0, 3, true)
    const pos = await team.createPosition(1, 'Thu ngân', masks)
    await team.setAssignments(1, ME, [{ shiftId: shift, positionId: pos }])
    const { desk, session } = await createMockMembers({ cost: 16, can: (b, bit) => team.can(b, ME, 0, bit) })

    const view = render(<MembersView team={team} desk={desk} branchId={1} me={ME} needsDuty balanceOf={async () => 1500n} />)
    expect(await screen.findByText(/đang ngoài ca/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Đăng ký' }) as HTMLButtonElement).disabled).toBe(true)
    view.unmount()

    await team.checkIn(1, shift, pos)
    render(<MembersView team={team} desk={desk} branchId={1} me={ME} needsDuty balanceOf={async () => 1500n} />)
    expect(await screen.findByText('Chưa có hội viên.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Tên hội viên'), { target: { value: 'Tèo' } })
    fireEvent.change(screen.getByLabelText('Tên đăng nhập hội viên'), { target: { value: 'teo' } })
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } })
    await waitFor(() => expect((screen.getByRole('button', { name: 'Đăng ký' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }))
    expect(await screen.findByText(/Mật khẩu mặc định: 0901234567/)).toBeTruthy()
    expect(await screen.findByText(/@teo · 090\*\*\*\*567/)).toBeTruthy()
    expect(screen.getByText('1.500 xu')).toBeTruthy()

    // máy trạm: vào bằng SĐT → bị nhắc đổi
    const s = session(HIDDEN)
    expect((await s.loginWithPassword('teo', '0901234567')).mustChangePassword).toBe(true)
    await s.changePassword('teo', '0901234567', 'Xanh-la-cay-9')
    await expect(s.loginWithPassword('teo', '0901234567')).rejects.toThrow()

    fireEvent.click(screen.getByRole('button', { name: 'Cấp OTP cho teo' }))
    expect(await screen.findByLabelText('Mã OTP')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu teo' }))
    expect(await screen.findByText(/về số điện thoại \(0901234567\)/)).toBeTruthy()
    expect((await s.loginWithPassword('teo', '0901234567')).mustChangePassword).toBe(true)
  })
})
