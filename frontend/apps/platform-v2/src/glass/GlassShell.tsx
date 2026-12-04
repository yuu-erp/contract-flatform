import type { LucideIcon } from 'lucide-react'
import { ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

export type ShellNavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }

export type ShellAccount = {
  avatar: ReactNode
  name: ReactNode
  handle: ReactNode
  menu?: ReactNode
}

const BG_TOP = `${import.meta.env.BASE_URL}assets/bg-section-top.png`
const BG_BOTTOM = `${import.meta.env.BASE_URL}assets/bg-section-bottom.png`

/** Nền pastel 3 lớp của connect-wallet. */
export function AeroBackground() {
  return (
    <div className="aero-bg" aria-hidden="true">
      <div className="aero-bg-middle" />
      <div className="aero-bg-top">
        <img src={BG_TOP} alt="" decoding="async" className="left" />
        <img src={BG_TOP} alt="" decoding="async" className="right" />
      </div>
      <div className="aero-bg-bottom">
        <img src={BG_BOTTOM} alt="" decoding="async" className="left" />
        <img src={BG_BOTTOM} alt="" decoding="async" className="right" />
      </div>
    </div>
  )
}

function NavItems({ nav, compact }: { nav: ShellNavItem[]; compact?: boolean }) {
  return (
    <ul className={`flex min-w-max items-center gap-0.5 ${compact ? 'text-[11.5px]' : 'text-[12.5px]'}`}>
      {nav.map((item) => {
        const Icon = item.icon
        return (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end}>
              {({ isActive }) => (
                <span
                  className={
                    isActive
                      ? `cyan-gradient flex items-center gap-1.5 rounded-full font-bold whitespace-nowrap ${compact ? 'px-3 py-1' : 'px-4 py-1.5'}`
                      : `flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap text-[#64748B] transition hover:bg-white/60 hover:text-[#243746] ${compact ? 'px-2.5 py-1' : 'px-3.5 py-1.5'}`
                  }
                >
                  <Icon className="size-[15px] shrink-0" strokeWidth={2.1} />
                  {item.label}
                </span>
              )}
            </NavLink>
          </li>
        )
      })}
    </ul>
  )
}

function AccountButton({ account }: { account: ShellAccount }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group flex cursor-pointer items-center gap-2.5 text-left"
      >
        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white shadow-[0_3px_10px_rgba(30,70,120,0.14)] [&>*]:!size-full">
          {account.avatar}
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="flex items-center gap-1 text-[12px] font-bold text-[#243746] transition group-hover:text-[#06B6D4]">
            <span className="max-w-[150px] truncate">{account.name}</span>
            <ChevronDown className="size-3 text-[#64748B]" strokeWidth={2.4} />
          </span>
          <span className="block max-w-[170px] truncate text-[11px] font-medium text-[#64748B]">{account.handle}</span>
        </span>
      </button>
      {open ? (
        <div className="glass-card absolute top-full right-0 z-[120] mt-2 w-[300px] max-w-[calc(100vw-24px)] bg-white/95 p-2 shadow-[0_20px_50px_rgba(15,35,65,0.22)]">
          <div className="mb-1.5 rounded-2xl border border-white bg-white/75 px-3 py-2.5">
            <div className="truncate text-[13px] font-extrabold text-[#243746]">{account.name}</div>
            <div className="truncate text-[11px] text-[#64748B]">{account.handle}</div>
          </div>
          {account.menu ? <div className="overflow-hidden rounded-2xl" onClick={() => setOpen(false)}>{account.menu}</div> : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Khung kiểu connect-wallet: thanh điều hướng kính dính trên cùng (logo, menu pill, tài khoản),
 * nội dung trong thẻ kính lớn, cột phải là các thẻ kính nhỏ.
 */
export function GlassShell({
  brand,
  brandMark = 'M',
  nav,
  primaryAction,
  account,
  rightRail,
  banner,
  children,
}: {
  brand: string
  brandMark?: string
  nav: ShellNavItem[]
  primaryAction?: { label: string; icon?: LucideIcon; onClick: () => void; disabled?: boolean; title?: string }
  account?: ShellAccount
  rightRail?: ReactNode
  banner?: ReactNode
  children: ReactNode
}) {
  const ActionIcon = primaryAction?.icon ?? Plus
  return (
    <div className="relative min-h-dvh text-[#14233c] antialiased">
      <AeroBackground />

      {/* z-40: dưới overlay hộp thoại của @meta-platform/ui (z-50). */}
      <header className="glass-nav sticky top-0 z-40 w-full">
        <div className="mx-auto max-w-[1240px] px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <NavLink to="/" className="glass-pill flex shrink-0 items-center gap-2.5 rounded-[16px] px-3.5 py-2 transition hover:scale-[1.01]">
              <span className="flex size-[30px] items-center justify-center rounded-[8px] bg-gradient-to-b from-[#22D3EE] to-[#06B6D4] text-[15px] font-extrabold text-white shadow-[0_3px_10px_rgba(6,182,212,0.35)]">
                {brandMark}
              </span>
              <span className="hidden text-[16px] font-extrabold tracking-tight text-[#243746] sm:inline">{brand}</span>
            </NavLink>

            <nav className="glass-pill scrollbar-none hidden overflow-x-auto rounded-full p-1.5 md:block" aria-label="Điều hướng chính">
              <NavItems nav={nav} />
            </nav>

            <div className="flex shrink-0 items-center gap-3">
              {primaryAction ? (
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  disabled={primaryAction.disabled}
                  title={primaryAction.title ?? primaryAction.label}
                  className="cyan-gradient inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
                >
                  <ActionIcon className="size-4" strokeWidth={2.4} />
                  <span className="hidden sm:inline">{primaryAction.label}</span>
                </button>
              ) : null}
              {account ? <AccountButton account={account} /> : null}
            </div>
          </div>

          <nav className="glass-pill scrollbar-none mt-2.5 overflow-x-auto rounded-full p-1 md:hidden" aria-label="Điều hướng chính">
            <NavItems nav={nav} compact />
          </nav>
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-[1240px] px-4 pt-5 pb-16 sm:px-6">
        {banner ? <div className="mb-4">{banner}</div> : null}
        <div className={rightRail ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]' : ''}>
          <main className="glass-card min-w-0 overflow-hidden">{children}</main>
          {rightRail ? (
            <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[84px]">{rightRail}</aside>
          ) : null}
        </div>
      </div>
    </div>
  )
}
