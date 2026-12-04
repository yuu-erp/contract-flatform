import { createMockBranchStaff, createMockMembers, createMockTeam } from '@meta-platform/chain'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TeamView } from '../src/pages/manager/ManagerTeam'
import { MemberDeskView } from '../src/pages/staff/StaffMemberDesk'

afterEach(cleanup)

const ME = '0x00000000000000000000000000000000000a1002'
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const dialog = () => screen.getByRole('dialog')
const typeIn = (scope: HTMLElement, label: string | RegExp, value: string) =>
  fireEvent.change(within(scope).getByLabelText(label), { target: { value } })

describe('Manager → Staff: ca, vị trí, xếp nhân viên, tạo hội viên, cấp OTP', () => {
  it('chạy nối nhau trên bản giả lập', async () => {
    const staff = createMockBranchStaff([{ id: 1, name: 'CN1' }], { 1: [{ account: ME, role: 'staff' }] })
    const team = createMockTeam(() => ME)
    const { desk, login } = await createMockMembers({ cost: 16, can: (b, bit) => team.can(b, ME, 0, bit) })

    const view = render(<TeamView team={team} staff={staff} branchId={1} />)
    expect(await screen.findByText(/Chưa có ca/)).toBeTruthy()

    fireEvent.click(btn('Tạo ca'))
    typeIn(dialog(), 'Tên ca', 'Ca sáng')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã tạo ca "Ca sáng"')).toBeTruthy()
    expect(screen.getByText('06:00–14:00')).toBeTruthy()

    fireEvent.click(btn('Tạo vị trí'))
    typeIn(dialog(), 'Tên vị trí', 'Thu ngân')
    expect((within(dialog()).getByLabelText(/^Chặn \/ mở khách/) as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(within(dialog()).getByLabelText('Đăng ký khách'))
    fireEvent.click(within(dialog()).getByLabelText('Cấp OTP đăng nhập'))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã tạo vị trí "Thu ngân"')).toBeTruthy()
    expect(screen.getByText('Đăng ký khách · Cấp OTP đăng nhập')).toBeTruthy()

    fireEvent.click(btn(`Xếp ca ${ME}`))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm dòng' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu phân công' }))
    await waitFor(() => expect(screen.getByText('Ca sáng · Thu ngân')).toBeTruthy())
    view.unmount()

    // Staff: chưa vào ca thì chưa có quyền
    render(<MemberDeskView team={team} desk={desk} branchId={1} me={ME} needsDuty />)
    expect(await screen.findAllByText(/chưa có quyền "Đăng ký khách"/)).toHaveLength(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Vào ca Ca sáng Thu ngân' }))
    expect(await screen.findByText('Đã vào ca')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(/chưa có quyền/)).toBeNull())

    const form = screen.getByRole('button', { name: 'Tạo tài khoản' }).closest('form')!
    typeIn(form, /^Tên đăng nhập/, 'teo.nguyen')
    typeIn(form, 'Tên hiển thị', 'Tèo')
    typeIn(form, /^Mật khẩu/, 'Xanh-la-cay-9')
    typeIn(form, 'Nhập lại mật khẩu', 'Xanh-la-cay-9')
    fireEvent.click(within(form).getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByText(/Đã tạo hội viên "teo.nguyen"/)).toBeTruthy()
    expect((await login.withPassword('teo.nguyen', 'Xanh-la-cay-9')).displayName).toBe('Tèo')

    typeIn(document.body, 'Tên đăng nhập của khách', 'teo.nguyen')
    fireEvent.click(btn('Cấp OTP'))
    const code = (await screen.findByLabelText('Mã OTP')).textContent!
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect((await login.withOtp('teo.nguyen', code)).username).toBe('teo.nguyen')
  })
})
