import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { WALLET_ROLE_LABEL } from '@/contracts/chain-access'
import { useGetActiveWallet, useSwitchWallet } from '@/hooks/useGetActiveWallet'
import { appHref } from '@/lib/app-url'
import { useDashboardAccess } from './dashboard-access-gate'
import { NAV_SECTIONS } from './mock-data'
import {
  shortenWalletAddress,
  type ShopOwnerAccount,
  type ViewerSessionState,
} from './owner-settings-data'

export type DashboardPageKey =
  | 'overview'
  | 'growth'
  | 'loyalty'
  | 'revenue'
  | 'campaigns'
  | 'games'
  | 'fnb'
  | 'technical'
  | 'history'
  | 'settings'

interface DashboardHeaderProps {
  activeSectionId: string
  activePage?: DashboardPageKey
  onSelectSection: (sectionId: string) => void
  onOpenDetail: (sectionId: string) => void
  onNavigatePage?: (page: DashboardPageKey, sectionId?: string) => void
  allowedNavSectionIds?: string[]
  viewerSession?: ViewerSessionState
  shopOwners?: ShopOwnerAccount[]
  onChangeViewerSession?: (next: ViewerSessionState) => void
}

/** Wallet avatar image with the first-letter fallback when there is none / it fails to load. */
const WalletAvatar: React.FC<{ src?: string; name?: string; className: string; textClassName: string }> = ({
  src,
  name,
  className,
  textClassName,
}) => {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name || 'Avatar ví'}
        className={`${className} object-cover`}
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <span
      className={`${className} bg-gradient-to-br from-[#22D3EE] to-[#06B6D4] text-white flex items-center justify-center font-extrabold ${textClassName}`}
    >
      {(name?.trim()?.[0] ?? 'V').toUpperCase()}
    </span>
  )
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  activeSectionId,
  activePage = 'overview',
  onSelectSection,
  onOpenDetail,
  onNavigatePage,
  allowedNavSectionIds,
  viewerSession,
  shopOwners = [],
}) => {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileCoords, setProfileCoords] = useState<{ top: number; right: number }>({
    top: 64,
    right: 16,
  })
  const profileRef = useRef<HTMLDivElement | null>(null)
  const profileBtnRef = useRef<HTMLButtonElement | null>(null)
  const profilePortalRef = useRef<HTMLDivElement | null>(null)
  // Wallet the dashboard reads chain data as (agent filter, branch viewer checks).
  const activeWallet = useGetActiveWallet()
  const switchWallet = useSwitchWallet()
  const access = useDashboardAccess()
  const roleLabel = access ? access.label || WALLET_ROLE_LABEL[access.role] : 'Chưa xác thực'
  const wallet = activeWallet.data
  const walletName = wallet
    ? wallet.name || shortenWalletAddress(wallet.address)
    : activeWallet.isLoading
      ? 'Đang đọc ví…'
      : 'Chưa chọn ví'

  const visibleNavSections = useMemo(() => {
    if (!allowedNavSectionIds || allowedNavSectionIds.length === 0) {
      return NAV_SECTIONS
    }
    return NAV_SECTIONS.filter((sec) => allowedNavSectionIds.includes(sec.id))
  }, [allowedNavSectionIds])

  const activeShopOwner = useMemo(() => {
    if (viewerSession?.mode === 'shop_owner' && viewerSession.shopOwnerId) {
      return shopOwners.find((o) => o.id === viewerSession.shopOwnerId) ?? null
    }
    return null
  }, [viewerSession, shopOwners])
  // Header identity: the shop-owner perspective shows that owner, otherwise the active wallet.
  const displayName = walletName

  const updateProfilePosition = useCallback(() => {
    if (!profileBtnRef.current || typeof window === 'undefined') return
    const rect = profileBtnRef.current.getBoundingClientRect()
    const right = Math.max(12, window.innerWidth - rect.right)
    const top = rect.bottom + 8
    setProfileCoords({ top, right })
  }, [])

  useEffect(() => {
    if (!profileMenuOpen) return
    updateProfilePosition()
    window.addEventListener('scroll', updateProfilePosition, { capture: true, passive: true })
    window.addEventListener('resize', updateProfilePosition)
    return () => {
      window.removeEventListener('scroll', updateProfilePosition, true)
      window.removeEventListener('resize', updateProfilePosition)
    }
  }, [profileMenuOpen, updateProfilePosition])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      const insideTrigger = profileRef.current?.contains(target)
      const insidePortal = profilePortalRef.current?.contains(target)
      if (!insideTrigger && !insidePortal) {
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleNavClick = (sectionId: string) => {
    if (sectionId === 'sec-tangtruong') {
      if (onNavigatePage) {
        onNavigatePage('growth', 'sec-tangtruong')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-diemthuong') {
      if (onNavigatePage) {
        onNavigatePage('loyalty', 'sec-diemthuong')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-doanhthu') {
      if (onNavigatePage) {
        onNavigatePage('revenue', 'sec-doanhthu')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-chiendich') {
      if (onNavigatePage) {
        onNavigatePage('campaigns', 'sec-chiendich')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-gameapp') {
      if (onNavigatePage) {
        onNavigatePage('games', 'sec-gameapp')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-fnb') {
      if (onNavigatePage) {
        onNavigatePage('fnb', 'sec-fnb')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-kythuat') {
      if (onNavigatePage) {
        onNavigatePage('technical', 'sec-kythuat')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (sectionId === 'sec-lichsu') {
      if (onNavigatePage) {
        onNavigatePage('history', 'sec-lichsu')
      } else {
        onSelectSection(sectionId)
      }
      return
    }
    if (
      (activePage === 'growth' ||
        activePage === 'loyalty' ||
        activePage === 'revenue' ||
        activePage === 'campaigns' ||
        activePage === 'games' ||
        activePage === 'fnb' ||
        activePage === 'technical' ||
        activePage === 'history' ||
        activePage === 'settings') &&
      onNavigatePage
    ) {
      onNavigatePage('overview', sectionId)
      return
    }
    onSelectSection(sectionId)
  }

  const renderNavIcon = (id: string, isActive: boolean, isDedicatedPageActive: boolean) => {
    const iconColor = isDedicatedPageActive
      ? 'text-white'
      : isActive
        ? 'text-[#06B6D4]'
        : 'text-[#64748B]'
    switch (id) {
      case 'sec-tongquan':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M3 10.5L12 3l9 7.5v9a1.5 1.5 0 01-1.5 1.5h-4.5v-6h-6v6H4.5A1.5 1.5 0 013 19.5v-9z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        )
      case 'sec-tangtruong':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.9"
            />
          </svg>
        )
      case 'sec-diemthuong':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.9"
            />
          </svg>
        )
      case 'sec-doanhthu':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <rect x="3" y="4" width="18" height="17" rx="2.5" strokeWidth="1.9" />
            <path d="M8 2.5v3M16 2.5v3M3 9.5h18" strokeLinecap="round" strokeWidth="1.9" />
          </svg>
        )
      case 'sec-chiendich':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="8.5" strokeWidth="1.9" />
            <polygon
              points="14.8,9.2 13,13 9.2,14.8 11,11"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
          </svg>
        )
      case 'sec-gameapp':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" strokeWidth="1.9" />
            <path d="M8 10v4M6 12h4" strokeLinecap="round" strokeWidth="1.9" />
            <circle cx="15.5" cy="11" r="1" fill="currentColor" />
            <circle cx="17.5" cy="13" r="1" fill="currentColor" />
          </svg>
        )
      case 'sec-kythuat':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="3" strokeWidth="1.8" />
          </svg>
        )
      case 'sec-lichsu':
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.9"
            />
          </svg>
        )
      default:
        return (
          <svg
            className={`w-[15px] h-[15px] ${iconColor} shrink-0`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M4 17h16M5 17a7 7 0 0114 0M12 7v3"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.9"
            />
          </svg>
        )
    }
  }

  return (
    <header
      className="sticky top-0 z-[100] w-full backdrop-blur-md bg-[#F5F9FD]/45 border-b border-white/60 transition-all"
      data-purpose="top-navigation-bar"
    >
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-3">
        <div className="flex items-center justify-between gap-3">
          {/* Left: Floating Brand Pill */}
          <button
            type="button"
            onClick={() => handleNavClick('sec-tongquan')}
            className="ref-glass-pill px-4 py-2 rounded-[16px] flex items-center gap-2.5 shrink-0 cursor-pointer transition hover:scale-[1.01]"
          >
            <span className="w-[30px] h-[30px] rounded-[8px] bg-gradient-to-b from-[#22D3EE] to-[#06B6D4] flex items-center justify-center text-white font-extrabold text-[15px] shadow-[0_3px_10px_rgba(6,182,212,0.35)]">
              V
            </span>
            <span className="font-extrabold text-[#243746] tracking-tight text-[17px]">
              VVP
            </span>
          </button>

          {/* Center: Floating 7-item Navigation Pill */}
          <nav
            className="ref-glass-pill rounded-full p-1.5 overflow-x-auto scrollbar-none hidden lg:block"
            data-purpose="primary-horizontal-menu"
          >
            <ul className="flex items-center gap-0.5 min-w-max text-[12px]">
              {visibleNavSections.map((item) => {
                const isGrowthItem = item.id === 'sec-tangtruong'
                const isLoyaltyItem = item.id === 'sec-diemthuong'
                const isRevenueItem = item.id === 'sec-doanhthu'
                const isCampaignItem = item.id === 'sec-chiendich'
                const isGameItem = item.id === 'sec-gameapp'
                const isFnbItem = item.id === 'sec-fnb'
                const isTechItem = item.id === 'sec-kythuat'
                const isHistoryItem = item.id === 'sec-lichsu'
                const isDedicatedPageActive =
                  (activePage === 'growth' && isGrowthItem) ||
                  (activePage === 'loyalty' && isLoyaltyItem) ||
                  (activePage === 'revenue' && isRevenueItem) ||
                  (activePage === 'campaigns' && isCampaignItem) ||
                  (activePage === 'games' && isGameItem) ||
                  (activePage === 'fnb' && isFnbItem) ||
                  (activePage === 'technical' && isTechItem) ||
                  (activePage === 'history' && isHistoryItem)
                const isOverviewActive = activePage === 'overview' && activeSectionId === item.id
                const itemHref = isGrowthItem
                  ? appHref('/growth')
                  : isLoyaltyItem
                    ? appHref('/loyalty')
                    : isRevenueItem
                      ? appHref('/revenue')
                      : isCampaignItem
                        ? appHref('/campaigns')
                        : isGameItem
                          ? appHref('/games/apps')
                          : isFnbItem
                            ? appHref('/fb/services')
                            : isTechItem
                              ? appHref('/technical/overview')
                              : isHistoryItem
                                ? appHref('/history')
                                : `#${item.id}`

                return (
                  <li key={item.id}>
                    <a
                      href={itemHref}
                      onClick={(e) => {
                        e.preventDefault()
                        handleNavClick(item.id)
                      }}
                      className={
                        isDedicatedPageActive
                          ? 'flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold transition whitespace-nowrap shadow-[0_4px_12px_rgba(6,182,212,0.35)]'
                          : isOverviewActive
                            ? 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold transition whitespace-nowrap shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]'
                            : 'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[#64748B] hover:text-[#243746] hover:bg-white/60 font-medium transition whitespace-nowrap'
                      }
                    >
                      {renderNavIcon(item.id, isOverviewActive, isDedicatedPageActive)}
                      <span>{item.label}</span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>

          {/* Right: Notification Bell & User Profile Dropdown */}
          <div className="flex items-center gap-3.5 shrink-0" ref={profileRef}>
            {/* Bell icon with indicator dot */}
            <button
              type="button"
              onClick={() => onOpenDetail('sec-tongquan')}
              aria-label="Thông báo"
              className="relative p-2 rounded-full ref-glass-pill text-[#243746] hover:text-[#06B6D4] transition cursor-pointer"
            >
              <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.9"
                />
              </svg>
              <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24] border-[1.5px] border-white absolute top-1.5 right-1.5 shadow-xs" />
            </button>

            {/* Admin: Cài đặt & Phân quyền (agent table). Agent: Quản lý tiệm (owner screens of apps/cyber). */}
            {(access?.role === 'admin' || access?.role === 'agent') && (
            <button
              type="button"
              onClick={() => onNavigatePage?.('settings')}
              aria-label={access?.role === 'agent' ? 'Quản lý tiệm' : 'Cài đặt & Phân quyền'}
              title={access?.role === 'agent' ? 'Quản lý tiệm' : 'Cài đặt & Phân quyền'}
              className={`relative p-2 rounded-full transition cursor-pointer ${
                activePage === 'settings'
                  ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white shadow-[0_4px_12px_rgba(6,182,212,0.3)]'
                  : 'ref-glass-pill text-[#243746] hover:text-[#06B6D4]'
              }`}
            >
              <svg className="w-[19px] h-[19px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
            )}

            {/* Profile Avatar & Name */}
            <div className="relative">
              <button
                ref={profileBtnRef}
                type="button"
                onClick={() => {
                  updateProfilePosition()
                  setProfileMenuOpen((prev) => !prev)
                }}
                className="flex items-center gap-2.5 text-left cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-full overflow-hidden border-2 border-white shadow-[0_3px_10px_rgba(30,70,120,0.14)] shrink-0 bg-[#e2e8f0]">
                  <WalletAvatar
                    src={undefined}
                    name={wallet?.name}
                    className="w-full h-full"
                    textClassName="text-[13px]"
                  />
                </div>
                <div className="leading-tight">
                  <div className="flex items-center gap-1 text-[12px] font-bold text-[#243746] group-hover:text-[#06B6D4] transition">
                    <span className="max-w-[140px] truncate">{displayName}</span>
                    <svg
                      className="w-3 h-3 text-[#64748B]"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        d="M19 9l-7 7-7-7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2.2"
                      />
                    </svg>
                  </div>
                  <div className="text-[11px] text-[#64748B] font-medium">{roleLabel}</div>
                </div>
              </button>

              {profileMenuOpen &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={profilePortalRef}
                    style={{
                      position: 'fixed',
                      top: `${profileCoords.top}px`,
                      right: `${profileCoords.right}px`,
                      zIndex: 9999,
                    }}
                    className="w-76 max-w-[calc(100vw-24px)] ref-glass-card p-2.5 border border-white shadow-[0_20px_50px_rgba(15,35,65,0.24)] text-xs text-[#243746] bg-white/95 backdrop-blur-xl"
                  >
                    {/* Authenticated User & Assigned Role Section */}
                    <div className="px-3 py-2.5 rounded-2xl bg-white/75 border border-white mb-1.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-[#243746] text-[13px]">
                            {displayName}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {activeShopOwner
                              ? `Ví: ${shortenWalletAddress(activeShopOwner.accountWalletAddress)} • ${activeShopOwner.assignedStoreIds.length} tiệm`
                              : wallet
                                ? `Ví: ${shortenWalletAddress(wallet.address)}`
                                : 'Chưa kết nối ví'}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-white text-[10.5px] font-bold shadow-2xs shrink-0 ${
                            access?.role === 'agent'
                              ? 'bg-gradient-to-r from-[#FFAA24] to-[#F59E0B]'
                              : 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]'
                          }`}
                        >
                          {roleLabel}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          switchWallet.mutate()
                        }}
                        className="w-full mt-1 px-3 py-2 rounded-xl text-[11.5px] font-bold text-white bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] shadow-2xs cursor-pointer"
                      >
                        {wallet ? 'Đổi ví' : 'Chọn ví'}
                      </button>
                    </div>
                  </div>,
                  document.body,
                )}
            </div>
          </div>
        </div>

        {/* Mobile horizontal menu fallback */}
        <nav className="lg:hidden mt-2.5 ref-glass-pill rounded-full p-1 overflow-x-auto scrollbar-none">
          <ul className="flex items-center gap-0.5 min-w-max text-[11.5px]">
            {visibleNavSections.map((item) => {
              const isGrowthItem = item.id === 'sec-tangtruong'
              const isLoyaltyItem = item.id === 'sec-diemthuong'
              const isRevenueItem = item.id === 'sec-doanhthu'
              const isCampaignItem = item.id === 'sec-chiendich'
              const isGameItem = item.id === 'sec-gameapp'
              const isFnbItem = item.id === 'sec-fnb'
              const isTechItem = item.id === 'sec-kythuat'
              const isHistoryItem = item.id === 'sec-lichsu'
              const isDedicatedPageActive =
                (activePage === 'growth' && isGrowthItem) ||
                (activePage === 'loyalty' && isLoyaltyItem) ||
                (activePage === 'revenue' && isRevenueItem) ||
                (activePage === 'campaigns' && isCampaignItem) ||
                (activePage === 'games' && isGameItem) ||
                (activePage === 'fnb' && isFnbItem) ||
                (activePage === 'technical' && isTechItem) ||
                (activePage === 'history' && isHistoryItem)
              const isOverviewActive = activePage === 'overview' && activeSectionId === item.id
              const itemHref = isGrowthItem
                ? appHref('/growth')
                : isLoyaltyItem
                  ? appHref('/loyalty')
                  : isRevenueItem
                    ? appHref('/revenue')
                    : isCampaignItem
                      ? appHref('/campaigns')
                      : isGameItem
                        ? appHref('/games/apps')
                        : isFnbItem
                          ? appHref('/fb/services')
                          : isTechItem
                            ? appHref('/technical/overview')
                            : isHistoryItem
                              ? appHref('/history')
                              : `#${item.id}`

              return (
                <li key={item.id}>
                  <a
                    href={itemHref}
                    onClick={(e) => {
                      e.preventDefault()
                      handleNavClick(item.id)
                    }}
                    className={
                      isDedicatedPageActive
                        ? 'flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold transition whitespace-nowrap'
                        : isOverviewActive
                          ? 'flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold transition whitespace-nowrap'
                          : 'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[#64748B] font-medium transition whitespace-nowrap'
                    }
                  >
                    {renderNavIcon(item.id, isOverviewActive, isDedicatedPageActive)}
                    <span>{item.label}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </header>
  )
}
