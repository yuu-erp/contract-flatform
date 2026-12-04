import React, { useEffect, useMemo, useState } from 'react'
import { MiniSparkline } from './crystal-graphics'
import { AnimatedValue, ResponsiveTableContainer } from './glass-primitives'
import {
  DEFAULT_GLOBAL_FILTER_STATE,
  getFilterTimeframeSummary,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import {
  type ChartGranularity,
  formatVNNumber,
  REGIONS,
} from './growth-mock-data'
import { navigateToGlobalHistory } from './history-mock-data'
import {
  type LoyaltyTrendPoint,
  type LoyaltyWalletTab,
  type StoreLoyaltyRecord,
  type WalletTransactionRecord,
} from './loyalty-mock-data'
import type { ChainTimeframe } from './mock-data'
import { buildChainLoyaltyView, type LoyaltyMetrics } from '@/contracts/chain-loyalty'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainLoyalty } from '@/hooks/useChainLoyalty'

interface LoyaltyAnalyticsPageProps {
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: (next: GlobalAnalyticsFilterState) => void
  /**
   * On-chain branches in the filter scope (store / region / system). When set,
   * every figure on the page comes from the branches' LoyaltySystem contracts
   * instead of the mock data. `undefined` while the directory loads / no chain.
   */
  chainStores?: ChainStore[]
  /** Period for chain reads (custom ranges fall back to the dashboard timeframe). */
  chainTimeframe?: ChainTimeframe
}

function formatAxis(value: number) {
  const units: [number, string][] = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ]
  for (const [size, unit] of units) {
    if (value >= size) return `${(value / size).toFixed(1).replace(/\.0$/, '')}${unit}`
  }
  return String(Math.round(value))
}

/** Tick label at svg row `y` for a chart drawn as y = base - value / max * span. */
function axisAt(max: number, base: number, span: number, y: number) {
  return formatAxis((max * (base - y)) / span)
}

const EMPTY_TREND_POINT: LoyaltyTrendPoint = {
  label: '—',
  dateFull: 'Đang tải dữ liệu',
  depositVND: 0,
  prevDepositVND: 0,
  spendVND: 0,
  prevSpendVND: 0,
  mainBalanceVND: 0,
  issuedPoints: 0,
  prevIssuedPoints: 0,
  redeemedPoints: 0,
  prevRedeemedPoints: 0,
  rewardBalancePoints: 0,
  activeUsersCurrent: 0,
  activeUsersPrev: 0,
}
const EMPTY_TREND: LoyaltyTrendPoint[] = [
  { ...EMPTY_TREND_POINT, label: '·' },
  { ...EMPTY_TREND_POINT, label: '··' },
]

const ZERO_METRICS: LoyaltyMetrics = {
  scaleRatio: 1,
  depositVND: 0,
  spendVND: 0,
  mainBalanceVND: 0,
  transactingAccounts: 0,
  pointsIssued: 0,
  pointsRedeemed: 0,
  pointsRemaining: 0,
  pointsActiveAccounts: 0,
  accountsWithBalance: 0,
  activeToday: 0,
  active30d: 0,
  totalWalletTransactions: 0,
  validPoints: 0,
  expiring30dPoints: 0,
  expiredInPeriodPoints: 0,
}

type StoreSortField =
  | 'rank'
  | 'depositVND'
  | 'mainSpendVND'
  | 'pointsIssued'
  | 'pointsRedeemed'
  | 'activeAccounts'

export const LoyaltyAnalyticsPage: React.FC<LoyaltyAnalyticsPageProps> = ({
  onBackToOverview,
  filterState,
  onFilterChange,
  chainStores,
  chainTimeframe = '30d',
}) => {
  const [localFilter, setLocalFilter] = useState<GlobalAnalyticsFilterState>(
    DEFAULT_GLOBAL_FILTER_STATE,
  )
  const currentFilter = filterState ?? localFilter
  const updateFilter = (next: GlobalAnalyticsFilterState) => {
    setLocalFilter(next)
    onFilterChange?.(next)
  }

  const { selectedRegion, selectedStoreId, timeframe, comparePrev } = currentFilter
  const tfSummary = getFilterTimeframeSummary(currentFilter)

  // Wallet Tabs: Tổng quan | Ví chính | Ví thưởng
  const [walletTab, setWalletTab] = useState<LoyaltyWalletTab>('overview')

  // Granularity for Section 02 circulation charts
  const [granularity, setGranularity] = useState<ChartGranularity>('day')

  // Interactive hover indices for charts
  const [hoveredMainTrendIdx, setHoveredMainTrendIdx] = useState<number | null>(null)
  const [hoveredRewardTrendIdx, setHoveredRewardTrendIdx] = useState<number | null>(null)
  const [hoveredCircMainIdx, setHoveredCircMainIdx] = useState<number | null>(null)
  const [hoveredCircRewardIdx, setHoveredCircRewardIdx] = useState<number | null>(null)
  const [hoveredBalanceIdx, setHoveredBalanceIdx] = useState<number | null>(null)
  const [hoveredActiveUsersIdx, setHoveredActiveUsersIdx] = useState<number | null>(null)
  const [hoveredExpIdx, setHoveredExpIdx] = useState<number | null>(null)

  // Section 03 Usage distribution wallet selector
  const [usageDistributionWallet, setUsageDistributionWallet] = useState<'main' | 'reward'>('main')

  // Section 04 Table states
  const [tableViewMode, setTableViewMode] = useState<'stores' | 'members'>('stores')
  const [tableSearch, setTableSearch] = useState<string>('')
  const [tableRegion, setTableRegion] = useState<string>('Tất cả khu vực')
  const [sortField, setSortField] = useState<StoreSortField>('rank')
  const [sortAsc, setSortAsc] = useState<boolean>(true)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Store drill-down & Transaction detail modal
  const [detailStoreId, setDetailStoreId] = useState<string | null>(null)
  const [txWalletFilter, setTxWalletFilter] = useState<'all' | 'main' | 'reward'>('all')
  const [selectedTransaction, setSelectedTransaction] =
    useState<WalletTransactionRecord | null>(null)

  useEffect(() => {
    setDetailStoreId(selectedStoreId !== 'all' ? selectedStoreId : null)
  }, [selectedStoreId])

  // ---- On-chain data --------------------------------------------------------
  // No sample figures: while branches load the page shows '—' / loading.
  const chainQuery = useChainLoyalty(chainTimeframe, chainStores)
  const chainSlices = chainQuery.data
  // Whole scope: store table, members, drill-down lookup.
  const chainAll = useMemo(
    () =>
      chainSlices
        ? buildChainLoyaltyView(chainSlices, chainStores ?? [], chainTimeframe, comparePrev, granularity)
        : null,
    [chainSlices, chainStores, chainTimeframe, comparePrev, granularity],
  )
  const chainFocusId = selectedStoreId !== 'all' ? selectedStoreId : detailStoreId
  // KPIs / charts: the drilled-down store if any, else the whole scope.
  const chainView = useMemo(() => {
    if (!chainSlices) return null
    if (!chainFocusId) return chainAll
    const slices = chainSlices.filter((slice) => slice.storeId === chainFocusId)
    if (slices.length === 0) return chainAll
    return buildChainLoyaltyView(slices, chainStores ?? [], chainTimeframe, comparePrev, granularity)
  }, [
    chainSlices,
    chainFocusId,
    chainAll,
    chainStores,
    chainTimeframe,
    comparePrev,
    granularity,
  ])
  const chainLoading = chainStores === undefined || chainQuery.isLoading
  /** Growth text for a KPI vs the previous period. */
  const growthOf = (key: keyof LoyaltyMetrics) => chainView?.growth[key] ?? 'chưa có số kỳ trước'
  const growthArrow = (key: keyof LoyaltyMetrics) => {
    const text = growthOf(key)
    if (!/\d/.test(text)) return ''
    return text.startsWith('-') ? '↓' : '↑'
  }
  const growthLabel = (key: keyof LoyaltyMetrics) => {
    const arrow = growthArrow(key)
    return `${arrow ? `${arrow} ` : ''}${growthOf(key)}`
  }
  // Chart axis tick: '—' until the chain data is in (no made-up scale while loading).
  const hasChainData = chainView != null && !chainLoading
  const axis = (max: number, base: number, span: number, y: number) =>
    hasChainData ? axisAt(max, base, span, y) : '—'
  const storeSource = useMemo<StoreLoyaltyRecord[]>(() => chainAll?.stores ?? [], [chainAll])
  const memberSource = useMemo(() => chainView?.members ?? [], [chainView])

  // Active store if selected in Global Filter or Table drill-down
  const activeStore = useMemo<StoreLoyaltyRecord | null>(() => {
    const targetId = selectedStoreId !== 'all' ? selectedStoreId : detailStoreId
    if (!targetId) return null
    return storeSource.find((s) => s.storeId === targetId) ?? null
  }, [detailStoreId, selectedStoreId, storeSource])

  const metrics = chainView?.metrics ?? ZERO_METRICS

  // Charts index coords[0] / coords[n-1]: never hand them an empty series.
  const trendSeries = chainView && chainView.trend.length > 1 ? chainView.trend : EMPTY_TREND

  const expirationBuckets = chainView?.expiration ?? []

  // Axis maxima: same formulas as the chart bodies, so tick labels match the plot.
  const mainTrendMax = Math.max(
    100000,
    ...trendSeries.map((t) => Math.max(t.depositVND, t.spendVND) * 1.15),
  )
  const pointsTrendMax = Math.max(
    1000,
    ...trendSeries.map((t) => Math.max(t.issuedPoints, t.redeemedPoints) * 1.15),
  )
  const balanceMainMax = Math.max(200000, ...trendSeries.map((t) => t.mainBalanceVND * 1.12))
  const balanceRewardMax = Math.max(5000, ...trendSeries.map((t) => t.rewardBalancePoints * 1.15))
  const activeMax = Math.max(100, ...trendSeries.map((t) => t.activeUsersCurrent * 1.15))
  const expiryMax = Math.max(
    1000,
    ...expirationBuckets.map((b) => (b.validPoints + b.expiring30dPoints + b.expiredPoints) * 1.25),
  )

  // Filtered & sorted stores for Section 04
  const filteredStores = useMemo(() => {
    const effectiveRegion =
      selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion
    const q = tableSearch.trim().toLowerCase()
    return storeSource.filter((s) => {
      if (selectedStoreId !== 'all' && s.storeId !== selectedStoreId) return false
      if (effectiveRegion !== 'Tất cả khu vực' && s.region !== effectiveRegion) return false
      if (
        q &&
        !s.storeName.toLowerCase().includes(q) &&
        !s.storeCode.toLowerCase().includes(q) &&
        !s.region.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    }).sort((a, b) => {
      const dir = sortAsc ? 1 : -1
      if (sortField === 'rank') return (a.rank - b.rank) * dir
      if (sortField === 'depositVND') return (b.depositVND - a.depositVND) * dir
      if (sortField === 'mainSpendVND') return (b.mainSpendVND - a.mainSpendVND) * dir
      if (sortField === 'pointsIssued') return (b.pointsIssued - a.pointsIssued) * dir
      if (sortField === 'pointsRedeemed') return (b.pointsRedeemed - a.pointsRedeemed) * dir
      return (b.activeAccounts - a.activeAccounts) * dir
    })
  }, [selectedRegion, selectedStoreId, sortAsc, sortField, storeSource, tableRegion, tableSearch])

  const filteredMembers = useMemo(() => {
    const effectiveRegion =
      selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion
    const q = tableSearch.trim().toLowerCase()
    return memberSource.filter((m) => {
      if (effectiveRegion !== 'Tất cả khu vực' && m.region !== effectiveRegion) return false
      if (
        q &&
        !m.accountCode.toLowerCase().includes(q) &&
        !m.customerName.toLowerCase().includes(q) &&
        !m.homeStore.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [memberSource, selectedRegion, tableRegion, tableSearch])

  const pageSize = 5
  const tableRowCount = tableViewMode === 'stores' ? filteredStores.length : filteredMembers.length
  const totalPages = Math.max(1, Math.ceil(tableRowCount / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const pageStart = (safePage - 1) * pageSize
  const paginatedStores = filteredStores.slice(pageStart, pageStart + pageSize)
  const paginatedMembers = filteredMembers.slice(pageStart, pageStart + pageSize)
  // Up to three page buttons around the current page.
  const firstPageButton = Math.max(1, Math.min(safePage - 1, totalPages - 2))
  const pageButtons = [0, 1, 2].map((i) => firstPageButton + i).filter((p) => p <= totalPages)

  // Store-level transaction list when a store is selected
  const storeTransactions = useMemo(() => {
    if (!activeStore) return []
    const allTx = chainAll?.transactionsByStore[activeStore.storeId] ?? []
    if (txWalletFilter === 'all') return allTx
    return allTx.filter((t) => t.walletType === txWalletFilter)
  }, [activeStore, chainAll, txWalletFilter])

  const handleSort = (field: StoreSortField) => {
    if (sortField === field) {
      setSortAsc((p) => !p)
    } else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  const handleExportCSV = () => {
    if (tableViewMode === 'stores') {
      const headers = [
        'STT',
        'Ma tiem',
        'Ten tiem',
        'Khu vuc',
        'Tien nap (VND)',
        'Chi tieu Vi chinh (VND)',
        'Diem thuong phat hanh (diem)',
        'Diem thuong su dung (diem)',
        'Tai khoan hoat dong',
      ]
      const rows = filteredStores.map((s, idx) => [
        idx + 1,
        s.storeCode,
        `"${s.storeName}"`,
        `"${s.region}"`,
        s.depositVND,
        s.mainSpendVND,
        s.pointsIssued,
        s.pointsRedeemed,
        s.activeAccounts,
      ])
      const csvContent =
        '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `VVP_Loyalty_Stores_${timeframe}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } else {
      const headers = [
        'STT',
        'Ma tai khoan',
        'Ten khach hang',
        'So du Vi chinh (VND)',
        'Diem thuong (diem)',
        'Tong giao dich',
        'Giao dich gan nhat',
      ]
      const rows = filteredMembers.map((m) => [
        m.rank,
        m.accountCode,
        `"${m.customerName}"`,
        m.mainBalanceVND,
        m.rewardPoints,
        m.totalTransactions,
        `"${m.lastTransactionAt}"`,
      ])
      const csvContent =
        '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `VVP_Loyalty_Members_${timeframe}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }
  }

  const resetToFullSystem = () => {
    setSelectedTransaction(null)
    setDetailStoreId(null)
    setTableRegion('Tất cả khu vực')
    updateFilter({
      ...currentFilter,
      scope: 'system',
      selectedRegion: 'Tất cả khu vực',
      selectedStoreId: 'all',
    })
  }

  useEffect(() => {
    if (selectedTransaction) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [selectedTransaction])

  const showMainWallet = walletTab === 'overview' || walletTab === 'main_wallet'
  const showRewardWallet = walletTab === 'overview' || walletTab === 'reward_wallet'

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-16 space-y-8 relative z-10 text-[#243746]">
      {/* ==================================================== */}
      {/* 5. PAGE HEADER, BREADCRUMB, SHARED FILTER & TABS     */}
      {/* ==================================================== */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[0.12em] text-[#64748B]">
              <button
                type="button"
                onClick={() => onBackToOverview('sec-tongquan')}
                className="hover:text-[#06B6D4] transition cursor-pointer uppercase"
              >
                VVP
              </button>
              <span>›</span>
              <button
                type="button"
                onClick={resetToFullSystem}
                className="text-[#06B6D4] hover:underline cursor-pointer"
              >
                Điểm thưởng
              </button>
              {selectedRegion !== 'Tất cả khu vực' && (
                <>
                  <span>/</span>
                  <span className="text-[#243746]">{selectedRegion}</span>
                </>
              )}
              {activeStore && (
                <>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTransaction(null)}
                    className="text-[#FFAA24] font-extrabold hover:underline cursor-pointer"
                  >
                    {activeStore.storeName}
                  </button>
                </>
              )}
              {selectedTransaction && (
                <>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-extrabold">
                    Giao dịch {selectedTransaction.txCode}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              {selectedTransaction
                ? `Lịch sử giao dịch • ${selectedTransaction.txCode}`
                : activeStore
                  ? activeStore.storeName
                  : 'Điểm thưởng'}
            </h1>
            <p className="text-[13.5px] text-[#64748B] font-medium mt-1">
              {selectedTransaction
                ? `${selectedTransaction.storeName} • Khách hàng: ${selectedTransaction.customerName} (${selectedTransaction.accountCode}) • Thời gian: ${selectedTransaction.timestamp}`
                : activeStore
                  ? `${activeStore.address} • Quản lý: ${activeStore.manager} • Dữ liệu giao dịch ví ghi nhận tại tiệm`
                  : chainLoading
                    ? 'Đang đọc dữ liệu LoyaltySystem trên chuỗi…'
                    : `Số liệu đọc trực tiếp từ LoyaltySystem • ${chainAll?.coverage.withLoyalty ?? 0}/${chainStores?.length ?? 0} chi nhánh có loyalty`}
            </p>
          </div>

          {selectedTransaction ? (
            <button
              type="button"
              onClick={() => setSelectedTransaction(null)}
              className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-2 cursor-pointer"
            >
              <span>← Quay lại Điểm thưởng</span>
            </button>
          ) : (activeStore || selectedRegion !== 'Tất cả khu vực') && (
            <button
              type="button"
              onClick={resetToFullSystem}
              className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-2 cursor-pointer"
            >
              <span>← Quay lại Toàn hệ thống</span>
            </button>
          )}
        </div>

        {/* Interactive Top Date Range Selector + Quick Presets (Hôm nay | 7 ngày | 30 ngày | Tất cả) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="text-xs text-[#64748B] font-medium">
            Kỳ dữ liệu đang xem: <strong className="text-[#06B6D4]">{tfSummary.label}</strong> ({tfSummary.rangeText})
          </div>
          <TopDateFilterBar
            value={currentFilter}
            onChange={(next) => {
              updateFilter(next)
              setCurrentPage(1)
            }}
          />
        </div>

        {/* CRITICAL: Reuse the exact GlobalAnalyticsFilter from Growth page */}
        <GlobalAnalyticsFilter
          value={currentFilter}
          onChange={(next) => {
            updateFilter(next)
            setTableRegion(next.selectedRegion)
            setDetailStoreId(next.selectedStoreId === 'all' ? null : next.selectedStoreId)
            setCurrentPage(1)
          }}
        />

        {/* Wallet View Tabs + Period Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            className="ref-glass-pill rounded-full p-1 inline-flex items-center gap-1 text-xs"
            role="tablist"
            aria-label="Chọn chế độ xem ví"
          >
            {(
              [
                { key: 'overview', label: 'Tổng quan (Hai ví)' },
                { key: 'main_wallet', label: 'Ví chính (VND)' },
                { key: 'reward_wallet', label: 'Ví thưởng (Điểm Loyalty)' },
              ] as const
            ).map((tab) => {
              const isSelected = walletTab === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setWalletTab(tab.key)}
                  className={
                    isSelected
                      ? 'px-4 py-1.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold shadow-[0_3px_10px_rgba(6,182,212,0.3)] cursor-pointer transition'
                      : 'px-3.5 py-1.5 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer transition'
                  }
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="ref-glass-pill px-3 py-1 rounded-full font-semibold text-[#243746]">
              Kỳ dữ liệu: <strong className="text-[#06B6D4]">{tfSummary.label}</strong>
            </span>
            <span className="ref-glass-pill px-3 py-1 rounded-full font-medium text-[#64748B] inline-flex items-center gap-1">
              <span>Dữ liệu trên chuỗi</span>
              <span className="w-3.5 h-3.5 rounded-full border border-[#64748B] text-[9px] inline-flex items-center justify-center font-bold">
                i
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* FULL-PAGE TRANSACTION HISTORY VIEW (BRIGHT GLASSMORPHISM LAYER)     */}
      {/* =================================================================== */}
      {selectedTransaction ? (
        <section className="space-y-6">
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-extrabold text-xs">
                  CHI TIẾT LỊCH SỬ GIAO DỊCH • {selectedTransaction.txCode}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedTransaction.walletType === 'main'
                      ? 'bg-[#E0F7FA] text-[#06B6D4]'
                      : 'bg-[#FFF3DB] text-[#D97706]'
                  }`}
                >
                  {selectedTransaction.walletType === 'main' ? 'Ví chính (VND)' : 'Ví thưởng (Điểm)'}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746]">
                {selectedTransaction.customerName} ({selectedTransaction.accountCode})
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B]">
                Tiệm ghi nhận: <strong className="text-[#243746]">{selectedTransaction.storeName}</strong> • Hệ thống nguồn:{' '}
                <strong className="text-[#06B6D4]">
                  {selectedTransaction.sourceSystem === 'Launcher'
                    ? 'Hiển thị Desktop'
                    : selectedTransaction.sourceSystem}
                </strong>{' '}
                • Thời gian: <strong className="text-[#243746]">{selectedTransaction.timestamp}</strong>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedTransaction(null)}
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] hover:opacity-95 transition cursor-pointer self-start sm:self-auto shrink-0"
            >
              ← Quay lại danh sách giao dịch
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Hạng mục nghiệp vụ</span>
              <span className="text-lg font-extrabold text-[#243746] block">
                {selectedTransaction.category}
              </span>
              <span className="text-[11px] text-[#64748B]">Ghi nhận tự động qua hệ thống</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Loại ví hạch toán</span>
              <span className="text-lg font-extrabold text-[#06B6D4] block">
                {selectedTransaction.walletType === 'main'
                  ? 'Ví chính (VND)'
                  : 'Ví thưởng (Điểm Loyalty)'}
              </span>
              <span className="text-[11px] text-[#64748B]">Ví liên thông toàn hệ thống</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Giá trị Ví chính</span>
              <span className="text-lg font-extrabold text-[#243746] tabular-nums block">
                {formatVNNumber(selectedTransaction.amountVND)} VND
              </span>
              <span className="text-[11px] text-[#06B6D4] font-semibold">Biến động tiền VND</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Biến động Điểm thưởng</span>
              <span className="text-lg font-extrabold text-[#D97706] tabular-nums block">
                {selectedTransaction.pointsDelta > 0
                  ? `+${formatVNNumber(selectedTransaction.pointsDelta)}`
                  : formatVNNumber(selectedTransaction.pointsDelta)}{' '}
                điểm
              </span>
              <span className="text-[11px] text-[#D97706] font-semibold">Ví thưởng Loyalty</span>
            </div>
          </div>

          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white space-y-4">
            <h3 className="text-base font-extrabold text-[#243746] border-b border-slate-200/70 pb-3">
              Thông tin đối soát &amp; Nhật ký hạch toán giao dịch {selectedTransaction.txCode}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-white/80 border border-white space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Mã giao dịch:</span>
                  <span className="font-mono font-bold text-[#243746]">{selectedTransaction.txCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Mã tài khoản khách:</span>
                  <span className="font-mono font-bold text-[#06B6D4]">{selectedTransaction.accountCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Tên hội viên:</span>
                  <span className="font-bold text-[#243746]">{selectedTransaction.customerName}</span>
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white/80 border border-white space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Tiệm phát sinh:</span>
                  <span className="font-bold text-[#243746]">{selectedTransaction.storeName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Nguồn ghi nhận:</span>
                  <span className="font-semibold text-[#06B6D4]">
                    {selectedTransaction.sourceSystem === 'Launcher'
                      ? 'Hiển thị Desktop'
                      : selectedTransaction.sourceSystem}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Thời điểm xác nhận:</span>
                  <span className="font-mono font-semibold text-[#243746]">{selectedTransaction.timestamp}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
      {/* ==================================================== */}
      {/* STORE TRANSACTION DRILL-DOWN PANEL (IF SELECTED)     */}
      {/* ==================================================== */}
      {activeStore && (
        <section className="ref-glass-card p-4 sm:p-6 space-y-4 border-2 border-[#67E8F9]/80">
          <div className="flex flex-col gap-3 border-b border-slate-200/70 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#06B6D4] text-white">
                CHI TIẾT GIAO DỊCH TẠI TIỆM • {activeStore.storeCode}
              </span>
              <span className="text-xs font-semibold text-[#64748B]">
                Lưu ý nghiệp vụ: Số dư ví khách hàng là số dư toàn mạng lưới, không gán cố định cho 1 tiệm.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-extrabold text-[#243746]">
                {activeStore.storeName} — Nhật ký giao dịch Ví chính & Ví thưởng
              </h2>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { key: 'all', label: 'Tất cả giao dịch' },
                    { key: 'main', label: 'Ví chính (VND)' },
                    { key: 'reward', label: 'Ví thưởng (Điểm)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setTxWalletFilter(f.key)}
                    className={`px-3 py-1.5 rounded-full font-bold transition cursor-pointer ${
                      txWalletFilter === f.key
                        ? 'bg-[#06B6D4] text-white shadow-xs'
                        : 'ref-glass-pill text-[#64748B] hover:text-[#243746]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Desktop & Tablet Table: evenly distributed columns fitting immediately without clipping */}
          <div className="hidden md:block w-full overflow-x-auto vvp-glass-scrollbar">
            <table className="w-full table-auto text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[#64748B]">
                  <th className="py-2.5 pl-2 pr-2 font-semibold whitespace-nowrap">Mã GD</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Tài khoản</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Khách hàng</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Loại ví</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Hạng mục</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Giá trị Ví chính (VND)</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Biến động Điểm thưởng</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Hệ thống nguồn</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">Thời gian</th>
                  <th className="py-2.5 pl-2 pr-2 font-semibold text-right whitespace-nowrap">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {storeTransactions.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() =>
                      navigateToGlobalHistory({
                        sourceModule: 'loyalty',
                        sourceLabel: 'Điểm thưởng',
                        category:
                          tx.category === 'Nạp ví'
                            ? 'topup'
                            : tx.walletType === 'main'
                              ? 'spending'
                              : 'loyalty',
                        recordId: tx.txCode,
                        accountId: tx.accountCode,
                      })
                    }
                    className="hover:bg-white/65 transition cursor-pointer"
                  >
                    <td className="py-3 pl-2 pr-2 font-extrabold text-[#243746] font-mono whitespace-nowrap">
                      {tx.txCode}
                    </td>
                    <td className="py-3 px-2 font-semibold text-[#64748B] font-mono whitespace-nowrap">
                      {tx.accountCode}
                    </td>
                    <td className="py-3 px-2 font-bold text-[#243746] whitespace-nowrap">
                      {tx.customerName}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      {tx.walletType === 'main' ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                          Ví chính
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] font-bold text-[11px]">
                          Ví thưởng
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 font-medium text-[#243746] whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-3 px-2 font-bold tabular-nums whitespace-nowrap">
                      {tx.amountVND === 0 ? (
                        <span className="text-[#64748B]">0 VND</span>
                      ) : tx.amountVND > 0 ? (
                        <span className="text-[#06B6D4]">
                          +{formatVNNumber(tx.amountVND)} VND
                        </span>
                      ) : (
                        <span className="text-[#243746]">
                          {formatVNNumber(tx.amountVND)} VND
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 font-bold tabular-nums whitespace-nowrap">
                      {tx.pointsDelta > 0 ? (
                        <span className="text-[#FFAA24]">
                          +{formatVNNumber(tx.pointsDelta)} điểm
                        </span>
                      ) : (
                        <span className="text-[#D97706]">
                          {formatVNNumber(tx.pointsDelta)} điểm
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-[#64748B] whitespace-nowrap">
                      {tx.sourceSystem === 'Launcher' ? 'Hiển thị Desktop' : tx.sourceSystem}
                    </td>
                    <td className="py-3 px-2 text-[#64748B] tabular-nums whitespace-nowrap">
                      {tx.timestamp}
                    </td>
                    <td className="py-3 pl-2 pr-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          navigateToGlobalHistory({
                            sourceModule: 'loyalty',
                            sourceLabel: 'Điểm thưởng',
                            category:
                              tx.category === 'Nạp ví'
                                ? 'topup'
                                : tx.walletType === 'main'
                                  ? 'spending'
                                  : 'loyalty',
                            recordId: tx.txCode,
                            accountId: tx.accountCode,
                          })
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px] hover:bg-[#06B6D4] hover:text-white transition cursor-pointer"
                      >
                        Xem GD →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile List: clear separation & dividers between each transaction */}
          <div className="md:hidden divide-y divide-slate-300/80 rounded-2xl border border-white/90 bg-white/45 backdrop-blur-md overflow-hidden">
            {storeTransactions.map((tx) => (
              <div
                key={tx.id}
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'loyalty',
                    sourceLabel: 'Điểm thưởng',
                    category:
                      tx.category === 'Nạp ví'
                        ? 'topup'
                        : tx.walletType === 'main'
                          ? 'spending'
                          : 'loyalty',
                    recordId: tx.txCode,
                    accountId: tx.accountCode,
                  })
                }
                className="p-3.5 space-y-2.5 hover:bg-white/70 active:bg-white/80 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-extrabold text-xs text-[#243746]">
                      {tx.txCode}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#64748B]">
                      • {tx.accountCode}
                    </span>
                    {tx.walletType === 'main' ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[10.5px]">
                        Ví chính
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] font-bold text-[10.5px]">
                        Ví thưởng
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      navigateToGlobalHistory({
                        sourceModule: 'loyalty',
                        sourceLabel: 'Điểm thưởng',
                        category:
                          tx.category === 'Nạp ví'
                            ? 'topup'
                            : tx.walletType === 'main'
                              ? 'spending'
                              : 'loyalty',
                        recordId: tx.txCode,
                        accountId: tx.accountCode,
                      })
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px] hover:bg-[#06B6D4] hover:text-white transition shrink-0"
                  >
                    Xem GD →
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#243746]">{tx.customerName}</span>
                    <span className="text-[#64748B] font-medium"> • {tx.category}</span>
                  </div>
                  <div className="text-right font-bold tabular-nums">
                    {tx.amountVND === 0 ? (
                      <span className="text-[#64748B]">0 VND</span>
                    ) : tx.amountVND > 0 ? (
                      <span className="text-[#06B6D4]">+{formatVNNumber(tx.amountVND)} VND</span>
                    ) : (
                      <span className="text-[#243746]">{formatVNNumber(tx.amountVND)} VND</span>
                    )}
                    <span className="mx-1.5 text-slate-300">|</span>
                    {tx.pointsDelta > 0 ? (
                      <span className="text-[#FFAA24]">+{formatVNNumber(tx.pointsDelta)} điểm</span>
                    ) : (
                      <span className="text-[#D97706]">{formatVNNumber(tx.pointsDelta)} điểm</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1 border-t border-slate-200/60">
                  <span>
                    Nguồn: {tx.sourceSystem === 'Launcher' ? 'Hiển thị Desktop' : tx.sourceSystem}
                  </span>
                  <span className="tabular-nums">{tx.timestamp}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ==================================================== */}
      {/* 6. SECTION 01 — TỔNG QUAN HAI VÍ                     */}
      {/* ==================================================== */}
      <section
        className={`grid grid-cols-1 ${
          walletTab === 'overview' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
        } gap-5`}
      >
        {/* LEFT CARD — VÍ CHÍNH (Cyan Accent) */}
        {showMainWallet && (
          <div className="ref-glass-card p-5 sm:p-6 space-y-5 relative overflow-hidden">
            {/* Card Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#67E8F9]/40 to-[#06B6D4]/20 border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0 shadow-xs">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
                      strokeWidth="2"
                    />
                    <path
                      d="M16 12h2a1 1 0 010 2h-2a1 1 0 010-2z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#243746] leading-tight">
                    Ví chính
                  </h2>
                  <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                    Giá trị khách hàng nạp và sử dụng (Đơn vị: VND)
                  </p>
                </div>
              </div>

              <span className="text-[11px] text-[#64748B] font-medium inline-flex items-center gap-1 shrink-0">
                <span>Dữ liệu trên chuỗi</span>
                <span className="w-3.5 h-3.5 rounded-full border border-[#64748B] text-[9px] inline-flex items-center justify-center font-bold">
                  i
                </span>
              </span>
            </div>

            {/* 4 KPI Sub-cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Tổng tiền nạp
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.depositVND)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('depositVND')}</span>
                    <span>{growthOf('depositVND')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Đã chi tiêu
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.spendVND)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('spendVND')}</span>
                    <span>{growthOf('spendVND')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Số dư hiện tại
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.mainBalanceVND)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('mainBalanceVND')}</span>
                    <span>{growthOf('mainBalanceVND')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Tài khoản có giao dịch
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.transactingAccounts)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('transactingAccounts')}</span>
                    <span>{growthOf('transactingAccounts')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Area Chart: Xu hướng nạp và chi tiêu (VND) */}
            <div className="glass-nested p-4 rounded-2xl space-y-2 relative">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-[#243746]">
                  Xu hướng nạp và chi tiêu (VND)
                </span>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                    <span>Nạp tiền</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#67E8F9]" />
                    <span>Chi tiêu</span>
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 480 155" className="w-full h-[155px] overflow-visible">
                <defs>
                  <linearGradient id="mainDepositArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="mainSpendArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#67E8F9" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[
                  { y: 18, label: axis(mainTrendMax, 130, 110, 18) },
                  { y: 55, label: axis(mainTrendMax, 130, 110, 55) },
                  { y: 92, label: axis(mainTrendMax, 130, 110, 92) },
                  { y: 130, label: '0' },
                ].map((r) => (
                  <g key={r.y}>
                    <line
                      x1="36"
                      y1={r.y}
                      x2="466"
                      y2={r.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="30"
                      y={r.y + 3}
                      textAnchor="end"
                      className="text-[9.5px] fill-[#64748B] font-medium"
                    >
                      {r.label}
                    </text>
                  </g>
                ))}

                {(() => {
                  const maxVal = Math.max(
                    100000,
                    ...trendSeries.map((t) => Math.max(t.depositVND, t.spendVND) * 1.15),
                  )
                  const step = 415 / Math.max(1, trendSeries.length - 1)
                  const depCoords = trendSeries.map((pt, idx) => ({
                    x: 46 + idx * step,
                    y: 130 - Math.min(110, (pt.depositVND / maxVal) * 110),
                    pt,
                    idx,
                  }))
                  const spCoords = trendSeries.map((pt, idx) => ({
                    x: 46 + idx * step,
                    y: 130 - Math.min(110, (pt.spendVND / maxVal) * 110),
                    pt,
                    idx,
                  }))

                  const depLine = depCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const depArea = `${depLine} L${depCoords[depCoords.length - 1].x},130 L${depCoords[0].x},130 Z`

                  const spLine = spCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const spArea = `${spLine} L${spCoords[spCoords.length - 1].x},130 L${spCoords[0].x},130 Z`

                  return (
                    <>
                      <path d={depArea} fill="url(#mainDepositArea)" />
                      <path d={spArea} fill="url(#mainSpendArea)" />
                      <path
                        d={spLine}
                        fill="none"
                        stroke="#67E8F9"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d={depLine}
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {depCoords.map((c, idx) => (
                        <g
                          key={c.idx}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredMainTrendIdx(idx)}
                          onMouseLeave={() => setHoveredMainTrendIdx(null)}
                        >
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={hoveredMainTrendIdx === idx ? 4.5 : 3}
                            fill="#06B6D4"
                            stroke="#fff"
                            strokeWidth="1.4"
                          />
                          <circle
                            cx={spCoords[idx].x}
                            cy={spCoords[idx].y}
                            r={hoveredMainTrendIdx === idx ? 4.5 : 3}
                            fill="#67E8F9"
                            stroke="#06B6D4"
                            strokeWidth="1.2"
                          />
                          {idx % 2 === 0 && (
                            <text
                              x={c.x}
                              y="148"
                              textAnchor="middle"
                              className="text-[9.5px] fill-[#64748B] font-medium"
                            >
                              {c.pt.label}
                            </text>
                          )}
                        </g>
                      ))}
                    </>
                  )
                })()}
              </svg>

              {hoveredMainTrendIdx !== null && trendSeries[hoveredMainTrendIdx] && (
                <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                  <span>{trendSeries[hoveredMainTrendIdx].dateFull}</span>
                  <span className="text-[#06B6D4]">
                    Nạp: {formatVNNumber(trendSeries[hoveredMainTrendIdx].depositVND)} VND
                  </span>
                  <span className="text-[#0891B2]">
                    Chi tiêu: {formatVNNumber(trendSeries[hoveredMainTrendIdx].spendVND)} VND
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* RIGHT CARD — VÍ THƯỞNG (Orange Accent) */}
        {showRewardWallet && (
          <div className="ref-glass-card p-5 sm:p-6 space-y-5 relative overflow-hidden">
            {/* Card Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FFD08A]/50 to-[#FFAA24]/25 border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0 shadow-xs">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#D97706] leading-tight">
                    Ví thưởng
                  </h2>
                  <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                    Điểm Loyalty và khuyến mãi (Đơn vị: điểm)
                  </p>
                </div>
              </div>

              <span className="text-[11px] text-[#64748B] font-medium inline-flex items-center gap-1 shrink-0">
                <span>Dữ liệu trên chuỗi</span>
                <span className="w-3.5 h-3.5 rounded-full border border-[#64748B] text-[9px] inline-flex items-center justify-center font-bold">
                  i
                </span>
              </span>
            </div>

            {/* 4 KPI Sub-cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Tổng điểm phát hành
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.pointsIssued)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('pointsIssued')}</span>
                    <span>{growthOf('pointsIssued')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Đã sử dụng
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.pointsRedeemed)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('pointsRedeemed')}</span>
                    <span>{growthOf('pointsRedeemed')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Điểm còn tồn
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.pointsRemaining)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('pointsRemaining')}</span>
                    <span>{growthOf('pointsRemaining')}</span>
                  </div>
                )}
              </div>

              <div className="glass-nested p-3 rounded-2xl">
                <span className="text-[11px] font-medium text-[#64748B] block truncate">
                  Tài khoản sử dụng
                </span>
                <div className="text-[16px] sm:text-[17px] font-extrabold text-[#243746] mt-1 tabular-nums truncate">
                  <AnimatedValue value={formatVNNumber(metrics.pointsActiveAccounts)} />
                </div>
                {comparePrev && (
                  <div className="text-[11px] font-bold text-[#06B6D4] mt-1 flex items-center gap-0.5">
                    <span>{growthArrow('pointsActiveAccounts')}</span>
                    <span>{growthOf('pointsActiveAccounts')}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Area Chart: Xu hướng phát hành và sử dụng điểm thưởng */}
            <div className="glass-nested p-4 rounded-2xl space-y-2 relative">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-[#243746]">
                  Xu hướng phát hành và sử dụng điểm
                </span>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                    <span>Phát hành</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFD08A]" />
                    <span>Sử dụng</span>
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 480 155" className="w-full h-[155px] overflow-visible">
                <defs>
                  <linearGradient id="rewardIssueArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFAA24" stopOpacity="0.36" />
                    <stop offset="100%" stopColor="#FFAA24" stopOpacity="0.02" />
                  </linearGradient>
                  <linearGradient id="rewardUseArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFD08A" stopOpacity="0.30" />
                    <stop offset="100%" stopColor="#FFD08A" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[
                  { y: 18, label: axis(pointsTrendMax, 130, 110, 18) },
                  { y: 55, label: axis(pointsTrendMax, 130, 110, 55) },
                  { y: 92, label: axis(pointsTrendMax, 130, 110, 92) },
                  { y: 130, label: '0' },
                ].map((r) => (
                  <g key={r.y}>
                    <line
                      x1="36"
                      y1={r.y}
                      x2="466"
                      y2={r.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="30"
                      y={r.y + 3}
                      textAnchor="end"
                      className="text-[9.5px] fill-[#64748B] font-medium"
                    >
                      {r.label}
                    </text>
                  </g>
                ))}

                {(() => {
                  const maxVal = Math.max(
                    1000,
                    ...trendSeries.map((t) => Math.max(t.issuedPoints, t.redeemedPoints) * 1.15),
                  )
                  const step = 415 / Math.max(1, trendSeries.length - 1)
                  const issCoords = trendSeries.map((pt, idx) => ({
                    x: 46 + idx * step,
                    y: 130 - Math.min(110, (pt.issuedPoints / maxVal) * 110),
                    pt,
                    idx,
                  }))
                  const redCoords = trendSeries.map((pt, idx) => ({
                    x: 46 + idx * step,
                    y: 130 - Math.min(110, (pt.redeemedPoints / maxVal) * 110),
                    pt,
                    idx,
                  }))

                  const issLine = issCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const issArea = `${issLine} L${issCoords[issCoords.length - 1].x},130 L${issCoords[0].x},130 Z`

                  const redLine = redCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const redArea = `${redLine} L${redCoords[redCoords.length - 1].x},130 L${redCoords[0].x},130 Z`

                  return (
                    <>
                      <path d={issArea} fill="url(#rewardIssueArea)" />
                      <path d={redArea} fill="url(#rewardUseArea)" />
                      <path
                        d={redLine}
                        fill="none"
                        stroke="#FFD08A"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <path
                        d={issLine}
                        fill="none"
                        stroke="#FFAA24"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {issCoords.map((c, idx) => (
                        <g
                          key={c.idx}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredRewardTrendIdx(idx)}
                          onMouseLeave={() => setHoveredRewardTrendIdx(null)}
                        >
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={hoveredRewardTrendIdx === idx ? 4.5 : 3}
                            fill="#FFAA24"
                            stroke="#fff"
                            strokeWidth="1.4"
                          />
                          <circle
                            cx={redCoords[idx].x}
                            cy={redCoords[idx].y}
                            r={hoveredRewardTrendIdx === idx ? 4.5 : 3}
                            fill="#FFD08A"
                            stroke="#D97706"
                            strokeWidth="1.2"
                          />
                          {idx % 2 === 0 && (
                            <text
                              x={c.x}
                              y="148"
                              textAnchor="middle"
                              className="text-[9.5px] fill-[#64748B] font-medium"
                            >
                              {c.pt.label}
                            </text>
                          )}
                        </g>
                      ))}
                    </>
                  )
                })()}
              </svg>

              {hoveredRewardTrendIdx !== null && trendSeries[hoveredRewardTrendIdx] && (
                <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                  <span>{trendSeries[hoveredRewardTrendIdx].dateFull}</span>
                  <span className="text-[#D97706]">
                    Phát hành: {formatVNNumber(trendSeries[hoveredRewardTrendIdx].issuedPoints)}{' '}
                    điểm
                  </span>
                  <span className="text-[#64748B]">
                    Sử dụng: {formatVNNumber(trendSeries[hoveredRewardTrendIdx].redeemedPoints)}{' '}
                    điểm
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ==================================================== */}
      {/* 7. SECTION 02 — DÒNG GIÁ TRỊ LUÂN CHUYỂN             */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              02
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                Dòng giá trị luân chuyển
              </h2>
            </div>
          </div>

          {/* Daily / Weekly / Monthly Aggregation Controls */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#64748B]">Tổng hợp theo:</span>
            <div className="ref-glass-pill rounded-full p-1 inline-flex items-center gap-0.5 text-xs">
              {(
                [
                  { key: 'day', label: 'Ngày' },
                  { key: 'week', label: 'Tuần' },
                  { key: 'month', label: 'Tháng' },
                ] as const
              ).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGranularity(g.key)}
                  className={
                    granularity === g.key
                      ? 'px-3.5 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold shadow-xs cursor-pointer transition'
                      : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer transition'
                  }
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grouped Bar Charts Row */}
        <div
          className={`grid grid-cols-1 ${
            walletTab === 'overview' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
          } gap-4`}
        >
          {/* Chart A: Tiền nạp và chi tiêu (VND) */}
          {showMainWallet && (
            <div className="ref-glass-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[14px] font-extrabold text-[#243746]">
                  Tiền nạp và chi tiêu (VND)
                </h3>
                <div className="flex items-center gap-4 text-[11.5px] font-medium text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                    <span>Nạp tiền</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#67E8F9]" />
                    <span>Chi tiêu</span>
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 500 175" className="w-full h-[175px] overflow-visible">
                {[
                  { y: 18, label: axis(mainTrendMax, 140, 118, 18) },
                  { y: 56, label: axis(mainTrendMax, 140, 118, 56) },
                  { y: 96, label: axis(mainTrendMax, 140, 118, 96) },
                  { y: 140, label: '0' },
                ].map((r) => (
                  <g key={r.y}>
                    <line
                      x1="38"
                      y1={r.y}
                      x2="486"
                      y2={r.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="32"
                      y={r.y + 3}
                      textAnchor="end"
                      className="text-[9.5px] fill-[#64748B] font-medium"
                    >
                      {r.label}
                    </text>
                  </g>
                ))}

                {(() => {
                  const maxBar = Math.max(
                    100000,
                    ...trendSeries.map((pt) => Math.max(pt.depositVND, pt.spendVND) * 1.15),
                  )
                  const step = 425 / Math.max(1, trendSeries.length - 1)
                  return trendSeries.map((pt, idx) => {
                    const cx = 52 + idx * step
                    const depH = Math.min(118, Math.max(0, (pt.depositVND / maxBar) * 118))
                    const spH = Math.min(118, Math.max(0, (pt.spendVND / maxBar) * 118))
                    return (
                      <g
                        key={pt.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredCircMainIdx(idx)}
                        onMouseLeave={() => setHoveredCircMainIdx(null)}
                      >
                        <rect
                          x={cx - 7}
                          y={140 - depH}
                          width="6"
                          height={depH}
                          rx="3"
                          fill="#06B6D4"
                        />
                        <rect
                          x={cx + 1}
                          y={140 - spH}
                          width="6"
                          height={spH}
                          rx="3"
                          fill="#67E8F9"
                        />
                        {idx % 2 === 0 && (
                          <text
                            x={cx}
                            y="158"
                            textAnchor="middle"
                            className="text-[9.5px] fill-[#64748B] font-medium"
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    )
                  })
                })()}
              </svg>

              {hoveredCircMainIdx !== null && trendSeries[hoveredCircMainIdx] && (
                <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                  <span>{trendSeries[hoveredCircMainIdx].dateFull}</span>
                  <span className="text-[#06B6D4]">
                    Tiền nạp: {formatVNNumber(trendSeries[hoveredCircMainIdx].depositVND)} VND
                  </span>
                  <span className="text-[#0891B2]">
                    Tiền chi tiêu: {formatVNNumber(trendSeries[hoveredCircMainIdx].spendVND)} VND
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Chart B: Điểm thưởng phát hành và sử dụng */}
          {showRewardWallet && (
            <div className="ref-glass-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[14px] font-extrabold text-[#243746]">
                  Điểm thưởng phát hành và sử dụng
                </h3>
                <div className="flex items-center gap-4 text-[11.5px] font-medium text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                    <span>Phát hành</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFD08A]" />
                    <span>Sử dụng</span>
                  </span>
                </div>
              </div>

              <svg viewBox="0 0 500 175" className="w-full h-[175px] overflow-visible">
                {[
                  { y: 18, label: axis(pointsTrendMax, 140, 118, 18) },
                  { y: 56, label: axis(pointsTrendMax, 140, 118, 56) },
                  { y: 96, label: axis(pointsTrendMax, 140, 118, 96) },
                  { y: 140, label: '0' },
                ].map((r) => (
                  <g key={r.y}>
                    <line
                      x1="38"
                      y1={r.y}
                      x2="486"
                      y2={r.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="32"
                      y={r.y + 3}
                      textAnchor="end"
                      className="text-[9.5px] fill-[#64748B] font-medium"
                    >
                      {r.label}
                    </text>
                  </g>
                ))}

                {(() => {
                  const maxBar = Math.max(
                    1000,
                    ...trendSeries.map((pt) => Math.max(pt.issuedPoints, pt.redeemedPoints) * 1.15),
                  )
                  const step = 425 / Math.max(1, trendSeries.length - 1)
                  return trendSeries.map((pt, idx) => {
                    const cx = 52 + idx * step
                    const issH = Math.min(118, Math.max(0, (pt.issuedPoints / maxBar) * 118))
                    const redH = Math.min(118, Math.max(0, (pt.redeemedPoints / maxBar) * 118))
                    return (
                      <g
                        key={pt.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredCircRewardIdx(idx)}
                        onMouseLeave={() => setHoveredCircRewardIdx(null)}
                      >
                        <rect
                          x={cx - 7}
                          y={140 - issH}
                          width="6"
                          height={issH}
                          rx="3"
                          fill="#FFAA24"
                        />
                        <rect
                          x={cx + 1}
                          y={140 - redH}
                          width="6"
                          height={redH}
                          rx="3"
                          fill="#FFD08A"
                        />
                        {idx % 2 === 0 && (
                          <text
                            x={cx}
                            y="158"
                            textAnchor="middle"
                            className="text-[9.5px] fill-[#64748B] font-medium"
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    )
                  })
                })()}
              </svg>

              {hoveredCircRewardIdx !== null && trendSeries[hoveredCircRewardIdx] && (
                <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                  <span>{trendSeries[hoveredCircRewardIdx].dateFull}</span>
                  <span className="text-[#D97706]">
                    Phát hành: {formatVNNumber(trendSeries[hoveredCircRewardIdx].issuedPoints)} điểm
                  </span>
                  <span className="text-[#64748B]">
                    Sử dụng: {formatVNNumber(trendSeries[hoveredCircRewardIdx].redeemedPoints)} điểm
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Row: Xu hướng số dư Ví chính và Ví thưởng (Separated Scales) + Compact Balance Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-8 ref-glass-card p-5 space-y-3 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-extrabold text-[#243746]">
                  Xu hướng số dư Ví chính và Ví thưởng
                </h3>
                <span className="text-[11px] text-[#64748B]">
                  Trục trái: Số dư Ví chính (VND) • Trục phải: Số dư Ví thưởng (điểm) — Tách biệt đơn vị
                </span>
              </div>
              <div className="flex items-center gap-4 text-[11.5px] font-semibold">
                {showMainWallet && (
                  <span className="inline-flex items-center gap-1.5 text-[#06B6D4]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                    <span>Ví chính (VND)</span>
                  </span>
                )}
                {showRewardWallet && (
                  <span className="inline-flex items-center gap-1.5 text-[#D97706]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                    <span>Ví thưởng (điểm)</span>
                  </span>
                )}
              </div>
            </div>

            <svg viewBox="0 0 580 150" className="w-full h-[150px] overflow-visible">
              {[
                { y: 18, leftLabel: `${axis(balanceMainMax, 126, 104, 18)} VND`, rightLabel: `${axis(balanceRewardMax, 126, 104, 18)} điểm` },
                { y: 55, leftLabel: `${axis(balanceMainMax, 126, 104, 55)} VND`, rightLabel: `${axis(balanceRewardMax, 126, 104, 55)} điểm` },
                { y: 92, leftLabel: `${axis(balanceMainMax, 126, 104, 92)} VND`, rightLabel: `${axis(balanceRewardMax, 126, 104, 92)} điểm` },
                { y: 126, leftLabel: '0', rightLabel: '0' },
              ].map((r) => (
                <g key={r.y}>
                  <line
                    x1="52"
                    y1={r.y}
                    x2="518"
                    y2={r.y}
                    stroke="#cbd5e1"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="46"
                    y={r.y + 3}
                    textAnchor="end"
                    className="text-[9px] fill-[#06B6D4] font-semibold"
                  >
                    {r.leftLabel}
                  </text>
                  <text
                    x="524"
                    y={r.y + 3}
                    textAnchor="start"
                    className="text-[9px] fill-[#D97706] font-semibold"
                  >
                    {r.rightLabel}
                  </text>
                </g>
              ))}

              {(() => {
                const maxMain = Math.max(200000, ...trendSeries.map((t) => t.mainBalanceVND * 1.12))
                const maxReward = Math.max(
                  5000,
                  ...trendSeries.map((t) => t.rewardBalancePoints * 1.15),
                )
                const step = 446 / Math.max(1, trendSeries.length - 1)
                const mainCoords = trendSeries.map((pt, idx) => ({
                  x: 62 + idx * step,
                  y: 126 - Math.min(104, (pt.mainBalanceVND / maxMain) * 104),
                  pt,
                  idx,
                }))
                const rewCoords = trendSeries.map((pt, idx) => ({
                  x: 62 + idx * step,
                  y: 126 - Math.min(104, (pt.rewardBalancePoints / maxReward) * 104),
                  pt,
                  idx,
                }))

                const mainLine = mainCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')
                const rewLine = rewCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')

                return (
                  <>
                    {showRewardWallet && (
                      <path
                        d={rewLine}
                        fill="none"
                        stroke="#FFAA24"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                      />
                    )}
                    {showMainWallet && (
                      <path
                        d={mainLine}
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    )}
                    {mainCoords.map((c, idx) => (
                      <g
                        key={c.idx}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredBalanceIdx(idx)}
                        onMouseLeave={() => setHoveredBalanceIdx(null)}
                      >
                        {showMainWallet && (
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r="3"
                            fill="#06B6D4"
                            stroke="#fff"
                            strokeWidth="1.2"
                          />
                        )}
                        {showRewardWallet && (
                          <circle
                            cx={rewCoords[idx].x}
                            cy={rewCoords[idx].y}
                            r="3"
                            fill="#FFAA24"
                            stroke="#fff"
                            strokeWidth="1.2"
                          />
                        )}
                        {idx % 2 === 0 && (
                          <text
                            x={c.x}
                            y="143"
                            textAnchor="middle"
                            className="text-[9.5px] fill-[#64748B] font-medium"
                          >
                            {c.pt.label}
                          </text>
                        )}
                      </g>
                    ))}
                  </>
                )
              })()}
            </svg>

            {hoveredBalanceIdx !== null && trendSeries[hoveredBalanceIdx] && (
              <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                <span>{trendSeries[hoveredBalanceIdx].dateFull}</span>
                {showMainWallet && (
                  <span className="text-[#06B6D4]">
                    Số dư Ví chính: {formatVNNumber(trendSeries[hoveredBalanceIdx].mainBalanceVND)}{' '}
                    VND
                  </span>
                )}
                {showRewardWallet && (
                  <span className="text-[#D97706]">
                    Số dư Ví thưởng:{' '}
                    {formatVNNumber(trendSeries[hoveredBalanceIdx].rewardBalancePoints)} điểm
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 2 Compact Balance Cards */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-4">
            {showMainWallet && (
              <div className="ref-glass-card p-4 sm:p-5 flex items-center justify-between gap-3 flex-1">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[11.5px] font-medium text-[#64748B] block">
                      Số dư Ví chính hiện tại
                    </span>
                    <div className="text-[21px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                      {formatVNNumber(metrics.mainBalanceVND)}{' '}
                      <span className="text-xs font-semibold text-[#64748B]">VND</span>
                    </div>
                  </div>
                </div>
                <MiniSparkline color="#06B6D4" gradientId="loy-bal-main" />
              </div>
            )}

            {showRewardWallet && (
              <div className="ref-glass-card p-4 sm:p-5 flex items-center justify-between gap-3 flex-1">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[11.5px] font-medium text-[#64748B] block">
                      Số dư Ví thưởng hiện tại
                    </span>
                    <div className="text-[21px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                      {formatVNNumber(metrics.pointsRemaining)}{' '}
                      <span className="text-xs font-semibold text-[#64748B]">điểm</span>
                    </div>
                  </div>
                </div>
                <MiniSparkline color="#FFAA24" gradientId="loy-bal-reward" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 8. SECTION 03 — HOẠT ĐỘNG NGƯỜI DÙNG                 */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
            03
          </span>
          <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
          <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
            Hoạt động người dùng
          </h2>
        </div>

        {/* 4 User Activity KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ref-glass-card p-4 sm:p-5 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Tài khoản có số dư
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.accountsWithBalance)}
              </div>
              {comparePrev && (
                <span className="text-[11.5px] font-bold text-[#06B6D4]">
                  {growthLabel('accountsWithBalance')}
                </span>
              )}
            </div>
          </div>

          <div className="ref-glass-card p-4 sm:p-5 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="3" y="4" width="18" height="17" rx="2.5" strokeWidth="2" />
                <path d="M8 2.5v3M16 2.5v3M3 9.5h18" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Tài khoản hoạt động hôm nay
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.activeToday)}
              </div>
              {comparePrev && (
                <span className="text-[11.5px] font-bold text-[#06B6D4]">
                  {growthLabel('activeToday')}
                </span>
              )}
            </div>
          </div>

          <div className="ref-glass-card p-4 sm:p-5 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
                <path d="M12 7v5l3 3" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Tài khoản hoạt động 30 ngày
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.active30d)}
              </div>
              {comparePrev && (
                <span className="text-[11.5px] font-bold text-[#06B6D4]">
                  {growthLabel('active30d')}
                </span>
              )}
            </div>
          </div>

          <div className="ref-glass-card p-4 sm:p-5 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Tổng số giao dịch ví
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.totalWalletTransactions)}
              </div>
              {comparePrev && (
                <span className="text-[11.5px] font-bold text-[#06B6D4]">
                  {growthLabel('totalWalletTransactions')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 2 User Activity Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Chart A: Xu hướng tài khoản hoạt động */}
          <div className="ref-glass-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                Xu hướng tài khoản hoạt động
              </h3>
              <div className="flex items-center gap-4 text-[11.5px] font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>Kỳ hiện tại</span>
                </span>
                {comparePrev && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#67E8F9]" />
                    <span>Kỳ trước</span>
                  </span>
                )}
              </div>
            </div>

            <svg viewBox="0 0 500 170" className="w-full h-[170px] overflow-visible">
              <defs>
                <linearGradient id="activeUsersCyanArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[
                { y: 18, label: axis(activeMax, 138, 116, 18) },
                { y: 58, label: axis(activeMax, 138, 116, 58) },
                { y: 98, label: axis(activeMax, 138, 116, 98) },
                { y: 138, label: '0' },
              ].map((r) => (
                <g key={r.y}>
                  <line
                    x1="38"
                    y1={r.y}
                    x2="486"
                    y2={r.y}
                    stroke="#cbd5e1"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="32"
                    y={r.y + 3}
                    textAnchor="end"
                    className="text-[9.5px] fill-[#64748B] font-medium"
                  >
                    {r.label}
                  </text>
                </g>
              ))}

              {(() => {
                const maxVal = Math.max(
                  100,
                  ...trendSeries.map((pt) => pt.activeUsersCurrent * 1.15),
                )
                const step = 425 / Math.max(1, trendSeries.length - 1)
                const curCoords = trendSeries.map((pt, idx) => ({
                  x: 50 + idx * step,
                  y: 138 - Math.min(116, (pt.activeUsersCurrent / maxVal) * 116),
                  pt,
                  idx,
                }))
                const prevCoords = trendSeries.map((pt, idx) => ({
                  x: 50 + idx * step,
                  y: 138 - Math.min(116, (pt.activeUsersPrev / maxVal) * 116),
                  pt,
                  idx,
                }))

                const curLine = curCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')
                const curArea = `${curLine} L${curCoords[curCoords.length - 1].x},138 L${curCoords[0].x},138 Z`
                const prevLine = prevCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')

                return (
                  <>
                    <path d={curArea} fill="url(#activeUsersCyanArea)" />
                    {comparePrev && (
                      <path
                        d={prevLine}
                        fill="none"
                        stroke="#67E8F9"
                        strokeWidth="2"
                      />
                    )}
                    <path
                      d={curLine}
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {curCoords.map((c, idx) => (
                      <g
                        key={c.idx}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredActiveUsersIdx(idx)}
                        onMouseLeave={() => setHoveredActiveUsersIdx(null)}
                      >
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={hoveredActiveUsersIdx === idx ? 4.5 : 3}
                          fill="#06B6D4"
                          stroke="#fff"
                          strokeWidth="1.2"
                        />
                        {comparePrev && (
                          <circle
                            cx={prevCoords[idx].x}
                            cy={prevCoords[idx].y}
                            r="2.5"
                            fill="#67E8F9"
                          />
                        )}
                        {idx % 2 === 0 && (
                          <text
                            x={c.x}
                            y="156"
                            textAnchor="middle"
                            className="text-[9.5px] fill-[#64748B] font-medium"
                          >
                            {c.pt.label}
                          </text>
                        )}
                      </g>
                    ))}
                  </>
                )
              })()}
            </svg>

            {hoveredActiveUsersIdx !== null && trendSeries[hoveredActiveUsersIdx] && (
              <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-between pt-1 border-t border-slate-200/60 tabular-nums">
                <span>{trendSeries[hoveredActiveUsersIdx].dateFull}</span>
                <span className="text-[#06B6D4]">
                  Kỳ này: {formatVNNumber(trendSeries[hoveredActiveUsersIdx].activeUsersCurrent)} TK
                </span>
                {comparePrev && (
                  <span className="text-[#64748B]">
                    Kỳ trước: {formatVNNumber(trendSeries[hoveredActiveUsersIdx].activeUsersPrev)} TK
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Chart B: Cơ cấu sử dụng ví (Switchable Ví chính / Ví thưởng) */}
          <div className="ref-glass-card p-5 flex flex-col justify-between space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-extrabold text-[#243746]">Cơ cấu sử dụng ví</h3>
                <p className="text-[11px] font-medium text-[#64748B] mt-0.5">
                  Chưa có dữ liệu — LoyaltySystem chưa ghi hạng mục (giờ chơi / đồ ăn / đồ uống) cho giao dịch ví
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setUsageDistributionWallet('main')}
                  className={`px-3 py-1 rounded-full font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                    usageDistributionWallet === 'main'
                      ? 'bg-[#E0F7FA] text-[#06B6D4] border border-[#67E8F9]'
                      : 'ref-glass-pill text-[#64748B]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                  <span>Ví chính</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUsageDistributionWallet('reward')}
                  className={`px-3 py-1 rounded-full font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                    usageDistributionWallet === 'reward'
                      ? 'bg-[#FFF3DB] text-[#D97706] border border-[#FFD08A]'
                      : 'ref-glass-pill text-[#64748B]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-[#FFAA24]" />
                  <span>Ví thưởng</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-around gap-5 py-2 my-auto">
              {/* Donut Chart */}
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle cx="60" cy="60" r="46" fill="none" stroke="#E2E8F0" strokeWidth="14" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[19px] font-extrabold text-[#243746] tabular-nums">
                    {hasChainData ? formatVNNumber(metrics.totalWalletTransactions) : '—'}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#64748B]">Tổng giao dịch</span>
                </div>
              </div>

              {/* Category Breakdown Table */}
              <div className="flex-1 w-full max-w-xs space-y-2.5 text-xs">
                <div className="grid grid-cols-12 text-[10.5px] font-bold text-[#64748B] pb-1 border-b border-slate-200/60">
                  <span className="col-span-6">Hạng mục</span>
                  <span className="col-span-3 text-right">Ví chính</span>
                  <span className="col-span-3 text-right">Ví thưởng</span>
                </div>

                {[
                  { label: 'Giờ chơi', color: '#06B6D4', mainPct: '—', rewardPct: '—' },
                  { label: 'Đồ ăn', color: '#22D3EE', mainPct: '—', rewardPct: '—' },
                  { label: 'Đồ uống', color: '#FFAA24', mainPct: '—', rewardPct: '—' },
                  { label: 'Dịch vụ khác', color: '#FFD08A', mainPct: '—', rewardPct: '—' },
                ].map((cat) => (
                  <div key={cat.label} className="grid grid-cols-12 items-center tabular-nums">
                    <span className="col-span-6 inline-flex items-center gap-2 font-medium text-[#243746]">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span>{cat.label}</span>
                    </span>
                    <span
                      className={`col-span-3 text-right font-bold ${
                        usageDistributionWallet === 'main' ? 'text-[#06B6D4]' : 'text-[#243746]'
                      }`}
                    >
                      {cat.mainPct}
                    </span>
                    <span
                      className={`col-span-3 text-right font-bold ${
                        usageDistributionWallet === 'reward' ? 'text-[#D97706]' : 'text-[#64748B]'
                      }`}
                    >
                      {cat.rewardPct}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 9. SECTION 04 — PHÂN TÍCH THEO TIỆM & VÍ THÀNH VIÊN  */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              04
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                {tableViewMode === 'stores'
                  ? 'Phân tích theo tiệm'
                  : 'Danh sách ví toàn hệ thống'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch between Store Attribution Table and Member Wallet Table */}
            <div className="ref-glass-pill rounded-full p-1 inline-flex items-center gap-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setTableViewMode('stores')
                  setCurrentPage(1)
                }}
                className={
                  tableViewMode === 'stores'
                    ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer transition'
                    : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer transition'
                }
              >
                Theo tiệm
              </button>
              <button
                type="button"
                onClick={() => {
                  setTableViewMode('members')
                  setCurrentPage(1)
                }}
                className={
                  tableViewMode === 'members'
                    ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer transition'
                    : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer transition'
                }
              >
                Tài khoản thành viên
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder={
                  tableViewMode === 'stores'
                    ? 'Tìm kiếm tên tiệm...'
                    : 'Tìm kiếm tài khoản...'
                }
                className="ref-glass-pill rounded-full pl-8 pr-4 py-1.5 text-xs text-[#243746] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#22D3EE] w-44 sm:w-52"
              />
              <span className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="7" strokeWidth="2" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </span>
            </div>

            <div className="relative">
              <select
                value={selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion}
                onChange={(e) => {
                  const reg = e.target.value
                  setTableRegion(reg)
                  updateFilter({
                    ...currentFilter,
                    selectedRegion: reg,
                    scope: reg === 'Tất cả khu vực' ? 'system' : 'region',
                  })
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-3.5 pr-7 py-1.5 text-xs font-semibold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                {REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <span className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M19 9l-7 7-7-7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                  />
                </svg>
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="ref-glass-pill px-4 py-1.5 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>

        <div className="ref-glass-card p-4 sm:p-5 space-y-4">
          {tableViewMode === 'stores' ? (
            <ResponsiveTableContainer>
              <table className="w-full min-w-[860px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[#64748B]">
                    <th
                      onClick={() => handleSort('rank')}
                      className="py-2.5 px-2.5 font-semibold cursor-pointer hover:text-[#06B6D4]"
                    >
                      #
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap vvp-sticky-col">Tên tiệm</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Khu vực</th>
                    <th
                      onClick={() => handleSort('depositVND')}
                      className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                    >
                      Tiền nạp (VND) ↕
                    </th>
                    <th
                      onClick={() => handleSort('mainSpendVND')}
                      className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                    >
                      Chi tiêu Ví chính (VND) ↕
                    </th>
                    <th
                      onClick={() => handleSort('pointsIssued')}
                      className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                    >
                      Điểm thưởng phát hành ↕
                    </th>
                    <th
                      onClick={() => handleSort('pointsRedeemed')}
                      className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                    >
                      Điểm thưởng sử dụng ↕
                    </th>
                    <th
                      onClick={() => handleSort('activeAccounts')}
                      className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                    >
                      Tài khoản hoạt động ↕
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                      Xem chi tiết
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-[#243746]">
                  {paginatedStores.map((store) => {
                    const isSelected = activeStore?.storeId === store.storeId
                    const scaledDeposit = store.depositVND
                    const scaledSpend = store.mainSpendVND
                    const scaledIssued = store.pointsIssued
                    const scaledRedeemed = store.pointsRedeemed

                    return (
                      <tr
                        key={store.storeId}
                        onClick={() => {
                          setDetailStoreId(store.storeId)
                          updateFilter({
                            ...currentFilter,
                            scope: 'store',
                            selectedRegion: store.region,
                            selectedStoreId: store.storeId,
                          })
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}
                        className={`transition cursor-pointer ${
                          isSelected ? 'bg-[#E0F7FA]/75' : 'hover:bg-white/65'
                        }`}
                      >
                        <td className="py-3 px-2.5 font-semibold text-[#64748B] tabular-nums">
                          {store.rank}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#243746] whitespace-nowrap vvp-sticky-col">
                          {store.storeName}{' '}
                          <span className="text-[10.5px] text-[#64748B] font-mono">
                            ({store.storeCode})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#64748B] whitespace-nowrap">
                          {store.region}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#06B6D4] tabular-nums whitespace-nowrap">
                          {formatVNNumber(scaledDeposit)}
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                          {formatVNNumber(scaledSpend)}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#D97706] tabular-nums whitespace-nowrap">
                          {formatVNNumber(scaledIssued)} điểm
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatVNNumber(scaledRedeemed)} điểm
                        </td>
                        <td className="py-3 px-3 font-semibold tabular-nums">
                          {formatVNNumber(store.activeAccounts)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDetailStoreId(store.storeId)
                              updateFilter({
                                ...currentFilter,
                                scope: 'store',
                                selectedRegion: store.region,
                                selectedStoreId: store.storeId,
                              })
                              window.scrollTo({ top: 0, behavior: 'smooth' })
                            }}
                            className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] hover:bg-[#06B6D4] hover:text-white font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Xem chi tiết</span>
                            <span>→</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          ) : (
            <ResponsiveTableContainer>
              <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[#64748B]">
                    <th className="py-2.5 px-2.5 font-semibold">#</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap vvp-sticky-col">Tài khoản</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tên khách hàng</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Số dư Ví chính (VND)</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Điểm thưởng (điểm)</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tổng giao dịch</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Giao dịch gần nhất</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-[#243746]">
                  {paginatedMembers.map((mem) => (
                    <tr key={mem.id} className="hover:bg-white/65 transition">
                      <td className="py-3 px-2.5 font-semibold text-[#64748B] tabular-nums">
                        {mem.rank}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#64748B] font-mono whitespace-nowrap vvp-sticky-col">
                        {mem.accountCode}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#243746] whitespace-nowrap">{mem.customerName}</td>
                      <td className="py-3 px-3 font-bold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(mem.mainBalanceVND)}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#D97706] tabular-nums whitespace-nowrap">
                        {formatVNNumber(mem.rewardPoints)}
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums whitespace-nowrap">
                        {mem.totalTransactions}
                      </td>
                      <td className="py-3 px-3 text-[#64748B] tabular-nums whitespace-nowrap">
                        {mem.lastTransactionAt}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            navigateToGlobalHistory({
                              sourceModule: 'loyalty',
                              sourceLabel: 'Điểm thưởng',
                              category: 'loyalty',
                              accountId: mem.accountCode,
                              searchQuery: mem.accountCode,
                            })
                          }}
                          className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] hover:bg-[#06B6D4] hover:text-white font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Xem giao dịch</span>
                          <span>→</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          )}

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60 text-xs text-[#64748B]">
            <div>
              {tableViewMode === 'stores'
                ? `Hiển thị ${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredStores.length,
                  )} của ${
                    filteredStores.length
                  } tiệm`
                : `Hiển thị ${filteredMembers.length === 0 ? 0 : pageStart + 1} - ${Math.min(
                    pageStart + pageSize,
                    filteredMembers.length,
                  )} của ${filteredMembers.length} tài khoản`}
            </div>

            <div className="flex items-center gap-1.5 tabular-nums">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded-lg ref-glass-pill flex items-center justify-center text-[#243746] disabled:opacity-40 cursor-pointer"
              >
                ‹
              </button>
              {pageButtons.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className={`w-7 h-7 rounded-lg font-bold transition cursor-pointer ${
                    safePage === p
                      ? 'bg-[#06B6D4] text-white shadow-xs'
                      : 'hover:bg-white/60 text-[#64748B]'
                  }`}
                >
                  {p}
                </button>
              ))}
              {firstPageButton + 2 < totalPages - 1 && <span className="px-1">...</span>}
              <button
                type="button"
                hidden={firstPageButton + 2 >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2 h-7 rounded-lg hover:bg-white/60 text-[#64748B] font-semibold cursor-pointer"
              >
                {totalPages}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 rounded-lg ref-glass-pill flex items-center justify-center text-[#243746] disabled:opacity-40 cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 10. SECTION 05 — ĐIỂM TỒN VÀ HẾT HẠN                 */}
      {/* ==================================================== */}
      {showRewardWallet && (
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              05
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
              Điểm tồn và hết hạn
            </h2>
          </div>

          {/* 3 Expiration KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="ref-glass-card p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <ellipse cx="12" cy="7" rx="7" ry="3" strokeWidth="2" />
                  <path
                    d="M5 7v5c0 1.66 3.13 3 7 3s7-1.34 7-3V7M5 12v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Điểm thưởng còn hiệu lực
                </span>
                <div className="text-[26px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                  {formatVNNumber(metrics.validPoints)}
                </div>
                {comparePrev && (
                  <span className="text-[11.5px] font-bold text-[#06B6D4]">
                  {growthLabel('validPoints')}
                </span>
                )}
              </div>
            </div>

            <div className="ref-glass-card p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9" strokeWidth="2" />
                  <path d="M12 7v5l3 3" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Điểm sắp hết hạn trong 30 ngày
                </span>
                <div className="text-[26px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                  {formatVNNumber(metrics.expiring30dPoints)}
                </div>
                {comparePrev && (
                  <span className="text-[11.5px] font-bold text-[#D97706]">
                  {growthLabel('expiring30dPoints')}
                </span>
                )}
              </div>
            </div>

            <div className="ref-glass-card p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#FFF3DB] text-[#D97706] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Điểm đã hết hạn trong kỳ
                </span>
                <div className="text-[26px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                  {formatVNNumber(metrics.expiredInPeriodPoints)}
                </div>
                {comparePrev && (
                  <span className="text-[11.5px] font-bold text-[#D97706]">
                  {growthLabel('expiredInPeriodPoints')}
                </span>
                )}
              </div>
            </div>
          </div>

          {/* Stacked Bar Chart: Phân bổ thời hạn điểm thưởng */}
          <div className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                Phân bổ thời hạn điểm thưởng
              </h3>

              <div className="flex flex-wrap items-center gap-4 text-[11.5px] font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
                  <span>Còn hiệu lực</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Sắp hết hạn (30 ngày)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFD08A]" />
                  <span>Đã hết hạn</span>
                </span>
                <span className="text-[11px] inline-flex items-center gap-1">
                  <span>Dữ liệu trên chuỗi</span>
                  <span className="w-3.5 h-3.5 rounded-full border border-[#64748B] text-[9px] inline-flex items-center justify-center font-bold">
                    i
                  </span>
                </span>
              </div>
            </div>

            <svg viewBox="0 0 760 155" className="w-full h-[155px] overflow-visible">
              {[
                { y: 18, label: axis(expiryMax, 120, 100, 18) },
                { y: 52, label: axis(expiryMax, 120, 100, 52) },
                { y: 86, label: axis(expiryMax, 120, 100, 86) },
                { y: 120, label: '0' },
              ].map((r) => (
                <g key={r.y}>
                  <line
                    x1="46"
                    y1={r.y}
                    x2="736"
                    y2={r.y}
                    stroke="#cbd5e1"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="38"
                    y={r.y + 3}
                    textAnchor="end"
                    className="text-[10px] fill-[#64748B] font-medium"
                  >
                    {r.label}
                  </text>
                </g>
              ))}

              {(() => {
                const maxTotal = Math.max(
                  1000,
                  ...expirationBuckets.map(
                    (b) => (b.validPoints + b.expiring30dPoints + b.expiredPoints) * 1.25,
                  ),
                )
                return expirationBuckets.map((b, idx) => {
                  const x = 95 + idx * 140
                  const w = 68
                  const validH = (b.validPoints / maxTotal) * 100
                  const exp30H = (b.expiring30dPoints / maxTotal) * 100
                  const expiredH = (b.expiredPoints / maxTotal) * 100

                  const validY = 120 - validH
                  const exp30Y = validY - exp30H
                  const expiredY = exp30Y - expiredH

                  return (
                    <g
                      key={b.groupLabel}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredExpIdx(idx)}
                      onMouseLeave={() => setHoveredExpIdx(null)}
                    >
                      {b.validPoints > 0 && (
                        <rect
                          x={x}
                          y={validY}
                          width={w}
                          height={Math.max(4, validH)}
                          rx="3"
                          fill="#22D3EE"
                        />
                      )}
                      {b.expiring30dPoints > 0 && (
                        <rect
                          x={x}
                          y={exp30Y}
                          width={w}
                          height={Math.max(4, exp30H)}
                          rx="3"
                          fill="#FFAA24"
                        />
                      )}
                      {b.expiredPoints > 0 && (
                        <rect
                          x={x}
                          y={expiredY}
                          width={w}
                          height={Math.max(4, expiredH)}
                          rx="3"
                          fill="#D97706"
                        />
                      )}
                      <text
                        x={x + w / 2}
                        y="140"
                        textAnchor="middle"
                        className="text-[10.5px] fill-[#64748B] font-semibold"
                      >
                        {b.groupLabel}
                      </text>
                    </g>
                  )
                })
              })()}
            </svg>

            {hoveredExpIdx !== null && expirationBuckets[hoveredExpIdx] && (
              <div className="text-xs font-semibold text-[#243746] flex flex-wrap items-center justify-between pt-2 border-t border-slate-200/60 tabular-nums">
                <span>Nhóm kỳ hạn: {expirationBuckets[hoveredExpIdx].groupLabel}</span>
                <span className="text-[#06B6D4]">
                  Còn hiệu lực: {formatVNNumber(expirationBuckets[hoveredExpIdx].validPoints)} điểm
                </span>
                <span className="text-[#FFAA24]">
                  Sắp hết hạn: {formatVNNumber(expirationBuckets[hoveredExpIdx].expiring30dPoints)}{' '}
                  điểm
                </span>
                <span className="text-[#D97706]">
                  Đã hết hạn: {formatVNNumber(expirationBuckets[hoveredExpIdx].expiredPoints)} điểm
                </span>
              </div>
            )}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  )
}

