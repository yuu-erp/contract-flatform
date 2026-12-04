import React, { useEffect, useMemo, useState } from 'react'
import { isChainRecordInTimeframe } from '@/contracts/chain-history'
import { appPathname, appSearchParams, pushAppRoute } from '@/lib/app-url'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainHistory } from '@/hooks/useChainHistory'
import { ResponsiveTableContainer } from './glass-primitives'
import {
  getFilterTimeframeSummary,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
  useGlobalFilter,
} from './global-analytics-filter'
import { formatVNNumber } from './growth-mock-data'
import {
  buildAllGlobalHistoryRecords,
  canViewerAccessHistoryRecord,
  type GlobalHistoryRecord,
  HISTORY_CATEGORIES,
  type HistoryCategoryKey,
  type HistoryDeepLinkPayload,
  type HistoryUnifiedStatus,
  isRecordInGlobalTimeframe,
} from './history-mock-data'
import {
  type ComputedDashboardAccess,
  type DashboardPageKey,
  shortenWalletAddress,
} from './owner-settings-data'

interface HistoryAnalyticsPageProps {
  onBackToOverview: (sectionId?: string) => void
  onNavigatePage?: (page: DashboardPageKey, sectionId?: string) => void
  dashboardAccess: ComputedDashboardAccess
  deepLinkPayload?: HistoryDeepLinkPayload | null
  onClearDeepLink?: () => void
  onReturnToPreviousModule?: () => void
  /**
   * Branches read from the chain. When set, the page lists their on-chain activity
   * (contracts/chain-history.ts) instead of the sample ledger.
   */
  chainStores?: ChainStore[]
  /** The dashboard reads the chain (true while the branch list still loads: no sample flash). */
  chainMode?: boolean
}

export const HistoryAnalyticsPage: React.FC<HistoryAnalyticsPageProps> = ({
  onBackToOverview,
  onNavigatePage,
  dashboardAccess,
  deepLinkPayload,
  onReturnToPreviousModule,
  chainStores,
  chainMode,
}) => {
  const isChain = chainMode ?? chainStores !== undefined
  const chainHistory = useChainHistory(chainStores)
  const globalFilterCtx = useGlobalFilter()
  const filter = globalFilterCtx?.filterState ?? {
    scope: 'system',
    selectedRegion: 'Tất cả khu vực',
    selectedStoreId: 'all',
    timeframe: 'today',
    customDate: {
      mode: 'range',
      singleDate: '2026-10-31',
      startDate: '2026-10-01',
      endDate: '2026-10-31',
    },
    comparePrev: true,
  }

  const updateFilter = (
    updater:
      | GlobalAnalyticsFilterState
      | ((prev: GlobalAnalyticsFilterState) => GlobalAnalyticsFilterState),
  ) => {
    globalFilterCtx?.setFilterState(updater)
  }

  const tfSummary = useMemo(() => getFilterTimeframeSummary(filter), [filter])

  // Local History Filter State
  const [activeCategory, setActiveCategory] = useState<HistoryCategoryKey>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | HistoryUnifiedStatus>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [auditRefreshTick, setAuditRefreshTick] = useState<number>(0)
  const filterSectionRef = React.useRef<HTMLElement | null>(null)

  const isRootOwner = dashboardAccess.viewerMode === 'vvp_owner'

  const maskCustomerPII = (name?: string) => {
    if (!name) return '—'
    if (isRootOwner) return name
    const parts = name.trim().split(/\s+/)
    if (parts.length <= 1) return name
    return `${parts[0]} *** ${parts[parts.length - 1]}`
  }

  const maskAccountCodePII = (code?: string) => {
    if (!code) return ''
    if (isRootOwner || code.length <= 4) return code
    return `${code.slice(0, 3)}***${code.slice(-2)}`
  }

  const scrollToFilterBar = () => {
    if (filterSectionRef.current) {
      filterSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  // Listen to permission updates so audit logs stay live
  useEffect(() => {
    const handlePermUpdate = () => setAuditRefreshTick((t) => t + 1)
    window.addEventListener('vvp-permissions-updated', handlePermUpdate)
    return () => window.removeEventListener('vvp-permissions-updated', handlePermUpdate)
  }, [])

  // Build full ledger
  const allLedgerRecords = useMemo(() => {
    if (!isChain) return buildAllGlobalHistoryRecords()
    // Region from the latest branch list: geocoding may finish after the history was read.
    const regions = new Map(
      (chainStores ?? []).map((store) => [
        store.id,
        store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực'),
      ]),
    )
    return (chainHistory.data?.records ?? []).map((record) => {
      const region = regions.get(record.storeId)
      return region && region !== record.region ? { ...record, region } : record
    })
  }, [isChain, chainHistory.data, chainStores, auditRefreshTick])
  // Chain records: real dates, and the branch scope already comes from the chain branch
  // list (the sample shop-owner store assignments do not apply to chain store ids).
  const canAccess = (rec: GlobalHistoryRecord) =>
    isChain ? { allowed: true as const, reason: undefined } : canViewerAccessHistoryRecord(rec, dashboardAccess)
  const inTimeframe = (rec: GlobalHistoryRecord) =>
    isChain ? isChainRecordInTimeframe(rec, filter) : isRecordInGlobalTimeframe(rec, filter)
  const chainStatus = !isChain
    ? null
    : chainStores === undefined
      ? 'Đang đọc danh sách chi nhánh trên chuỗi…'
      : chainHistory.isLoading
      ? 'Đang đọc lịch sử trên chuỗi…'
      : chainHistory.isError
        ? chainHistory.error instanceof Error
          ? chainHistory.error.message
          : 'Không đọc được lịch sử trên chuỗi'
        : (() => {
            const failed = Object.values(chainHistory.data?.errors ?? {}).filter(Boolean)
            return `Dữ liệu trên chuỗi • nạp tiền, chi tiêu, điểm thưởng, chiến dịch, đơn F&B${
              chainHistory.data?.sessionsLive ? ', phiên máy' : ''
            }${failed.length ? ` • ${failed.length} tiệm đọc thiếu` : ''}`
          })()

  // Apply incoming deepLinkPayload or URL query params
  useEffect(() => {
    if (deepLinkPayload) {
      if (deepLinkPayload.category) {
        const mappedCat: HistoryCategoryKey =
          deepLinkPayload.category === 'machine_session'
            ? 'spending'
            : deepLinkPayload.category
        setActiveCategory(mappedCat)
      }
      if (deepLinkPayload.recordId) {
        setSearchQuery(deepLinkPayload.searchQuery ?? '')
        setSelectedRecordId(deepLinkPayload.recordId)
      } else if (deepLinkPayload.searchQuery !== undefined) {
        setSearchQuery(deepLinkPayload.searchQuery)
        setSelectedRecordId(null)
      } else if (deepLinkPayload.accountId) {
        setSearchQuery(deepLinkPayload.accountId)
        setSelectedRecordId(null)
      } else if (deepLinkPayload.deviceId) {
        setSearchQuery(deepLinkPayload.deviceId)
        setSelectedRecordId(null)
      } else {
        setSearchQuery('')
        setSelectedRecordId(null)
      }
      setStatusFilter('all')
      setCurrentPage(1)
      return
    }

    // Check URL search parameters on initial load / browser refresh
    if (typeof window !== 'undefined') {
      const params = appSearchParams()
      const rawCat = params.get('category') as HistoryCategoryKey | null
      const catParam: HistoryCategoryKey | null =
        rawCat === 'machine_session' ? 'spending' : rawCat
      const recParam = params.get('recordId')
      const qParam = recParam
        ? params.get('q')
        : params.get('q') || params.get('accountId') || params.get('deviceId')

      if (catParam && HISTORY_CATEGORIES.some((c) => c.key === catParam)) {
        setActiveCategory(catParam)
      }
      if (qParam) {
        setSearchQuery(qParam)
      }
      if (recParam) {
        setSelectedRecordId(recParam)
      }
    }
  }, [deepLinkPayload])

  // Sync URL query parameters when selectedRecordId or activeCategory changes so refresh preserves state
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!appPathname().startsWith('/history')) return
    const params = appSearchParams()
    if (activeCategory !== 'all') {
      params.set('category', activeCategory)
    } else {
      params.delete('category')
    }
    if (selectedRecordId) {
      params.set('recordId', selectedRecordId)
    } else {
      params.delete('recordId')
    }
    const qs = params.toString()
    pushAppRoute(qs ? `/history?${qs}` : '/history', true)
  }, [activeCategory, selectedRecordId])

  // Visible categories based on viewer's service permissions
  const visibleCategories = useMemo(() => {
    // Not on chain: technical tickets and the permission audit log.
    if (isChain) {
      return HISTORY_CATEGORIES.filter((cat) => cat.key !== 'ticket' && cat.key !== 'admin_audit')
    }
    if (dashboardAccess.viewerMode === 'vvp_owner') {
      return HISTORY_CATEGORIES
    }
    return HISTORY_CATEGORIES.filter((cat) => {
      if (cat.key === 'all' || cat.key === 'admin_audit') return true
      return cat.requiredServices.some((svc) => dashboardAccess.effectiveServices[svc])
    })
  }, [dashboardAccess, isChain])

  // Resolve currently selected record (by recordId or alias) + validate permission
  const resolvedSelection = useMemo<{
    record: GlobalHistoryRecord | null
    accessAllowed: boolean
    accessDeniedReason?: string
    outsideGlobalTimeframe: boolean
    notFoundId?: string
  }>(() => {
    if (!selectedRecordId) {
      return {
        record: null,
        accessAllowed: true,
        outsideGlobalTimeframe: false,
      }
    }
    const normalizedTarget = selectedRecordId.trim().toLowerCase()
    let matched =
      allLedgerRecords.find(
        (r) =>
          r.recordId.toLowerCase() === normalizedTarget ||
          r.aliases.some((a) => a.toLowerCase() === normalizedTarget),
      ) ?? null

    // Fallback synthesis if deep-linked from a dynamically created item (e.g., new campaign or custom transaction)
    if (!matched && !isChain && deepLinkPayload && deepLinkPayload.recordId === selectedRecordId) {
      const fallbackCat: Exclude<HistoryCategoryKey, 'all'> =
        deepLinkPayload.category === 'all' || deepLinkPayload.category === 'machine_session'
          ? 'spending'
          : deepLinkPayload.category
      const fallbackCatLabel =
        HISTORY_CATEGORIES.find((c) => c.key === fallbackCat)?.label ?? 'Chi tiêu'
      matched = {
        recordId: selectedRecordId,
        aliases: [selectedRecordId],
        category: fallbackCat,
        categoryLabel: fallbackCatLabel,
        timestamp: '31/10/2026 14:30',
        dateOnly: '31/10/2026',
        sortEpoch: Date.now(),
        storeId: deepLinkPayload.storeId ?? 'store-1',
        storeName: 'Game Zone Nguyễn Huệ',
        region: 'TP. Hồ Chí Minh',
        requiredService:
          fallbackCat === 'fnb_order'
            ? 'iqr'
            : fallbackCat === 'loyalty' || fallbackCat === 'campaign'
              ? 'loyalty'
              : 'machine_open',
        status: 'completed',
        statusLabel: 'Hoàn tất',
        sourceSystem: 'POS Thu ngân',
        accountCode: deepLinkPayload.accountId ?? 'KH001234',
        customerName: 'Nguyễn Minh Anh',
        deviceCode: deepLinkPayload.deviceId,
        summaryTitle: `Chi tiết giao dịch ${selectedRecordId} • ${deepLinkPayload.sourceLabel}`,
        summarySubtitle: `Tài khoản: ${deepLinkPayload.accountId ?? 'KH001234'}${deepLinkPayload.deviceId ? ` • Máy ${deepLinkPayload.deviceId}` : ''}`,
        timeline: [
          {
            time: '31/10/2026 14:30',
            title: `Ghi nhận bản ghi ${selectedRecordId} từ ${deepLinkPayload.sourceLabel}`,
            actor: deepLinkPayload.accountId ?? 'Hệ thống VVP',
            note: 'Bản ghi đã được đối soát và lưu trữ trên sổ cái lịch sử toàn cục',
            tone: 'cyan',
          },
        ],
        operationalModuleTarget: {
          page: deepLinkPayload.sourceModule,
          label: `Mở trong ${deepLinkPayload.sourceLabel}`,
        },
      }
    }

    if (!matched) {
      return {
        record: null,
        accessAllowed: true,
        outsideGlobalTimeframe: false,
        notFoundId: selectedRecordId,
      }
    }

    const permCheck = canAccess(matched)

    return {
      record: matched,
      accessAllowed: permCheck.allowed,
      accessDeniedReason: permCheck.reason,
      outsideGlobalTimeframe: !inTimeframe(matched),
    }
  }, [selectedRecordId, allLedgerRecords, dashboardAccess, filter, deepLinkPayload, isChain])

  // Align activeCategory if resolvedSelection.record belongs to a different category than activeCategory
  useEffect(() => {
    if (
      resolvedSelection.record &&
      activeCategory !== 'all' &&
      activeCategory !== resolvedSelection.record.category
    ) {
      setActiveCategory(resolvedSelection.record.category)
    }
  }, [resolvedSelection.record, activeCategory])

  // Records filtered by Role + Shop ID + Service Permission + Global Filter + Local History Filters
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const baseList =
      resolvedSelection.record &&
      !allLedgerRecords.some((r) => r.recordId === resolvedSelection.record?.recordId)
        ? [resolvedSelection.record, ...allLedgerRecords]
        : allLedgerRecords

    return baseList.filter((rec) => {
      // 1. Strict permission check
      const perm = canAccess(rec)
      if (!perm.allowed) return false

      // Always keep the currently selected deep-linked record visible in the table alongside its Detail Drawer
      const isCurrentlySelected =
        resolvedSelection.record?.recordId === rec.recordId
      if (isCurrentlySelected) {
        return true
      }

      // 2. Global Filter: Store & Region scope
      if (
        filter.selectedRegion !== 'Tất cả khu vực' &&
        rec.region !== filter.selectedRegion
      ) {
        return false
      }
      if (
        filter.selectedStoreId !== 'all' &&
        rec.storeId !== filter.selectedStoreId
      ) {
        return false
      }

      // 3. Global Filter: Timeframe
      if (!inTimeframe(rec)) {
        return false
      }

      // 4. Category filter
      if (activeCategory !== 'all' && rec.category !== activeCategory) {
        return false
      }

      // 5. Status filter
      if (statusFilter !== 'all' && rec.status !== statusFilter) {
        return false
      }

      // 6. Search query (by code, account, store, device, summary)
      if (q) {
        const haystack = [
          rec.recordId,
          ...rec.aliases,
          rec.storeName,
          rec.accountCode ?? '',
          rec.customerName ?? '',
          rec.deviceCode ?? '',
          rec.deviceName ?? '',
          rec.campaignName ?? '',
          rec.campaignCode ?? '',
          rec.fnbItemsSummary ?? '',
          rec.targetShopOwnerName ?? '',
          rec.walletAddress ?? '',
          rec.summaryTitle,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }

      return true
    })
  }, [
    allLedgerRecords,
    dashboardAccess,
    filter,
    activeCategory,
    statusFilter,
    searchQuery,
    resolvedSelection.record,
    isChain,
  ])

  // Category counts for quick pills
  const categoryCounts = useMemo(() => {
    const counts: Record<HistoryCategoryKey, number> = {
      all: 0,
      topup: 0,
      spending: 0,
      loyalty: 0,
      ticket: 0,
      campaign: 0,
      machine_session: 0,
      fnb_order: 0,
      admin_audit: 0,
    }

    for (const rec of allLedgerRecords) {
      if (!canAccess(rec).allowed) continue
      if (
        filter.selectedRegion !== 'Tất cả khu vực' &&
        rec.region !== filter.selectedRegion
      ) {
        continue
      }
      if (
        filter.selectedStoreId !== 'all' &&
        rec.storeId !== filter.selectedStoreId
      ) {
        continue
      }
      if (!inTimeframe(rec)) continue
      counts.all += 1
      counts[rec.category] += 1
    }
    return counts
  }, [allLedgerRecords, dashboardAccess, filter, isChain])

  // Server-style pagination
  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredRecords.slice(start, start + pageSize)
  }, [filteredRecords, safePage])

  // If a deep-linked record is in filteredRecords, ensure its page is selected
  useEffect(() => {
    if (!resolvedSelection.record) return
    const idx = filteredRecords.findIndex(
      (r) => r.recordId === resolvedSelection.record?.recordId,
    )
    if (idx >= 0) {
      const targetPage = Math.floor(idx / pageSize) + 1
      setCurrentPage(targetPage)
    }
  }, [resolvedSelection.record, filteredRecords])

  // Export CSV respecting current filter & permissions
  const handleExportCSV = () => {
    const headers = [
      'Thoi gian',
      'Ma ban ghi',
      'Loai lich su',
      'Tiem',
      'Khu vuc',
      'Tai khoan / Doi tuong',
      'May tram',
      'Noi dung chi tiet',
      'Tien nap (VND)',
      'Chi tieu / Don hang (VND)',
      'Bien dong diem',
      'Trang thai',
      'Nguon du lieu',
    ]
    const rows = filteredRecords.map((r) => [
      `"${r.timestamp}"`,
      `"${r.recordId}"`,
      `"${r.categoryLabel}"`,
      `"${r.storeName}"`,
      `"${r.region}"`,
      `"${maskCustomerPII(r.customerName ?? r.targetShopOwnerName)} (${maskAccountCodePII(r.accountCode) || (r.walletAddress ? shortenWalletAddress(r.walletAddress) : '—')})"`,
      `"${r.deviceCode ?? '—'}"`,
      `"${r.summaryTitle.replace(/"/g, '""')}"`,
      r.topupAmountVND ?? '',
      r.spendingAmountVND ?? '',
      r.pointsDelta ?? '',
      `"${r.statusLabel}"`,
      `"${r.sourceSystem}"`,
    ])
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `vvp-lich-su-${activeCategory}-${filter.timeframe}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const renderStatusBadge = (status: HistoryUnifiedStatus, label: string) => {
    const toneClass =
      status === 'completed'
        ? 'bg-[#E0F7FA] text-[#0891B2] border-[#67E8F9]'
        : status === 'processing'
          ? 'bg-[#E0F7FA]/80 text-[#06B6D4] border-[#67E8F9]'
          : status === 'pending'
            ? 'bg-[#FFF3DB] text-[#D97706] border-[#FFD08A]'
            : 'bg-white/85 text-[#64748B] border-white'
    const dotClass =
      status === 'completed' || status === 'processing'
        ? 'bg-[#06B6D4]'
        : status === 'pending'
          ? 'bg-[#FFAA24]'
          : 'bg-[#94A3B8]'

    return (
      <span
        className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${toneClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
        <span>{label}</span>
      </span>
    )
  }

  const hasDetailOpen = Boolean(selectedRecordId)

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-16 space-y-6 relative z-10 text-[#243746]">
      {/* =================================================================== */}
      {/* 1. HEADER, BACK NAVIGATION & SHARED GLOBAL FILTER                   */}
      {/* =================================================================== */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[0.08em] uppercase text-[#06B6D4]">
              <button
                type="button"
                onClick={() => onBackToOverview('sec-tongquan')}
                className="text-[#64748B] hover:text-[#06B6D4] transition cursor-pointer"
              >
                VVP
              </button>
              <span className="text-[#64748B]">•</span>
              <span>LỊCH SỬ</span>
            </div>

            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              Lịch sử
            </h1>
            <p className="text-[13.5px] text-[#64748B] font-medium mt-1">
              Tra cứu hoạt động và giao dịch trên hệ thống
            </p>
            {chainStatus && (
              <p className="text-[12px] text-[#06B6D4] font-semibold mt-1">{chainStatus}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center w-full lg:w-auto justify-between lg:justify-end">
            {deepLinkPayload && onReturnToPreviousModule && (
              <button
                type="button"
                onClick={onReturnToPreviousModule}
                className="ref-date-pill px-4 py-2 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA]/90 transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>← Quay lại {deepLinkPayload.sourceLabel}</span>
              </button>
            )}

            <TopDateFilterBar
              value={filter}
              onChange={(next) => {
                updateFilter(next)
                setCurrentPage(1)
              }}
            />
          </div>
        </div>

        {/* Shared Global Analytics Filter (Scope, Region, Store, Compare) */}
        <GlobalAnalyticsFilter
          value={filter}
          onChange={(next) => {
            updateFilter(next)
            setCurrentPage(1)
          }}
        />
      </div>

      {/* =================================================================== */}
      {/* 2. UNIFIED HISTORY FILTER BAR (CATEGORY, STATUS, SEARCH, EXPORT)    */}
      {/* =================================================================== */}
      <section ref={filterSectionRef} className="ref-glass-card p-4 sm:p-5 space-y-4">
        {/* Category Pills Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {visibleCategories.map((cat) => {
            const isSelected = activeCategory === cat.key
            const count = categoryCounts[cat.key] ?? 0
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.key)
                  setCurrentPage(1)
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'ref-time-pill-active text-white'
                    : 'ref-date-pill text-[#64748B] hover:text-[#243746]'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10.5px] tabular-nums ${
                    isSelected
                      ? 'bg-white/25 text-white'
                      : 'bg-[#E0F7FA]/90 text-[#06B6D4]'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Controls Row: Category Select + Status Select + Search Input + Export */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center pt-1 border-t border-white/75">
          {/* Category Dropdown */}
          <div className="lg:col-span-3">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
              Loại lịch sử
            </label>
            <select
              value={activeCategory}
              onChange={(e) => {
                setActiveCategory(e.target.value as HistoryCategoryKey)
                setCurrentPage(1)
              }}
              className="w-full ref-filter-select px-3.5 py-2 min-h-[40px] text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
            >
              {visibleCategories.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label} ({categoryCounts[cat.key] ?? 0})
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="lg:col-span-3">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
              Trạng thái
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | HistoryUnifiedStatus)
                setCurrentPage(1)
              }}
              className="w-full ref-filter-select px-3.5 py-2 min-h-[40px] text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="completed">Thành công / Hoàn tất</option>
              <option value="processing">Đang xử lý / Đang hoạt động</option>
              <option value="pending">Chờ xử lý / Quá hạn / Lên lịch</option>
              <option value="cancelled">Đã hủy / Từ chối / Lỗi</option>
            </select>
          </div>

          {/* Search Input */}
          <div className="lg:col-span-4">
            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
              Tìm kiếm nhanh
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Tìm theo mã, tài khoản, tiệm hoặc máy..."
                className="w-full ref-filter-select pl-3.5 pr-8 py-2 min-h-[40px] text-xs font-semibold text-[#243746] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B] hover:text-[#243746] cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Export Button */}
          <div className="lg:col-span-2 flex flex-col justify-end h-full">
            <span className="hidden lg:block text-[10.5px] font-bold uppercase tracking-wider text-transparent mb-1 select-none">
              Xuất
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              className="w-full ref-date-pill px-4 py-2 min-h-[40px] rounded-full text-xs font-extrabold text-[#243746] hover:text-[#06B6D4] transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <svg className="w-4 h-4 text-[#06B6D4]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
              <span>Xuất dữ liệu</span>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. MAIN CONTENT: RESPONSIVE TABLE / MOBILE CARDS + DETAIL DRAWER    */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / MAIN COLUMN: TABLE (Desktop) & CARDS (Mobile) */}
        <div className={hasDetailOpen ? 'lg:col-span-7 space-y-4' : 'lg:col-span-12 space-y-4'}>
          <section className="ref-glass-card overflow-hidden">
            {/* Table Header Summary */}
            <div className="px-5 py-3.5 border-b border-[#CBD5E1]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-[#243746]">
                  {HISTORY_CATEGORIES.find((c) => c.key === activeCategory)?.label}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px] tabular-nums">
                  {filteredRecords.length} bản ghi
                </span>
              </div>
              <span className="text-[11px] text-[#64748B]">
                Kỳ lọc: <strong className="text-[#243746]">{tfSummary.label}</strong> • Sắp xếp: Mới nhất trước
              </span>
            </div>

            {/* DESKTOP DYNAMIC TABLE */}
            <div className="hidden md:block">
              <ResponsiveTableContainer>
                <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#CBD5E1]/75 bg-white/55 text-[11px] font-bold text-[#64748B]">
                      {activeCategory === 'topup' && (
                        <>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Mã giao dịch</th>
                          <th className="py-3.5 px-4">Tài khoản</th>
                          <th className="py-3.5 px-4">Tiệm phát sinh</th>
                          <th className="py-3.5 px-4 text-right">Số tiền (VND)</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'spending' && (
                        <>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Tài khoản</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Loại dịch vụ</th>
                          <th className="py-3.5 px-4 text-right">Số tiền (VND)</th>
                          <th className="py-3.5 px-4">Phương thức thanh toán</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'loyalty' && (
                        <>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Mã giao dịch</th>
                          <th className="py-3.5 px-4">Tài khoản</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Loại biến động</th>
                          <th className="py-3.5 px-4 text-right">Số điểm</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'ticket' && (
                        <>
                          <th className="py-3.5 px-4">Mã ticket</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Máy</th>
                          <th className="py-3.5 px-4">Loại lỗi</th>
                          <th className="py-3.5 px-4">Người báo</th>
                          <th className="py-3.5 px-4">Người xử lý</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'campaign' && (
                        <>
                          <th className="py-3.5 px-4">Tên chiến dịch</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Loại</th>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Hành động</th>
                          <th className="py-3.5 px-4">Người thực hiện</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'machine_session' && (
                        <>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Mã phiên</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Máy trạm</th>
                          <th className="py-3.5 px-4">Tài khoản</th>
                          <th className="py-3.5 px-4">Tựa game / Sự kiện</th>
                          <th className="py-3.5 px-4 text-right">Thời lượng &amp; Phí</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'fnb_order' && (
                        <>
                          <th className="py-3.5 px-4">Mã đơn</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Sản phẩm</th>
                          <th className="py-3.5 px-4 text-right">Số tiền (VND)</th>
                          <th className="py-3.5 px-4">Trạng thái đơn hàng</th>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'admin_audit' && (
                        <>
                          <th className="py-3.5 px-4">Tài khoản</th>
                          <th className="py-3.5 px-4">Ví</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Quyền được thay đổi</th>
                          <th className="py-3.5 px-4">Người thực hiện</th>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                      {activeCategory === 'all' && (
                        <>
                          <th className="py-3.5 px-4">Thời gian</th>
                          <th className="py-3.5 px-4">Mã bản ghi</th>
                          <th className="py-3.5 px-4">Loại lịch sử</th>
                          <th className="py-3.5 px-4">Tiệm</th>
                          <th className="py-3.5 px-4">Tài khoản / Máy</th>
                          <th className="py-3.5 px-4">Nội dung &amp; Giá trị</th>
                          <th className="py-3.5 px-4">Trạng thái</th>
                          <th className="py-3.5 px-4 text-right">Chi tiết</th>
                        </>
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#CBD5E1]/70">
                    {paginatedRecords.map((rec) => {
                      const isSelected =
                        resolvedSelection.record?.recordId === rec.recordId
                      return (
                        <tr
                          key={rec.recordId}
                          onClick={() => setSelectedRecordId(rec.recordId)}
                          className={`border-b border-[#CBD5E1]/65 transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#E0F7FA]/85'
                              : 'hover:bg-white/70 odd:bg-white/25 even:bg-white/50'
                          }`}
                        >
                          {/* 1. TOPUP COLUMNS */}
                          {activeCategory === 'topup' && (
                            <>
                              <td className="py-3.5 px-4 font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {maskCustomerPII(rec.customerName)}
                                </div>
                                <div className="text-[11px] font-mono text-[#64748B]">
                                  {maskAccountCodePII(rec.accountCode)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                                +{formatVNNumber(rec.topupAmountVND ?? 0)} đ
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 2. SPENDING COLUMNS */}
                          {activeCategory === 'spending' && (
                            <>
                              <td className="py-3.5 px-4 font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {maskCustomerPII(rec.customerName)}
                                </div>
                                <div className="text-[11px] font-mono text-[#64748B]">
                                  {maskAccountCodePII(rec.accountCode)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-[#243746]">
                                {rec.serviceTypeLabel ?? 'Giờ chơi'}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold text-[#243746] tabular-nums whitespace-nowrap">
                                {formatVNNumber(rec.spendingAmountVND ?? 0)} đ
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B]">
                                {rec.paymentMethod ?? 'Ví chính (VND)'}
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 3. LOYALTY COLUMNS */}
                          {activeCategory === 'loyalty' && (
                            <>
                              <td className="py-3.5 px-4 font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-[#243746] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {maskCustomerPII(rec.customerName)}
                                </div>
                                <div className="text-[11px] font-mono text-[#64748B]">
                                  {maskAccountCodePII(rec.accountCode)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    rec.pointActionType === 'Phát hành' || rec.pointActionType === 'Điều chỉnh'
                                      ? 'bg-[#E0F7FA] text-[#06B6D4]'
                                      : 'bg-[#FFF3DB] text-[#D97706]'
                                  }`}
                                >
                                  {rec.pointActionType ?? 'Phát hành'}
                                </span>
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-extrabold tabular-nums whitespace-nowrap ${
                                  (rec.pointsDelta ?? 0) >= 0 ? 'text-[#06B6D4]' : 'text-[#FFAA24]'
                                }`}
                              >
                                {(rec.pointsDelta ?? 0) >= 0 ? '+' : ''}
                                {formatVNNumber(rec.pointsDelta ?? 0)} điểm
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 4. TICKET COLUMNS */}
                          {activeCategory === 'ticket' && (
                            <>
                              <td className="py-3.5 px-4 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-[#243746] whitespace-nowrap">
                                {rec.deviceCode}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-[#243746]">
                                {rec.issueCategoryLabel}
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B]">
                                {rec.reporterName}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.assigneeName}
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 5. CAMPAIGN COLUMNS */}
                          {activeCategory === 'campaign' && (
                            <>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">{rec.campaignName}</div>
                                <div className="text-[10.5px] font-mono text-[#06B6D4]">{rec.recordId}</div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] text-[11px] font-bold whitespace-nowrap">
                                  {rec.campaignTypeLabel}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.campaignActionLabel}
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B]">
                                {rec.actorName}
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 6. MACHINE & PLAY SESSION COLUMNS */}
                          {activeCategory === 'machine_session' && (
                            <>
                              <td className="py-3.5 px-4 font-bold text-[#243746] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-mono font-bold text-[#243746]">
                                  {rec.deviceCode}
                                </div>
                                {rec.hardwareSpec && (
                                  <div className="text-[10.5px] text-[#64748B]">
                                    {rec.hardwareSpec}
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-[#243746]">
                                  {maskCustomerPII(rec.customerName)}
                                </div>
                                <div className="text-[10.5px] font-mono text-[#64748B]">
                                  {rec.accountCode}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {rec.gameTitle ?? rec.sessionEventLabel ?? 'Phiên chơi PC'}
                                </div>
                                <div className="text-[10.5px] text-[#64748B]">
                                  {rec.sessionEventLabel}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                                <div className="font-extrabold text-[#06B6D4]">
                                  {rec.durationMinutes ?? 0} phút
                                </div>
                                {rec.spendingAmountVND !== undefined && (
                                  <div className="text-[10.5px] font-bold text-[#243746]">
                                    {formatVNNumber(rec.spendingAmountVND)} đ
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 7. F&B ORDER COLUMNS */}
                          {activeCategory === 'fnb_order' && (
                            <>
                              <td className="py-3.5 px-4 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-[#243746]">{rec.storeName}</div>
                                <div className="text-[10.5px] font-mono text-[#64748B]">
                                  Máy {rec.deviceCode} • {maskCustomerPII(rec.customerName)}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-bold text-[#243746]">
                                {rec.fnbItemsSummary}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold text-[#FFAA24] tabular-nums whitespace-nowrap">
                                {formatVNNumber(rec.spendingAmountVND ?? 0)} đ
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 8. ADMIN AUDIT COLUMNS */}
                          {activeCategory === 'admin_audit' && (
                            <>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {rec.targetShopOwnerName}
                                </div>
                                <div className="text-[10.5px] font-mono text-[#64748B]">
                                  {rec.recordId}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-[#06B6D4] font-bold whitespace-nowrap">
                                {shortenWalletAddress(rec.walletAddress ?? '')}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">{rec.serviceTypeLabel}</div>
                                <div className="text-[11px] text-[#64748B] truncate max-w-xs">
                                  {rec.permissionsAfter}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B]">
                                {rec.actorName}
                              </td>
                              <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Xem →
                                </span>
                              </td>
                            </>
                          )}

                          {/* 9. ALL ACTIVITIES UNIFIED COLUMNS */}
                          {activeCategory === 'all' && (
                            <>
                              <td className="py-3.5 px-4 font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                                {rec.timestamp}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                                {rec.recordId}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className="px-2.5 py-0.5 rounded-full bg-white/85 border border-white text-[#243746] font-bold text-[11px]">
                                  {rec.categoryLabel}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-[#243746]">
                                {rec.storeName}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">
                                  {rec.customerName
                                    ? maskCustomerPII(rec.customerName)
                                    : rec.targetShopOwnerName ?? rec.deviceCode ?? 'Hệ thống'}
                                </div>
                                <div className="text-[10.5px] font-mono text-[#64748B]">
                                  {[
                                    rec.accountCode ? maskAccountCodePII(rec.accountCode) : null,
                                    rec.deviceCode,
                                    rec.walletAddress ? shortenWalletAddress(rec.walletAddress) : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-bold text-[#243746]">{rec.summaryTitle}</div>
                                <div className="text-[11px] font-semibold mt-0.5 flex flex-wrap items-center gap-2">
                                  {rec.topupAmountVND !== undefined && (
                                    <span className="text-[#06B6D4] font-extrabold">
                                      Nạp: +{formatVNNumber(rec.topupAmountVND)} đ
                                    </span>
                                  )}
                                  {rec.spendingAmountVND !== undefined && (
                                    <span className="text-[#243746] font-extrabold">
                                      Giá trị: {formatVNNumber(rec.spendingAmountVND)} đ
                                    </span>
                                  )}
                                  {rec.pointsDelta !== undefined && rec.pointsDelta !== 0 && (
                                    <span className="text-[#FFAA24] font-extrabold">
                                      {rec.pointsDelta > 0 ? '+' : ''}
                                      {formatVNNumber(rec.pointsDelta)} điểm
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                {renderStatusBadge(rec.status, rec.statusLabel)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                                  Chi tiết →
                                </span>
                              </td>
                            </>
                          )}
                        </tr>
                      )
                    })}

                    {paginatedRecords.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-xs text-[#64748B]">
                          Không có bản ghi lịch sử nào khớp với bộ lọc và quyền truy cập hiện tại.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ResponsiveTableContainer>
            </div>

            {/* MOBILE CARD LIST (Clean, compact cards — tap to open detail) */}
            <div className="md:hidden p-3.5 space-y-2.5 bg-white/30">
              {paginatedRecords.map((rec) => {
                const isSelected = resolvedSelection.record?.recordId === rec.recordId
                return (
                  <button
                    key={rec.recordId}
                    type="button"
                    onClick={() => setSelectedRecordId(rec.recordId)}
                    className={`w-full text-left p-4 rounded-2xl border space-y-2 transition cursor-pointer shadow-[0_2px_10px_rgba(36,55,70,0.04)] ${
                      isSelected
                        ? 'bg-[#E0F7FA]/90 border-[#06B6D4] ring-1 ring-[#06B6D4]/40'
                        : 'bg-white/80 border-[#CBD5E1]/85 hover:bg-white hover:border-[#06B6D4]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#CBD5E1]/50">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] border border-[#A5F3FC] text-[10.5px] font-bold text-[#06B6D4]">
                          {rec.categoryLabel}
                        </span>
                        <span className="font-mono text-xs font-extrabold text-[#243746]">
                          {rec.recordId}
                        </span>
                      </div>
                      {renderStatusBadge(rec.status, rec.statusLabel)}
                    </div>

                    <div className="font-extrabold text-xs text-[#243746]">
                      {rec.summaryTitle}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                      <span>{rec.storeName}</span>
                      <span className="tabular-nums font-semibold">{rec.timestamp}</span>
                    </div>

                    {(rec.topupAmountVND !== undefined ||
                      rec.spendingAmountVND !== undefined ||
                      rec.pointsDelta !== undefined) && (
                      <div className="pt-1.5 border-t border-[#CBD5E1]/40 flex items-center justify-between gap-3 text-xs font-extrabold">
                        <div className="flex items-center gap-3">
                          {rec.topupAmountVND !== undefined && (
                            <span className="text-[#06B6D4]">
                              +{formatVNNumber(rec.topupAmountVND)} đ
                            </span>
                          )}
                          {rec.spendingAmountVND !== undefined && (
                            <span className="text-[#243746]">
                              {formatVNNumber(rec.spendingAmountVND)} đ
                            </span>
                          )}
                          {rec.pointsDelta !== undefined && rec.pointsDelta !== 0 && (
                            <span className="text-[#FFAA24]">
                              {rec.pointsDelta > 0 ? '+' : ''}
                              {formatVNNumber(rec.pointsDelta)} điểm
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-[#06B6D4]">
                          Chi tiết →
                        </span>
                      </div>
                    )}
                  </button>
                )
              })}

              {paginatedRecords.length === 0 && (
                <div className="p-8 text-center text-xs text-[#64748B]">
                  Không có bản ghi lịch sử nào khớp với bộ lọc hiện tại.
                </div>
              )}

              {/* Mobile Quick Return to Filter Bar */}
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={scrollToFilterBar}
                  className="ref-date-pill px-4 py-2 rounded-full text-xs font-extrabold text-[#06B6D4] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>↑ Quay lại bộ lọc</span>
                </button>
              </div>
            </div>

            {/* Pagination Footer */}
            <div className="px-5 py-3.5 border-t border-[#CBD5E1]/70 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
              <span>
                Hiển thị{' '}
                <strong className="text-[#243746]">
                  {filteredRecords.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{' '}
                  {Math.min(safePage * pageSize, filteredRecords.length)}
                </strong>{' '}
                trên tổng số <strong className="text-[#06B6D4]">{filteredRecords.length}</strong> bản ghi
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-full ref-date-pill flex items-center justify-center font-bold text-[#243746] disabled:opacity-40 cursor-pointer"
                >
                  ‹
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, idx) => idx + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      className={`w-8 h-8 rounded-full font-extrabold tabular-nums text-xs transition cursor-pointer ${
                        safePage === pageNum
                          ? 'ref-time-pill-active text-white'
                          : 'ref-date-pill text-[#243746]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="w-8 h-8 rounded-full ref-date-pill flex items-center justify-center font-bold text-[#243746] disabled:opacity-40 cursor-pointer"
                >
                  ›
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* ================================================================= */}
        {/* RIGHT COLUMN (DESKTOP DRAWER) & BRIGHT BOTTOM SHEET (MOBILE)      */}
        {/* ================================================================= */}
        {hasDetailOpen && (
          <>
            {/* Mobile bright frosted backdrop */}
            <div
              onClick={() => setSelectedRecordId(null)}
              className="fixed inset-0 z-[120] bg-[#F5F9FD]/65 backdrop-blur-sm lg:hidden"
            />
            <aside className="fixed inset-x-0 bottom-0 z-[130] max-h-[88vh] overflow-y-auto p-3 sm:p-4 bg-[#F5F9FD]/95 backdrop-blur-xl rounded-t-3xl border-t-2 border-white shadow-[0_-16px_40px_rgba(15,35,65,0.18)] lg:static lg:z-auto lg:max-h-none lg:p-0 lg:bg-transparent lg:backdrop-blur-none lg:rounded-none lg:border-none lg:shadow-none lg:col-span-5 lg:sticky lg:top-20 space-y-4">
              <div className="ref-glass-card p-5 sm:p-6 border-2 border-[#67E8F9]/90 space-y-5 text-xs text-[#243746]">
                {/* Top Action Bar inside Drawer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/80">
                  <div className="flex items-center gap-2">
                    {deepLinkPayload && onReturnToPreviousModule ? (
                      <button
                        type="button"
                        onClick={onReturnToPreviousModule}
                        className="ref-date-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer inline-flex items-center gap-1"
                      >
                        <span>← Quay lại {deepLinkPayload.sourceLabel}</span>
                      </button>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-extrabold text-[11px]">
                        CHI TIẾT BẢN GHI LỊCH SỬ
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(null)}
                    className="ref-date-pill px-3.5 py-1.5 rounded-full text-xs font-bold text-[#64748B] hover:text-[#243746] cursor-pointer"
                  >
                    Đóng chi tiết ✕
                  </button>
                </div>

                {/* CASE 1: NOT FOUND */}
                {resolvedSelection.notFoundId && (
                  <div className="ref-glass-card p-5 text-center space-y-2 border border-[#FFD08A]">
                    <div className="text-sm font-extrabold text-[#D97706]">
                      Không tìm thấy bản ghi "{resolvedSelection.notFoundId}"
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Mã bản ghi không tồn tại trên hệ thống hoặc đã bị nhập sai định dạng.
                    </p>
                  </div>
                )}

                {/* CASE 2: PERMISSION DENIED */}
                {resolvedSelection.record && !resolvedSelection.accessAllowed && (
                  <div className="ref-glass-card p-5 space-y-3 border border-rose-200">
                    <div className="flex items-center gap-2 text-rose-600 font-extrabold text-sm">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      <span>Từ chối truy cập bản ghi #{resolvedSelection.record.recordId}</span>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      {resolvedSelection.accessDeniedReason}
                    </p>
                  </div>
                )}

                {/* CASE 3: AUTHORIZED RECORD DETAIL */}
                {resolvedSelection.record && resolvedSelection.accessAllowed && (
                  <>
                    {/* Out-of-timeframe transparent notice (Rule 3) */}
                    {resolvedSelection.outsideGlobalTimeframe && (
                      <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] font-bold text-[11.5px] flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#FFAA24] shrink-0" />
                        <span>
                          Bản ghi phát sinh ngày {resolvedSelection.record.dateOnly} (nằm ngoài kỳ "{tfSummary.label}" đang chọn trên Global Filter).
                        </span>
                      </div>
                    )}

                    {/* Title & Status */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                          {resolvedSelection.record.categoryLabel} • {resolvedSelection.record.recordId}
                        </span>
                        {renderStatusBadge(
                          resolvedSelection.record.status,
                          resolvedSelection.record.statusLabel,
                        )}
                      </div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#243746] leading-snug">
                        {resolvedSelection.record.summaryTitle}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {resolvedSelection.record.summarySubtitle}
                      </p>
                    </div>

                    {/* Key-Value Metadata Grid (Only renders fields with data) */}
                    <div className="ref-glass-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border border-white">
                      <div>
                        <span className="text-[10.5px] text-[#64748B] block">Mã bản ghi duy nhất</span>
                        <span className="font-mono font-extrabold text-[#06B6D4] text-xs">
                          {resolvedSelection.record.recordId}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-[#64748B] block">Thời gian ghi nhận</span>
                        <span className="font-bold text-[#243746] tabular-nums">
                          {resolvedSelection.record.timestamp}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-[#64748B] block">Tiệm &amp; Khu vực</span>
                        <span className="font-bold text-[#243746]">
                          {resolvedSelection.record.storeName} ({resolvedSelection.record.region})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10.5px] text-[#64748B] block">Hệ thống nguồn</span>
                        <span className="font-bold text-[#06B6D4]">
                          {resolvedSelection.record.sourceSystem}
                        </span>
                      </div>

                      {resolvedSelection.record.customerName && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Tài khoản liên quan</span>
                          <span className="font-bold text-[#243746]">
                            {maskCustomerPII(resolvedSelection.record.customerName)}{' '}
                            {resolvedSelection.record.accountCode
                              ? `(${maskAccountCodePII(resolvedSelection.record.accountCode)})`
                              : ''}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.deviceCode && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Máy trạm</span>
                          <span className="font-mono font-bold text-[#243746]">
                            {resolvedSelection.record.deviceCode}{' '}
                            {resolvedSelection.record.zoneName
                              ? `• ${resolvedSelection.record.zoneName}`
                              : ''}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.topupAmountVND !== undefined && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Số tiền nạp ví</span>
                          <span className="font-extrabold text-[#06B6D4] text-sm tabular-nums">
                            +{formatVNNumber(resolvedSelection.record.topupAmountVND)} VND
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.spendingAmountVND !== undefined && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Giá trị giao dịch</span>
                          <span className="font-extrabold text-[#243746] text-sm tabular-nums">
                            {formatVNNumber(resolvedSelection.record.spendingAmountVND)} VND
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.pointsDelta !== undefined &&
                        resolvedSelection.record.pointsDelta !== 0 && (
                          <div>
                            <span className="text-[10.5px] text-[#64748B] block">Biến động điểm Loyalty</span>
                            <span className="font-extrabold text-[#FFAA24] text-sm tabular-nums">
                              {resolvedSelection.record.pointsDelta > 0 ? '+' : ''}
                              {formatVNNumber(resolvedSelection.record.pointsDelta)} điểm
                            </span>
                          </div>
                        )}

                      {resolvedSelection.record.paymentMethod && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Phương thức / Kênh</span>
                          <span className="font-bold text-[#243746]">
                            {resolvedSelection.record.paymentMethod}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.gameTitle && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Tựa game / Ứng dụng</span>
                          <span className="font-extrabold text-[#06B6D4]">
                            {resolvedSelection.record.gameTitle}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.durationMinutes !== undefined && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Thời lượng phiên chơi</span>
                          <span className="font-extrabold text-[#243746] tabular-nums">
                            {resolvedSelection.record.durationMinutes} phút
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.hardwareSpec && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Cấu hình máy trạm</span>
                          <span className="font-mono font-bold text-[#243746]">
                            {resolvedSelection.record.hardwareSpec}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.fnbItemsSummary && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Chi tiết món F&amp;B</span>
                          <span className="font-bold text-[#243746]">
                            {resolvedSelection.record.fnbItemsSummary}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.campaignName && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Chiến dịch liên quan</span>
                          <span className="font-bold text-[#06B6D4]">
                            {resolvedSelection.record.campaignName} ({resolvedSelection.record.campaignTypeLabel})
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.issueCategoryLabel && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Nhóm sự cố kỹ thuật</span>
                          <span className="font-bold text-[#243746]">
                            {resolvedSelection.record.issueCategoryLabel} ({resolvedSelection.record.priorityLabel})
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.reporterName && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Người báo cáo</span>
                          <span className="font-bold text-[#243746]">
                            {resolvedSelection.record.reporterName}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.assigneeName && (
                        <div>
                          <span className="text-[10.5px] text-[#64748B] block">Kỹ thuật viên xử lý</span>
                          <span className="font-bold text-[#06B6D4]">
                            {resolvedSelection.record.assigneeName}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.slaStatusText && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Cam kết SLA</span>
                          <span className="font-bold text-[#243746]">
                            {resolvedSelection.record.slaStatusText}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.walletAddress && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Địa chỉ ví liên kết</span>
                          <span className="font-mono font-bold text-[#06B6D4] break-all">
                            {isRootOwner
                              ? resolvedSelection.record.walletAddress
                              : shortenWalletAddress(resolvedSelection.record.walletAddress)}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.permissionsBefore && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Quyền trước thay đổi</span>
                          <span className="font-semibold text-[#64748B]">
                            {resolvedSelection.record.permissionsBefore}
                          </span>
                        </div>
                      )}

                      {resolvedSelection.record.permissionsAfter && (
                        <div className="sm:col-span-2">
                          <span className="text-[10.5px] text-[#64748B] block">Quyền sau thay đổi</span>
                          <span className="font-bold text-[#0891B2]">
                            {resolvedSelection.record.permissionsAfter}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Ticket Evidence / Logs if present */}
                    {resolvedSelection.record.evidenceList &&
                      resolvedSelection.record.evidenceList.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-xs font-extrabold text-[#243746]">
                            Dữ liệu đính kèm &amp; Nhật ký kỹ thuật
                          </h3>
                          <div className="space-y-2">
                            {resolvedSelection.record.evidenceList.map((ev, idx) => (
                              <div
                                key={idx}
                                className="ref-glass-card p-3 border border-white space-y-1"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-bold text-[#06B6D4]">{ev.title}</span>
                                  <span className="text-[#64748B] tabular-nums">{ev.timestamp}</span>
                                </div>
                                <p className="text-[11px] font-mono text-[#243746] break-words">
                                  {ev.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Timeline of Events */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-extrabold text-[#243746]">
                        Timeline xử lý &amp; Lịch sử trạng thái
                      </h3>
                      <div className="space-y-2">
                        {resolvedSelection.record.timeline.map((step, idx) => (
                          <div
                            key={idx}
                            className="ref-glass-card p-3.5 border border-white flex items-start gap-3"
                          >
                            <span
                              className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                                step.tone === 'orange'
                                  ? 'bg-[#FFAA24]'
                                  : step.tone === 'cyan'
                                    ? 'bg-[#06B6D4]'
                                    : 'bg-[#64748B]'
                              }`}
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-bold text-[#243746]">{step.title}</span>
                                <span className="text-[10.5px] font-semibold text-[#64748B] tabular-nums">
                                  {step.time}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#06B6D4] font-semibold">
                                Thực hiện: {step.actor}
                              </div>
                              {step.note && (
                                <p className="text-[11px] text-[#64748B] pt-0.5">{step.note}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Read-only Audit Notice + Link to Operational Module */}
                    <div className="pt-3 border-t border-white/80 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#64748B]">
                        Bản ghi lịch sử bất biến (Chỉ xem)
                      </span>
                      {resolvedSelection.record.operationalModuleTarget &&
                        onNavigatePage &&
                        (resolvedSelection.record.operationalModuleTarget.page === 'settings'
                          ? dashboardAccess.viewerMode === 'vvp_owner'
                          : dashboardAccess.allowedPages.includes(
                              resolvedSelection.record.operationalModuleTarget.page,
                            )) && (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigatePage(
                                resolvedSelection.record!.operationalModuleTarget!.page,
                              )
                            }
                            className="px-4 py-2 rounded-full ref-time-pill-active text-white font-extrabold text-xs cursor-pointer"
                          >
                            {resolvedSelection.record.operationalModuleTarget.label} →
                          </button>
                        )}
                    </div>
                  </>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  )
}
