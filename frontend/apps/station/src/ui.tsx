import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import roomBg from './assets/room-bg.webp'

export const cn = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')

export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <img src={roomBg} alt="" className="size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#120a1c]/45 via-[#120a1c]/30 to-[#0a0610]/75" />
    </div>
  )
}

export function Glass({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('glass rounded-[var(--radius-glass)]', className)}>{children}</div>
}

type Variant = 'glass' | 'play' | 'topup' | 'danger'
const VARIANTS: Record<Variant, string> = {
  glass: 'border border-edge bg-white/10 text-white hover:bg-white/15',
  play: 'bg-gradient-to-b from-[#34d36e] to-[#16a34a] text-[#04170b] hover:brightness-110',
  topup: 'bg-gradient-to-b from-[#fdba74] to-[#f97316] text-[#2a1200] hover:brightness-110',
  danger: 'border border-danger/50 bg-[#3a0d16]/80 text-red-300 hover:bg-[#4a1019]/85',
}

export function Button({
  variant = 'glass',
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-extrabold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  )
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-xl border border-edge-soft bg-black/30 px-3 text-[14px] text-ink outline-none placeholder:text-ink-dim focus:border-edge-strong',
        className,
      )}
      {...rest}
    />
  )
}

export function Notice({ tone = 'play', children }: { tone?: 'play' | 'danger' | 'warn'; children: ReactNode }) {
  const c =
    tone === 'danger'
      ? 'border-danger/40 bg-danger/10 text-red-300'
      : tone === 'warn'
        ? 'border-warn/40 bg-warn/10 text-yellow-200'
        : 'border-play/40 bg-play/10 text-green-300'
  return (
    <div role="status" className={cn('rounded-xl border px-3 py-2 text-[13px] font-bold', c)}>
      {children}
    </div>
  )
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-edge-soft bg-surface px-4 py-3">
      <div className="caption">{label}</div>
      <div className={cn('mt-1 text-lg font-extrabold', tone)}>{value}</div>
    </div>
  )
}
