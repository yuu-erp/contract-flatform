import { SPEC_KEYS, SPEC_LABEL } from '@meta-platform/chain'
import { Copy, Cpu, KeyRound, LogIn, Monitor } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { MachineIdentity } from '../sim/machine'
import { formatXu } from '../sim/session'
import { currentPrice, type Action, type StationState } from '../sim/store'
import { Backdrop, Button, Glass, Input, Notice } from '../ui'

const REASON = { logout: 'đăng xuất', balance: 'hết tiền', staff: 'quầy đóng phiên' } as const

function clockText(now: number, tzMinutes: number) {
  const d = new Date((now + tzMinutes * 60) * 1000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

const short = (hex: string) => `${hex.slice(0, 10)}…${hex.slice(-8)}`

/** Màn chờ của máy trạm: danh tính máy (để Manager thêm máy) + đăng nhập khách. */
export function LockScreen({
  state,
  machine,
  error,
  dispatch,
}: {
  state: StationState
  machine: MachineIdentity
  error: string | null
  dispatch: (a: Action) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const { config, lastClose } = state
  const price = currentPrice(state)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    dispatch({ type: 'login', username, password })
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center gap-6 p-8 max-lg:flex-col">
      <Backdrop />
      <section className="flex w-full max-w-[480px] flex-col gap-4">
        <div>
          <div className="text-[84px] leading-none font-extrabold tracking-tight">{clockText(state.now, config.tzMinutes)}</div>
          <div className="mt-2 flex items-center gap-2 text-lg font-bold">
            <Monitor className="size-5" /> Máy {config.label} · Khu {config.zone}
          </div>
          <div className="text-ink-muted">
            Mức giá {config.plan.name}: {formatXu(price)} / giờ lúc này
          </div>
        </div>
        <Glass className="grid gap-2 p-4 text-[13px]">
          <div className="caption flex items-center gap-1.5">
            <Cpu className="size-3.5" /> Thông tin máy — Manager nhập khi "Thêm máy"
          </div>
          <IdRow label="Tên máy" value={config.label} />
          <IdRow label="MAC" value={machine.mac} />
          <IdRow label="pcId" value={machine.pcId} display={short(machine.pcId)} />
          {SPEC_KEYS.filter((k) => machine.specs?.[k]).map((k) => (
            <IdRow key={k} label={SPEC_LABEL[k]} value={machine.specs![k]} />
          ))}
        </Glass>
      </section>

      <Glass className="w-full max-w-[400px] p-7">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <h1 className="flex items-center gap-2 text-xl font-extrabold">
            <KeyRound className="size-5" /> Đăng nhập chơi
          </h1>
          {lastClose ? (
            <Notice tone={lastClose.reason === 'balance' ? 'warn' : 'play'}>
              Phiên của {lastClose.username} đã đóng ({REASON[lastClose.reason]}): {lastClose.minutes} phút, {formatXu(lastClose.charged)}.
            </Notice>
          ) : null}
          <label className="grid gap-1">
            <span className="text-xs font-bold text-ink-muted">Tên đăng nhập</span>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
          </label>
          <label className="grid gap-1">
            <span className="text-xs font-bold text-ink-muted">Mật khẩu</span>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" variant="play" className="h-12 text-[15px]" disabled={!username || !password}>
            <LogIn className="size-4" /> Vào máy
          </Button>
        </form>
        <div className="mt-5 border-t border-edge-soft pt-4">
          <div className="caption mb-2">Tài khoản thử (mật khẩu 123456)</div>
          <div className="grid gap-1.5">
            {state.accounts.map((a) => (
              <button
                key={a.username}
                type="button"
                onClick={() => {
                  setUsername(a.username)
                  setPassword(a.password)
                }}
                className="flex items-center justify-between rounded-xl border border-edge-soft bg-surface px-3 py-2 text-left hover:bg-surface-hover"
              >
                <span className="font-bold">{a.username}</span>
                <span className="text-ink-muted">{formatXu(a.balance)}</span>
              </button>
            ))}
          </div>
        </div>
      </Glass>
    </div>
  )
}

function IdRow({ label, value, display }: { label: string; value: string; display?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-ink-dim">{label}</span>
      <span className="flex-1 font-mono" title={value}>
        {display ?? value}
      </span>
      <button
        type="button"
        aria-label={`Chép ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true))
        }}
        className="rounded-lg p-1 text-ink-dim hover:bg-white/10 hover:text-ink"
      >
        {copied ? <span className="text-xs text-play">Đã chép</span> : <Copy className="size-3.5" />}
      </button>
    </div>
  )
}
