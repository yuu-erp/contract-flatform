import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from '../src/App'
import { createChainAuth, createDemoAuth } from '../src/chain/auth'
import { loadMachine } from '../src/sim/machine'
import { DEFAULT_CONFIG } from '../src/sim/store'

afterEach(cleanup)

function memoryStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('máy trạm', () => {
  it('MAC từ URL → pcId, giữ MAC giữa các lần mở; cấu hình từ URL đè lên phần đoán', () => {
    const store = memoryStore()
    const detect = () => ({ cpu: '8 luồng', monitor: '1920×1080' })
    const a = loadMachine('?mac=00-11-22-AA-BB-CC&cpu=i5-12400F&gpu=RTX%203060', store, detect)
    expect(a.mac).toBe('00:11:22:aa:bb:cc')
    expect(a.pcId).toBe('0x' + '0'.repeat(52) + '001122aabbcc')
    expect(a.specs).toEqual({ cpu: 'i5-12400F', gpu: 'RTX 3060', ram: '', monitor: '1920×1080', note: '' })
    expect(a).not.toHaveProperty('signer')
    const b = loadMachine('', store, detect)
    expect(b.mac).toBe(a.mac)
    expect(loadMachine('', memoryStore(), () => ({})).specs).toBeNull()
    expect(loadMachine('', memoryStore(), () => ({})).mac).toMatch(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/)
  })

  it('đăng nhập mật khẩu → màn phiên → đăng xuất về màn chờ', async () => {
    const machine = loadMachine('?mac=001122334455&cpu=i5-12400F', memoryStore(), () => ({}))
    render(<App machine={machine} config={DEFAULT_CONFIG} auth={createDemoAuth(16)} />)
    expect(screen.getByText('00:11:22:33:44:55')).toBeTruthy()
    expect(screen.getByText('i5-12400F')).toBeTruthy()
    expect(screen.queryByText(/Ví máy/)).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: /^teo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect((await screen.findByLabelText('Thời gian còn lại')).textContent).toMatch(/^\d+:\d{2}:\d{2}$/)
    fireEvent.click(screen.getByRole('button', { name: /Yêu cầu nạp/ }))
    expect(screen.getByText('Chờ xác nhận')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/ }))
    expect(screen.getByText(/Phiên của teo đã đóng \(đăng xuất\)/)).toBeTruthy()
  })

  it('sai mật khẩu báo lỗi; OTP quầy cấp đăng nhập được một lần', async () => {
    render(<App machine={loadMachine('?mac=001122334455', memoryStore(), () => ({}))} config={DEFAULT_CONFIG} auth={createDemoAuth(16)} />)
    const user = await screen.findByLabelText('Tên đăng nhập')
    fireEvent.change(user, { target: { value: 'teo' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'sai-roi' } })
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(await screen.findByText('Sai tên đăng nhập hoặc mật khẩu')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'OTP từ quầy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quầy cấp OTP (giả lập)' }))
    await waitFor(() => expect((screen.getByLabelText(/^Mã OTP/) as HTMLInputElement).value).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/))
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(await screen.findByLabelText('Thời gian còn lại')).toBeTruthy()
    expect(screen.getByText('Tèo')).toBeTruthy()
  })

  it('bản chain: ví ẩn mở phiên, số dư lấy từ Ledger; số dư 0 thì không vào được và thu hồi phiên', async () => {
    const member = { account: '0x1', username: 'moi', displayName: 'Khách mới', phone: '', status: 'active' as const, createdAt: 0, registeredBranch: 1 }
    const calls: string[] = []
    const session = {
      simulated: false,
      delegate: '0xc1',
      loginWithPassword: async () => (calls.push('open'), { member, mustChangePassword: false }),
      loginWithOtp: async () => ({ member, mustChangePassword: false }),
      changePassword: async () => undefined,
      logout: async () => void calls.push('revoke'),
    }
    let balance = 0n
    const auth = Promise.resolve(createChainAuth('net-q1 · CN #1', session, async () => balance))
    render(<App machine={loadMachine('?mac=001122334455', memoryStore(), () => ({}))} config={DEFAULT_CONFIG} auth={auth} />)
    expect(await screen.findByText(/net-q1 · CN #1/)).toBeTruthy()
    expect(screen.queryByText(/Tài khoản thử/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'moi' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Xanh-la-cay-9' } })
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(await screen.findByText(/Số dư không đủ/)).toBeTruthy()
    await waitFor(() => expect(calls).toEqual(['open', 'revoke']))
    balance = 50_000n
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(await screen.findByText('Khách mới')).toBeTruthy()
    expect(screen.getByText(/50\.000/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/ }))
    await waitFor(() => expect(calls).toEqual(['open', 'revoke', 'open', 'revoke']))
  })

  it('mật khẩu mặc định (SĐT) → nhắc đổi → đổi xong vào bằng mật khẩu mới', async () => {
    const auth = createDemoAuth(16)
    render(<App machine={loadMachine('?mac=001122334455', memoryStore(), () => ({}))} config={DEFAULT_CONFIG} auth={auth} />)
    fireEvent.click(await screen.findByRole('button', { name: /^moi/ }))
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(await screen.findByText(/mật khẩu mặc định/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: '0901234567' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'Xanh-la-cay-9' } })
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: 'Xanh-la-cay-9' } })
    fireEvent.submit(screen.getByLabelText('Mật khẩu mới').closest('form')!)
    expect(await screen.findByText(/Đã đổi mật khẩu/)).toBeTruthy()
    expect(screen.queryByText(/đang dùng mật khẩu mặc định/)).toBeNull()
    const a = await auth
    await expect(a.withPassword('moi', '0901234567')).rejects.toThrow('Sai')
    expect((await a.withPassword('moi', 'Xanh-la-cay-9')).mustChangePassword).toBe(false)
  })
})
