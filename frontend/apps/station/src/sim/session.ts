import { planPriceAt, type PricePlan } from '@meta-platform/chain'

/*
 * Phiên chơi giả lập, cùng luật với NetSessions (docs/modules/net.md mục 6):
 *   - mở phiên trừ trước phút đầu; không đủ tiền 1 phút thì không mở;
 *   - mỗi khi tới `chargedUntil` máy gửi heartbeat: đủ tiền thì trừ thêm 1 phút, không thì đóng phiên (hết tiền);
 *   - giá theo mức giá của khu tại thời điểm trừ (khung giờ địa phương).
 * Bản thật: đăng nhập = scrypt(mật khẩu) → khoá khách → ký PlayOn → NetSessions.startByCustomer; heartbeat.
 * Lưu ý: NetSessions hiện bắt máy trạm tự gửi giao dịch bằng khoá thiết bị, mà máy trạm không có ví cố định
 * — cần đổi contract trước khi chạy thật (docs/modules/net.md mục 5).
 */

export type Account = { username: string; password: string; name: string; balance: number; bonus: number; /** Số điện thoại (mật khẩu mặc định). */ phone?: string }

export type Session = {
  username: string
  startedAt: number
  /** Đã trả tiền tới thời điểm này (Unix giây). */
  chargedUntil: number
  /** Tổng xu đã trừ. */
  charged: number
  minutes: number
}

export type CloseReason = 'logout' | 'balance' | 'staff'

/** Giá 1 phút (làm tròn lên, như hợp đồng thu đủ). */
export function minuteCost(pricePerHour: number): number {
  return Math.ceil(pricePerHour / 60)
}

/** Phút trong ngày theo giờ địa phương (`tzMinutes` lệch UTC). */
export function localMinute(now: number, tzMinutes: number): number {
  const sec = (((now + tzMinutes * 60) % 86_400) + 86_400) % 86_400
  return Math.floor(sec / 60)
}

export function priceNow(plan: Pick<PricePlan, 'pricePerHour' | 'windows'>, now: number, tzMinutes: number): number {
  return planPriceAt(plan, localMinute(now, tzMinutes))
}

export type StartResult = { ok: true; session: Session; balance: number } | { ok: false; error: string }

export function startSession(account: Account, now: number, pricePerHour: number): StartResult {
  const cost = minuteCost(pricePerHour)
  if (account.balance < cost) {
    return { ok: false, error: `Số dư không đủ chơi 1 phút (cần ${cost} xu). Nạp tiền tại quầy hoặc chuyển khoản.` }
  }
  return {
    ok: true,
    balance: account.balance - cost,
    session: { username: account.username, startedAt: now, chargedUntil: now + 60, charged: cost, minutes: 1 },
  }
}

export type TickResult = { session: Session; balance: number; closed?: 'balance' }

/**
 * Heartbeat: trừ đủ các phút đã tới hạn. Thiếu tiền cho phút kế thì đóng phiên.
 * `priceAt(t)` cho giá / giờ tại thời điểm trừ.
 */
export function tick(session: Session, balance: number, now: number, priceAt: (t: number) => number): TickResult {
  let s = session
  let b = balance
  // Giới hạn số phút xử lý một lần (như MAX_CHUNK): máy ngủ lâu không làm treo vòng lặp.
  for (let i = 0; i < 24 * 60 && s.chargedUntil <= now; i++) {
    const cost = minuteCost(priceAt(s.chargedUntil))
    if (b < cost) return { session: s, balance: b, closed: 'balance' }
    b -= cost
    s = { ...s, chargedUntil: s.chargedUntil + 60, charged: s.charged + cost, minutes: s.minutes + 1 }
  }
  return { session: s, balance: b }
}

/** Số giây còn chơi được: phần đã trả còn lại + số phút số dư đủ trả ở giá hiện tại. */
export function remainingSeconds(session: Session, balance: number, now: number, pricePerHour: number): number {
  const paid = Math.max(0, session.chargedUntil - now)
  return paid + Math.floor(balance / minuteCost(pricePerHour)) * 60
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

export function formatXu(n: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} xu`
}
