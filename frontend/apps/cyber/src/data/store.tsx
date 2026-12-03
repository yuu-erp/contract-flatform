import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { BRANCHES, buildPcs, FOODS, PLAYER, REQUESTS, WALLET_TX, ZONES } from './mock'
import { AUDIT, CLOSEOUTS, MEMBERS } from './mock-owner'
import type {
  AuditEntry,
  CashCloseout,
  CloseReason,
  CustomerRequest,
  Device,
  Language,
  Member,
  MemberRow,
  MyDuty,
  Order,
  OrderStatus,
  Pc,
  SessionLog,
  WalletTx,
} from './types'

/*
 * Kho demo dùng chung cho mọi vai trò: thao tác ở vai trò này hiện ngay ở vai trò khác (nhân viên mở máy → manager
 * thấy trên sơ đồ, khách gọi món → quầy nhận đơn…). Mỗi action ghi tên hàm contract tương ứng; khi nối chain chỉ
 * thay thân action bằng lời gọi contract + đọc lại, component không đổi.
 */

export const STAFF_BRANCH = 'q1'
export const STAFF_NAME = 'Vũ Bảo Anh'
export const MANAGER_NAME = 'Minh Trí'

/** Máy khách demo đang ngồi khi mở app. */
const PLAYER_PC = 'STD-03'
const SEEDS: Record<string, number> = { q1: 21, td: 7, gv: 11, bt: 13, q7: 17 }

export type CyberState = {
  floors: Record<string, Pc[]>
  members: MemberRow[]
  requests: (CustomerRequest & { branchId?: string })[]
  orders: Order[]
  sessions: SessionLog[]
  walletTx: Record<string, WalletTx[]>
  devices: Device[]
  duty: MyDuty
  closeouts: CashCloseout[]
  audit: AuditEntry[]
  player: { memberId: string; branchId: string; pcId?: string; language: Language; passwordChangedAt?: string }
  seq: number
}

const pad = (n: number) => String(n).padStart(2, '0')
export function clock(d = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function zonePrice(zoneId: string): number {
  return ZONES.find((z) => z.id === zoneId)?.pricePerHour ?? 10_000
}

/** Giây còn chơi được với số dư hiện tại (NetSessions tính theo phút, làm tròn xuống). */
export function playableSec(balance: number, pricePerHour: number): number {
  return pricePerHour > 0 ? Math.floor((balance * 60) / pricePerHour) * 60 : 0
}

function toMemberRow(m: Member, homeBranch: string, extra: Partial<MemberRow> = {}): MemberRow {
  return { ...m, points: 0, lastVisit: 'Hôm nay', homeBranch, buckets: [{ branchId: homeBranch, amount: m.mainBalance }], ...extra }
}

function fakeSigner(i: number): string {
  return `0x${(0x9c01a7e3 + i * 7919).toString(16).padStart(8, '0')}…${(0x4ccd + i * 31).toString(16).slice(-4)}`
}

export function initialState(): CyberState {
  const floors: Record<string, Pc[]> = {}
  for (const b of BRANCHES) {
    // Khách vãng lai trên sơ đồ: đổi mã cho khỏi trùng mã hội viên trong danh sách.
    floors[b.id] = buildPcs(SEEDS[b.id] ?? 7).map((pc) =>
      pc.session && pc.session.member.id !== 'm-sf' ? { ...pc, session: { ...pc.session, member: { ...pc.session.member, id: `g-${b.id}-${pc.id}` } } } : pc,
    )
  }
  const player: Member = { ...PLAYER, mainBalance: 86_507 }
  const members: MemberRow[] = [
    toMemberRow(player, 'q1', { points: 420 }),
    toMemberRow({ id: 'm-sf', name: 'ShadowFox', phoneMasked: '0912 *** 456', rank: 'VÀNG', mainBalance: 26_500, bonusBalance: 12_000 }, 'q1', { points: 1_380 }),
    ...MEMBERS,
  ]
  // Khách demo đang ngồi máy STD-03 ở Q1.
  const q1 = floors.q1!
  const seat = q1.find((p) => p.id === PLAYER_PC)
  if (seat) {
    seat.status = 'in_use'
    seat.needsHelp = false
    seat.session = { member: player, startedAt: '21:28', elapsedSec: 2 * 3600 + 14 * 60, remainingSec: playableSec(player.mainBalance, zonePrice('STD')), game: 'Neon Arena' }
  }
  const devices: Device[] = []
  let i = 0
  for (const [branchId, pcs] of Object.entries(floors)) {
    for (const pc of pcs) devices.push({ id: `d-${branchId}-${pc.id}`, branchId, label: pc.id, zoneId: pc.zoneId, signer: fakeSigner(++i), status: 'active' })
  }
  return {
    floors,
    members,
    requests: REQUESTS.map((r) => ({ ...r, branchId: 'q1' })),
    orders: [
      { id: 'o1', branchId: 'q1', pcId: 'VIP-04', memberId: 'm3', memberName: 'Bơ Sữa', items: [{ foodId: 'f6', name: 'Mì xào bò', qty: 1, price: 35_000 }], total: 35_000, status: 'preparing', at: '21:05', by: 'player' },
      { id: 'o2', branchId: 'q1', pcId: 'STD-11', memberId: 'm5', memberName: 'MinhKhang', items: [{ foodId: 'f7', name: 'Cà phê sữa đá', qty: 2, price: 20_000 }], total: 40_000, status: 'served', at: '20:41', by: 'staff' },
    ],
    sessions: [
      { id: 'sl1', branchId: 'q1', pcId: 'VIP-03', memberId: 'm4', memberName: 'Tèo Gaming', startedAt: '18:02', endedAt: '20:10', durationSec: 2 * 3600 + 8 * 60, charged: 32_000, refunded: 0, reason: 'customer' },
      { id: 'sl2', branchId: 'q1', pcId: 'STD-14', memberId: 'm2', memberName: 'KuroNeko', startedAt: '19:30', endedAt: '20:55', durationSec: 85 * 60, charged: 14_166, refunded: 0, reason: 'out_of_balance' },
      { id: 'sl3', branchId: 'q1', pcId: 'STD-19', memberId: 'm7', memberName: 'LinhCute', startedAt: '17:45', endedAt: '19:12', durationSec: 87 * 60, charged: 14_500, refunded: 5_000, reason: 'stale' },
      { id: 'sl4', branchId: 'td', pcId: 'STD-02', memberId: 'm6', memberName: 'Zed99', startedAt: '16:20', endedAt: '18:00', durationSec: 100 * 60, charged: 16_666, refunded: 0, reason: 'staff' },
    ],
    walletTx: { [PLAYER.id]: WALLET_TX },
    devices,
    duty: {
      status: 'on',
      since: '14:05',
      shiftName: 'Ca chiều',
      positionName: 'Thu ngân',
      drawer: { open: true, opening: 500_000, cash: 920_000, transfer: 640_000, txCount: 86 },
    },
    closeouts: CLOSEOUTS,
    audit: AUDIT,
    player: { memberId: PLAYER.id, branchId: 'q1', pcId: PLAYER_PC, language: 'vi' },
    seq: 100,
  }
}

type Draft = CyberState

/** Cập nhật mọi bản sao hồ sơ khách (danh sách hội viên + phiên đang chơi). */
function patchMember(s: Draft, memberId: string, fn: (m: Member) => Member): Draft {
  const members = s.members.map((m) => (m.id === memberId ? ({ ...m, ...fn(m) } as MemberRow) : m))
  const floors: Record<string, Pc[]> = {}
  for (const [b, pcs] of Object.entries(s.floors)) {
    floors[b] = pcs.map((pc) => {
      if (pc.session?.member.id !== memberId) return pc
      const member = fn(pc.session.member)
      return { ...pc, session: { ...pc.session, member, remainingSec: playableSec(member.mainBalance, zonePrice(pc.zoneId)) } }
    })
  }
  return { ...s, members, floors }
}

function patchPc(s: Draft, branchId: string, pcId: string, fn: (pc: Pc) => Pc): Draft {
  return { ...s, floors: { ...s.floors, [branchId]: (s.floors[branchId] ?? []).map((pc) => (pc.id === pcId ? fn(pc) : pc)) } }
}

function log(s: Draft, e: Omit<AuditEntry, 'id' | 'at'>): Draft {
  return { ...s, seq: s.seq + 1, audit: [{ id: `au${s.seq}`, at: clock(), ...e }, ...s.audit] }
}

/** Hội viên trong danh sách, hoặc khách đang ngồi máy (vãng lai) nếu không có trong danh sách. */
export function memberOf(s: CyberState, id: string): MemberRow | undefined {
  const m = s.members.find((x) => x.id === id)
  if (m) return m
  for (const [b, pcs] of Object.entries(s.floors)) {
    const ses = pcs.find((p) => p.session?.member.id === id)?.session
    if (ses) return toMemberRow(ses.member, b)
  }
  return undefined
}

function addTx(s: Draft, memberId: string, label: string, amount: number, before: number): Draft {
  const d = new Date()
  const tx: WalletTx = { id: `tx${s.seq}`, label, at: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${clock(d)}`, amount, balanceBefore: before }
  return { ...s, seq: s.seq + 1, walletTx: { ...s.walletTx, [memberId]: [tx, ...(s.walletTx[memberId] ?? [])] } }
}

export type Actor = { name: string; role: AuditEntry['role'] }
export const STAFF_ACTOR: Actor = { name: STAFF_NAME, role: 'staff' }
export const MANAGER_ACTOR: Actor = { name: MANAGER_NAME, role: 'manager' }
export const OWNER_ACTOR: Actor = { name: 'Chủ agent', role: 'owner' }
/** Người thao tác: có chi nhánh cố định là Manager, không có là chủ agent. */
export const actorFor = (fixedBranch?: string): Actor => (fixedBranch ? MANAGER_ACTOR : OWNER_ACTOR)

function makeActions(set: (fn: (s: CyberState) => CyberState) => void, get: () => CyberState) {
  /** Đóng phiên của máy và ghi nhật ký. NetSessions.stop / stopByStaff / closeStale. */
  const close = (s: Draft, branchId: string, pcId: string, reason: CloseReason, by: Actor): Draft => {
    const pc = s.floors[branchId]?.find((p) => p.id === pcId)
    if (!pc?.session) return s
    const ses = pc.session
    const charged = Math.floor((Math.floor(ses.elapsedSec / 60) * zonePrice(pc.zoneId)) / 60)
    let next = patchPc(s, branchId, pcId, (p) => ({ id: p.id, zoneId: p.zoneId, status: 'idle' }))
    next = {
      ...next,
      seq: next.seq + 1,
      sessions: [
        { id: `sl${next.seq}`, branchId, pcId, memberId: ses.member.id, memberName: ses.member.name, startedAt: ses.startedAt, endedAt: clock(), durationSec: ses.elapsedSec, charged, refunded: 0, reason },
        ...next.sessions,
      ],
    }
    if (next.player.pcId === pcId && next.player.branchId === branchId && ses.member.id === next.player.memberId) {
      next = { ...next, player: { ...next.player, pcId: undefined } }
    }
    return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Đóng phiên', detail: `${pcId} · ${ses.member.name} · ${reason === 'customer' ? 'khách đăng xuất' : 'nhân viên tắt máy'}` })
  }

  const actions = {
    /** Ghi nhật ký cho thao tác cấu hình chưa có trạng thái riêng trong bản demo (vd. lưu bảng giá). */
    note(by: Actor, branch: string, kind: AuditEntry['kind'], action: string, detail: string) {
      set((s) => log(s, { actor: by.name, role: by.role, branch, kind, action, detail }))
    },
    /** NetSessions.startByStaff (quầy mở hộ) — khách tự mở dùng `startByCustomer` (playerLogin). */
    openPc(branchId: string, pcId: string, memberId: string, by: Actor) {
      set((s) => {
        const m = memberOf(s, memberId)
        const pc = s.floors[branchId]?.find((p) => p.id === pcId)
        if (!m || !pc || pc.status !== 'idle' || m.blocked) return s
        const busy = Object.values(s.floors).some((pcs) => pcs.some((p) => p.session?.member.id === memberId))
        if (busy) return s
        const next = patchPc(s, branchId, pcId, (p) => ({
          ...p,
          status: 'in_use',
          session: { member: m, startedAt: clock(), elapsedSec: 0, remainingSec: playableSec(m.mainBalance, zonePrice(p.zoneId)), game: 'Đang chọn game' },
        }))
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Mở máy', detail: `${pcId} cho ${m.name}` })
      })
    },
    stopPc(branchId: string, pcId: string, by: Actor, reason: CloseReason = 'staff') {
      set((s) => close(s, branchId, pcId, reason, by))
    },
    /** NetSessions.move: cùng chi nhánh, máy đích phải trống. */
    movePc(branchId: string, fromId: string, toId: string, by: Actor) {
      set((s) => {
        const pcs = s.floors[branchId] ?? []
        const from = pcs.find((p) => p.id === fromId)
        const to = pcs.find((p) => p.id === toId)
        if (!from?.session || to?.status !== 'idle') return s
        const ses = from.session
        let next = patchPc(s, branchId, fromId, (p) => ({ id: p.id, zoneId: p.zoneId, status: 'idle' }))
        next = patchPc(next, branchId, toId, (p) => ({ ...p, status: 'in_use', session: { ...ses, remainingSec: playableSec(ses.member.mainBalance, zonePrice(p.zoneId)) } }))
        if (next.player.pcId === fromId && ses.member.id === next.player.memberId) next = { ...next, player: { ...next.player, pcId: toId } }
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Chuyển máy', detail: `${ses.member.name}: ${fromId} → ${toId}` })
      })
    },
    /** NetCatalog.setStationState: Idle ⇄ Maintenance (quyền NET 4), Idle ⇄ Reserved (quyền NET 3). */
    setPcState(branchId: string, pcId: string, state: 'idle' | 'reserved' | 'maintenance', by: Actor) {
      set((s) => {
        const pc = s.floors[branchId]?.find((p) => p.id === pcId)
        if (!pc || pc.status === 'in_use') return s
        const next = patchPc(s, branchId, pcId, (p) => ({ id: p.id, zoneId: p.zoneId, status: state, reservedAt: state === 'reserved' ? clock() : undefined }))
        const label = state === 'maintenance' ? 'Đưa vào bảo trì' : state === 'reserved' ? 'Đặt máy' : 'Đưa về sẵn sàng'
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'config', action: label, detail: pcId })
      })
    },
    clearHelp(branchId: string, pcId: string) {
      set((s) => patchPc(s, branchId, pcId, (p) => ({ ...p, needsHelp: false })))
    },
    /** Ledger.topup qua thanh toán nền tảng (tiền mặt vào két ca / chuyển khoản đã xác nhận). */
    topup(memberId: string, amount: number, method: 'cash' | 'transfer', branchId: string, by: Actor) {
      set((s) => {
        const m = memberOf(s, memberId)
        if (!m || amount <= 0) return s
        let next = patchMember(s, memberId, (x) => ({ ...x, mainBalance: x.mainBalance + amount }))
        next = {
          ...next,
          members: next.members.map((x) => {
            if (x.id !== memberId) return x
            const has = x.buckets.some((b) => b.branchId === branchId)
            return { ...x, buckets: has ? x.buckets.map((b) => (b.branchId === branchId ? { ...b, amount: b.amount + amount } : b)) : [...x.buckets, { branchId, amount }] }
          }),
        }
        next = addTx(next, memberId, method === 'cash' ? 'Nạp tiền qua tiền mặt' : 'Nạp tiền qua ngân hàng', amount, m.mainBalance)
        if (by.role === 'staff' && branchId === STAFF_BRANCH) {
          const d = next.duty.drawer
          next = { ...next, duty: { ...next.duty, drawer: { ...d, cash: d.cash + (method === 'cash' ? amount : 0), transfer: d.transfer + (method === 'transfer' ? amount : 0), txCount: d.txCount + 1 } } }
        }
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'money', action: 'Nạp ví', detail: `${m.name} nạp ${amount.toLocaleString('vi-VN')}đ ${method === 'cash' ? 'tiền mặt' : 'chuyển khoản'}` })
      })
    },
    /** Yêu cầu từ khách: xác nhận / từ chối nạp, nhận đơn, tới máy, nhắc nạp. */
    resolveRequest(id: string, action: string, by: Actor) {
      const r = get().requests.find((x) => x.id === id)
      if (!r) return
      const branchId = r.branchId ?? STAFF_BRANCH
      if (r.kind === 'topup' && action === 'confirm') {
        const memberId = get().floors[branchId]?.find((p) => p.id === r.pcId)?.session?.member.id
        if (memberId) actions.topup(memberId, r.amount, r.method, branchId, by)
      }
      if (r.kind === 'order' && action === 'accept') {
        set((s) => {
          const ses = s.floors[branchId]?.find((p) => p.id === r.pcId)?.session
          const o: Order = { id: `o${s.seq}`, branchId, pcId: r.pcId, memberId: ses?.member.id ?? '', memberName: ses?.member.name ?? 'Khách', items: [{ foodId: '', name: r.items, qty: 1, price: r.total }], total: r.total, status: 'preparing', at: clock(), by: 'player' }
          return { ...s, seq: s.seq + 1, orders: [o, ...s.orders] }
        })
      }
      if (r.kind === 'help') set((s) => patchPc(s, branchId, r.pcId, (p) => ({ ...p, needsHelp: false })))
      set((s) => ({ ...s, requests: s.requests.filter((x) => x.id !== id) }))
    },
    /** Khách gọi hỗ trợ / yêu cầu nạp từ máy (bản thật: tin nhắn qua indexer, không lên chain). */
    playerRequest(req: { kind: 'help'; note: string } | { kind: 'topup'; amount: number; method: 'cash' | 'transfer' }) {
      set((s) => {
        const pcId = s.player.pcId
        if (!pcId) return s
        const id = `r${s.seq}`
        const r: CustomerRequest & { branchId: string } =
          req.kind === 'help'
            ? { id, branchId: s.player.branchId, kind: 'help', pcId, note: req.note, agoMin: 0 }
            : { id, branchId: s.player.branchId, kind: 'topup', pcId, amount: req.amount, method: req.method, ref: `NAP-${(s.seq * 7919).toString(36).toUpperCase().slice(-4)}` }
        let next: Draft = { ...s, seq: s.seq + 1, requests: [r, ...s.requests] }
        if (req.kind === 'help') next = patchPc(next, s.player.branchId, pcId, (p) => ({ ...p, needsHelp: true }))
        return next
      })
    },
    /** IQR: đặt món, trả bằng ví (Ledger.walletSpend module IQR). Thiếu số dư thì không đặt được. */
    placeOrder(branchId: string, pcId: string, memberId: string, items: Order['items'], by: Order['by']) {
      set((s) => {
        const m = memberOf(s, memberId)
        const total = items.reduce((a, it) => a + it.qty * it.price, 0)
        if (!m || total <= 0 || m.mainBalance < total) return s
        let next = patchMember(s, memberId, (x) => ({ ...x, mainBalance: x.mainBalance - total }))
        next = addTx(next, memberId, `Gọi món tại ${pcId}`, -total, m.mainBalance)
        const o: Order = { id: `o${next.seq}`, branchId, pcId, memberId, memberName: m.name, items, total, status: 'placed', at: clock(), by }
        return { ...next, seq: next.seq + 1, orders: [o, ...next.orders] }
      })
    },
    /** Bếp / phục vụ chuyển trạng thái đơn: placed → preparing → served. */
    advanceOrder(id: string) {
      const flow: Record<OrderStatus, OrderStatus> = { placed: 'preparing', preparing: 'served', served: 'served', cancelled: 'cancelled' }
      set((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...o, status: flow[o.status] } : o)) }))
    },
    /** Huỷ đơn chưa phục vụ → hoàn ví (Ledger.refundSale, số tiền do contract tự lấy từ bút toán gốc). */
    cancelOrder(id: string, by: Actor) {
      set((s) => {
        const o = s.orders.find((x) => x.id === id)
        if (!o || o.status === 'served' || o.status === 'cancelled') return s
        const m = memberOf(s, o.memberId)
        let next: Draft = { ...s, orders: s.orders.map((x) => (x.id === id ? { ...x, status: 'cancelled' } : x)) }
        if (m) {
          next = patchMember(next, o.memberId, (x) => ({ ...x, mainBalance: x.mainBalance + o.total }))
          next = addTx(next, o.memberId, `Hoàn đơn món ${o.pcId}`, o.total, m.mainBalance)
        }
        return log(next, { actor: by.name, role: by.role, branch: o.branchId, kind: 'money', action: 'Huỷ đơn món', detail: `${o.pcId} · hoàn ${o.total.toLocaleString('vi-VN')} xu` })
      })
    },
    /** CustomerDesk.registerCustomer: tài khoản khách của agent (SĐT chỉ lưu hash có salt). */
    registerMember(name: string, username: string, phone: string, branchId: string, by: Actor): string {
      const id = `m-new${get().seq}`
      set((s) => {
        const masked = phone.length >= 7 ? `${phone.slice(0, 4)} *** ${phone.slice(-3)}` : phone
        const m: MemberRow = toMemberRow({ id, name, phoneMasked: masked, rank: 'ĐỒNG', mainBalance: 0, bonusBalance: 0 }, branchId, { buckets: [] })
        return log({ ...s, seq: s.seq + 1, members: [m, ...s.members] }, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Đăng ký khách', detail: `${name} (@${username})` })
      })
      return id
    },
    /** DelegateRegistry.issueOtp (qua CustomerDesk): mã dùng một lần, hạn 10 phút. */
    issueOtp(memberId: string, branchId: string, by: Actor): string {
      const s = get()
      const code = String(100_000 + ((s.seq * 7919 + memberId.length * 104_729) % 900_000))
      const m = memberOf(s, memberId)
      set((x) => log({ ...x, seq: x.seq + 1 }, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Cấp OTP', detail: `Cấp OTP cho ${m?.name ?? memberId} · hạn 10 phút` }))
      return code
    },
    resetPassword(memberId: string, branchId: string, by: Actor) {
      const m = memberOf(get(), memberId)
      set((s) => log(s, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: 'Đặt lại mật khẩu', detail: m?.name ?? memberId }))
    },
    /** AgentUserRegistry.setBlockedFor (quyền nền tảng 9, chỉ Manager). Khách bị chặn không mở máy được. */
    setBlocked(memberId: string, blocked: boolean, branchId: string, by: Actor) {
      set((s) => {
        const m = memberOf(s, memberId)
        const next = { ...s, members: s.members.map((x) => (x.id === memberId ? { ...x, blocked } : x)) }
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'member', action: blocked ? 'Chặn khách' : 'Mở chặn khách', detail: m?.name ?? memberId })
      })
    },
    /** NetSessions.refund (quyền NET 7, chỉ Manager): trần = đã trừ − đã hoàn. */
    refundSession(sessionId: string, amount: number, reason: string, by: Actor) {
      set((s) => {
        const ses = s.sessions.find((x) => x.id === sessionId)
        if (!ses || amount <= 0 || amount > ses.charged - ses.refunded) return s
        let next: Draft = { ...s, sessions: s.sessions.map((x) => (x.id === sessionId ? { ...x, refunded: x.refunded + amount } : x)) }
        const m = memberOf(next, ses.memberId)
        if (m) {
          next = patchMember(next, ses.memberId, (x) => ({ ...x, mainBalance: x.mainBalance + amount }))
          next = addTx(next, ses.memberId, `Hoàn tiền phiên ${ses.pcId}`, amount, m.mainBalance)
        }
        return log(next, { actor: by.name, role: by.role, branch: ses.branchId, kind: 'money', action: 'Hoàn tiền', detail: `Hoàn ${amount.toLocaleString('vi-VN')} xu cho ${ses.memberName} · ${ses.pcId} · ${reason}` })
      })
    },
    // ─── Ca của nhân viên quầy (Duty + két) ──────────────────────────
    /** Duty.checkIn + mở két (PaymentAccounts). */
    checkIn(opening: number) {
      set((s) =>
        log(
          { ...s, duty: { ...s.duty, status: 'on', since: clock(), handoverTo: undefined, drawer: { open: true, opening, cash: 0, transfer: 0, txCount: 0 } } },
          { ...STAFF_ACTOR, actor: STAFF_NAME, branch: STAFF_BRANCH, kind: 'staff', action: 'Vào ca', detail: `${s.duty.shiftName} · ${s.duty.positionName} · két đầu ca ${opening.toLocaleString('vi-VN')}đ` },
        ),
      )
    },
    /** Duty.handover (bước 1): đếm két, đề nghị người nhận. Người nhận xác nhận ở máy của họ. */
    startHandover(to: string, counted: number) {
      set((s) => {
        const d = s.duty.drawer
        const expected = d.opening + d.cash
        const c: CashCloseout = { id: `c${s.seq}`, branchId: STAFF_BRANCH, staff: STAFF_NAME, shift: s.duty.shiftName, date: 'Hôm nay', expected, counted, receivedBy: to, status: 'pending' }
        const next = { ...s, seq: s.seq + 1, closeouts: [c, ...s.closeouts], duty: { ...s.duty, status: 'handover' as const, handoverTo: to } }
        return log(next, { actor: STAFF_NAME, role: 'staff', branch: STAFF_BRANCH, kind: 'staff', action: 'Giao ca', detail: `Giao cho ${to} · két đếm ${counted.toLocaleString('vi-VN')}đ / dự kiến ${expected.toLocaleString('vi-VN')}đ` })
      })
    },
    /** Duty.checkOut: rời ca (sau khi người nhận xác nhận, hoặc ca không cần giao). */
    checkOut() {
      set((s) =>
        log(
          { ...s, duty: { ...s.duty, status: 'off', since: undefined, handoverTo: undefined, drawer: { ...s.duty.drawer, open: false } } },
          { actor: STAFF_NAME, role: 'staff', branch: STAFF_BRANCH, kind: 'staff', action: 'Ra ca', detail: s.duty.shiftName },
        ),
      )
    },
    approveCloseout(id: string, by: Actor) {
      set((s) => {
        const c = s.closeouts.find((x) => x.id === id)
        const next = { ...s, closeouts: s.closeouts.map((x) => (x.id === id ? { ...x, status: 'approved' as const } : x)) }
        return c ? log(next, { actor: by.name, role: by.role, branch: c.branchId, kind: 'money', action: 'Duyệt két', detail: `${c.staff} · ${c.shift} · chênh ${(c.counted - c.expected).toLocaleString('vi-VN')}đ` }) : next
      })
    },
    // ─── Thiết bị (Resource) ────────────────────────────────────────
    /** Resource.registerDevice + NetCatalog.addStation: máy mới vào khu, trạng thái Idle. */
    registerDevice(branchId: string, zoneId: string, label: string, by: Actor) {
      set((s) => {
        if (!label || (s.floors[branchId] ?? []).some((p) => p.id === label)) return s
        const d: Device = { id: `d-${branchId}-${label}`, branchId, label, zoneId, signer: fakeSigner(s.seq), status: 'active' }
        const next = { ...s, seq: s.seq + 1, devices: [...s.devices, d], floors: { ...s.floors, [branchId]: [...(s.floors[branchId] ?? []), { id: label, zoneId, status: 'idle' as const }] } }
        return log(next, { actor: by.name, role: by.role, branch: branchId, kind: 'config', action: 'Thêm máy trạm', detail: `${label} · khu ${zoneId}` })
      })
    },
    /** Resource.setSigner: thay máy / lộ khoá. */
    rotateSigner(deviceId: string, by: Actor) {
      set((s) => {
        const d = s.devices.find((x) => x.id === deviceId)
        const next = { ...s, seq: s.seq + 1, devices: s.devices.map((x) => (x.id === deviceId ? { ...x, signer: fakeSigner(s.seq + 500) } : x)) }
        return d ? log(next, { actor: by.name, role: by.role, branch: d.branchId, kind: 'config', action: 'Đổi khoá máy', detail: d.label }) : next
      })
    },
    /** Resource.setDeviceStatus: vô hiệu máy (máy đang có phiên phải đóng trước). */
    setDeviceStatus(deviceId: string, status: Device['status'], by: Actor) {
      set((s) => {
        const d = s.devices.find((x) => x.id === deviceId)
        if (!d) return s
        const pc = s.floors[d.branchId]?.find((p) => p.id === d.label)
        if (status === 'disabled' && pc?.status === 'in_use') return s
        let next: Draft = { ...s, devices: s.devices.map((x) => (x.id === deviceId ? { ...x, status } : x)) }
        next = patchPc(next, d.branchId, d.label, (p) => ({ id: p.id, zoneId: p.zoneId, status: status === 'disabled' ? 'maintenance' : 'idle' }))
        return log(next, { actor: by.name, role: by.role, branch: d.branchId, kind: 'config', action: status === 'disabled' ? 'Vô hiệu máy' : 'Kích hoạt máy', detail: d.label })
      })
    },
    // ─── Khách trên máy trạm ────────────────────────────────────────
    /**
     * Khách đăng nhập máy trạm: máy giữ ví phiên của khách (DelegateRegistry.openSessionBySig / OTP / QR), ví phiên
     * ký PlayOn, khoá máy gửi NetSessions.startByCustomer. Trả lỗi hiển thị nếu không mở được.
     */
    playerLogin(pcId: string): string | null {
      const s = get()
      const m = memberOf(s, s.player.memberId)
      const pc = s.floors[s.player.branchId]?.find((p) => p.id === pcId)
      if (!m) return 'Không tìm thấy tài khoản.'
      if (m.blocked) return 'Tài khoản đang bị chặn. Liên hệ quầy.'
      if (!pc || pc.status !== 'idle') return `Máy ${pcId} không sẵn sàng.`
      const price = zonePrice(pc.zoneId)
      if (m.mainBalance < price / 60) return 'Số dư không đủ 1 phút chơi. Nạp thêm tại quầy.'
      set((x) => {
        const next = patchPc(x, x.player.branchId, pcId, (p) => ({
          ...p,
          status: 'in_use',
          session: { member: m, startedAt: clock(), elapsedSec: 0, remainingSec: playableSec(m.mainBalance, price), game: 'Đang chọn game' },
        }))
        return log({ ...next, player: { ...next.player, pcId } }, { actor: m.name, role: 'system', branch: x.player.branchId, kind: 'member', action: 'Khách mở máy', detail: `${pcId} · ký PlayOn bằng ví phiên` })
      })
      return null
    },
    playerLogout() {
      const s = get()
      if (s.player.pcId) set((x) => close(x, x.player.branchId, x.player.pcId!, 'customer', { name: memberOf(x, x.player.memberId)?.name ?? 'Khách', role: 'system' }))
    },
    setLanguage(language: Language) {
      set((s) => ({ ...s, player: { ...s.player, language } }))
    },
    changePassword() {
      set((s) => ({ ...s, player: { ...s.player, passwordChangedAt: clock() } }))
    },
    /** Đổi xu thưởng lấy voucher (Loyalty). */
    redeemVoucher(cost: number): boolean {
      const s = get()
      const m = memberOf(s, s.player.memberId)
      if (!m || m.bonusBalance < cost) return false
      set((x) => patchMember(x, x.player.memberId, (y) => ({ ...y, bonusBalance: y.bonusBalance - cost })))
      return true
    },
  }
  return actions
}

export type CyberActions = ReturnType<typeof makeActions>

const Ctx = createContext<{ state: CyberState; actions: CyberActions } | null>(null)

export function CyberStoreProvider({ children, initial }: { children: ReactNode; initial?: CyberState }) {
  const [state, setState] = useState<CyberState>(() => initial ?? initialState())
  // Một hộp cố định cho cả vòng đời provider: `get` đọc trạng thái mới nhất, không phụ thuộc closure của lần render.
  const [box] = useState(() => {
    const ref = { current: undefined as unknown as CyberState }
    const set = (fn: (s: CyberState) => CyberState) =>
      setState((prev) => {
        const next = fn(prev)
        ref.current = next
        return next
      })
    return { ref, actions: makeActions(set, () => ref.current) }
  })
  box.ref.current = state
  const actions = box.actions
  const ctx = useMemo(() => ({ state, actions }), [state, actions])
  return <Ctx value={ctx}>{children}</Ctx>
}

export function useCyber() {
  const v = use(Ctx)
  if (!v) throw new Error('useCyber phải nằm trong CyberStoreProvider')
  return v
}

/** Danh sách món (thực đơn IQR) — tĩnh trong bản demo. */
export const MENU = FOODS
