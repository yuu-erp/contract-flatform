import React, { useEffect, useRef, useState } from 'react'
import type { SectionDetailInfo } from './mock-data'

/**
 * Hook that triggers once when an element enters the viewport
 */
export function useInViewAnimation<T extends HTMLElement = HTMLDivElement>(threshold = 0.12) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(true)

  useEffect(() => {
    const node = ref.current
    if (!node) return

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true)
          }
        })
      },
      { threshold },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [threshold])

  return { ref, inView }
}

interface AnimatedValueProps {
  value: string
  className?: string
}

/**
 * Renders formatted Vietnamese numbers cleanly with tabular-nums.
 */
export const AnimatedValue: React.FC<AnimatedValueProps> = ({ value, className }) => {
  return <span className={`tabular-nums ${className ?? ''}`}>{value}</span>
}

interface SectionHeaderProps {
  numberText: string
  showDot?: boolean
  title: string
  badgeText?: string
  badgeTone?: 'amber' | 'blue' | 'emerald' | 'cyan'
  subtitle: string
  sectionId: string
  actionLabel?: string
  onOpenDetail: (sectionId: string) => void
}

export const MasterSectionHeader: React.FC<SectionHeaderProps> = ({
  numberText,
  showDot = false,
  title,
  badgeText,
  badgeTone = 'amber',
  subtitle,
  sectionId,
  actionLabel = 'Xem chi tiết',
  onOpenDetail,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 relative z-10 min-w-0">
      <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 flex-1">
        <div className="flex items-center shrink-0 select-none pt-0.5 sm:pt-0">
          <span className="text-[30px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight">
            {numberText}
          </span>
          {showDot && (
            <span className="w-2 h-2 rounded-full bg-[#9cb4cd] ml-2 shrink-0" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[18px] sm:text-[21px] font-extrabold text-[#0c1e38] tracking-tight leading-snug break-words">
              {title}
            </h2>
            {badgeText && badgeTone === 'amber' && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#ffedd5]/90 border border-[#fed7aa] text-[#ea580c] text-[11px] sm:text-[11.5px] font-semibold shrink-0">
                {badgeText}
              </span>
            )}
            {badgeText && badgeTone === 'blue' && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff]/90 border border-[#bae0ff] text-[#1570ef] text-[11px] sm:text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0">
                <span className="w-4 h-4 rounded-full bg-[#1570ef] text-white inline-flex items-center justify-center shrink-0">
                  <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M9 12l2 2 4-4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.8"
                    />
                  </svg>
                </span>
                <span>{badgeText}</span>
              </span>
            )}
          </div>
          <p className="text-[12.5px] text-[#5a718a] font-medium mt-1 leading-relaxed break-words">
            {subtitle}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpenDetail(sectionId)}
        className="ref-glass-pill px-4 py-2 min-h-[38px] sm:min-h-0 self-start sm:self-auto rounded-full text-[11.5px] font-bold text-[#14233c] hover:text-[#06B6D4] transition inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
      >
        <span>{actionLabel}</span>
        <span className="text-[#4b6a8b] text-xs leading-none">→</span>
      </button>
    </div>
  )
}

interface ResponsiveTableContainerProps {
  children: React.ReactNode
  className?: string
  hintText?: string
  /** connect-wallet truyền vào nhưng không dùng. */
  minWidthClass?: string
}

/**
 * Wraps data tables with horizontal scroll and a mobile-only right scroll indicator
 * that automatically hides once the user scrolls to the end.
 */
export const ResponsiveTableContainer: React.FC<ResponsiveTableContainerProps> = ({
  children,
  className = '',
  hintText = 'Vuốt ngang để xem thêm →',
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const checkScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const hasOverflow = el.scrollWidth - el.clientWidth > 12
    const notAtEnd = el.scrollLeft + el.clientWidth < el.scrollWidth - 12
    setCanScrollRight(hasOverflow && notAtEnd)
  }

  useEffect(() => {
    checkScroll()
    window.addEventListener('resize', checkScroll)
    return () => window.removeEventListener('resize', checkScroll)
  }, [])

  return (
    <div className="relative w-full">
      {canScrollRight && (
        <div className="md:hidden flex items-center justify-end mb-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E0F7FA]/90 border border-[#67E8F9]/70 text-[#0891B2] text-[10.5px] font-bold shadow-2xs">
            {hintText}
          </span>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={checkScroll}
        className={`overflow-x-auto w-full vvp-glass-scrollbar ${className}`}
      >
        {children}
      </div>
    </div>
  )
}

interface SectionDetailModalProps {
  detail: SectionDetailInfo | null
  timeframeLabel: string
  onClose: () => void
}

export const SectionDetailModal: React.FC<SectionDetailModalProps> = ({
  detail,
  timeframeLabel,
  onClose,
}) => {
  useEffect(() => {
    if (!detail) return
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [detail])

  if (!detail) return null

  return (
    <section className="space-y-6">
      <div className="ref-glass-card w-full p-6 sm:p-7 space-y-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/70 pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] tracking-wider">
                {detail.code}
              </span>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/90 border border-slate-200 text-[#0891B2]">
                Kỳ dữ liệu: {timeframeLabel}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0c1e38] mt-2 break-words">
              {detail.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#5a718a] mt-1 break-words">{detail.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] hover:opacity-95 transition cursor-pointer shrink-0 self-start sm:self-auto"
          >
            ← Quay lại Tổng quan
          </button>
        </div>

        {/* Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {detail.highlights.map((item) => (
            <div key={item.label} className="p-4 sm:p-5 rounded-2xl bg-white/85 border border-white shadow-xs">
              <span className="text-xs text-[#5a718a] font-semibold block">{item.label}</span>
              <div className="text-2xl font-extrabold text-[#0c1e38] mt-1 tabular-nums">
                {item.value}
              </div>
              <span className="text-xs text-[#06B6D4] font-bold block mt-1">
                {item.note}
              </span>
            </div>
          ))}
        </div>

        {/* Detail Table */}
        <div className="p-5 rounded-2xl bg-white/85 border border-white space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[#0c1e38]">{detail.tableTitle}</span>
            <span className="text-[11px] text-[#5a718a] font-mono">
              Route: {detail.routePlaceholder}
            </span>
          </div>
          <ResponsiveTableContainer>
            <table className="w-full text-left border-collapse text-xs sm:text-[13px] min-w-[480px]">
              <thead>
                <tr className="border-b border-slate-200/80 text-[#5a718a]">
                  {detail.tableHeaders.map((header, idx) => (
                    <th
                      key={header}
                      className={`py-2.5 px-3 font-bold whitespace-nowrap ${
                        idx === 0 ? 'vvp-sticky-col' : ''
                      }`}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-[#1e293b]">
                {detail.tableRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-white/80 transition">
                    {row.map((cell, cellIdx) => (
                      <td
                        key={cellIdx}
                        className={`py-3 px-3 whitespace-nowrap tabular-nums ${
                          cellIdx === 0 ? 'font-bold text-[#0c1e38] vvp-sticky-col' : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ResponsiveTableContainer>
        </div>
      </div>
    </section>
  )
}


/** Marks a block whose numbers are still sample data (no source on chain yet). */
export const SampleDataTag: React.FC<{ className?: string; title?: string }> = ({
  className = '',
  title = 'Chưa có dữ liệu trên chuỗi, đang hiển thị số liệu mẫu (xem docs/chain-smc-plan.md)',
}) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff7e6] border border-[#fde3b0] text-[#b45309] text-[10.5px] font-bold whitespace-nowrap ${className}`}
  >
    Dữ liệu mẫu
  </span>
)

/** Shown by the detail pages while their chain reads are in flight (or after they failed). */
export const ChainLoadingCard: React.FC<{ label?: string; error?: boolean }> = ({ label, error = false }) => (
  <div className="ref-glass-card p-10 flex flex-col items-center justify-center gap-3 text-[#475d75]">
    {error ? (
      <span className="text-[28px] font-extrabold text-[#94a3b8]">—</span>
    ) : (
      <span className="w-8 h-8 rounded-full border-[3px] border-[#bae6fd] border-t-[#06B6D4] animate-spin" />
    )}
    <span className="text-[13px] font-semibold">
      {label ?? (error ? 'Không đọc được dữ liệu trên chuỗi. Thử tải lại trang.' : 'Đang đọc dữ liệu trên chuỗi…')}
    </span>
  </div>
)
