import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../src/App'

afterEach(cleanup)

/** Một kho dùng chung cho cả bài test; chuyển vai trò bằng link ẩn (giống người dùng đổi vai trò trong app). */
const JUMPS = [
  '/staff',
  '/staff/requests',
  '/staff/orders',
  '/staff/members',
  '/staff/shift',
  '/staff/topup',
  '/manager',
  '/manager/sessions',
  '/manager/maintenance',
  '/manager/orders',
  '/manager/shifts',
  '/player',
  '/player/food',
  '/player/topup',
  '/player/history',
  '/player/language',
  '/owner/audit',
  '/owner/members',
]

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <nav>
        {JUMPS.map((p) => (
          <Link key={p} to={p} data-testid={`go:${p}`} />
        ))}
      </nav>
      <AppRoutes />
    </MemoryRouter>,
  )
}
const go = (p: string) => fireEvent.click(screen.getByTestId(`go:${p}`))
const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const dialog = () => screen.getByRole('dialog')

function textOf(el: HTMLElement) {
  return el.textContent ?? ''
}

describe('luồng xuyên vai trò', () => {
  it('quầy mở máy → manager thấy phiên → manager đóng phiên → lịch sử có phiên', () => {
    renderApp('/staff')
    fireEvent.click(screen.getByText('Mở máy'))
    const d = dialog()
    fireEvent.change(within(d).getByLabelText('Máy'), { target: { value: within(d).getByLabelText('Máy').querySelector('option')!.getAttribute('value') } })
    const pcId = (within(d).getByLabelText('Máy') as HTMLSelectElement).value
    fireEvent.change(within(d).getByLabelText('Tìm hội viên'), { target: { value: 'Tèo' } })
    fireEvent.click(within(d).getByRole('button', { name: /Tèo Gaming/ }))
    fireEvent.click(within(d).getByRole('button', { name: `Mở ${pcId}` }))
    expect(screen.queryByRole('dialog')).toBeNull()

    go('/manager/sessions')
    const row = screen.getAllByRole('row').find((r) => textOf(r).includes(pcId) && textOf(r).includes('Tèo Gaming'))!
    expect(row).toBeTruthy()
    fireEvent.click(within(row).getByRole('button', { name: 'Đóng phiên' }))
    fireEvent.click(screen.getByRole('tab', { name: /Đã đóng/ }))
    expect(screen.getAllByRole('row').some((r) => textOf(r).includes(pcId) && textOf(r).includes('Nhân viên tắt'))).toBe(true)

    go('/owner/audit')
    expect(screen.getAllByText(/Mở máy|Đóng phiên/).length).toBeGreaterThan(0)
  })

  it('khách gọi món → quầy nhận làm → khách thấy trạng thái; ví bị trừ', () => {
    renderApp('/player/food')
    fireEvent.click(screen.getByRole('button', { name: /Thêm Aquafina|Aquafina/ }))
    expect(screen.getByText('1 món · 10.000 xu')).toBeTruthy()
    fireEvent.click(btn('Đặt món'))
    expect(screen.getByText(/Đã đặt 1 món/)).toBeTruthy()

    go('/staff/orders')
    const card = screen.getAllByText('Aquafina ×1')[0]!.closest('div.rounded-xl') as HTMLElement
    fireEvent.click(within(card).getByRole('button', { name: 'Nhận làm' }))
    go('/player/food')
    expect(screen.getByText('Đang làm')).toBeTruthy()
  })

  it('khách yêu cầu nạp → quầy xác nhận → số dư khách tăng', () => {
    renderApp('/player/topup')
    fireEvent.change(screen.getAllByPlaceholderText('0')[0]!, { target: { value: '50000' } })
    fireEvent.click(btn('Gửi yêu cầu nạp'))
    expect(screen.getByText(/Đang chờ quầy xác nhận/)).toBeTruthy()

    go('/staff/requests')
    expect(screen.getByText(/STD-03 yêu cầu nạp 50\.000/)).toBeTruthy()
    // Yêu cầu mới nằm đầu danh sách.
    fireEvent.click(screen.getAllByRole('button', { name: 'Xác nhận' })[0]!)
    expect(screen.queryByText(/STD-03 yêu cầu nạp 50\.000/)).toBeNull()

    go('/player/history')
    fireEvent.click(screen.getByRole('tab', { name: 'Giao dịch ví' }))
    expect(screen.getAllByText('Nạp tiền qua tiền mặt').length).toBeGreaterThan(0)
  })

  it('manager hoàn tiền phiên: không vượt trần, ghi nhật ký', () => {
    renderApp('/manager/sessions')
    fireEvent.click(screen.getByRole('tab', { name: /Đã đóng/ }))
    const row = screen.getAllByRole('row').find((r) => textOf(r).includes('Tèo Gaming'))!
    fireEvent.click(within(row).getByRole('button', { name: 'Hoàn tiền' }))
    const d = dialog()
    fireEvent.change(within(d).getByLabelText('Số xu hoàn'), { target: { value: '99999' } })
    fireEvent.change(within(d).getByLabelText('Lý do hoàn'), { target: { value: 'Máy lỗi' } })
    expect((within(d).getByRole('button', { name: /^Hoàn / }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(within(d).getByLabelText('Số xu hoàn'), { target: { value: '5000' } })
    fireEvent.click(within(d).getByRole('button', { name: /^Hoàn / }))
    go('/owner/audit')
    expect(screen.getAllByText(/Hoàn 5\.000 xu cho Tèo Gaming/).length).toBeGreaterThan(0)
  })

  it('manager chặn khách → khách không đăng nhập máy được', () => {
    renderApp('/player')
    fireEvent.click(btn('Kết thúc phiên'))
    fireEvent.click(btn('Đăng xuất & khoá máy'))
    expect(screen.getByText('Đăng nhập & bắt đầu chơi')).toBeTruthy()

    go('/owner/members')
    fireEvent.click(screen.getAllByText('yuu')[0]!)
    fireEvent.click(btn('Chặn khách'))
    go('/player')
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'x' } })
    fireEvent.click(btn(/Đăng nhập & bắt đầu chơi/))
    expect(screen.getByText(/đang bị chặn/)).toBeTruthy()

    go('/owner/members')
    fireEvent.click(screen.getAllByText('yuu')[0]!)
    fireEvent.click(btn('Mở chặn'))
    go('/player')
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'x' } })
    fireEvent.click(btn(/Đăng nhập & bắt đầu chơi/))
    expect(screen.getByText(/Xin chào, yuu/)).toBeTruthy()
  })

  it('khách gọi hỗ trợ → quầy thấy yêu cầu và máy cần xử lý', () => {
    renderApp('/player')
    fireEvent.click(btn('Gọi nhân viên'))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Máy chậm / giật' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Gửi' }))
    go('/staff')
    expect(screen.getByText('STD-03 gọi hỗ trợ')).toBeTruthy()
  })

  it('nhân viên giao ca → manager duyệt két; ngoài ca không mở máy được', () => {
    renderApp('/staff/shift')
    fireEvent.change(screen.getByLabelText('Tiền mặt đếm được'), { target: { value: '1400000' } })
    fireEvent.click(btn(/Giao ca cho/))
    fireEvent.click(btn(/đã xác nhận · ra ca/))
    expect(btn('Vào ca')).toBeTruthy()

    go('/staff')
    expect(screen.getByText(/Bạn đang ngoài ca/)).toBeTruthy()
    fireEvent.click(screen.getByText('Mở máy'))
    expect(screen.queryByRole('dialog')).toBeNull()

    go('/manager/shifts')
    const row = screen.getAllByRole('row').find((r) => textOf(r).includes('Vũ Bảo Anh') && textOf(r).includes('Duyệt'))!
    fireEvent.click(within(row).getByRole('button', { name: /Duyệt/ }))
    expect(textOf(row)).toContain('Đã duyệt')
  })

  it('quầy đăng ký hội viên mới → nạp tiền → mở máy cho khách đó', () => {
    renderApp('/staff/members')
    fireEvent.change(screen.getByLabelText('Tên hội viên'), { target: { value: 'NewBie' } })
    fireEvent.change(screen.getByLabelText('Tên đăng nhập hội viên'), { target: { value: 'newbie' } })
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } })
    fireEvent.click(btn('Đăng ký'))
    expect(screen.getByText(/Đã đăng ký NewBie/)).toBeTruthy()

    go('/staff/topup')
    fireEvent.change(screen.getByLabelText('Tìm hội viên'), { target: { value: 'NewBie' } })
    fireEvent.click(screen.getByRole('button', { name: /NewBie/ }))
    fireEvent.click(btn('50K'))
    fireEvent.click(btn(/^Nạp 50\.000/))
    expect(screen.getAllByText(/Đã nạp 50\.000 ₫ cho NewBie|NewBie nạp 50\.000đ/).length).toBeGreaterThan(0)

    go('/staff')
    fireEvent.click(screen.getByText('Mở máy'))
    const d = dialog()
    fireEvent.change(within(d).getByLabelText('Tìm hội viên'), { target: { value: 'NewBie' } })
    fireEvent.click(within(d).getByRole('button', { name: /NewBie/ }))
    fireEvent.click(within(d).getByRole('button', { name: /^Mở / }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('manager thêm máy, đưa bảo trì, vô hiệu', () => {
    renderApp('/manager/maintenance')
    fireEvent.click(btn('Thêm máy'))
    fireEvent.change(within(dialog()).getByLabelText('Tên máy'), { target: { value: 'STD-99' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm STD-99' }))
    const row = () => screen.getAllByRole('row').find((r) => textOf(r).startsWith('STD-99'))!
    fireEvent.click(within(row()).getByRole('button', { name: 'Bảo trì' }))
    expect(textOf(row())).toContain('Xong bảo trì')
    fireEvent.click(within(row()).getByRole('button', { name: 'Vô hiệu' }))
    expect(within(row()).getByRole('button', { name: 'Kích hoạt' })).toBeTruthy()
  })

  it('đổi ngôn ngữ người chơi', () => {
    renderApp('/player/language')
    fireEvent.click(screen.getByRole('radio', { name: /English/ }))
    go('/player')
    expect(screen.getByText(/Hello, yuu/)).toBeTruthy()
  })
})

describe('mọi màn đã cắt (không còn "đang làm")', () => {
  it.each([
    ['/manager/overview', 'Tổng quan chi nhánh'],
    ['/manager/sessions', 'Phiên chơi'],
    ['/manager/members', 'Ví xu theo chi nhánh nạp'],
    ['/manager/shifts', 'Đối soát két'],
    ['/manager/staff', 'Quy tắc quyền'],
    ['/manager/topups', 'Chuyển khoản chờ xác nhận'],
    ['/manager/orders', 'Đang làm'],
    ['/manager/pricing', 'Gói giờ'],
    ['/manager/maintenance', 'Bảo trì & thiết bị'],
    ['/staff/requests', 'Yêu cầu từ khách'],
    ['/staff/topup', 'Két của tôi'],
    ['/staff/orders', 'Đơn món'],
    ['/staff/members', 'Đăng ký hội viên'],
    ['/staff/shift', 'Kết ca & bàn giao'],
    ['/player/history', 'Lịch sử chơi'],
    ['/player/password', 'Mật khẩu đăng nhập máy'],
    ['/player/language', 'Ngôn ngữ'],
  ])('%s', (path, text) => {
    renderApp(path)
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
  })

  it('manager: tạo nhân viên không có lựa chọn Manager', () => {
    renderApp('/manager/staff')
    expect(screen.queryByRole('tab', { name: 'Manager' })).toBeNull()
  })
})
