import React, { useEffect, useMemo, useState } from 'react'
import { MiniSparkline } from './crystal-graphics'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainAnalytics } from '@/hooks/useChainAnalytics'
import {
  AnimatedValue,
  ChainLoadingCard,
  ResponsiveTableContainer,
} from './glass-primitives'
import {
  DEFAULT_GLOBAL_FILTER_STATE,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import {
  type ChartGranularity,
  formatVNDecimal,
  formatVNNumber,
  REGIONS,
} from './growth-mock-data'
import { navigateToGlobalHistory } from './history-mock-data'
import {
  DEVICE_EFFICIENCY_CATEGORIES,
  type FnBOrderRecord,
  type GamingSessionRecord,
  type RevenueTrendPoint,
  type StoreDepositTransactionRecord,
  type StoreDeviceRevenueDetail,
  type StoreRevenueRecord,
} from './revenue-mock-data'
import {
  axisLabels,
  scopeAnalytics,
  toDepositTransactions,
  toHourlyRevenue,
  toRevenueCompare,
  toRevenueMetrics,
  toRevenueRecords,
  toRevenueTrend,
  revenueChainFlags,
  toClosedSpendRows,
  toDeviceCategories,
  toStoreDevices,
  toStoreSessions,
  stationCoverage,
  type RevenueMetrics,
} from './revenue-chain'
import type { ChainTimeframe } from './mock-data'

interface RevenueAnalyticsPageProps {
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: (next: GlobalAnalyticsFilterState) => void
  /** Branches in the current filter scope (undefined while loading). */
  chainStores?: ChainStore[]
  /** Set by the overview → chain mode (never shows sample totals while loading). */
  chainTimeframe?: ChainTimeframe
}

/** Round chart top up to 1 / 2 / 2,5 / 5 × 10^n (works for values below 1 triệu too). */
function niceMax(value: number) {
  if (!(value > 0)) return 1
  const exp = 10 ** Math.floor(Math.log10(value))
  const f = value / exp
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp
}

/** Axis tick in triệu đồng: decimals only when the scale is small. */
function millionTick(value: number) {
  if (value === 0) return '0'
  if (value >= 10) return formatVNNumber(Math.round(value))
  return formatVNDecimal(value, value >= 1 ? 1 : 2)
}

/** Before the chain answers (the page shows a loading card then). */
const EMPTY_METRICS: RevenueMetrics = {
  scaleRatio: 1,
  totalActualRevenueVND: 0,
  depositVND: 0,
  gamingRevenueVND: 0,
  fnbRevenueVND: 0,
  storeDenominator: 0,
  avgRevenuePerStoreVND: 0,
  totalMachines: 0,
  revenueGeneratingMachines: 0,
  zeroRevenueMachines: 0,
  revenueGeneratingPct: 0,
  zeroRevenuePct: 0,
  avgGamingRevPerMachineVND: 0,
  dailyGamingRevPerMachineVND: 0,
  paidGamingHours: 0,
  avgGamingRevPerHourVND: 0,
  successfulDepositCount: 0,
  avgDepositValueVND: 0,
  depositingAccounts: 0,
  completedFnBOrders: 0,
  avgFnBOrderValueVND: 0,
  comboOrderRatePct: 0,
}

const EMPTY_STORE: StoreRevenueRecord = {
  storeId: '',
  rank: 0,
  storeCode: '—',
  storeName: '—',
  region: '—',
  address: '—',
  manager: '—',
  depositVND: 0,
  gamingRevenueVND: 0,
  fnbRevenueVND: 0,
  totalActualRevenueVND: 0,
  activeAccounts: 0,
  totalMachines: 0,
  revenueGeneratingMachines: 0,
  paidGamingHours: 0,
  completedFnBOrders: 0,
  comboOrderRatePct: 0,
  successfulDepositCount: 0,
  growthPct: 0,
}

type StoreSortField =
  | 'rank'
  | 'depositVND'
  | 'gamingRevenueVND'
  | 'fnbRevenueVND'
  | 'totalActualRevenueVND'
  | 'activeAccounts'

type StoreDrilldownTab = 'devices' | 'sessions' | 'fnb_orders' | 'deposits'

export const RevenueAnalyticsPage: React.FC<RevenueAnalyticsPageProps> = ({
  onBackToOverview,
  filterState,
  onFilterChange,
  chainStores,
  chainTimeframe,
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

  // On-chain data (see revenue-chain.ts). No sample data: until the chain answers
  // (or when it fails) the page shows a status card.
  const chainAnalytics = useChainAnalytics(chainStores, chainTimeframe ?? '30d', comparePrev)
  const chainPending = !chainAnalytics.data
  const chainRecords = useMemo(
    () => (chainAnalytics.data ? toRevenueRecords(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const storeRecords = useMemo(() => chainRecords ?? [], [chainRecords])

  // Granularity for Section 02 revenue trend chart
  const [granularity, setGranularity] = useState<ChartGranularity>('day')

  // Interactive series visibility toggles for Section 02 chart
  const [showDepositSeries, setShowDepositSeries] = useState<boolean>(true)
  const [showGamingSeries, setShowGamingSeries] = useState<boolean>(true)
  const [showFnbSeries, setShowFnbSeries] = useState<boolean>(true)

  // Hover states for interactive charts
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null)
  const [hoveredDepositAreaIdx, setHoveredDepositAreaIdx] = useState<number | null>(null)
  const [hoveredGamingAreaIdx, setHoveredGamingAreaIdx] = useState<number | null>(null)
  const [hoveredFnbAreaIdx, setHoveredFnbAreaIdx] = useState<number | null>(null)
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null)

  // Section 04 Device efficiency modal & selected device detail
  const [deviceExplorerOpen, setDeviceExplorerOpen] = useState<boolean>(false)
  const [selectedDeviceTierFilter, setSelectedDeviceTierFilter] = useState<
    'all' | 'high' | 'medium' | 'low' | 'zero'
  >('all')
  const [selectedDeviceDetail, setSelectedDeviceDetail] =
    useState<StoreDeviceRevenueDetail | null>(null)

  // Section 05 Store table states
  const [tableSearch, setTableSearch] = useState<string>('')
  const [tableRegion, setTableRegion] = useState<string>('Tất cả khu vực')
  const [sortField, setSortField] = useState<StoreSortField>('totalActualRevenueVND')
  const [sortAsc, setSortAsc] = useState<boolean>(false)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Store drill-down & Transaction / Session / Order detail modal
  const [detailStoreId, setDetailStoreId] = useState<string | null>(null)
  const [drilldownTab, setDrilldownTab] = useState<StoreDrilldownTab>('devices')
  const [selectedDepositTx, setSelectedDepositTx] =
    useState<StoreDepositTransactionRecord | null>(null)
  const [selectedSession, setSelectedSession] = useState<GamingSessionRecord | null>(null)
  const [selectedFnBOrder, setSelectedFnBOrder] = useState<FnBOrderRecord | null>(null)

  useEffect(() => {
    setDetailStoreId(selectedStoreId !== 'all' ? selectedStoreId : null)
  }, [selectedStoreId])

  // Active store if selected in Global Filter or Table drill-down
  const activeStore = useMemo<StoreRevenueRecord | null>(() => {
    const targetId = selectedStoreId !== 'all' ? selectedStoreId : detailStoreId
    if (!targetId) return null
    return storeRecords.find((s) => s.storeId === targetId) ?? null
  }, [detailStoreId, selectedStoreId, storeRecords])

  // Analytics of the store(s) on screen: drill-down → that branch, else the filter scope.
  const chainScoped = useMemo(() => {
    if (!chainAnalytics.data) return null
    const ids = new Set(activeStore ? [activeStore.storeId] : storeRecords.map((s) => s.storeId))
    return scopeAnalytics(chainAnalytics.data, ids)
  }, [activeStore, chainAnalytics.data, storeRecords])
  const revenueFlags = useMemo(
    () => (chainScoped ? revenueChainFlags(chainScoped) : null),
    [chainScoped],
  )
  const chainCompare = useMemo(
    () => (chainScoped ? toRevenueCompare(chainScoped) : null),
    [chainScoped],
  )
  const cmp = (key: string) => (chainCompare as Record<string, string | undefined> | null)?.[key] ?? '—'

  const metrics = useMemo(
    () => (chainScoped ? toRevenueMetrics(chainScoped) : EMPTY_METRICS),
    [chainScoped],
  )

  // Revenue composition shares (Gaming vs F&B)
  const gamingSharePct = useMemo(() => {
    if (metrics.totalActualRevenueVND <= 0) return 0
    return (
      Math.round((metrics.gamingRevenueVND / metrics.totalActualRevenueVND) * 1000) / 10
    )
  }, [metrics.gamingRevenueVND, metrics.totalActualRevenueVND])

  const fnbSharePct = useMemo(() => {
    if (metrics.totalActualRevenueVND <= 0) return 0
    return Math.round((100 - gamingSharePct) * 10) / 10
  }, [gamingSharePct, metrics.totalActualRevenueVND])

  const trendSeries = useMemo<RevenueTrendPoint[]>(
    () => (chainScoped ? toRevenueTrend(chainScoped, granularity) : []),
    [chainScoped, granularity],
  )
  const trendAxisLabels = axisLabels(trendSeries)

  // 24h gaming revenue series
  const hourlySeries = useMemo(() => (chainScoped ? toHourlyRevenue(chainScoped) : []), [chainScoped])

  // Device efficiency breakdown scaled to current machine count
  // Share of the gaming revenue the per-machine view has recorded (it only
  // counts sessions billed after the contract upgrade).
  const machineCoverage = useMemo(
    () => (chainScoped ? stationCoverage(chainScoped.branches) : null),
    [chainScoped],
  )
  const deviceCategories = useMemo(() => {
    if (chainScoped && machineCoverage?.complete) {
      const days = chainScoped.window.toDay - chainScoped.window.fromDay + 1
      return toDeviceCategories(chainScoped, days)
    }
    // Per-machine revenue missing or partial: tier counts would be wrong → '—'.
    return DEVICE_EFFICIENCY_CATEGORIES.map((cat) => ({
      ...cat,
      machineCount: Number.NaN,
      sharePct: Number.NaN,
    }))
  }, [chainScoped, machineCoverage])

  // Store devices for drill-down or device explorer
  const currentStoreForDevices = useMemo(() => {
    return activeStore ?? storeRecords[0] ?? EMPTY_STORE
  }, [activeStore, storeRecords])

  const chainStoreDevices = useMemo(() => {
    if (!chainScoped) return null
    const days = chainScoped.window.toDay - chainScoped.window.fromDay + 1
    const branch = chainScoped.branches.find((item) => item.store.id === currentStoreForDevices.storeId)
    return toStoreDevices(branch, currentStoreForDevices, days)
  }, [chainScoped, currentStoreForDevices])

  const storeDevices = useMemo(() => {
    const list = chainStoreDevices ?? []
    if (selectedDeviceTierFilter === 'all') return list
    return list.filter((d) => d.tier === selectedDeviceTierFilter)
  }, [chainStoreDevices, selectedDeviceTierFilter])

  const closedSpendRows = useMemo(
    () => (chainScoped && revenueFlags?.sessionsLive ? toClosedSpendRows(chainScoped) : null),
    [chainScoped, revenueFlags?.sessionsLive],
  )

  const chainStoreSessions = useMemo(() => {
    if (!chainScoped) return null
    const branch = chainScoped.branches.find((item) => item.store.id === currentStoreForDevices.storeId)
    return toStoreSessions(branch, currentStoreForDevices)
  }, [chainScoped, currentStoreForDevices])

  const storeGamingSessions = useMemo(() => {
    return chainStoreSessions ?? []
  }, [chainStoreSessions, currentStoreForDevices])

  // F&B orders are not listed per store on chain yet.
  const storeFnBOrders: FnBOrderRecord[] = []

  const storeWalletDeposits = useMemo(() => {
    if (chainAnalytics.data) {
      return toDepositTransactions(
        chainAnalytics.data.branches.find((b) => b.store.id === currentStoreForDevices.storeId),
      )
    }
    return []
  }, [chainAnalytics.data, currentStoreForDevices])

  // Filtered & sorted stores for Section 05
  const filteredStores = useMemo(() => {
    const effectiveRegion =
      selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion
    const q = tableSearch.trim().toLowerCase()
    return storeRecords.filter((s) => {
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
      if (sortField === 'depositVND') return (a.depositVND - b.depositVND) * dir
      if (sortField === 'gamingRevenueVND')
        return (a.gamingRevenueVND - b.gamingRevenueVND) * dir
      if (sortField === 'fnbRevenueVND') return (a.fnbRevenueVND - b.fnbRevenueVND) * dir
      if (sortField === 'totalActualRevenueVND')
        return (a.totalActualRevenueVND - b.totalActualRevenueVND) * dir
      return (a.activeAccounts - b.activeAccounts) * dir
    })
  }, [selectedRegion, selectedStoreId, sortAsc, sortField, storeRecords, tableRegion, tableSearch])

  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(filteredStores.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedStores = filteredStores.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const handleSort = (field: StoreSortField) => {
    if (sortField === field) {
      setSortAsc((p) => !p)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const handleExportCSV = () => {
    const headers = [
      'STT',
      'Ma tiem',
      'Ten tiem',
      'Khu vuc',
      'Tien nap vi (VND) [Chi doi chieu]',
      'Doanh thu gio choi (VND)',
      'Doanh thu an uong (VND)',
      'Tong doanh thu thuc te (VND)',
      'Tai khoan hoat dong',
    ]
    const rows = filteredStores.map((s, idx) => {
      const dep = s.depositVND
      const gam = s.gamingRevenueVND
      const fnb = s.fnbRevenueVND
      const tot = gam + fnb
      return [
        idx + 1,
        s.storeCode,
        `"${s.storeName}"`,
        `"${s.region}"`,
        dep,
        gam,
        fnb,
        tot,
        s.activeAccounts,
      ]
    })
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `VVP_DoanhThuTiem_${timeframe}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const resetToFullSystem = () => {
    setSelectedDeviceDetail(null)
    setSelectedDepositTx(null)
    setSelectedSession(null)
    setSelectedFnBOrder(null)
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
    if (selectedDeviceDetail || selectedDepositTx || selectedSession || selectedFnBOrder) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [selectedDeviceDetail, selectedDepositTx, selectedSession, selectedFnBOrder])

  // Format total actual revenue for donut center (e.g., "3.850 tỷ" or "600,0 tr")
  const donutCenterTotalText = useMemo(() => {
    if (metrics.totalActualRevenueVND >= 1000000000) {
      const billions = metrics.totalActualRevenueVND / 1000000000
      return `${billions.toFixed(3).replace('.', '.')} tỷ`
    }
    const millions = Math.round(metrics.totalActualRevenueVND / 1000000)
    return `${formatVNNumber(millions)} tr`
  }, [metrics.totalActualRevenueVND])

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-16 space-y-8 relative z-10 text-[#243746]">
      {/* ==================================================== */}
      {/* 3.2 PAGE HEADING, BREADCRUMB & SHARED FILTER BAR     */}
      {/* ==================================================== */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            {/* Breadcrumb: VVP / Doanh thu tiệm */}
            <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[0.08em] text-[#64748B]">
              <button
                type="button"
                onClick={() => onBackToOverview('sec-tongquan')}
                className="hover:text-[#06B6D4] transition cursor-pointer"
              >
                VVP
              </button>
              <span>›</span>
              <button
                type="button"
                onClick={resetToFullSystem}
                className="text-[#06B6D4] hover:underline cursor-pointer"
              >
                Doanh thu tiệm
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
                    onClick={() => {
                      setSelectedDeviceDetail(null)
                      setSelectedDepositTx(null)
                      setSelectedSession(null)
                      setSelectedFnBOrder(null)
                    }}
                    className="text-[#FFAA24] font-extrabold hover:underline cursor-pointer"
                  >
                    {activeStore.storeName}
                  </button>
                </>
              )}
              {selectedDeviceDetail && (
                <>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-extrabold">
                    Lịch sử máy {selectedDeviceDetail.deviceCode}
                  </span>
                </>
              )}
              {selectedDepositTx && (
                <>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-extrabold">
                    Giao dịch nạp ví {selectedDepositTx.txId}
                  </span>
                </>
              )}
              {selectedSession && (
                <>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-extrabold">
                    Phiên giờ chơi {selectedSession.sessionId}
                  </span>
                </>
              )}
              {selectedFnBOrder && (
                <>
                  <span>/</span>
                  <span className="text-[#FFAA24] font-extrabold">
                    Đơn F&amp;B {selectedFnBOrder.orderId}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              {selectedDeviceDetail
                ? `Lịch sử hiệu suất máy • ${selectedDeviceDetail.deviceCode}`
                : selectedDepositTx
                  ? `Chi tiết giao dịch nạp ví • ${selectedDepositTx.txId}`
                  : selectedSession
                    ? `Chi tiết phiên giờ chơi • ${selectedSession.sessionId}`
                    : selectedFnBOrder
                      ? `Chi tiết đơn hàng F&B • ${selectedFnBOrder.orderId}`
                      : activeStore
                        ? activeStore.storeName
                        : 'Doanh thu tiệm'}
            </h1>
            <p className="text-[13.5px] text-[#64748B] font-medium mt-1">
              {selectedDeviceDetail
                ? `${selectedDeviceDetail.storeName} — ${selectedDeviceDetail.zone} • Cấu hình: ${selectedDeviceDetail.cpuGpu}`
                : selectedDepositTx
                  ? `${selectedDepositTx.storeName} • Khách hàng: ${selectedDepositTx.customerName} (${selectedDepositTx.accountCode})`
                  : selectedSession
                    ? `${selectedSession.storeName} • Máy ${selectedSession.deviceCode} • Khách hàng: ${selectedSession.customerName}`
                    : selectedFnBOrder
                      ? `${selectedFnBOrder.storeName} • Máy ${selectedFnBOrder.deviceCode} • Khách hàng: ${selectedFnBOrder.customerName}`
                      : activeStore
                        ? `${activeStore.address} • Quản lý: ${activeStore.manager} • Đối chiếu tiền nạp ví và doanh thu thực tế tại tiệm`
                        : 'Phân tích doanh thu thực tế, tiền nạp và hiệu quả khai thác trên toàn hệ thống'}
            </p>
          </div>

          {/* Synchronized Interactive Top Calendar + Quick Timeframe Presets (Hôm nay FIRST) */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center w-full lg:w-auto justify-between lg:justify-end">
            {(selectedDeviceDetail || selectedDepositTx || selectedSession || selectedFnBOrder) ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedDeviceDetail(null)
                  setSelectedDepositTx(null)
                  setSelectedSession(null)
                  setSelectedFnBOrder(null)
                }}
                className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>← Quay lại bảng doanh thu</span>
              </button>
            ) : (activeStore || selectedRegion !== 'Tất cả khu vực') && (
              <button
                type="button"
                onClick={resetToFullSystem}
                className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>← Tất cả tiệm</span>
              </button>
            )}

            <TopDateFilterBar
              value={currentFilter}
              onChange={(next) => {
                updateFilter(next)
                setCurrentPage(1)
              }}
            />
          </div>
        </div>

        {/* 4. GLOBAL FILTER BAR — REUSE EXACT COMPONENT FROM ĐIỂM THƯỞNG */}
        <GlobalAnalyticsFilter
          value={currentFilter}
          onChange={(next) => {
            updateFilter(next)
            setTableRegion(next.selectedRegion)
            setDetailStoreId(next.selectedStoreId === 'all' ? null : next.selectedStoreId)
            setCurrentPage(1)
          }}
        />
      </div>

      {/* =================================================================== */}
      {/* FULL-PAGE HISTORY & DETAIL VIEWS (BRIGHT GLASSMORPHISM LAYER)       */}
      {/* =================================================================== */}
      {chainPending ? (
        <ChainLoadingCard error={chainAnalytics.isError} />
      ) : selectedDeviceDetail ? (
        <section className="space-y-6">
          {/* Header Banner Card */}
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-extrabold text-xs">
                  CHI TIẾT HIỆU SUẤT MÁY • {selectedDeviceDetail.deviceCode}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedDeviceDetail.tier === 'high'
                      ? 'bg-[#E0F7FA] text-[#06B6D4]'
                      : selectedDeviceDetail.tier === 'medium'
                        ? 'bg-[#E0F7FA]/70 text-[#243746]'
                        : selectedDeviceDetail.tier === 'low'
                          ? 'bg-[#FFF3DB] text-[#FFAA24]'
                          : 'bg-slate-100 text-[#64748B]'
                  }`}
                >
                  Hiệu quả: {selectedDeviceDetail.tierLabel}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746]">
                {selectedDeviceDetail.storeName} — {selectedDeviceDetail.zone}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] font-mono">
                Cấu hình phần cứng: {selectedDeviceDetail.cpuGpu}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'revenue',
                    sourceLabel: 'Doanh thu tiệm',
                    category: 'machine_session',
                    recordId: `${selectedDeviceDetail.storeId}-${selectedDeviceDetail.deviceCode}`,
                    deviceId: selectedDeviceDetail.deviceCode,
                  })
                }
                className="ref-date-pill px-4 py-2.5 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
              >
                Tra cứu phiên máy trong Lịch sử →
              </button>
              <button
                type="button"
                onClick={() => setSelectedDeviceDetail(null)}
                className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] hover:opacity-95 transition cursor-pointer"
              >
                ← Quay lại danh sách máy
              </button>
            </div>
          </div>

          {/* 6 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Doanh thu giờ chơi</span>
              <span className="text-xl font-extrabold text-[#06B6D4] tabular-nums block">
                {formatVNNumber(selectedDeviceDetail.gamingRevenueVND)} đ
              </span>
              <span className="text-[11px] text-[#64748B] block">Trong kỳ báo cáo</span>
            </div>
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Giờ sử dụng</span>
              <span className="text-xl font-extrabold text-[#243746] tabular-nums block">
                {formatVNDecimal(selectedDeviceDetail.usageHours, 1)} giờ
              </span>
              <span className="text-[11px] text-[#06B6D4] font-semibold block">Giờ khai thác thực tế</span>
            </div>
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Số phiên chơi</span>
              <span className="text-xl font-extrabold text-[#243746] tabular-nums block">
                {selectedDeviceDetail.sessionsCount} phiên
              </span>
              <span className="text-[11px] text-[#64748B] block">Phiên hợp lệ có thu phí</span>
            </div>
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Thời lượng phiên TB</span>
              <span className="text-xl font-extrabold text-[#243746] tabular-nums block">
                {selectedDeviceDetail.avgSessionMinutes} phút
              </span>
              <span className="text-[11px] text-[#64748B] block">Trung bình / phiên</span>
            </div>
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Doanh thu / giờ</span>
              <span className="text-xl font-extrabold text-[#FFAA24] tabular-nums block">
                {formatVNNumber(selectedDeviceDetail.revenuePerHourVND)} đ/h
              </span>
              <span className="text-[11px] text-[#64748B] block">Đơn giá khai thác TB</span>
            </div>
            <div className="ref-glass-card p-4 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-xs font-semibold text-[#64748B] block">Xếp hạng hiệu quả</span>
              <span className="text-xl font-extrabold text-[#06B6D4] block">
                {selectedDeviceDetail.tierLabel}
              </span>
              <span className="text-[11px] text-[#64748B] block">Phân nhóm KPI máy</span>
            </div>
          </div>

          {/* 7-day device revenue history full bright glassmorphism card */}
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3.5">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#243746]">
                  Lịch sử doanh thu giờ chơi 7 ngày gần nhất • {selectedDeviceDetail.deviceCode}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Thống kê chi tiết số giờ hoạt động, tỷ lệ khai thác và doanh thu giờ chơi theo từng ngày
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#E0F7FA]/80 border border-[#67E8F9] text-xs font-bold text-[#0891B2]">
                {selectedDeviceDetail.storeName} ({selectedDeviceDetail.zone})
              </span>
            </div>

            <ResponsiveTableContainer>
              <table className="w-full min-w-[620px] text-left border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-3 px-3.5">Ngày ghi nhận</th>
                    <th className="py-3 px-3.5">Khu vực máy</th>
                    <th className="py-3 px-3.5 text-right">Số giờ sử dụng</th>
                    <th className="py-3 px-3.5">Tỷ lệ khai thác trong ngày</th>
                    <th className="py-3 px-3.5 text-right">Doanh thu giờ chơi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {selectedDeviceDetail.dailyHistoryVND.map((day) => {
                    const maxRev = Math.max(
                      1,
                      ...selectedDeviceDetail.dailyHistoryVND.map((d) => d.revenueVND),
                    )
                    const barPct = Math.min(100, Math.max(12, Math.round((day.revenueVND / maxRev) * 100)))
                    return (
                      <tr key={day.dateLabel} className="hover:bg-white/80 transition">
                        <td className="py-3 px-3.5 font-extrabold text-[#243746] tabular-nums">
                          Ngày {day.dateLabel}
                        </td>
                        <td className="py-3 px-3.5 text-[#64748B] font-medium">
                          {selectedDeviceDetail.zone}
                        </td>
                        <td className="py-3 px-3.5 text-right font-bold text-[#06B6D4] tabular-nums">
                          {formatVNDecimal(day.hours, 1)} giờ
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="flex items-center gap-2.5 max-w-[220px]">
                            <div className="flex-1 h-2.5 rounded-full bg-[#E0F7FA] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-bold text-[#64748B] tabular-nums w-9">
                              {barPct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3.5 text-right font-extrabold text-[#243746] tabular-nums">
                          {formatVNNumber(day.revenueVND)} VND
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </div>
        </section>
      ) : (selectedDepositTx || selectedSession || selectedFnBOrder) ? (
        <section className="space-y-6">
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] space-y-5">
            {selectedDepositTx && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/70 pb-4">
                  <div className="space-y-1">
                    <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-bold text-xs">
                      LỊCH SỬ &amp; CHI TIẾT GIAO DỊCH NẠP VÍ
                    </span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746] font-mono mt-1">
                      {selectedDepositTx.txId}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Tiệm ghi nhận: <strong className="text-[#243746]">{selectedDepositTx.storeName}</strong> • Kênh giao dịch: <strong className="text-[#06B6D4]">{selectedDepositTx.channel}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDepositTx(null)}
                    className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] cursor-pointer self-start sm:self-auto"
                  >
                    ← Quay lại danh sách giao dịch
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Khách hàng</span>
                    <span className="text-base font-extrabold text-[#243746] block">
                      {selectedDepositTx.customerName}
                    </span>
                    <span className="font-mono text-[#06B6D4] font-bold">
                      {selectedDepositTx.accountCode}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Kênh nạp</span>
                    <span className="text-base font-extrabold text-[#243746] block">
                      {selectedDepositTx.channel}
                    </span>
                    <span className="text-[#64748B]">Thời gian: {selectedDepositTx.timestamp}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Số tiền phát sinh</span>
                    <span className="text-lg font-extrabold text-[#243746] tabular-nums block">
                      {formatVNNumber(selectedDepositTx.grossAmountVND)} VND
                    </span>
                    <span className="text-[#64748B]">{selectedDepositTx.statusLabel}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Ghi nhận vào Tổng tiền nạp ví</span>
                    <span className="text-lg font-extrabold text-[#06B6D4] tabular-nums block">
                      {formatVNNumber(selectedDepositTx.recognizedDepositVND)} VND
                    </span>
                    <span className="text-[#0891B2] font-semibold">Chỉ tiêu đối chiếu dòng tiền</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#E0F7FA]/75 border border-[#67E8F9] text-xs text-[#243746]">
                  Trạng thái đối soát: <strong>{selectedDepositTx.statusLabel}</strong>. Lưu ý: Tiền nạp ví là dòng giao dịch ví, chỉ dùng để đối chiếu, không cộng vào Tổng doanh thu thực tế.
                </div>
              </>
            )}

            {selectedSession && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/70 pb-4">
                  <div className="space-y-1">
                    <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-bold text-xs">
                      LỊCH SỬ &amp; CHI TIẾT PHIÊN GIỜ CHƠI
                    </span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746] font-mono mt-1">
                      {selectedSession.sessionId}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Tiệm: <strong className="text-[#243746]">{selectedSession.storeName}</strong> • Máy: <strong className="text-[#06B6D4]">{selectedSession.deviceCode}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSession(null)}
                    className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] cursor-pointer self-start sm:self-auto"
                  >
                    ← Quay lại danh sách phiên chơi
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Khách hàng</span>
                    <span className="text-base font-extrabold text-[#243746] block">
                      {selectedSession.customerName}
                    </span>
                    <span className="font-mono text-[#06B6D4] font-bold">
                      {selectedSession.accountCode}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Thời lượng phiên</span>
                    <span className="text-lg font-extrabold text-[#243746] tabular-nums block">
                      {selectedSession.durationMinutes} phút
                    </span>
                    <span className="text-[#64748B]">Khung giờ: {selectedSession.startTime}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Đơn giá giờ chơi</span>
                    <span className="text-lg font-extrabold text-[#243746] tabular-nums block">
                      {formatVNNumber(selectedSession.hourlyRateVND)} đ/giờ
                    </span>
                    <span className="text-[#64748B]">{selectedSession.paymentMethod}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Doanh thu giờ chơi ghi nhận</span>
                    <span className="text-lg font-extrabold text-[#06B6D4] tabular-nums block">
                      {formatVNNumber(selectedSession.billedAmountVND)} VND
                    </span>
                    <span className="text-[#0891B2] font-semibold">Cộng vào Doanh thu thực tế</span>
                  </div>
                </div>
              </>
            )}

            {selectedFnBOrder && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/70 pb-4">
                  <div className="space-y-1">
                    <span className="px-3 py-1 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] font-bold text-xs">
                      LỊCH SỬ &amp; CHI TIẾT ĐƠN HÀNG F&amp;B
                    </span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746] font-mono mt-1">
                      {selectedFnBOrder.orderId}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Tiệm: <strong className="text-[#243746]">{selectedFnBOrder.storeName}</strong> • Máy phục vụ: <strong className="text-[#06B6D4]">{selectedFnBOrder.deviceCode}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFnBOrder(null)}
                    className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] cursor-pointer self-start sm:self-auto"
                  >
                    ← Quay lại danh sách đơn F&amp;B
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Khách hàng</span>
                    <span className="text-base font-extrabold text-[#243746] block">
                      {selectedFnBOrder.customerName}
                    </span>
                    <span className="font-mono text-[#06B6D4] font-bold">
                      {selectedFnBOrder.accountCode}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Chi tiết món</span>
                    <span className="text-sm font-extrabold text-[#243746] block">
                      {selectedFnBOrder.itemsSummary}
                    </span>
                    <span className="text-[#64748B]">
                      {selectedFnBOrder.isCombo ? 'Đơn hàng có Combo' : 'Món lẻ'}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Giá trị đơn gốc</span>
                    <span className="text-lg font-extrabold text-[#243746] tabular-nums block">
                      {formatVNNumber(selectedFnBOrder.grossAmountVND)} VND
                    </span>
                    <span className="text-[#64748B]">Trước chiết khấu / hoàn hủy</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-white space-y-1">
                    <span className="text-[#64748B] font-medium block">Doanh thu F&amp;B thuần</span>
                    <span className="text-lg font-extrabold text-[#FFAA24] tabular-nums block">
                      {formatVNNumber(selectedFnBOrder.netRevenueVND)} VND
                    </span>
                    <span className="text-[#D97706] font-semibold">Cộng vào Doanh thu thực tế</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      ) : (
        <>
      {/* ==================================================== */}
      {/* STORE DETAIL DRILL-DOWN PANEL (WHEN A STORE IS OPEN) */}
      {/* ==================================================== */}
      {activeStore && (
        <section className="ref-glass-card p-5 space-y-4 border-2 border-[#67E8F9]/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white">
                  CHI TIẾT DOANH THU TIỆM • {activeStore.storeCode}
                </span>
                <span className="text-xs font-semibold text-[#64748B]">
                  {activeStore.region} • {activeStore.totalMachines} máy ({activeStore.revenueGeneratingMachines} máy phát sinh doanh thu)
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#243746] mt-1">
                {activeStore.storeName} — Đối soát Doanh thu thực tế & Tiền nạp ví
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="ref-glass-pill rounded-full p-1 inline-flex items-center gap-0.5 text-xs">
                {(
                  [
                    { key: 'devices', label: 'Hiệu suất từng máy' },
                    { key: 'sessions', label: 'Phiên giờ chơi' },
                    { key: 'fnb_orders', label: 'Đơn hàng F&B' },
                    {
                      key: 'deposits',
                      label: `Giao dịch nạp ví (${storeWalletDeposits.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDrilldownTab(t.key)}
                    className={
                      drilldownTab === t.key
                        ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer'
                        : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer'
                    }
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={resetToFullSystem}
                className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA] cursor-pointer"
              >
                ← Quay lại tất cả tiệm
              </button>
            </div>
          </div>

          {/* Accounting equation reminder inside store detail */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#E0F7FA]/65 border border-[#67E8F9] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#243746]">
              <span className="w-5 h-5 rounded-full bg-[#06B6D4] text-white font-bold inline-flex items-center justify-center text-[11px]">
                ✓
              </span>
              <span>
                Doanh thu thực tế tại tiệm ={' '}
                <strong className="text-[#06B6D4]">
                  Giờ chơi ({formatVNNumber(metrics.gamingRevenueVND)} đ)
                </strong>{' '}
                +{' '}
                <strong className="text-[#FFAA24]">
                  Ăn uống ({formatVNNumber(metrics.fnbRevenueVND)} đ)
                </strong>{' '}
                ={' '}
                <strong className="text-[#243746] underline">
                  {formatVNNumber(metrics.totalActualRevenueVND)} VND
                </strong>
              </span>
            </div>
            <span className="text-[11.5px] font-semibold text-[#64748B]">
              Tiền nạp ví tại tiệm ({formatVNNumber(metrics.depositVND)} đ) được thống kê độc lập, không cộng gộp.
            </span>
          </div>

          {/* Drilldown Tab 1: Devices */}
          {drilldownTab === 'devices' && chainStoreDevices == null && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>— Danh sách này chưa có trên chuỗi.</span>
            </div>
          )}
          {drilldownTab === 'devices' && chainStoreDevices != null && !revenueFlags?.stationDeployed && (
            <p className="text-xs text-[#64748B]">
              Mã máy lấy từ contract. Doanh thu, giờ và số phiên theo máy chưa đọc được.
            </p>
          )}
          {drilldownTab === 'devices' &&
            revenueFlags?.stationDeployed &&
            machineCoverage &&
            !machineCoverage.complete && (
              <p className="text-xs text-[#D97706] font-semibold">
                Doanh thu theo máy mới ghi được {formatVNNumber(machineCoverage.tracked)} /{' '}
                {formatVNNumber(machineCoverage.total)} đ giờ chơi của tiệm: contract chỉ ghi theo máy từ
                sau nâng cấp. Máy "Chưa ghi nhận theo máy" chưa chắc là không có doanh thu.
              </p>
            )}
          {drilldownTab === 'sessions' && chainStoreSessions == null && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>— Danh sách này chưa có trên chuỗi.</span>
            </div>
          )}
          {drilldownTab === 'fnb_orders' && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>— Danh sách này chưa có trên chuỗi.</span>
            </div>
          )}
          {drilldownTab === 'devices' && (
            <ResponsiveTableContainer>
              <table className="w-full min-w-[740px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3 whitespace-nowrap vvp-sticky-col">Mã máy</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Khu vực máy</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Phân loại hiệu quả</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Doanh thu giờ chơi</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Giờ sử dụng</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Số phiên</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Doanh thu / giờ</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Chi tiết máy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {storeDevices.map((dev) => (
                    <tr
                      key={dev.deviceId}
                      onClick={() => setSelectedDeviceDetail(dev)}
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#06B6D4] whitespace-nowrap vvp-sticky-col">
                        {dev.deviceCode}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#243746] whitespace-nowrap">{dev.zone}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            dev.tier === 'high'
                              ? 'bg-[#E0F7FA] text-[#06B6D4]'
                              : dev.tier === 'medium'
                                ? 'bg-[#E0F7FA]/60 text-[#243746]'
                                : dev.tier === 'low'
                                  ? 'bg-[#FFF3DB] text-[#FFAA24]'
                                  : 'bg-slate-200/70 text-[#64748B]'
                          }`}
                        >
                          {dev.tierLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(dev.gamingRevenueVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatVNDecimal(dev.usageHours, 1)} giờ
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                        {dev.sessionsCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#06B6D4] tabular-nums whitespace-nowrap">
                        {formatVNNumber(dev.revenuePerHourVND)} đ/h
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedDeviceDetail(dev)
                          }}
                          className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#06B6D4] hover:bg-[#E0F7FA] cursor-pointer"
                        >
                          Xem lịch sử →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          )}

          {/* Drilldown Tab 2: Gaming Sessions */}
          {drilldownTab === 'sessions' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Mã phiên</th>
                    <th className="py-2.5 px-3">Máy</th>
                    <th className="py-2.5 px-3">Khách hàng</th>
                    <th className="py-2.5 px-3">Thời lượng</th>
                    <th className="py-2.5 px-3">Hình thức thanh toán</th>
                    <th className="py-2.5 px-3 text-right">Doanh thu ghi nhận</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {storeGamingSessions.map((ses) => (
                    <tr
                      key={ses.sessionId}
                      onClick={() =>
                        navigateToGlobalHistory({
                          sourceModule: 'revenue',
                          sourceLabel: `Doanh thu tiệm • ${activeStore.storeName}`,
                          category: 'spending',
                          recordId:
                            ses.billingStatus === 'valid_paid'
                              ? `SPD-${ses.sessionId}`
                              : ses.sessionId,
                          accountId: ses.accountCode,
                          deviceId: ses.deviceCode,
                        })
                      }
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#243746]">
                        {ses.billingStatus === 'valid_paid' ? `SPD-${ses.sessionId}` : ses.sessionId}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#06B6D4]">{ses.deviceCode}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-[#243746]">{ses.customerName}</span>{' '}
                        <span className="text-[#64748B] font-mono">({ses.accountCode})</span>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-[#64748B]">
                        {ses.durationMinutes} phút ({ses.startTime})
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ses.billingStatus === 'valid_paid'
                              ? 'bg-[#E0F7FA] text-[#06B6D4]'
                              : 'bg-[#FFF3DB] text-[#FFAA24]'
                          }`}
                        >
                          {ses.billingStatus === 'valid_paid'
                            ? ses.paymentMethod
                            : 'Giờ chơi tặng KM (0đ doanh thu)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#06B6D4] tabular-nums">
                        {formatVNNumber(ses.billedAmountVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigateToGlobalHistory({
                                sourceModule: 'revenue',
                                sourceLabel: `Doanh thu tiệm • ${activeStore.storeName}`,
                                category: 'spending',
                                recordId:
                                  ses.billingStatus === 'valid_paid'
                                    ? `SPD-${ses.sessionId}`
                                    : ses.sessionId,
                                accountId: ses.accountCode,
                                deviceId: ses.deviceCode,
                              })
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] hover:bg-[#06B6D4] hover:text-white text-[11px] font-bold transition cursor-pointer"
                          >
                            Xem giao dịch →
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigateToGlobalHistory({
                                sourceModule: 'revenue',
                                sourceLabel: `Doanh thu tiệm • ${activeStore.storeName}`,
                                category: 'spending',
                                recordId:
                                  ses.billingStatus === 'valid_paid'
                                    ? `SPD-${ses.sessionId}`
                                    : ses.sessionId,
                                accountId: ses.accountCode,
                                deviceId: ses.deviceCode,
                              })
                            }}
                            className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#64748B] hover:text-[#243746] cursor-pointer"
                          >
                            Phiên
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Drilldown Tab 3: F&B Orders */}
          {drilldownTab === 'fnb_orders' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Mã đơn</th>
                    <th className="py-2.5 px-3">Khách hàng / Máy</th>
                    <th className="py-2.5 px-3">Món ăn & Đồ uống</th>
                    <th className="py-2.5 px-3">Trạng thái đơn</th>
                    <th className="py-2.5 px-3 text-right">Giá trị gốc</th>
                    <th className="py-2.5 px-3 text-right">Doanh thu F&B thuần</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {storeFnBOrders.map((ord) => (
                    <tr
                      key={ord.orderId}
                      onClick={() =>
                        navigateToGlobalHistory({
                          sourceModule: 'revenue',
                          sourceLabel: 'Doanh thu tiệm',
                          category: 'fnb_order',
                          recordId: ord.orderId,
                          accountId: ord.accountCode,
                          deviceId: ord.deviceCode,
                        })
                      }
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#243746]">
                        {ord.orderId}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-[#243746]">{ord.customerName}</span>{' '}
                        <span className="text-[#06B6D4] font-mono">({ord.deviceCode})</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#243746]">
                        {ord.itemsSummary}
                        {ord.isCombo && (
                          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#FFAA24] text-[10px] font-bold">
                            Combo
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ord.orderStatus === 'completed'
                              ? 'bg-[#E0F7FA] text-[#06B6D4]'
                              : 'bg-[#FFF3DB] text-[#FFAA24]'
                          }`}
                        >
                          {ord.orderStatus === 'completed'
                            ? 'Hoàn tất (Hợp lệ)'
                            : ord.orderStatus === 'cancelled'
                              ? 'Đã hủy (Loại trừ)'
                              : 'Hoàn tiền (Loại trừ)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#64748B] tabular-nums">
                        {formatVNNumber(ord.grossAmountVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#FFAA24] tabular-nums">
                        {formatVNNumber(ord.netRevenueVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigateToGlobalHistory({
                              sourceModule: 'revenue',
                              sourceLabel: 'Doanh thu tiệm',
                              category: 'fnb_order',
                              recordId: ord.orderId,
                              accountId: ord.accountCode,
                              deviceId: ord.deviceCode,
                            })
                          }}
                          className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#06B6D4] cursor-pointer"
                        >
                          Chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Drilldown Tab 4: Wallet Deposits */}
          {drilldownTab === 'deposits' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Mã giao dịch</th>
                    <th className="py-2.5 px-3">Khách hàng</th>
                    <th className="py-2.5 px-3">Kênh giao dịch</th>
                    <th className="py-2.5 px-3">Phân loại đối soát</th>
                    <th className="py-2.5 px-3 text-right">Số tiền phát sinh</th>
                    <th className="py-2.5 px-3 text-right">Tiền nạp ví hợp lệ</th>
                    <th className="py-2.5 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {storeWalletDeposits.map((tx) => (
                    <tr
                      key={tx.txId}
                      onClick={() =>
                        navigateToGlobalHistory({
                          sourceModule: 'revenue',
                          sourceLabel: 'Doanh thu tiệm',
                          category: 'topup',
                          recordId: tx.txId,
                          accountId: tx.accountCode,
                        })
                      }
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#243746]">
                        {tx.txId}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-[#243746]">{tx.customerName}</span>{' '}
                        <span className="text-[#64748B] font-mono">({tx.accountCode})</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#64748B]">{tx.channel}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            tx.countedInDepositKPI
                              ? 'bg-[#E0F7FA] text-[#06B6D4]'
                              : 'bg-[#FFF3DB] text-[#FFAA24]'
                          }`}
                        >
                          {tx.statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#64748B] tabular-nums">
                        {formatVNNumber(tx.grossAmountVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#06B6D4] tabular-nums">
                        {formatVNNumber(tx.recognizedDepositVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigateToGlobalHistory({
                              sourceModule: 'revenue',
                              sourceLabel: 'Doanh thu tiệm',
                              category: 'topup',
                              recordId: tx.txId,
                              accountId: tx.accountCode,
                            })
                          }}
                          className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#06B6D4] cursor-pointer"
                        >
                          Chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ==================================================== */}
      {/* 5. SECTION 01 — TỔNG QUAN THƯƠNG MẠI (6 KPI CARDS)   */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-[28px] sm:text-[32px] font-extrabold text-[#64748B]/45 leading-none select-none">
              01
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight">
              Tổng quan thương mại
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="ref-glass-pill px-3 py-1 rounded-full font-medium inline-flex items-center gap-1">
              <span>Số liệu trên chuỗi</span>
              <span className="w-3.5 h-3.5 rounded-full border border-[#64748B] text-[9px] inline-flex items-center justify-center font-bold">
                i
              </span>
            </span>
          </div>
        </div>

        {/* 6 KPI Cards Row matching the screenshot */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* KPI 1 — Tổng doanh thu thực tế */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" strokeWidth="2" />
                  <path
                    d="M12 8v8m-2.5-5.5C9.5 9.67 10.62 9 12 9s2.5.67 2.5 1.5c0 2-5 1.5-5 3.5 0 .83 1.12 1.5 2.5 1.5s2.5-.67 2.5-1.5"
                    strokeLinecap="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Tổng doanh thu thực tế
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Giờ chơi + Ăn uống
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.totalActualRevenueVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">VND</div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('totalActualRevenueVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#06B6D4" gradientId="rev-kpi-1" />
            </div>
          </article>

          {/* KPI 2 — Tổng tiền nạp ví (Transaction flow metric, NOT revenue) */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="6" width="18" height="13" rx="2.5" strokeWidth="2" />
                  <path
                    d="M3 10h18M16 14h2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Tổng tiền nạp ví
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Khách nạp vào hệ thống
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.depositVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">
                VND • Dòng tiền nạp
              </div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('depositVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#22D3EE" gradientId="rev-kpi-2" />
            </div>
          </article>

          {/* KPI 3 — Doanh thu giờ chơi */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                  <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Doanh thu giờ chơi
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Từ các phiên chơi
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.gamingRevenueVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">VND</div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('gamingRevenueVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#FFAA24" gradientId="rev-kpi-3" />
            </div>
          </article>

          {/* KPI 4 — Doanh thu ăn uống */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M5 11h14l-1.2 8.2a2 2 0 01-2 1.8H8.2a2 2 0 01-2-1.8L5 11zm2-4h10l1 4H6l1-4zm5-4v4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.9"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Doanh thu ăn uống
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Từ đơn hàng F&B
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.fnbRevenueVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">VND</div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('fnbRevenueVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#FFAA24" gradientId="rev-kpi-4" />
            </div>
          </article>

          {/* KPI 5 — Doanh thu trung bình/tiệm */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M3 9.5L4.5 4h15L21 9.5M4 10v9a1 1 0 001 1h14a1 1 0 001-1v-9M9 20v-5h6v5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.9"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Doanh thu TB / tiệm
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Trên {metrics.storeDenominator} tiệm
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.avgRevenuePerStoreVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">VND / tiệm</div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('avgRevenuePerStoreVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#06B6D4" gradientId="rev-kpi-5" />
            </div>
          </article>

          {/* KPI 6 — Doanh thu trung bình/máy (Strictly Gaming Revenue / Eligible Devices) */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="4" y="4" width="16" height="12" rx="2" strokeWidth="2" />
                  <path d="M9 20h6M12 16v4" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[11.5px] font-bold text-[#243746] leading-snug truncate">
                  Doanh thu TB / máy
                </div>
                <div className="text-[10.5px] text-[#64748B] truncate">
                  Trên {formatVNNumber(metrics.totalMachines)} máy
                </div>
              </div>
            </div>

            <div className="mt-3">
              <div className="text-[18.5px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-tight">
                <AnimatedValue value={formatVNNumber(metrics.avgGamingRevPerMachineVND)} />
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">
                VND (Chỉ tính giờ chơi)
              </div>
            </div>

            <div className="mt-2.5 flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {cmp('avgGamingRevPerMachineVND')}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#FFAA24" gradientId="rev-kpi-6" />
            </div>
          </article>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 6. SECTION 02 — XU HƯỚNG DOANH THU                   */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[28px] sm:text-[32px] font-extrabold text-[#64748B]/45 leading-none select-none">
              02
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight">
              Xu hướng doanh thu
            </h2>
          </div>

          {/* Daily / Weekly / Monthly Granularity Selector */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#64748B] font-semibold">Hiển thị theo:</span>
            <div className="ref-glass-pill rounded-full p-1 inline-flex items-center gap-0.5">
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
                      ? 'px-3.5 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold shadow-[0_2px_8px_rgba(6,182,212,0.3)] cursor-pointer transition'
                      : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] font-medium cursor-pointer transition'
                  }
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Card (8 cols): Doanh thu và tiền nạp theo thời gian */}
          <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                  Doanh thu và tiền nạp theo thời gian
                </h3>
                <p className="text-[11.5px] text-[#64748B] mt-0.5">
                  Đơn vị: Triệu đồng (VND) • Nhấn vào chú giải để bật/tắt chuỗi dữ liệu
                </p>
              </div>

              {/* Interactive Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => setShowDepositSeries((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition cursor-pointer ${
                    showDepositSeries
                      ? 'bg-[#E0F7FA]/80 text-[#243746]'
                      : 'opacity-45 text-[#64748B]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
                  <span>Tiền nạp ví</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGamingSeries((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition cursor-pointer ${
                    showGamingSeries
                      ? 'bg-[#E0F7FA]/80 text-[#243746]'
                      : 'opacity-45 text-[#64748B]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>Giờ chơi</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFnbSeries((p) => !p)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition cursor-pointer ${
                    showFnbSeries
                      ? 'bg-[#FFF3DB]/80 text-[#243746]'
                      : 'opacity-45 text-[#64748B]'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Ăn uống</span>
                </button>
              </div>
            </div>

            {/* Grouped Bar Chart SVG */}
            <div className="relative w-full">
              {(() => {
                const maxVal = Math.max(
                  ...trendSeries.map((d) =>
                    Math.max(d.depositMillionVND, d.gamingMillionVND, d.fnbMillionVND),
                  ),
                  0,
                )
                const yTop = niceMax(maxVal * 1.05)
                const chartHeight = 165
                const baseY = 190
                const startX = 48
                const endX = 685
                const slotWidth = (endX - startX) / Math.max(1, trendSeries.length)

                return (
                  <svg viewBox="0 0 705 220" className="w-full h-[215px] overflow-visible">
                    <defs>
                      <linearGradient id="barDepositCyan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#67E8F9" />
                        <stop offset="100%" stopColor="#22D3EE" />
                      </linearGradient>
                      <linearGradient id="barGamingDeepCyan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22D3EE" />
                        <stop offset="100%" stopColor="#06B6D4" />
                      </linearGradient>
                      <linearGradient id="barFnbOrange" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFAA24" />
                        <stop offset="100%" stopColor="#FFD08A" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines & Y-Axis Labels */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                      const y = baseY - ratio * chartHeight
                      const val = yTop * ratio
                      return (
                        <g key={idx}>
                          <text
                            x="38"
                            y={y + 4}
                            textAnchor="end"
                            className="fill-[#64748B] text-[10.5px] font-medium tabular-nums"
                          >
                            {millionTick(val)}
                          </text>
                          <line
                            x1={startX}
                            y1={y}
                            x2={endX}
                            y2={y}
                            stroke="rgba(148,163,184,0.2)"
                            strokeWidth="1"
                          />
                        </g>
                      )
                    })}

                    {/* Grouped Bars per Time Slot */}
                    {trendSeries.map((pt, i) => {
                      const cx = startX + slotWidth * i + slotWidth / 2
                      const barW = Math.min(8, Math.max(4.5, slotWidth * 0.2))
                      const depH = (pt.depositMillionVND / yTop) * chartHeight
                      const gamH = (pt.gamingMillionVND / yTop) * chartHeight
                      const fnbH = (pt.fnbMillionVND / yTop) * chartHeight
                      const isHovered = hoveredTrendIdx === i

                      return (
                        <g
                          key={pt.label}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredTrendIdx(i)}
                          onMouseLeave={() => setHoveredTrendIdx(null)}
                        >
                          {/* Hover column highlight */}
                          {isHovered && (
                            <rect
                              x={cx - slotWidth / 2 + 2}
                              y={baseY - chartHeight}
                              width={slotWidth - 4}
                              height={chartHeight}
                              rx="6"
                              fill="rgba(34,211,238,0.09)"
                            />
                          )}

                          {/* Bar 1: Tiền nạp ví (Light Cyan) */}
                          {showDepositSeries && (
                            <rect
                              x={cx - barW * 1.65}
                              y={baseY - depH}
                              width={barW}
                              height={Math.max(2, depH)}
                              rx={barW / 2}
                              fill="url(#barDepositCyan)"
                            />
                          )}

                          {/* Bar 2: Doanh thu giờ chơi (Deep Cyan) */}
                          {showGamingSeries && (
                            <rect
                              x={cx - barW * 0.5}
                              y={baseY - gamH}
                              width={barW}
                              height={Math.max(2, gamH)}
                              rx={barW / 2}
                              fill="url(#barGamingDeepCyan)"
                            />
                          )}

                          {/* Bar 3: Doanh thu ăn uống (Orange) */}
                          {showFnbSeries && (
                            <rect
                              x={cx + barW * 0.65}
                              y={baseY - fnbH}
                              width={barW}
                              height={Math.max(2, fnbH)}
                              rx={barW / 2}
                              fill="url(#barFnbOrange)"
                            />
                          )}

                          {/* X-axis label */}
                          <text
                            x={cx}
                            y="210"
                            textAnchor="middle"
                            className={`text-[10px] font-semibold tabular-nums ${
                              isHovered ? 'fill-[#06B6D4] font-bold' : 'fill-[#64748B]'
                            }`}
                          >
                            {pt.label}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                )
              })()}

              {/* Interactive Hover Tooltip for Section 02 */}
              {hoveredTrendIdx !== null && trendSeries[hoveredTrendIdx] && (
                <div className="mt-2 p-3 rounded-2xl bg-white/90 border border-white shadow-md flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-extrabold text-[#243746]">
                      {trendSeries[hoveredTrendIdx].dateFull}
                    </span>
                    <span className="ml-2 text-[#64748B]">
                      Tổng doanh thu thực tế:{' '}
                      <strong className="text-[#06B6D4]">
                        {formatVNDecimal(
                          trendSeries[hoveredTrendIdx].totalActualMillionVND,
                          1,
                        )}{' '}
                        triệu VND
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                      <span>
                        Giờ chơi:{' '}
                        <strong>
                          {formatVNDecimal(trendSeries[hoveredTrendIdx].gamingMillionVND, 1)} tr
                        </strong>
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#FFAA24]" />
                      <span>
                        Ăn uống:{' '}
                        <strong>
                          {formatVNDecimal(trendSeries[hoveredTrendIdx].fnbMillionVND, 1)} tr
                        </strong>
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                      <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />
                      <span>
                        Tiền nạp ví (đối chiếu):{' '}
                        <strong className="text-[#243746]">
                          {formatVNDecimal(trendSeries[hoveredTrendIdx].depositMillionVND, 1)} tr
                        </strong>
                      </span>
                    </span>
                    {comparePrev && (
                      <span className="text-[#06B6D4] font-bold">
                        Kỳ trước:{' '}
                        {formatVNDecimal(
                          trendSeries[hoveredTrendIdx].prevTotalActualMillionVND,
                          1,
                        )}{' '}
                        tr
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Card (4 cols): Cơ cấu doanh thu thực tế */}
          <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                Cơ cấu doanh thu thực tế
              </h3>
              <p className="text-[11.5px] text-[#64748B] mt-0.5">
                Tỷ trọng theo doanh thu ghi nhận
              </p>
            </div>

            <div className="my-4 flex flex-col sm:flex-row items-center justify-center gap-5">
              {/* Donut SVG */}
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                {(() => {
                  const circumference = 2 * Math.PI * 48 // ~301.59
                  const gamingDash = (gamingSharePct / 100) * circumference
                  const fnbDash = circumference - gamingDash
                  return (
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#E0F7FA"
                        strokeWidth="13"
                      />
                      {/* Gaming segment (Cyan) */}
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="13"
                        strokeDasharray={`${gamingDash} ${circumference}`}
                        strokeLinecap="butt"
                      />
                      {/* F&B segment (Orange) */}
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#FFAA24"
                        strokeWidth="13"
                        strokeDasharray={`${fnbDash} ${circumference}`}
                        strokeDashoffset={-gamingDash}
                        strokeLinecap="butt"
                      />
                    </svg>
                  )
                })()}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[19px] font-extrabold text-[#243746] leading-tight tabular-nums">
                    {donutCenterTotalText}
                  </span>
                  <span className="text-[10.5px] font-medium text-[#64748B] mt-0.5">
                    Tổng doanh thu
                  </span>
                </div>
              </div>

              {/* Legend & Percentages */}
              <div className="space-y-3 flex-1 w-full">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-bold text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#06B6D4] shrink-0" />
                    <span>Giờ chơi</span>
                  </span>
                  <span className="font-extrabold text-[#243746] tabular-nums">
                    {formatVNDecimal(gamingSharePct, 1)}%
                  </span>
                </div>
                <div className="text-[11px] text-[#64748B] pl-5 tabular-nums">
                  {formatVNNumber(metrics.gamingRevenueVND)} VND
                </div>

                <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-slate-200/60">
                  <span className="inline-flex items-center gap-2 font-bold text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#FFAA24] shrink-0" />
                    <span>Ăn uống</span>
                  </span>
                  <span className="font-extrabold text-[#243746] tabular-nums">
                    {formatVNDecimal(fnbSharePct, 1)}%
                  </span>
                </div>
                <div className="text-[11px] text-[#64748B] pl-5 tabular-nums">
                  {formatVNNumber(metrics.fnbRevenueVND)} VND
                </div>
              </div>
            </div>

            {/* Required visible note */}
            <div className="px-3.5 py-2.5 rounded-2xl bg-[#E0F7FA]/75 border border-[#67E8F9] flex items-start gap-2.5 text-[11.5px] text-[#243746]">
              <span className="w-4.5 h-4.5 rounded-full border border-[#06B6D4] text-[#06B6D4] font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 text-[10px]">
                i
              </span>
              <span className="font-medium leading-snug">
                Tiền nạp ví chỉ dùng để đối chiếu, không cộng vào doanh thu thực tế.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 7. SECTION 03 — PHÂN TÍCH THEO NHÓM (3 GLASS PANELS) */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="text-[28px] sm:text-[32px] font-extrabold text-[#64748B]/45 leading-none select-none">
            03
          </span>
          <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
          <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight">
            Phân tích theo nhóm
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* PANEL A — NẠP VÍ (Accent: Cyan) */}
          <div className="ref-glass-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0 shadow-xs">
                <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="6" width="18" height="13" rx="2.5" strokeWidth="2" />
                  <path
                    d="M3 10h18M16 14h2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-[16px] font-extrabold text-[#06B6D4]">Nạp ví</h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Giá trị tiền khách nạp vào hệ thống
                </p>
              </div>
            </div>

            {/* 2x2 Sub-KPI Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Tổng tiền nạp thành công
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.depositVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('depositVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Số lượt nạp
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.successfulDepositCount)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('successfulDepositCount')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Giá trị nạp trung bình
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.avgDepositValueVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('avgDepositValueVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Số tài khoản nạp
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.depositingAccounts)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('depositingAccounts')}
                  </span>
                )}
              </div>
            </div>

            {/* Cyan Area Chart: Xu hướng tiền nạp */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-extrabold text-[#243746]">
                  Xu hướng tiền nạp{' '}
                  <span className="font-normal text-[#64748B]">(Triệu đồng)</span>
                </span>
                {hoveredDepositAreaIdx !== null && trendSeries[hoveredDepositAreaIdx] && (
                  <span className="text-[11px] font-bold text-[#06B6D4] tabular-nums">
                    {trendSeries[hoveredDepositAreaIdx].label}:{' '}
                    {formatVNDecimal(
                      trendSeries[hoveredDepositAreaIdx].depositMillionVND,
                      1,
                    )}{' '}
                    tr
                  </span>
                )}
              </div>

              {(() => {
                const maxV = niceMax(Math.max(...trendSeries.map((d) => d.depositMillionVND), 0) * 1.05)
                const w = 310
                const h = 95
                const padL = 28
                const padR = 10
                const padT = 10
                const padB = 20
                const plotW = w - padL - padR
                const plotH = h - padT - padB
                const pts = trendSeries.map((d, idx) => {
                  const x =
                    padL + (idx / Math.max(1, trendSeries.length - 1)) * plotW
                  const y = padT + plotH - (d.depositMillionVND / maxV) * plotH
                  return { x, y, d, idx }
                })
                const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ')
                const areaPath = `M${pts[0].x},${padT + plotH} L${pts
                  .map((p) => `${p.x},${p.y}`)
                  .join(' L')} L${pts[pts.length - 1].x},${padT + plotH} Z`

                return (
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[105px] overflow-visible">
                    <defs>
                      <linearGradient id="panelADepositFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {[0, 0.5, 1].map((r, idx) => {
                      const y = padT + plotH - r * plotH
                      return (
                        <g key={idx}>
                          <text
                            x={padL - 5}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-[#64748B] text-[9.5px] tabular-nums"
                          >
                            {millionTick(maxV * r)}
                          </text>
                          <line
                            x1={padL}
                            y1={y}
                            x2={w - padR}
                            y2={y}
                            stroke="rgba(148,163,184,0.18)"
                            strokeWidth="1"
                          />
                        </g>
                      )
                    })}
                    <path d={areaPath} fill="url(#panelADepositFill)" />
                    <polyline
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyPoints}
                    />
                    {pts.map((p) => (
                      <circle
                        key={p.idx}
                        cx={p.x}
                        cy={p.y}
                        r={hoveredDepositAreaIdx === p.idx ? 4 : 2.3}
                        fill="#06B6D4"
                        stroke="#ffffff"
                        strokeWidth="1"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDepositAreaIdx(p.idx)}
                        onMouseLeave={() => setHoveredDepositAreaIdx(null)}
                      />
                    ))}
                    {trendAxisLabels.map((lbl, i) => (
                      <text
                        key={`${lbl}-${i}`}
                        x={padL + (i / 4) * plotW}
                        y={h - 3}
                        textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
                        className="fill-[#64748B] text-[9.5px]"
                      >
                        {lbl}
                      </text>
                    ))}
                  </svg>
                )
              })()}
            </div>
          </div>

          {/* PANEL B — GIỜ CHƠI (Accent: Deep Cyan with Orange highlights) */}
          <div className="ref-glass-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0 shadow-xs">
                <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" strokeWidth="2" />
                  <path d="M8 10v4M6 12h4" strokeLinecap="round" strokeWidth="2" />
                  <circle cx="15.5" cy="11" r="1" fill="currentColor" />
                  <circle cx="17.5" cy="13" r="1" fill="currentColor" />
                </svg>
              </div>
              <div>
                <h3 className="text-[16px] font-extrabold text-[#FFAA24]">Giờ chơi</h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Doanh thu từ sử dụng máy có tính phí
                </p>
              </div>
            </div>

            {/* 2x2 Sub-KPI Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Tổng doanh thu giờ chơi
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.gamingRevenueVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('gamingRevenueVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Tổng giờ chơi (có phí)
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.paidGamingHours)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('paidGamingHours')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Doanh thu trung bình/giờ
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.avgGamingRevPerHourVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('avgGamingRevPerHourVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Doanh thu trung bình/máy/ngày
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.dailyGamingRevPerMachineVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('dailyGamingRevPerMachineVND')}
                  </span>
                )}
              </div>
            </div>

            {/* Area Chart: Xu hướng doanh thu giờ chơi */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-extrabold text-[#243746]">
                  Xu hướng doanh thu giờ chơi{' '}
                  <span className="font-normal text-[#64748B]">(Triệu đồng)</span>
                </span>
                {hoveredGamingAreaIdx !== null && trendSeries[hoveredGamingAreaIdx] && (
                  <span className="text-[11px] font-bold text-[#06B6D4] tabular-nums">
                    {trendSeries[hoveredGamingAreaIdx].label}:{' '}
                    {formatVNDecimal(
                      trendSeries[hoveredGamingAreaIdx].gamingMillionVND,
                      1,
                    )}{' '}
                    tr
                  </span>
                )}
              </div>

              {(() => {
                const maxV = niceMax(Math.max(...trendSeries.map((d) => d.gamingMillionVND), 0) * 1.05)
                const w = 310
                const h = 95
                const padL = 28
                const padR = 10
                const padT = 10
                const padB = 20
                const plotW = w - padL - padR
                const plotH = h - padT - padB
                const pts = trendSeries.map((d, idx) => {
                  const x =
                    padL + (idx / Math.max(1, trendSeries.length - 1)) * plotW
                  const y = padT + plotH - (d.gamingMillionVND / maxV) * plotH
                  return { x, y, d, idx }
                })
                const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ')
                const areaPath = `M${pts[0].x},${padT + plotH} L${pts
                  .map((p) => `${p.x},${p.y}`)
                  .join(' L')} L${pts[pts.length - 1].x},${padT + plotH} Z`

                return (
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[105px] overflow-visible">
                    <defs>
                      <linearGradient id="panelBGamingFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFAA24" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#FFAA24" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {[0, 0.5, 1].map((r, idx) => {
                      const y = padT + plotH - r * plotH
                      return (
                        <g key={idx}>
                          <text
                            x={padL - 5}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-[#64748B] text-[9.5px] tabular-nums"
                          >
                            {millionTick(maxV * r)}
                          </text>
                          <line
                            x1={padL}
                            y1={y}
                            x2={w - padR}
                            y2={y}
                            stroke="rgba(148,163,184,0.18)"
                            strokeWidth="1"
                          />
                        </g>
                      )
                    })}
                    <path d={areaPath} fill="url(#panelBGamingFill)" />
                    <polyline
                      fill="none"
                      stroke="#FFAA24"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyPoints}
                    />
                    {pts.map((p) => (
                      <circle
                        key={p.idx}
                        cx={p.x}
                        cy={p.y}
                        r={hoveredGamingAreaIdx === p.idx ? 4 : 2.3}
                        fill="#FFAA24"
                        stroke="#ffffff"
                        strokeWidth="1"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredGamingAreaIdx(p.idx)}
                        onMouseLeave={() => setHoveredGamingAreaIdx(null)}
                      />
                    ))}
                    {trendAxisLabels.map((lbl, i) => (
                      <text
                        key={`${lbl}-${i}`}
                        x={padL + (i / 4) * plotW}
                        y={h - 3}
                        textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
                        className="fill-[#64748B] text-[9.5px]"
                      >
                        {lbl}
                      </text>
                    ))}
                  </svg>
                )
              })()}
            </div>
          </div>

          {/* PANEL C — ĂN UỐNG (Accent: Orange) */}
          <div className="ref-glass-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0 shadow-xs">
                <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M8 3v7a2 2 0 01-2 2H5a2 2 0 01-2-2V3m3 9v9m9-18v18m0-12h2a2 2 0 002-2V5a2 2 0 00-2-2h-2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-[16px] font-extrabold text-[#FFAA24]">Ăn uống</h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Doanh thu từ đồ ăn và đồ uống hoàn tất
                </p>
              </div>
            </div>

            {/* 2x2 Sub-KPI Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Tổng doanh thu F&B
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.fnbRevenueVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('fnbRevenueVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Số đơn hàng hoàn tất
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.completedFnBOrders)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('completedFnBOrders')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Giá trị đơn hàng TB
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  {formatVNNumber(metrics.avgFnBOrderValueVND)}
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('avgFnBOrderValueVND')}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-white/65 border border-white/90">
                <span className="text-[11px] font-medium text-[#64748B] block">
                  Tỷ lệ đơn có combo
                </span>
                <div className="text-[16.5px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                  —
                </div>
                {comparePrev && (
                  <span className="text-[11px] font-bold text-[#06B6D4] mt-1 block">
                    {cmp('comboOrderRatePct')}
                  </span>
                )}
              </div>
            </div>

            {/* Orange Area Chart: Xu hướng doanh thu ăn uống */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-extrabold text-[#243746]">
                  Xu hướng doanh thu ăn uống{' '}
                  <span className="font-normal text-[#64748B]">(Triệu đồng)</span>
                </span>
                {hoveredFnbAreaIdx !== null && trendSeries[hoveredFnbAreaIdx] && (
                  <span className="text-[11px] font-bold text-[#FFAA24] tabular-nums">
                    {trendSeries[hoveredFnbAreaIdx].label}:{' '}
                    {formatVNDecimal(trendSeries[hoveredFnbAreaIdx].fnbMillionVND, 1)} tr
                  </span>
                )}
              </div>

              {(() => {
                const maxV = niceMax(Math.max(...trendSeries.map((d) => d.fnbMillionVND), 0) * 1.05)
                const w = 310
                const h = 95
                const padL = 28
                const padR = 10
                const padT = 10
                const padB = 20
                const plotW = w - padL - padR
                const plotH = h - padT - padB
                const pts = trendSeries.map((d, idx) => {
                  const x =
                    padL + (idx / Math.max(1, trendSeries.length - 1)) * plotW
                  const y = padT + plotH - (d.fnbMillionVND / maxV) * plotH
                  return { x, y, d, idx }
                })
                const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ')
                const areaPath = `M${pts[0].x},${padT + plotH} L${pts
                  .map((p) => `${p.x},${p.y}`)
                  .join(' L')} L${pts[pts.length - 1].x},${padT + plotH} Z`

                return (
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[105px] overflow-visible">
                    <defs>
                      <linearGradient id="panelCFnbFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFAA24" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#FFD08A" stopOpacity="0.03" />
                      </linearGradient>
                    </defs>
                    {[0, 0.5, 1].map((r, idx) => {
                      const y = padT + plotH - r * plotH
                      return (
                        <g key={idx}>
                          <text
                            x={padL - 5}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-[#64748B] text-[9.5px] tabular-nums"
                          >
                            {millionTick(maxV * r)}
                          </text>
                          <line
                            x1={padL}
                            y1={y}
                            x2={w - padR}
                            y2={y}
                            stroke="rgba(148,163,184,0.18)"
                            strokeWidth="1"
                          />
                        </g>
                      )
                    })}
                    <path d={areaPath} fill="url(#panelCFnbFill)" />
                    <polyline
                      fill="none"
                      stroke="#FFAA24"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyPoints}
                    />
                    {pts.map((p) => (
                      <circle
                        key={p.idx}
                        cx={p.x}
                        cy={p.y}
                        r={hoveredFnbAreaIdx === p.idx ? 4 : 2.3}
                        fill="#FFAA24"
                        stroke="#ffffff"
                        strokeWidth="1"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredFnbAreaIdx(p.idx)}
                        onMouseLeave={() => setHoveredFnbAreaIdx(null)}
                      />
                    ))}
                    {trendAxisLabels.map((lbl, i) => (
                      <text
                        key={`${lbl}-${i}`}
                        x={padL + (i / 4) * plotW}
                        y={h - 3}
                        textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}
                        className="fill-[#64748B] text-[9.5px]"
                      >
                        {lbl}
                      </text>
                    ))}
                  </svg>
                )
              })()}
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 8. SECTION 04 — HIỆU SUẤT MÁY                        */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-[28px] sm:text-[32px] font-extrabold text-[#64748B]/45 leading-none select-none">
              04
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight">
              Hiệu suất máy
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setDeviceExplorerOpen((p) => !p)}
            className="ref-glass-pill px-4 py-1.5 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer flex items-center gap-1.5"
          >
            <span>
              {deviceExplorerOpen
                ? 'Ẩn danh sách máy chi tiết'
                : 'Tra cứu chi tiết từng máy (Drill-down) →'}
            </span>
          </button>
        </div>

        {/* 5 KPI Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* Card 1: Tổng máy */}
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">Tổng máy</span>
              <div className="text-[22px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.totalMachines)}
              </div>
            </div>
          </div>

          {/* Card 2: Máy có phát sinh doanh thu */}
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Máy có doanh thu
              </span>
              <div className="text-[22px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.revenueGeneratingMachines)}
              </div>
              <span className="text-[11px] font-semibold text-[#06B6D4] tabular-nums">
                {formatVNDecimal(metrics.revenueGeneratingPct, 1)}%
              </span>
            </div>
          </div>

          {/* Card 3: Máy không phát sinh doanh thu */}
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
                <path d="M12 8v4m0 4h.01" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Máy không phát sinh doanh thu
              </span>
              <div className="text-[20px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.zeroRevenueMachines)}
              </div>
              <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                {formatVNDecimal(metrics.zeroRevenuePct, 1)}%
              </span>
            </div>
          </div>

          {/* Card 4: Doanh thu/máy/ngày */}
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V6m0 12v-2"
                  strokeLinecap="round"
                  strokeWidth="2"
                />
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Doanh thu/máy/ngày
              </span>
              <div className="text-[20px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.dailyGamingRevPerMachineVND)}
              </div>
              {comparePrev && (
                <span className="text-[11px] font-bold text-[#06B6D4]">{cmp('dailyGamingRevPerMachineVND')}</span>
              )}
            </div>
          </div>

          {/* Card 5: Doanh thu/giờ sử dụng */}
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
                <path d="M12 7v5l3 2" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] font-medium text-[#64748B] block">
                Doanh thu/giờ sử dụng
              </span>
              <div className="text-[20px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                {formatVNNumber(metrics.avgGamingRevPerHourVND)}
              </div>
              {comparePrev && (
                <span className="text-[11px] font-bold text-[#06B6D4]">{cmp('avgGamingRevPerHourVND')}</span>
              )}
            </div>
          </div>
        </div>

        {/* Chart A (24h Column Chart) & Chart B (Device Efficiency Donut Chart) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Chart A — Doanh thu theo khung giờ (7 cols) */}
          <div className="lg:col-span-7 ref-glass-card p-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                  Doanh thu theo khung giờ (00:00 – 23:00)
                </h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Doanh thu giờ chơi (Triệu đồng) • Khung giờ cao điểm đánh dấu cam
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
                  <span>Giờ thường</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Giờ cao điểm (sử dụng nhiều nhất)</span>
                </span>
              </div>
            </div>

            <div className="relative w-full">
              {(() => {
                const maxHVal = Math.max(...hourlySeries.map((h) => h.gamingMillionVND), 0)
                const yMax = niceMax(maxHVal * 1.05)
                const baseY = 165
                const chartH = 135
                const startX = 42
                const endX = 580
                const colW = (endX - startX) / 24

                return (
                  <svg viewBox="0 0 595 190" className="w-full h-[185px] overflow-visible">
                    <defs>
                      <linearGradient id="hourBarCyan" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22D3EE" />
                        <stop offset="100%" stopColor="#67E8F9" />
                      </linearGradient>
                      <linearGradient id="hourBarPeakOrange" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFAA24" />
                        <stop offset="100%" stopColor="#22D3EE" />
                      </linearGradient>
                    </defs>

                    {[0, 0.5, 1].map((r, idx) => {
                      const y = baseY - r * chartH
                      return (
                        <g key={idx}>
                          <text
                            x="34"
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-[#64748B] text-[10px] tabular-nums"
                          >
                            {millionTick(yMax * r)}
                          </text>
                          <line
                            x1={startX}
                            y1={y}
                            x2={endX}
                            y2={y}
                            stroke="rgba(148,163,184,0.2)"
                            strokeWidth="1"
                          />
                        </g>
                      )
                    })}

                    {hourlySeries.map((item, idx) => {
                      const barH = (item.gamingMillionVND / yMax) * chartH
                      const x = startX + idx * colW + colW * 0.18
                      const bw = colW * 0.64
                      const isHovered = hoveredHourIdx === idx

                      return (
                        <g
                          key={item.hourIndex}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredHourIdx(idx)}
                          onMouseLeave={() => setHoveredHourIdx(null)}
                        >
                          <rect
                            x={x}
                            y={baseY - barH}
                            width={bw}
                            height={Math.max(2, barH)}
                            rx="3.5"
                            fill={
                              item.isPeak
                                ? 'url(#hourBarPeakOrange)'
                                : 'url(#hourBarCyan)'
                            }
                            opacity={isHovered ? 1 : 0.9}
                          />
                          {idx % 2 === 0 && (
                            <text
                              x={x + bw / 2}
                              y="182"
                              textAnchor="middle"
                              className="fill-[#64748B] text-[9.5px] font-medium tabular-nums"
                            >
                              {item.hourLabel}
                            </text>
                          )}
                        </g>
                      )
                    })}
                  </svg>
                )
              })()}

              {hoveredHourIdx !== null && hourlySeries[hoveredHourIdx] && (
                <div className="mt-1 px-3 py-2 rounded-xl bg-white/90 border border-white text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#243746]">
                    Khung giờ {hourlySeries[hoveredHourIdx].timeRange}
                    {hourlySeries[hoveredHourIdx].isPeak && (
                      <span className="ml-2 px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#FFAA24] text-[10px] font-bold">
                        Khung giờ cao điểm
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span>
                      Doanh thu giờ chơi:{' '}
                      <strong className="text-[#06B6D4]">
                        {formatVNDecimal(hourlySeries[hoveredHourIdx].gamingMillionVND, 1)} triệu đ
                      </strong>
                    </span>
                    <span className="text-[#64748B]">
                      Máy hoạt động:{' '}
                      <strong className="text-[#243746]">
                        {formatVNNumber(hourlySeries[hoveredHourIdx].activeDevices)} máy
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chart B — Phân loại máy theo hiệu quả doanh thu (5 cols) */}
          <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                  Phân loại máy theo hiệu quả doanh thu
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Ngưỡng KPI cấu hình theo doanh thu giờ chơi / máy / ngày
                </p>
                {machineCoverage && !machineCoverage.complete && (
                  <p className="text-[11px] text-[#D97706] font-semibold mt-1">
                    {machineCoverage.missing
                      ? 'Chưa đủ dữ liệu: có chi nhánh chưa có doanh thu theo máy trên chuỗi'
                      : `Chưa đủ dữ liệu: doanh thu theo máy mới ghi được ${formatVNNumber(
                          machineCoverage.tracked,
                        )} / ${formatVNNumber(machineCoverage.total)} đ (chỉ tính từ sau nâng cấp contract)`}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDeviceExplorerOpen(true)}
                className="text-[11px] font-bold text-[#06B6D4] hover:underline cursor-pointer shrink-0"
              >
                Chi tiết máy →
              </button>
            </div>

            <div className="my-3 flex flex-col sm:flex-row items-center justify-between gap-4">
              {/* Donut Chart */}
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                {(() => {
                  const r = 48
                  const c = 2 * Math.PI * r
                  let acc = 0
                  return (
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r={r}
                        fill="none"
                        stroke="#E0F7FA"
                        strokeWidth="13"
                      />
                      {deviceCategories.map((cat) => {
                        const seg = ((cat.sharePct || 0) / 100) * c
                        const offset = -acc
                        acc += seg
                        return (
                          <circle
                            key={cat.key}
                            cx="60"
                            cy="60"
                            r={r}
                            fill="none"
                            stroke={cat.colorHex}
                            strokeWidth="13"
                            strokeDasharray={`${seg} ${c}`}
                            strokeDashoffset={offset}
                          />
                        )
                      })}
                    </svg>
                  )
                })()}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[20px] font-extrabold text-[#243746] tabular-nums leading-tight">
                    {formatVNNumber(metrics.totalMachines)}
                  </span>
                  <span className="text-[10.5px] text-[#64748B] font-medium">Tổng máy</span>
                </div>
              </div>

              {/* Category Breakdown List */}
              <div className="space-y-2.5 flex-1 w-full">
                {deviceCategories.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setSelectedDeviceTierFilter(cat.key)
                      setDeviceExplorerOpen(true)
                    }}
                    className="w-full text-left p-1.5 rounded-xl hover:bg-white/60 transition flex items-center justify-between gap-2 text-xs cursor-pointer"
                    title={cat.thresholdRule}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.colorHex }}
                      />
                      <div className="truncate">
                        <span className="font-bold text-[#243746]">{cat.label}</span>
                        <span className="block text-[10px] text-[#64748B] truncate">
                          {cat.thresholdRule}
                        </span>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="font-extrabold text-[#243746]">
                        {Number.isNaN(cat.sharePct) ? '—' : `${formatVNDecimal(cat.sharePct, 1)}%`}
                      </span>
                      <span className="block text-[10px] text-[#64748B]">
                        {Number.isNaN(cat.machineCount) ? '—' : `${formatVNNumber(cat.machineCount)} máy`}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Device Drill-down Explorer */}
        {deviceExplorerOpen && (
          <div className="ref-glass-card p-5 space-y-3.5 border border-[#67E8F9]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#243746]">
                  Danh sách hiệu suất từng máy • {currentStoreForDevices.storeName} (
                  {currentStoreForDevices.storeCode})
                </h3>
                <p className="text-xs text-[#64748B]">
                  Nhấn vào từng máy để xem lịch sử doanh thu 7 ngày, số phiên chơi và cấu hình phần cứng
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { key: 'all', label: 'Tất cả máy' },
                    { key: 'high', label: 'Hiệu quả cao' },
                    { key: 'medium', label: 'Trung bình' },
                    { key: 'low', label: 'Thấp' },
                    { key: 'zero', label: 'Không doanh thu' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelectedDeviceTierFilter(f.key)}
                    className={
                      selectedDeviceTierFilter === f.key
                        ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer'
                        : 'px-3 py-1 rounded-full ref-glass-pill text-[#64748B] hover:text-[#243746] font-medium cursor-pointer'
                    }
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {storeDevices.map((dev) => (
                <div
                  key={dev.deviceId}
                  onClick={() => setSelectedDeviceDetail(dev)}
                  className="p-3.5 rounded-2xl bg-white/75 border border-white hover:border-[#22D3EE] transition cursor-pointer flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-extrabold text-sm text-[#06B6D4]">
                      {dev.deviceCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        dev.tier === 'high'
                          ? 'bg-[#E0F7FA] text-[#06B6D4]'
                          : dev.tier === 'medium'
                            ? 'bg-[#E0F7FA]/60 text-[#243746]'
                            : dev.tier === 'low'
                              ? 'bg-[#FFF3DB] text-[#FFAA24]'
                              : 'bg-slate-200/70 text-[#64748B]'
                      }`}
                    >
                      {dev.tierLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">{dev.zone}</div>
                  <div className="pt-1 border-t border-slate-200/60 flex items-end justify-between">
                    <div>
                      <span className="text-[10.5px] text-[#64748B] block">
                        Doanh thu giờ chơi
                      </span>
                      <span className="text-sm font-extrabold text-[#243746] tabular-nums">
                        {formatVNNumber(dev.gamingRevenueVND)} đ
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#06B6D4] tabular-nums">
                      {formatVNDecimal(dev.usageHours, 1)}h • {dev.sessionsCount} phiên
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ==================================================== */}
      {/* 9. SECTION 05 — DANH SÁCH TIỆM                       */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-[28px] sm:text-[32px] font-extrabold text-[#64748B]/45 leading-none select-none">
              05
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight">
              Danh sách tiệm
            </h2>
          </div>

          {/* Search, Region Filter & Export Excel */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Tìm tên tiệm..."
                className="ref-glass-pill rounded-full pl-8 pr-4 py-1.5 text-xs font-medium text-[#243746] placeholder:text-[#64748B] w-48 sm:w-56 focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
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
                value={
                  selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion
                }
                onChange={(e) => {
                  const reg = e.target.value
                  setTableRegion(reg)
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-3.5 pr-7 py-1.5 text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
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
              className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 text-[#06B6D4]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>

        {/* Store Revenue Table */}
        <div className="ref-glass-card overflow-hidden">
          <ResponsiveTableContainer>
            <table className="w-full min-w-[860px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 bg-white/35 text-[11px] font-bold text-[#64748B]">
                  <th className="py-3.5 px-4 w-12">#</th>
                  <th className="py-3.5 px-4 whitespace-nowrap vvp-sticky-col">Tên tiệm</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Khu vực</th>
                  <th
                    onClick={() => handleSort('depositVND')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                  >
                    Tiền nạp (VND) ↕
                  </th>
                  <th
                    onClick={() => handleSort('gamingRevenueVND')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                  >
                    Doanh thu giờ chơi (VND) ↕
                  </th>
                  <th
                    onClick={() => handleSort('fnbRevenueVND')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                  >
                    Doanh thu ăn uống (VND) ↕
                  </th>
                  <th
                    onClick={() => handleSort('totalActualRevenueVND')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                  >
                    Tổng doanh thu (VND) ↕
                  </th>
                  <th
                    onClick={() => handleSort('activeAccounts')}
                    className="py-3.5 px-4 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                  >
                    Tài khoản hoạt động ↕
                  </th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50">
                {paginatedStores.map((store, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1
                  const dep = store.depositVND
                  const gam = store.gamingRevenueVND
                  const fnb = store.fnbRevenueVND
                  // Strictly Gaming + F&B
                  const tot = gam + fnb
                  const isSelected = activeStore?.storeId === store.storeId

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
                        isSelected ? 'bg-[#E0F7FA]/65' : 'hover:bg-white/60'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-bold text-[#64748B] tabular-nums">
                        {rowNum}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#243746] whitespace-nowrap vvp-sticky-col">
                        {store.storeName}
                      </td>
                      <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap">{store.region}</td>
                      <td className="py-3.5 px-4 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(dep)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(gam)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(fnb)}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(tot)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatVNNumber(store.activeAccounts)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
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
                          className="px-3 py-1 rounded-full bg-[#E0F7FA]/90 hover:bg-[#22D3EE] text-[#06B6D4] hover:text-white font-bold text-[11px] transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Xem chi tiết</span>
                          <span>→</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {paginatedStores.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-[#64748B]">
                      Chưa có dữ liệu tiệm phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </ResponsiveTableContainer>

          {/* Pagination Footer */}
          <div className="px-4 py-3 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
            <span>
              Hiển thị {(safePage - 1) * pageSize + 1} -{' '}
              {Math.min(safePage * pageSize, filteredStores.length)} của{' '}
              {filteredStores.length} tiệm
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/70 disabled:opacity-40 cursor-pointer"
              >
                ‹
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(Math.min(totalPages, p))}
                  className={`w-7 h-7 rounded-full font-bold tabular-nums cursor-pointer transition ${
                    safePage === p
                      ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white shadow-xs'
                      : 'text-[#243746] hover:bg-white/70'
                  }`}
                >
                  {p}
                </button>
              ))}
              {totalPages > 5 && (
                <>
                  <span className="px-1">...</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    className="px-2 h-7 rounded-full text-[#243746] hover:bg-white/70 font-semibold tabular-nums cursor-pointer"
                  >
                    {totalPages}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/70 disabled:opacity-40 cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 08: RECENT SPENDING TRANSACTIONS (DEEP LINK TO LỊCH SỬ / CHI TIÊU) */}
      <section className="ref-glass-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#243746]">
              Giao dịch chi tiêu tại tiệm gần đây
            </h2>
            <p className="text-xs text-[#64748B]">
              Nhấn vào giao dịch bất kỳ để mở Chi tiết giao dịch trong module Lịch sử / Chi tiêu
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              navigateToGlobalHistory({
                sourceModule: 'revenue',
                sourceLabel: 'Doanh thu tiệm',
                category: 'spending',
              })
            }
            className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0891B2] hover:text-[#06B6D4] transition cursor-pointer"
          >
            Xem toàn bộ Lịch sử chi tiêu →
          </button>
        </div>

        <ResponsiveTableContainer>
          <table className="w-full text-left border-collapse text-xs min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                <th className="py-2.5 px-3">Mã giao dịch</th>
                <th className="py-2.5 px-3">Tiệm</th>
                <th className="py-2.5 px-3">Tài khoản / Máy</th>
                <th className="py-2.5 px-3">Loại dịch vụ</th>
                <th className="py-2.5 px-3">Thời gian</th>
                <th className="py-2.5 px-3 text-right">Số tiền chi tiêu</th>
                <th className="py-2.5 px-3 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {closedSpendRows
                ? closedSpendRows.map((row) => (
                    <tr key={row.id} className="hover:bg-white/65 transition">
                      <td className="py-2.5 px-3 font-mono font-extrabold text-[#06B6D4]">{row.id}</td>
                      <td className="py-2.5 px-3 font-bold text-[#243746]">{row.storeName}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-[#64748B]">{row.user.slice(0, 8)}…</span>{' '}
                        <span className="font-mono text-[#64748B]">({row.pcId.slice(0, 8)})</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#243746]">
                        Giờ chơi PC ({row.minutes} phút)
                      </td>
                      <td className="py-2.5 px-3 text-[#64748B]">{row.at}</td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#243746] tabular-nums">
                        {formatVNNumber(row.amount)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#64748B]">—</td>
                    </tr>
                  ))
                : (
                    <tr>
                      <td colSpan={7} className="py-4 px-3 text-center text-[#64748B] font-semibold">
                        — Chưa có giao dịch chi tiêu nào trên chuỗi
                      </td>
                    </tr>
                  )}
            </tbody>
          </table>
        </ResponsiveTableContainer>
      </section>
        </>
      )}
    </div>
  )
}

