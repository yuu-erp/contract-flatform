import type { PricePlan } from '@meta-platform/chain'
import { priceNow, startSession, tick, type Account, type CloseReason, type Session } from './session'

/*
 * Kho giả lập của một máy trạm: tài khoản khách, phiên, yêu cầu nạp tiền, đơn món. Đồng hồ chạy theo `speed`
 * (x1, x10, x60) để thử hết tiền nhanh. Reducer thuần để test.
 */

export type TopupMethod = 'cash' | 'transfer'
export type Topup = { id: number; username: string; amount: number; method: TopupMethod; at: number; status: 'pending' | 'done' }

export type MenuItem = { id: string; name: string; price: number; group: 'Đồ ăn' | 'Đồ uống' }
export type OrderLine = { itemId: string; qty: number }
export type OrderStatus = 'placed' | 'preparing' | 'delivered'
export type Order = {
  id: number
  username: string
  lines: OrderLine[]
  total: number
  pay: 'balance' | 'counter'
  at: number
  status: OrderStatus
}

export type StationConfig = { label: string; zone: string; tzMinutes: number; plan: Pick<PricePlan, 'name' | 'pricePerHour' | 'windows'> }

export type LastClose = { username: string; reason: CloseReason; minutes: number; charged: number }

export type StationState = {
  now: number
  speed: number
  config: StationConfig
  accounts: Account[]
  session: Session | null
  lastClose: LastClose | null
  topups: Topup[]
  orders: Order[]
  menu: MenuItem[]
  seq: number
}

export type Action =
  | { type: 'tick'; seconds: number }
  | { type: 'speed'; speed: number }
  | { type: 'login'; username: string; password: string }
  /** Đã xác thực ngoài reducer (chain / giả lập): thêm tài khoản nếu chưa có, đặt số dư nếu biết, mở phiên. */
  | { type: 'loginAs'; username: string; name: string; balance: number | null }
  | { type: 'logout'; reason: CloseReason }
  | { type: 'topup'; amount: number; method: TopupMethod }
  | { type: 'confirmTopup'; id: number }
  | { type: 'order'; lines: OrderLine[]; pay: 'balance' | 'counter' }
  | { type: 'dismissClose' }

/** Lỗi của thao tác gần nhất (đăng nhập sai, thiếu tiền…); reducer trả kèm state. */
export type Result = { state: StationState; error?: string }

/** Chuyển khoản tự xác nhận sau 30 giây (giả lập ngân hàng báo về); tiền mặt chờ quầy bấm. */
export const TRANSFER_CONFIRM_SECONDS = 30
const PREPARE_AFTER = 60
const DELIVER_AFTER = 300

export const DEMO_ACCOUNTS: Account[] = [
  { username: 'teo', password: '123456', name: 'Tèo', balance: 30_000, bonus: 0 },
  { username: 'ti', password: '123456', name: 'Tí', balance: 1_500, bonus: 0 },
  { username: 'het', password: '123456', name: 'Hết tiền', balance: 100, bonus: 0 },
  // quầy vừa tạo, mật khẩu mặc định = số điện thoại → máy nhắc đổi
  { username: 'moi', password: '0901234567', name: 'Khách mới', balance: 20_000, bonus: 0, phone: '0901234567' },
]

export const DEMO_MENU: MenuItem[] = [
  { id: 'mi-trung', name: 'Mì xào trứng', price: 25_000, group: 'Đồ ăn' },
  { id: 'com-ga', name: 'Cơm gà xối mỡ', price: 35_000, group: 'Đồ ăn' },
  { id: 'xuc-xich', name: 'Xúc xích nướng', price: 15_000, group: 'Đồ ăn' },
  { id: 'sting', name: 'Sting dâu', price: 12_000, group: 'Đồ uống' },
  { id: 'cafe-sua', name: 'Cà phê sữa đá', price: 18_000, group: 'Đồ uống' },
  { id: 'tra-dao', name: 'Trà đào', price: 20_000, group: 'Đồ uống' },
]

export const DEFAULT_CONFIG: StationConfig = {
  label: 'STD-01',
  zone: 'Standard',
  tzMinutes: 7 * 60,
  plan: { name: 'Thường', pricePerHour: 10_000, windows: [{ startMin: 22 * 60, endMin: 6 * 60, pricePerHour: 8_000 }] },
}

export function initialState(now: number, config: StationConfig = DEFAULT_CONFIG): StationState {
  return {
    now,
    speed: 1,
    config,
    accounts: DEMO_ACCOUNTS.map((a) => ({ ...a })),
    session: null,
    lastClose: null,
    topups: [],
    orders: [],
    menu: DEMO_MENU,
    seq: 1,
  }
}

export function currentPrice(s: StationState, at = s.now): number {
  return priceNow(s.config.plan, at, s.config.tzMinutes)
}

export function currentAccount(s: StationState): Account | null {
  return s.session ? (s.accounts.find((a) => a.username === s.session!.username) ?? null) : null
}

function setBalance(s: StationState, username: string, f: (b: number) => number): Account[] {
  return s.accounts.map((a) => (a.username === username ? { ...a, balance: f(a.balance) } : a))
}

function close(s: StationState, reason: CloseReason): StationState {
  if (!s.session) return s
  const { username, minutes, charged } = s.session
  return { ...s, session: null, lastClose: { username, reason, minutes, charged } }
}

export function reduce(s: StationState, a: Action): Result {
  switch (a.type) {
    case 'tick': {
      const now = s.now + a.seconds
      let next: StationState = { ...s, now }
      // chuyển khoản tự về
      next.topups = next.topups.map((t) =>
        t.status === 'pending' && t.method === 'transfer' && now - t.at >= TRANSFER_CONFIRM_SECONDS ? { ...t, status: 'done' } : t,
      )
      for (const t of next.topups) {
        const before = s.topups.find((x) => x.id === t.id)
        if (t.status === 'done' && before?.status === 'pending') next.accounts = setBalance(next, t.username, (b) => b + t.amount)
      }
      next.orders = next.orders.map((o) => {
        const age = now - o.at
        const status: OrderStatus = age >= DELIVER_AFTER ? 'delivered' : age >= PREPARE_AFTER ? 'preparing' : 'placed'
        return status === o.status ? o : { ...o, status }
      })
      if (next.session) {
        const acc = currentAccount(next)!
        const r = tick(next.session, acc.balance, now, (t) => currentPrice(next, t))
        next = { ...next, session: r.session, accounts: setBalance(next, acc.username, () => r.balance) }
        if (r.closed) next = close(next, 'balance')
      }
      return { state: next }
    }
    case 'speed':
      return { state: { ...s, speed: a.speed } }
    case 'login': {
      if (s.session) return { state: s, error: 'Máy đang có phiên' }
      const acc = s.accounts.find((x) => x.username === a.username.trim().toLowerCase())
      if (!acc || acc.password !== a.password) return { state: s, error: 'Sai tên đăng nhập hoặc mật khẩu' }
      const r = startSession(acc, s.now, currentPrice(s))
      if (!r.ok) return { state: s, error: r.error }
      return { state: { ...s, session: r.session, lastClose: null, accounts: setBalance(s, acc.username, () => r.balance) } }
    }
    case 'loginAs': {
      if (s.session) return { state: s, error: 'Máy đang có phiên' }
      const username = a.username.trim().toLowerCase()
      const known = s.accounts.find((x) => x.username === username)
      const acc: Account = { ...(known ?? { username, password: '', name: a.name, balance: 0, bonus: 0 }), name: a.name }
      if (a.balance !== null) acc.balance = a.balance
      const accounts = known ? s.accounts.map((x) => (x.username === username ? acc : x)) : [...s.accounts, acc]
      const r = startSession(acc, s.now, currentPrice(s))
      if (!r.ok) return { state: { ...s, accounts }, error: r.error }
      const next = { ...s, accounts }
      return { state: { ...next, session: r.session, lastClose: null, accounts: setBalance(next, username, () => r.balance) } }
    }
    case 'logout':
      return { state: close(s, a.reason) }
    case 'dismissClose':
      return { state: { ...s, lastClose: null } }
    case 'topup': {
      if (!s.session) return { state: s, error: 'Chưa đăng nhập' }
      if (!(a.amount >= 10_000)) return { state: s, error: 'Nạp tối thiểu 10.000 xu' }
      const t: Topup = { id: s.seq, username: s.session.username, amount: a.amount, method: a.method, at: s.now, status: 'pending' }
      return { state: { ...s, seq: s.seq + 1, topups: [t, ...s.topups] } }
    }
    case 'confirmTopup': {
      const t = s.topups.find((x) => x.id === a.id)
      if (!t || t.status !== 'pending') return { state: s }
      return {
        state: {
          ...s,
          topups: s.topups.map((x) => (x.id === a.id ? { ...x, status: 'done' } : x)),
          accounts: setBalance(s, t.username, (b) => b + t.amount),
        },
      }
    }
    case 'order': {
      if (!s.session) return { state: s, error: 'Chưa đăng nhập' }
      const lines = a.lines.filter((l) => l.qty > 0)
      if (!lines.length) return { state: s, error: 'Giỏ trống' }
      const total = lines.reduce((sum, l) => sum + (s.menu.find((m) => m.id === l.itemId)?.price ?? 0) * l.qty, 0)
      const acc = currentAccount(s)!
      if (a.pay === 'balance' && acc.balance < total) return { state: s, error: 'Số dư không đủ, chọn trả tại quầy' }
      const o: Order = { id: s.seq, username: acc.username, lines, total, pay: a.pay, at: s.now, status: 'placed' }
      return {
        state: {
          ...s,
          seq: s.seq + 1,
          orders: [o, ...s.orders],
          accounts: a.pay === 'balance' ? setBalance(s, acc.username, (b) => b - total) : s.accounts,
        },
      }
    }
  }
}
