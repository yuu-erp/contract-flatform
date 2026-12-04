import { describe, expect, it } from 'vitest'
import { localMinute, minuteCost, remainingSeconds } from '../src/sim/session'
import { currentAccount, currentPrice, initialState, reduce, TRANSFER_CONFIRM_SECONDS, type Action, type StationState } from '../src/sim/store'

// 2026-12-04 12:00 giờ VN (UTC+7) = 05:00 UTC
const NOON = Date.UTC(2026, 11, 4, 5, 0, 0) / 1000

function run(s: StationState, ...actions: Action[]) {
  let r = { state: s } as { state: StationState; error?: string }
  for (const a of actions) {
    r = reduce(r.state, a)
  }
  return r
}

describe('giá theo khung giờ', () => {
  it('ban ngày giá gốc, 22:00–06:00 giá đêm', () => {
    const s = initialState(NOON)
    expect(localMinute(NOON, 420)).toBe(12 * 60)
    expect(currentPrice(s)).toBe(10_000)
    expect(currentPrice(s, NOON + 10 * 3600 + 1)).toBe(8_000)
    expect(minuteCost(10_000)).toBe(167)
  })
})

describe('đăng nhập', () => {
  it('sai mật khẩu, thiếu tiền, thành công trừ phút đầu', () => {
    const s = initialState(NOON)
    expect(reduce(s, { type: 'login', username: 'teo', password: 'x' }).error).toMatch(/Sai/)
    expect(reduce(s, { type: 'login', username: 'het', password: '123456' }).error).toMatch(/không đủ/)
    const r = reduce(s, { type: 'login', username: 'TEO', password: '123456' })
    expect(r.error).toBeUndefined()
    expect(r.state.session).toMatchObject({ username: 'teo', minutes: 1, charged: 167, chargedUntil: NOON + 60 })
    expect(currentAccount(r.state)!.balance).toBe(30_000 - 167)
  })
})

describe('duy trì phiên', () => {
  it('trừ mỗi phút, hết tiền thì tự đóng phiên', () => {
    // ti: 1.500 xu = 8 phút (167 / phút), còn dư 164
    let s = run(initialState(NOON), { type: 'login', username: 'ti', password: '123456' }).state
    expect(remainingSeconds(s.session!, currentAccount(s)!.balance, s.now, 10_000)).toBe(60 + 7 * 60)
    s = run(s, { type: 'tick', seconds: 5 * 60 }).state
    expect(s.session!.minutes).toBe(6)
    s = run(s, { type: 'tick', seconds: 3 * 60 }).state
    expect(s.session).toBeNull()
    expect(s.lastClose).toEqual({ username: 'ti', reason: 'balance', minutes: 8, charged: 8 * 167 })
    expect(s.accounts.find((a) => a.username === 'ti')!.balance).toBe(1_500 - 8 * 167)
  })

  it('nạp chuyển khoản tự cộng, tiền mặt chờ quầy; phiên kéo dài', () => {
    let s = run(
      initialState(NOON),
      { type: 'login', username: 'ti', password: '123456' },
      { type: 'topup', amount: 20_000, method: 'transfer' },
      { type: 'topup', amount: 10_000, method: 'cash' },
    ).state
    expect(s.topups.map((t) => t.status)).toEqual(['pending', 'pending'])
    s = run(s, { type: 'tick', seconds: TRANSFER_CONFIRM_SECONDS }).state
    expect(s.topups.find((t) => t.method === 'transfer')!.status).toBe('done')
    const cash = s.topups.find((t) => t.method === 'cash')!
    expect(cash.status).toBe('pending')
    const before = currentAccount(s)!.balance
    s = run(s, { type: 'confirmTopup', id: cash.id }).state
    expect(currentAccount(s)!.balance).toBe(before + 10_000)
    s = run(s, { type: 'tick', seconds: 20 * 60 }).state
    expect(s.session).not.toBeNull()
  })

  it('gọi món trừ số dư hoặc trả tại quầy; trạng thái đơn theo thời gian', () => {
    let r = run(initialState(NOON), { type: 'login', username: 'ti', password: '123456' }, { type: 'order', lines: [{ itemId: 'sting', qty: 1 }], pay: 'balance' })
    expect(r.error).toMatch(/không đủ/)
    r = run(r.state, { type: 'order', lines: [{ itemId: 'sting', qty: 2 }], pay: 'counter' })
    expect(r.state.orders[0]).toMatchObject({ total: 24_000, pay: 'counter', status: 'placed' })
    let s = run(r.state, { type: 'logout', reason: 'logout' }, { type: 'login', username: 'teo', password: '123456' }).state
    const bal = currentAccount(s)!.balance
    s = run(s, { type: 'order', lines: [{ itemId: 'mi-trung', qty: 1 }], pay: 'balance' }).state
    expect(currentAccount(s)!.balance).toBe(bal - 25_000)
    s = run(s, { type: 'tick', seconds: 60 }).state
    expect(s.orders[0]!.status).toBe('preparing')
    s = run(s, { type: 'tick', seconds: 240 }).state
    expect(s.orders[0]!.status).toBe('delivered')
  })
})
