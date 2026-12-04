import { validateNewPassword, type Member } from '@meta-platform/chain'
import { Clock, Coins, Gauge, KeyRound, LogOut, Minus, Plus, ShoppingBag, Timer, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { formatClock, formatXu, minuteCost, remainingSeconds } from '../sim/session'
import { currentAccount, currentPrice, type Action, type OrderLine, type StationState, type TopupMethod } from '../sim/store'
import { Backdrop, Button, Glass, Input, Notice, Stat, cn } from '../ui'

const SPEEDS = [1, 10, 60]
const WARN_SECONDS = 5 * 60

type Tab = 'topup' | 'food' | 'password'

/** Màn trong phiên: giờ còn lại, số dư, giá hiện tại; nạp tiền, gọi món, đổi mật khẩu, đăng xuất. Hết tiền thì tự về màn chờ. */
export function SessionScreen({
  state,
  error,
  dispatch,
  member,
  onChangePassword,
}: {
  state: StationState
  error: string | null
  dispatch: (a: Action) => void
  /** Khách đang được ví ẩn uỷ quyền (có khi đăng nhập qua `StationAuth`). */
  member?: { member: Member; mustChangePassword: boolean } | null
  onChangePassword?: (oldPassword: string, newPassword: string) => Promise<void>
}) {
  const session = state.session!
  const account = currentAccount(state)!
  const price = currentPrice(state)
  const left = remainingSeconds(session, account.balance, state.now, price)
  const low = left < WARN_SECONDS
  const [tab, setTab] = useState<Tab>(member?.mustChangePassword && onChangePassword ? 'password' : 'topup')

  return (
    <div className="relative flex min-h-dvh flex-col gap-4 p-6">
      <Backdrop />
      <Glass className="flex items-center gap-4 px-5 py-3">
        <div className="text-lg font-extrabold">{state.config.label}</div>
        <div className="text-ink-muted">Khu {state.config.zone}</div>
        <div className="flex-1" />
        <div className="flex items-center gap-1.5 text-xs text-ink-dim" title="Tua thời gian để thử hết tiền">
          <Gauge className="size-4" /> Tua
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={state.speed === s}
              onClick={() => dispatch({ type: 'speed', speed: s })}
              className={cn('rounded-lg px-2 py-1 font-bold', state.speed === s ? 'bg-white/20 text-ink' : 'hover:bg-white/10')}
            >
              x{s}
            </button>
          ))}
        </div>
        <div className="font-bold">{account.name}</div>
        <Button variant="danger" onClick={() => dispatch({ type: 'logout', reason: 'logout' })}>
          <LogOut className="size-4" /> Đăng xuất
        </Button>
      </Glass>

      <div className="flex min-h-0 flex-1 gap-4 max-lg:flex-col">
        <Glass className="flex w-full max-w-[440px] flex-col gap-4 p-6">
          <div className="caption flex items-center gap-1.5">
            <Timer className="size-3.5" /> Thời gian còn lại
          </div>
          <div aria-label="Thời gian còn lại" className={cn('text-[64px] leading-none font-extrabold tabular-nums', low ? 'text-warn' : 'text-play')}>
            {formatClock(left)}
          </div>
          {low ? <Notice tone="warn">Sắp hết giờ: nạp thêm để không bị đăng xuất.</Notice> : null}
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Số dư" value={formatXu(account.balance)} />
            <Stat label="Giá lúc này" value={`${formatXu(price)} / giờ`} />
            <Stat label="Đã chơi" value={formatClock(state.now - session.startedAt)} />
            <Stat label="Đã trừ" value={`${formatXu(session.charged)} · ${session.minutes} phút`} />
          </div>
          <p className="text-[12px] text-ink-dim">
            Trừ trước từng phút ({formatXu(minuteCost(price))} / phút ở giá hiện tại). Không đủ tiền phút kế tiếp thì phiên tự đóng.
          </p>
        </Glass>

        <Glass className="flex min-w-0 flex-1 flex-col gap-4 p-6">
          <div className="flex gap-2">
            <Button variant={tab === 'topup' ? 'topup' : 'glass'} onClick={() => setTab('topup')}>
              <Wallet className="size-4" /> Nạp tiền
            </Button>
            <Button variant={tab === 'food' ? 'play' : 'glass'} onClick={() => setTab('food')}>
              <ShoppingBag className="size-4" /> Gọi món
            </Button>
            {onChangePassword && member ? (
              <Button variant={tab === 'password' ? 'play' : 'glass'} onClick={() => setTab('password')}>
                <KeyRound className="size-4" /> Đổi mật khẩu
              </Button>
            ) : null}
          </div>
          {member?.mustChangePassword ? <Notice tone="warn">Bạn đang dùng mật khẩu mặc định (số điện thoại). Hãy đổi mật khẩu mới.</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {tab === 'topup' ? (
            <TopupPanel state={state} dispatch={dispatch} />
          ) : tab === 'food' ? (
            <FoodPanel state={state} dispatch={dispatch} />
          ) : member && onChangePassword ? (
            <PasswordPanel member={member.member} onSubmit={onChangePassword} onDone={() => setTab('topup')} />
          ) : null}
        </Glass>
      </div>
    </div>
  )
}

const AMOUNTS = [10_000, 20_000, 50_000, 100_000]

function TopupPanel({ state, dispatch }: { state: StationState; dispatch: (a: Action) => void }) {
  const [amount, setAmount] = useState(20_000)
  const [method, setMethod] = useState<TopupMethod>('transfer')
  const mine = state.topups.filter((t) => t.username === state.session!.username)
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-4 gap-2">
        {AMOUNTS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={amount === a}
            onClick={() => setAmount(a)}
            className={cn('rounded-xl border px-3 py-3 font-extrabold', amount === a ? 'border-topup bg-topup/15' : 'border-edge-soft bg-surface hover:bg-surface-hover')}
          >
            {formatXu(a)}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {(['transfer', 'cash'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={method === m}
            onClick={() => setMethod(m)}
            className={cn('flex-1 rounded-xl border px-3 py-2.5 text-left', method === m ? 'border-edge-strong bg-white/10' : 'border-edge-soft bg-surface')}
          >
            <div className="font-bold">{m === 'transfer' ? 'Chuyển khoản QR' : 'Tiền mặt tại quầy'}</div>
            <div className="text-xs text-ink-dim">{m === 'transfer' ? 'Tự cộng khi ngân hàng báo (giả lập 30 giây)' : 'Nhân viên xác nhận khi nhận tiền'}</div>
          </button>
        ))}
      </div>
      <Button variant="topup" className="h-12" onClick={() => dispatch({ type: 'topup', amount, method })}>
        <Coins className="size-4" /> Yêu cầu nạp {formatXu(amount)}
      </Button>
      {mine.length ? (
        <div className="grid gap-1.5">
          <div className="caption">Yêu cầu nạp</div>
          {mine.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-xl border border-edge-soft bg-surface px-3 py-2">
              <span className="font-bold">{formatXu(t.amount)}</span>
              <span className="text-ink-dim">{t.method === 'transfer' ? 'QR' : 'Tiền mặt'}</span>
              <span className="flex-1" />
              {t.status === 'done' ? (
                <span className="font-bold text-play">Đã cộng</span>
              ) : (
                <>
                  <span className="text-warn">Chờ xác nhận</span>
                  {t.method === 'cash' ? (
                    <Button className="h-8 px-3 text-xs" onClick={() => dispatch({ type: 'confirmTopup', id: t.id })}>
                      Quầy xác nhận (giả lập)
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

const ORDER_STATUS = { placed: 'Đã gửi quầy', preparing: 'Đang làm', delivered: 'Đã mang tới' } as const

function FoodPanel({ state, dispatch }: { state: StationState; dispatch: (a: Action) => void }) {
  const [cart, setCart] = useState<Record<string, number>>({})
  const [pay, setPay] = useState<'balance' | 'counter'>('balance')
  const lines: OrderLine[] = Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty }))
  const total = lines.reduce((s, l) => s + (state.menu.find((m) => m.id === l.itemId)?.price ?? 0) * l.qty, 0)
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }))
  const mine = state.orders.filter((o) => o.username === state.session!.username)
  const name = (id: string) => state.menu.find((m) => m.id === id)?.name ?? id

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        {state.menu.map((m) => (
          <div key={m.id} className="flex items-center gap-2 rounded-xl border border-edge-soft bg-surface px-3 py-2.5">
            <div className="flex-1">
              <div className="font-bold">{m.name}</div>
              <div className="text-xs text-ink-dim">
                {m.group} · {formatXu(m.price)}
              </div>
            </div>
            <button type="button" aria-label={`Bớt ${m.name}`} onClick={() => add(m.id, -1)} className="rounded-lg p-1 hover:bg-white/10">
              <Minus className="size-4" />
            </button>
            <span className="w-5 text-center font-bold tabular-nums">{cart[m.id] ?? 0}</span>
            <button type="button" aria-label={`Thêm ${m.name}`} onClick={() => add(m.id, 1)} className="rounded-lg p-1 hover:bg-white/10">
              <Plus className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5">
          <input type="radio" checked={pay === 'balance'} onChange={() => setPay('balance')} /> Trừ số dư
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" checked={pay === 'counter'} onChange={() => setPay('counter')} /> Trả tại quầy
        </label>
        <span className="flex-1" />
        <span className="font-extrabold">Tổng {formatXu(total)}</span>
        <Button
          variant="play"
          disabled={total === 0}
          onClick={() => {
            dispatch({ type: 'order', lines, pay })
            // giữ giỏ khi thiếu số dư để khách đổi sang trả tại quầy
            if (pay === 'counter' || currentAccount(state)!.balance >= total) setCart({})
          }}
        >
          <ShoppingBag className="size-4" /> Đặt món
        </Button>
      </div>
      {mine.length ? (
        <div className="grid gap-1.5">
          <div className="caption">Đơn của bạn</div>
          {mine.map((o) => (
            <div key={o.id} className="flex items-center gap-3 rounded-xl border border-edge-soft bg-surface px-3 py-2">
              <Clock className="size-4 text-ink-dim" />
              <span className="flex-1">{o.lines.map((l) => `${name(l.itemId)} ×${l.qty}`).join(', ')}</span>
              <span className="text-ink-dim">{o.pay === 'balance' ? 'đã trừ số dư' : 'trả tại quầy'}</span>
              <span className="font-bold">{formatXu(o.total)}</span>
              <span className={cn('font-bold', o.status === 'delivered' ? 'text-play' : 'text-warn')}>{ORDER_STATUS[o.status]}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function PasswordPanel({ member, onSubmit, onDone }: { member: Member; onSubmit: (o: string, n: string) => Promise<void>; onDone: () => void }) {
  const [old, setOld] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'play' | 'danger'; text: string } | null>(null)
  const bad = next ? validateNewPassword(next, member.username, member.phone, confirm) : null
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!old || !next || bad) return
    setBusy(true)
    setMsg(null)
    try {
      await onSubmit(old, next)
      setOld('')
      setNext('')
      setConfirm('')
      setMsg({ tone: 'play', text: 'Đã đổi mật khẩu. Lần sau đăng nhập bằng mật khẩu mới.' })
      setTimeout(onDone, 1500)
    } catch (err) {
      setMsg({ tone: 'danger', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="grid max-w-[420px] gap-3">
      <label className="grid gap-1">
        <span className="text-xs font-bold text-ink-muted">Mật khẩu hiện tại</span>
        <Input type="password" value={old} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" />
      </label>
      <label className="grid gap-1">
        <span className="text-xs font-bold text-ink-muted">Mật khẩu mới</span>
        <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
      </label>
      <label className="grid gap-1">
        <span className="text-xs font-bold text-ink-muted">Nhập lại mật khẩu mới</span>
        <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      </label>
      <span className="text-[11px] text-ink-dim">≥ 8 ký tự, không chứa tên đăng nhập hay số điện thoại. Máy sinh khoá mới (~1 giây) rồi gửi bằng ví phiên.</span>
      {bad && confirm ? <Notice tone="warn">{bad}</Notice> : null}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button type="submit" variant="play" disabled={busy || !old || !next || !!bad}>
        <KeyRound className="size-4" /> {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
      </Button>
    </form>
  )
}
