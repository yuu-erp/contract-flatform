import { X } from 'lucide-react'
import { useEffect, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cn } from './cn'

/** Hộp thoại kính ở giữa màn hình. Esc hoặc bấm nền để đóng. */
export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  width = 440,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width }}
        className="flex max-h-[90dvh] max-w-full flex-col rounded-[var(--radius-glass)] border border-edge bg-glass-strong shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center gap-3 px-5 pt-4 pb-2">
          <h2 className="flex-1 text-base font-extrabold">{title}</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-lg p-1 text-ink-dim hover:bg-white/10 hover:text-ink">
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-edge-soft px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  )
}

/** Nhãn + ô nhập / chọn trong form. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('mb-3 block', className)}>
      <span className="mb-1 block text-xs font-bold text-ink-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11.5px] text-ink-dim">{hint}</span> : null}
    </label>
  )
}

const INPUT =
  'h-10 w-full rounded-xl border border-edge-soft bg-black/30 px-3 text-[13.5px] text-ink outline-none placeholder:text-ink-dim focus:border-edge-strong'

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(INPUT, className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(INPUT, '[&>option]:bg-[#1a1020]', className)} {...rest}>
      {children}
    </select>
  )
}

/** Dòng thông báo ngắn (kết quả thao tác). */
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
