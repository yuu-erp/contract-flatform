/**
 * Bộ khối hiển thị kiểu connect-wallet, cùng API với các khối shell của @meta-platform/ui
 * (ColumnHeader, ColumnSection, ListRow, KpiTile, UnderlineTabs, SearchPill, ListPager, RailCard, RailRow)
 * để các trang giữ nguyên logic, chỉ đổi nguồn import.
 */
import { formatBps, formatVnd } from '@meta-platform/ui'
import { ArrowLeft, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ')
}

/* ------------------------------------------------------------------ */
/* Header trang: tiêu đề lớn, mô tả, nút quay lại; tab/bộ lọc ở dưới.  */
/* ------------------------------------------------------------------ */
export function ColumnHeader({
  title,
  subtitle,
  back,
  right,
  children,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  back?: boolean | string
  right?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const navigate = useNavigate()
  return (
    <div className={cx('border-b border-white/70 px-5 pt-5 pb-3 sm:px-6', className)}>
      <div className="flex items-start gap-3">
        {back ? (
          <button
            type="button"
            aria-label="Quay lại"
            onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}
            className="glass-pill mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[#243746] transition hover:text-[#06B6D4]"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] leading-7 font-extrabold tracking-tight text-[#0c1e38] sm:text-[24px]">
            {title}
          </h1>
          {subtitle ? <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#5a718a]">{subtitle}</p> : null}
        </div>
        {right ? <div className="flex shrink-0 items-center gap-1.5">{right}</div> : null}
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Khối nội dung trong thẻ chính                                       */
/* ------------------------------------------------------------------ */
export function ColumnSection({
  title,
  description,
  right,
  children,
  className,
  flush,
}: {
  title?: ReactNode
  description?: ReactNode
  right?: ReactNode
  children?: ReactNode
  className?: string
  flush?: boolean
}) {
  return (
    <section className={cx('border-b border-white/70 last:border-b-0', !flush && 'px-5 py-5 sm:px-6', className)}>
      {title || right ? (
        <div className={cx('mb-4 flex items-start justify-between gap-3', flush && 'px-5 pt-5 sm:px-6')}>
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-1 h-5 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-[#22D3EE] to-[#06B6D4]" />
            <div className="min-w-0">
              {title ? (
                <h2 className="text-[17px] leading-6 font-extrabold tracking-tight text-[#0c1e38] sm:text-[18px]">{title}</h2>
              ) : null}
              {description ? <p className="mt-0.5 text-[12.5px] font-medium text-[#5a718a]">{description}</p> : null}
            </div>
          </div>
          {right ? <div className="shrink-0">{right}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Hàng danh sách                                                      */
/* ------------------------------------------------------------------ */
export function ListRow({
  avatar,
  title,
  meta,
  subtitle,
  children,
  right,
  to,
  className,
}: {
  avatar?: ReactNode
  title: ReactNode
  meta?: ReactNode
  subtitle?: ReactNode
  children?: ReactNode
  right?: ReactNode
  to?: string
  className?: string
}) {
  const body = (
    <>
      {avatar ? <div className="shrink-0">{avatar}</div> : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1 text-[14px] leading-5">
          <span className="truncate font-bold text-[#0c1e38]">{title}</span>
          {meta ? <span className="shrink-0 truncate text-[#7a8fa6]">{meta}</span> : null}
        </div>
        {subtitle ? <div className="truncate text-[13px] leading-5 text-[#5a718a]">{subtitle}</div> : null}
        {children ? <div className="mt-1.5 text-[13px] leading-5">{children}</div> : null}
      </div>
    </>
  )
  return (
    <div
      className={cx(
        'relative mx-3 my-1.5 flex gap-3 rounded-2xl border border-transparent px-3 py-3 transition hover:border-white hover:bg-white/65 hover:shadow-[0_6px_18px_-4px_rgba(6,182,212,0.14)]',
        className,
      )}
    >
      {to ? (
        <Link to={to} className="flex min-w-0 flex-1 gap-3 outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:underline">
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 gap-3">{body}</div>
      )}
      {right ? <div className="relative z-10 flex shrink-0 items-start gap-1">{right}</div> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ô chỉ số                                                             */
/* ------------------------------------------------------------------ */
export type KpiTileProps = {
  label: string
  value: bigint | number
  previous?: bigint | number
  format?: 'vnd' | 'bps' | 'number'
  className?: string
}

function displayValue(value: bigint | number, format: KpiTileProps['format']) {
  if (format === 'bps') return formatBps(Number(value))
  if (format === 'vnd') return formatVnd(typeof value === 'bigint' ? value : BigInt(value))
  return String(value)
}

function compareText(current: bigint, previous: bigint, format: KpiTileProps['format']): string | null {
  if (previous === 0n && current === 0n) return null
  if (previous === 0n) return '—'
  if (previous < 0n) return `${displayValue(current - previous, format)} so kỳ trước`
  const diff = Number(((current - previous) * 10000n) / previous) / 100
  if (!Number.isFinite(diff)) return null
  return `${diff > 0 ? '+' : ''}${diff.toFixed(2)}% so kỳ trước`
}

export function KpiTile({ label, value, previous, format = 'vnd', className }: KpiTileProps) {
  const current = typeof value === 'bigint' ? value : BigInt(Math.trunc(value))
  const prev = previous == null ? undefined : typeof previous === 'bigint' ? previous : BigInt(Math.trunc(previous))
  const trend = prev == null ? null : compareText(current, prev, format)
  const up = trend?.startsWith('+')
  const down = trend?.startsWith('-') || trend?.startsWith('−')
  return (
    <div className={cx('glass-inner px-4 py-3.5', className)}>
      <p className="text-[12px] font-semibold text-[#5a718a]">{label}</p>
      <p className="mt-1 text-[18px] leading-6 font-extrabold tracking-tight whitespace-nowrap text-[#0c1e38] tabular-nums sm:text-[21px] sm:leading-7">
        {displayValue(current, format)}
      </p>
      {trend ? (
        <span
          className={cx(
            'mt-1.5 inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold',
            up && 'bg-emerald-50 text-emerald-600',
            down && 'bg-red-50 text-red-500',
            !up && !down && 'bg-slate-100 text-slate-500',
          )}
        >
          {trend}
        </span>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tab dạng pill (thay gạch dưới)                                       */
/* ------------------------------------------------------------------ */
export type UnderlineTab<T extends string> = { value: T; label: string; count?: number }

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: UnderlineTab<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="tablist" className={cx('glass-pill scrollbar-none inline-flex max-w-full overflow-x-auto rounded-full p-1', className)}>
      {tabs.map((tab) => {
        const active = tab.value === value
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cx(
              'inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3.5 text-[12.5px] whitespace-nowrap transition',
              active ? 'cyan-gradient font-bold' : 'font-semibold text-[#64748B] hover:bg-white/70 hover:text-[#243746]',
            )}
          >
            {tab.label}
            {tab.count != null ? (
              <span
                className={cx(
                  'rounded-full px-1.5 text-[10.5px] font-bold',
                  active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500',
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ô tìm kiếm                                                           */
/* ------------------------------------------------------------------ */
export function SearchPill({
  value,
  onChange,
  placeholder = 'Tìm kiếm',
  onSubmit,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  onSubmit?: (value: string) => void
  className?: string
}) {
  return (
    <form
      role="search"
      className={cx(
        'glass-pill group flex h-11 items-center gap-2.5 rounded-full px-4 transition focus-within:border-[#67e8f9] focus-within:shadow-[0_8px_22px_-2px_rgba(6,182,212,0.16)]',
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.(value)
      }}
    >
      <Search className="size-[17px] shrink-0 text-[#7a8fa6] group-focus-within:text-[#06B6D4]" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13.5px] font-medium text-[#0c1e38] outline-none placeholder:text-[#8aa0b6]"
      />
      {value ? (
        <button
          type="button"
          aria-label="Xoá"
          onClick={() => onChange('')}
          className="cyan-gradient flex size-[22px] items-center justify-center rounded-full"
        >
          <X className="size-3.5" strokeWidth={3} />
        </button>
      ) : null}
    </form>
  )
}

/* ------------------------------------------------------------------ */
/* Phân trang                                                           */
/* ------------------------------------------------------------------ */
export function ListPager({
  page,
  pageCount,
  onPageChange,
  summary,
}: {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  summary?: ReactNode
}) {
  if (pageCount <= 1 && !summary) return null
  const btn =
    'glass-pill inline-flex size-8 items-center justify-center rounded-full text-[#243746] transition hover:text-[#06B6D4] disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-4 text-[13px] sm:px-6">
      <span className="font-medium text-[#5a718a]">{summary ?? `Trang ${page + 1} / ${pageCount}`}</span>
      {pageCount > 1 ? (
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Trang trước" disabled={page <= 0} onClick={() => onPageChange(page - 1)} className={btn}>
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-12 text-center font-bold text-[#243746] tabular-nums">
            {page + 1}/{pageCount}
          </span>
          <button
            type="button"
            aria-label="Trang sau"
            disabled={page + 1 >= pageCount}
            onClick={() => onPageChange(page + 1)}
            className={btn}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Thẻ cột phải                                                         */
/* ------------------------------------------------------------------ */
export function RailCard({
  title,
  children,
  footerLink,
  className,
}: {
  title: ReactNode
  children: ReactNode
  footerLink?: { to: string; label: string }
  className?: string
}) {
  return (
    <section className={cx('glass-card overflow-hidden', className)}>
      <h2 className="flex items-center gap-2 px-5 pt-4 pb-2 text-[15px] font-extrabold tracking-tight text-[#0c1e38]">
        <span className="h-4 w-1.5 rounded-full bg-gradient-to-b from-[#22D3EE] to-[#06B6D4]" />
        {title}
      </h2>
      <div className="flex flex-col pb-1">{children}</div>
      {footerLink ? (
        <Link
          to={footerLink.to}
          className="flex items-center justify-between border-t border-white/70 px-5 py-3 text-[12.5px] font-bold text-[#0891b2] transition hover:bg-white/50"
        >
          {footerLink.label}
          <span aria-hidden>→</span>
        </Link>
      ) : null}
    </section>
  )
}

export function RailRow({ children, to, className }: { children: ReactNode; to?: string; className?: string }) {
  const cls = cx('mx-2 block rounded-xl px-3 py-2.5 transition hover:bg-white/60', className)
  return to ? (
    <Link to={to} className={cls}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  )
}

/** Thẻ kính dùng chung. */
export function GlassCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('glass-card', className)}>{children}</div>
}
