import { ChefHat, Minus, Plus, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatNumber, formatVnd, formatXu } from '../../data/format'
import { ZONES } from '../../data/mock'
import { memberOf, MENU, playableSec, useCyber, zonePrice, type Actor } from '../../data/store'
import type { MemberRow, Order, OrderStatus, Pc, SessionLog } from '../../data/types'
import { StatePill } from '../../domain'
import { Avatar, Button, Card, CardBody, CardHeader, CountBadge, Dialog, Field, ListRow, Notice, Select, Tabs, TextInput, cn } from '../../ui'

/*
 * Hộp thoại và khối nghiệp vụ dùng chung cho Staff / Manager / Owner. Mỗi khối gọi một action của kho
 * (tên hàm contract ghi ở `data/store.tsx`), nên thao tác ở vai trò nào cũng hiện ngay ở vai trò khác.
 */

// ─── Tìm hội viên ─────────────────────────────────────────────────────

/** Tìm hội viên theo tên / SĐT / máy đang ngồi. Khách vãng lai đang ngồi máy cũng tìm được theo số máy. */
export function MemberSearch({ branchId, value, onChange }: { branchId: string; value?: string; onChange: (id: string) => void }) {
  const { state } = useCyber()
  const [q, setQ] = useState('')
  const seated = useMemo(() => {
    const m = new Map<string, string>()
    for (const pc of state.floors[branchId] ?? []) if (pc.session) m.set(pc.session.member.id, pc.id)
    return m
  }, [state.floors, branchId])
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return []
    const list: (MemberRow & { pcId?: string })[] = []
    for (const m of state.members) {
      if (m.name.toLowerCase().includes(needle) || m.phoneMasked.replace(/\s/g, '').includes(needle.replace(/\s/g, ''))) list.push({ ...m, pcId: seated.get(m.id) })
    }
    for (const pc of state.floors[branchId] ?? []) {
      const sm = pc.session?.member
      if (sm && pc.id.toLowerCase().includes(needle) && !list.some((x) => x.id === sm.id)) {
        const row = memberOf(state, sm.id)
        if (row) list.push({ ...row, pcId: pc.id })
      }
    }
    return list.slice(0, 6)
  }, [q, state, branchId, seated])
  const selected = value ? memberOf(state, value) : undefined

  if (selected) {
    return (
      <div className="mb-3 flex items-center gap-3 rounded-xl border border-edge-soft bg-black/20 px-3 py-2">
        <Avatar name={selected.name} size={34} />
        <div className="min-w-0 flex-1">
          <div className={cn('font-extrabold', selected.blocked && 'text-danger')}>
            {selected.name} {selected.blocked ? '· đang chặn' : ''}
          </div>
          <div className="text-[11.5px] text-ink-dim">
            {selected.phoneMasked} · ví {formatXu(selected.mainBalance)}
            {seated.get(selected.id) ? ` · đang ngồi ${seated.get(selected.id)}` : ''}
          </div>
        </div>
        <Button size="sm" onClick={() => onChange('')}>
          Đổi
        </Button>
      </div>
    )
  }
  return (
    <Field label="Hội viên">
      <TextInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên, SĐT hoặc số máy…" aria-label="Tìm hội viên" />
      {results.length ? (
        <div className="mt-1.5 overflow-hidden rounded-xl border border-edge-soft">
          {results.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id)}
              className="flex w-full items-center gap-2.5 border-b border-edge-soft px-3 py-2 text-left last:border-b-0 hover:bg-white/5"
            >
              <Avatar name={m.name} size={26} />
              <span className="flex-1 font-bold">{m.name}</span>
              <span className="text-[11.5px] text-ink-dim">
                {m.pcId ? `${m.pcId} · ` : ''}
                {formatXu(m.mainBalance)}
              </span>
            </button>
          ))}
        </div>
      ) : q.trim() ? (
        <p className="mt-1.5 text-[12px] text-ink-dim">Không tìm thấy. Đăng ký hội viên mới ở mục Hội viên.</p>
      ) : null}
    </Field>
  )
}

// ─── Mở máy ──────────────────────────────────────────────────────────

/** Lý do không mở được (giống kiểm tra của NetSessions.startByStaff), hoặc null. */
function openError(member: MemberRow | undefined, pc: Pc | undefined, floors: Record<string, Pc[]>): string | null {
  if (!member) return 'Chọn hội viên.'
  if (member.blocked) return 'Khách đang bị chặn.'
  if (!pc) return 'Chọn máy.'
  if (pc.status !== 'idle') return `Máy ${pc.id} không trống.`
  if (Object.values(floors).some((pcs) => pcs.some((p) => p.session?.member.id === member.id))) return 'Khách đang có phiên ở máy khác.'
  if (playableSec(member.mainBalance, zonePrice(pc.zoneId)) < 60) return 'Số dư không đủ 1 phút chơi. Nạp tiền trước.'
  return null
}

export function OpenPcDialog({ branchId, pcId, actor, onClose }: { branchId: string; pcId?: string; actor: Actor; onClose: () => void }) {
  const { state, actions } = useCyber()
  const idle = (state.floors[branchId] ?? []).filter((p) => p.status === 'idle')
  const [target, setTarget] = useState(pcId ?? idle[0]?.id ?? '')
  const [memberId, setMemberId] = useState('')
  const member = memberId ? memberOf(state, memberId) : undefined
  const pc = (state.floors[branchId] ?? []).find((p) => p.id === target)
  const err = openError(member, pc, state.floors)
  return (
    <Dialog
      open
      title="Mở máy"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="play"
            disabled={Boolean(err)}
            onClick={() => {
              actions.openPc(branchId, target, memberId, actor)
              onClose()
            }}
          >
            Mở {target}
          </Button>
        </>
      }
    >
      <Field label="Máy trống">
        <Select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Máy">
          {idle.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id} · {ZONES.find((z) => z.id === p.zoneId)?.name} · {formatNumber(zonePrice(p.zoneId))} xu/giờ
            </option>
          ))}
        </Select>
      </Field>
      <MemberSearch branchId={branchId} value={memberId} onChange={setMemberId} />
      {member && pc && !err ? (
        <p className="text-[12.5px] text-ink-muted">
          Chơi được khoảng <b className="text-ink">{Math.floor(playableSec(member.mainBalance, zonePrice(pc.zoneId)) / 60)} phút</b>. Trừ ví theo phút, hết tiền máy tự
          đóng.
        </p>
      ) : member && err ? (
        <Notice tone="danger">{err}</Notice>
      ) : null}
    </Dialog>
  )
}

// ─── Chuyển máy ───────────────────────────────────────────────────────

export function MovePcDialog({ branchId, fromId, actor, onClose }: { branchId: string; fromId: string; actor: Actor; onClose: () => void }) {
  const { state, actions } = useCyber()
  const pcs = state.floors[branchId] ?? []
  const from = pcs.find((p) => p.id === fromId)
  const idle = pcs.filter((p) => p.status === 'idle')
  const [to, setTo] = useState(idle[0]?.id ?? '')
  return (
    <Dialog
      open
      title={`Chuyển máy ${fromId}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="play"
            disabled={!to || !from?.session}
            onClick={() => {
              actions.movePc(branchId, fromId, to, actor)
              onClose()
            }}
          >
            Chuyển sang {to}
          </Button>
        </>
      }
    >
      <p className="mb-3 text-[13px] text-ink-muted">
        Phiên của <b className="text-ink">{from?.session?.member.name}</b> giữ nguyên thời gian đã chơi; giá tính theo khu của máy mới từ lúc chuyển.
      </p>
      <Field label="Máy đích (đang trống)">
        <Select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Máy đích">
          {idle.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id} · {formatNumber(zonePrice(p.zoneId))} xu/giờ
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  )
}

// ─── Nạp tiền ─────────────────────────────────────────────────────────

const PRESETS = [20_000, 50_000, 100_000, 200_000]

/** Form nạp ví tại quầy: chọn hội viên, số tiền, tiền mặt / chuyển khoản. */
export function TopupForm({ branchId, actor, memberId: preset, onDone, disabled }: { branchId: string; actor: Actor; memberId?: string; onDone?: (msg: string) => void; disabled?: boolean }) {
  const { state, actions } = useCyber()
  const [memberId, setMemberId] = useState(preset ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash')
  const [msg, setMsg] = useState('')
  const n = Number(amount || 0)
  const member = memberId ? memberOf(state, memberId) : undefined
  return (
    <div>
      <MemberSearch branchId={branchId} value={memberId} onChange={setMemberId} />
      <Field label="Số tiền (VND → xu 1:1)">
        <TextInput inputMode="numeric" aria-label="Số tiền" value={amount ? formatNumber(n) : ''} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="0" />
      </Field>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <Button key={p} size="sm" onClick={() => setAmount(String(p))}>
            {formatNumber(p / 1000)}K
          </Button>
        ))}
      </div>
      <Tabs
        className="mb-3"
        items={[
          { value: 'cash', label: 'Tiền mặt' },
          { value: 'transfer', label: 'Chuyển khoản' },
        ]}
        value={method}
        onChange={setMethod}
      />
      <Button
        block
        variant="topup"
        disabled={disabled || !member || n <= 0}
        onClick={() => {
          actions.topup(memberId, n, method, branchId, actor)
          const text = `Đã nạp ${formatVnd(n)} cho ${member!.name}`
          setMsg(text)
          setAmount('')
          if (!preset) setMemberId('')
          onDone?.(text)
        }}
      >
        Nạp {n > 0 ? formatVnd(n) : ''}
      </Button>
      {msg ? (
        <div className="mt-3">
          <Notice>{msg}</Notice>
        </div>
      ) : null}
    </div>
  )
}

export function TopupDialog({ branchId, actor, memberId, onClose }: { branchId: string; actor: Actor; memberId?: string; onClose: () => void }) {
  return (
    <Dialog open title="Nạp tiền" onClose={onClose}>
      <TopupForm branchId={branchId} actor={actor} memberId={memberId} />
    </Dialog>
  )
}

// ─── Gọi món ──────────────────────────────────────────────────────────

/** Chọn món (dùng ở quầy và ở máy khách). */
export function MenuPicker({ cart, onChange }: { cart: Record<string, number>; onChange: (c: Record<string, number>) => void }) {
  const set = (id: string, d: number) => onChange({ ...cart, [id]: Math.max(0, (cart[id] ?? 0) + d) })
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {MENU.map((f) => (
        <div key={f.id} className={cn('flex items-center gap-2 rounded-xl border border-edge-soft px-2.5 py-1.5', f.soldOut && 'opacity-40')}>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-bold">{f.name}</div>
            <div className="text-[11px] text-ink-dim">{formatXu(f.price)}</div>
          </div>
          <button type="button" aria-label={`Bớt ${f.name}`} disabled={!cart[f.id]} onClick={() => set(f.id, -1)} className="rounded-md p-1 hover:bg-white/10 disabled:opacity-30">
            <Minus className="size-3.5" />
          </button>
          <span className="w-4 text-center text-[13px] font-extrabold">{cart[f.id] ?? 0}</span>
          <button type="button" aria-label={`Thêm ${f.name}`} disabled={f.soldOut} onClick={() => set(f.id, 1)} className="rounded-md p-1 hover:bg-white/10 disabled:opacity-30">
            <Plus className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}

export function cartItems(cart: Record<string, number>): Order['items'] {
  return MENU.filter((f) => (cart[f.id] ?? 0) > 0).map((f) => ({ foodId: f.id, name: f.name, qty: cart[f.id]!, price: f.price }))
}

/** Quầy gọi món hộ khách đang ngồi máy; trừ ví khách. */
export function OrderDialog({ branchId, pcId, onClose }: { branchId: string; pcId?: string; onClose: () => void }) {
  const { state, actions } = useCyber()
  const busy = (state.floors[branchId] ?? []).filter((p) => p.session)
  const [target, setTarget] = useState(pcId ?? busy[0]?.id ?? '')
  const [cart, setCart] = useState<Record<string, number>>({})
  const pc = busy.find((p) => p.id === target)
  const items = cartItems(cart)
  const total = items.reduce((a, it) => a + it.qty * it.price, 0)
  const short = pc?.session && pc.session.member.mainBalance < total
  return (
    <Dialog
      open
      width={560}
      title="Gọi món tới máy"
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-[13px] font-bold">
            {items.reduce((a, it) => a + it.qty, 0)} món · {formatXu(total)}
          </span>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="play"
            disabled={!pc?.session || total <= 0 || Boolean(short)}
            onClick={() => {
              actions.placeOrder(branchId, target, pc!.session!.member.id, items, 'staff')
              onClose()
            }}
          >
            Đặt món
          </Button>
        </>
      }
    >
      <Field label="Máy">
        <Select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Máy gọi món">
          {busy.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id} · {p.session!.member.name} · ví {formatXu(p.session!.member.mainBalance)}
            </option>
          ))}
        </Select>
      </Field>
      <MenuPicker cart={cart} onChange={setCart} />
      {short ? (
        <div className="mt-3">
          <Notice tone="danger">Ví khách không đủ. Nạp thêm trước khi gọi món.</Notice>
        </div>
      ) : null}
    </Dialog>
  )
}

const ORDER_LABEL: Record<OrderStatus, { label: string; tone: 'topup' | 'reserve' | 'play' | 'danger' }> = {
  placed: { label: 'Mới', tone: 'topup' },
  preparing: { label: 'Đang làm', tone: 'reserve' },
  served: { label: 'Đã mang ra', tone: 'play' },
  cancelled: { label: 'Đã huỷ', tone: 'danger' },
}

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  return <StatePill tone={ORDER_LABEL[status].tone}>{ORDER_LABEL[status].label}</StatePill>
}

/** Bảng đơn món theo trạng thái: Mới → Đang làm → Đã mang ra; huỷ đơn chưa mang ra thì hoàn ví. */
export function OrdersBoard({ branchId, actor, canCancel = true }: { branchId: string; actor: Actor; canCancel?: boolean }) {
  const { state, actions } = useCyber()
  const orders = state.orders.filter((o) => o.branchId === branchId)
  const cols: { status: OrderStatus; title: string }[] = [
    { status: 'placed', title: 'Mới' },
    { status: 'preparing', title: 'Đang làm' },
    { status: 'served', title: 'Đã mang ra' },
  ]
  return (
    <div className="grid grid-cols-3 gap-3.5">
      {cols.map((c) => {
        const list = orders.filter((o) => o.status === c.status)
        return (
          <Card key={c.status} className="min-w-0">
            <CardHeader title={<>{c.title} <CountBadge count={list.length} /></>} />
            <CardBody className="flex flex-col gap-2 pt-0">
              {list.length === 0 ? <p className="py-4 text-center text-[12.5px] text-ink-dim">Không có đơn</p> : null}
              {list.map((o) => (
                <div key={o.id} className="rounded-xl border border-edge-soft bg-black/20 p-3">
                  <div className="flex items-center justify-between">
                    <b>{o.pcId}</b>
                    <span className="text-[11.5px] text-ink-dim">
                      {o.at} · {o.by === 'player' ? 'khách đặt' : 'quầy đặt'}
                    </span>
                  </div>
                  <div className="text-[12px] text-ink-muted">{o.memberName}</div>
                  <ul className="mt-1.5 text-[12.5px]">
                    {o.items.map((it, i) => (
                      <li key={i}>
                        {it.name} ×{it.qty}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-1.5 font-extrabold">{formatXu(o.total)}</div>
                  {o.status !== 'served' ? (
                    <div className="mt-2 flex gap-1.5">
                      <Button size="sm" variant="play" icon={<ChefHat className="size-3.5" />} onClick={() => actions.advanceOrder(o.id)}>
                        {o.status === 'placed' ? 'Nhận làm' : 'Đã mang ra'}
                      </Button>
                      {canCancel ? (
                        <Button size="sm" variant="danger" icon={<Undo2 className="size-3.5" />} onClick={() => actions.cancelOrder(o.id, actor)}>
                          Huỷ & hoàn
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </CardBody>
          </Card>
        )
      })}
    </div>
  )
}

// ─── Hoàn tiền phiên ──────────────────────────────────────────────────

/** NetSessions.refund: trần = đã trừ − đã hoàn; chỉ Manager (quyền NET 7). */
export function RefundDialog({ session, actor, onClose }: { session: SessionLog; actor: Actor; onClose: () => void }) {
  const { actions } = useCyber()
  const cap = session.charged - session.refunded
  const [amount, setAmount] = useState(String(cap))
  const [reason, setReason] = useState('')
  const n = Number(amount || 0)
  return (
    <Dialog
      open
      title={`Hoàn tiền phiên ${session.pcId}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Huỷ</Button>
          <Button
            variant="danger"
            disabled={n <= 0 || n > cap || reason.trim().length < 3}
            onClick={() => {
              actions.refundSession(session.id, n, reason.trim(), actor)
              onClose()
            }}
          >
            Hoàn {formatXu(n)}
          </Button>
        </>
      }
    >
      <ListRow title={session.memberName} subtitle={`${session.startedAt}–${session.endedAt} · đã trừ ${formatXu(session.charged)} · đã hoàn ${formatXu(session.refunded)}`} />
      <Field label={`Số xu hoàn (tối đa ${formatNumber(cap)})`}>
        <TextInput inputMode="numeric" aria-label="Số xu hoàn" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
      </Field>
      <Field label="Lý do (ghi nhật ký)">
        <TextInput aria-label="Lý do hoàn" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Máy lỗi, mất mạng…" />
      </Field>
      {n > cap ? <Notice tone="danger">Vượt trần hoàn của phiên.</Notice> : null}
    </Dialog>
  )
}
