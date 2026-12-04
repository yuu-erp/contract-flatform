import React, { useEffect, useState } from 'react'
import {
  applyChainOverview,
  customTimeframe,
  dayKey,
  isoDayKey,
  pendingChainOverview,
  periodWindow,
} from '@/contracts/chain-overview'
import {
  formatCountVN,
  formatGrowthVN,
  formatMoneyVN,
  formatShareVN,
  mergeDishes,
  sumBy,
} from '@/contracts/chain-analytics'
import { buildChainGrowth } from '@/contracts/chain-growth'
import { useChainAnalytics } from '@/hooks/useChainAnalytics'
import { useChainCampaigns } from '@/hooks/useChainCampaigns'
import { chainCategoryBuckets } from './game-chain'
import { useBranchPeople } from '@/hooks/useBranchPeople'
import { useChainBranches } from '@/hooks/useChainBranches'
import { useChainOverview } from '@/hooks/useChainOverview'
import { useGetActiveWallet } from '@/hooks/useGetActiveWallet'
import { DashboardAccessGate, useDashboardAccess } from './dashboard-access-gate'
import { appPathname, isSettingsPath, pushAppRoute } from '@/lib/app-url'
import { CampaignAnalyticsPage } from './campaign-analytics-page'
import { buildChainOverviewDetail } from './chain-section-details'
import { CrystalSphere, MiniSparkline } from './crystal-graphics'
import { DashboardHeader } from './dashboard-header'
import { FnbAnalyticsPage } from './fnb-analytics-page'
import type { FnbAnalyticsTabKey } from './fnb-mock-data'
import { GameAnalyticsPage } from './game-analytics-page'
import type { GameAnalyticsTabKey } from './game-mock-data'
import {
  AnimatedValue,
  MasterSectionHeader,
  SectionDetailModal,
} from './glass-primitives'
import {
  type FilterStoreOption,
  getFilterTimeframeSummary,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  GlobalFilterContext,
  isChainStoreId,
  loadInitialGlobalFilterState,
  normalizeGlobalFilterState,
  saveGlobalFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import { GrowthAnalyticsPage } from './growth-analytics-page'
import { formatVNDecimal, formatVNNumber } from './growth-mock-data'
import { blankMock, blankSectionDetail } from './blank-data'
import { HistoryAnalyticsPage } from './history-analytics-page'
import {
  HISTORY_NAVIGATION_EVENT,
  type HistoryDeepLinkPayload,
} from './history-mock-data'
import { LoyaltyAnalyticsPage } from './loyalty-analytics-page'
import {
  DASHBOARD_DATA_BY_TIMEFRAME,
  NAV_SECTIONS,
  SECTION_DETAILS,
  TIMEFRAME_OPTIONS,
  type ChainTimeframe,
  type TimeframeKey,
} from './mock-data'
import {
  computeDashboardAccess,
  loadShopOwners,
  loadViewerSession,
  saveViewerSession,
  shortenWalletAddress,
  type ShopOwnerAccount,
  type ViewerSessionState,
} from './owner-settings-data'
import { PlatformSettingsPage } from './platform-settings-page'
import { RevenueAnalyticsPage } from './revenue-analytics-page'
import type { TechnicalAnalyticsTabKey } from './technical-mock-data'

/** "↑ +x%" / "↓ -x%" line under a KPI; renders nothing when there is no comparison. */
const GrowthLine: React.FC<{ growth: string; label: string }> = ({ growth, label }) => {
  if (!growth) return null
  const down = growth.trim().startsWith('-')
  const up = growth.trim().startsWith('+')
  return (
    <div>
      <div
        className={`flex items-center gap-1 text-[13px] font-bold ${
          down ? 'text-[#ef4444]' : 'text-[#10b981]'
        }`}
      >
        {down ? <span>↓</span> : up ? <span>↑</span> : null}
        <AnimatedValue value={growth} />
      </div>
      <div className="text-[11.5px] text-[#788ca2] mt-0.5 whitespace-nowrap">{label}</div>
    </div>
  )
}

const BG_TOP_URL = `${import.meta.env.BASE_URL}assets/bg-section-top.png`
const BG_BOTTOM_URL = `${import.meta.env.BASE_URL}assets/bg-section-bottom.png`

interface OwnerDashboardProps {
  initialPage?:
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
  initialGameTab?: GameAnalyticsTabKey
  initialFnbTab?: FnbAnalyticsTabKey
  initialTechnicalTab?: TechnicalAnalyticsTabKey
}

function percentNumber(value: string) {
  const n = Number(value.replace('%', '').trim().replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Only an admin / owner or an agent wallet sees the dashboard; others go to /wallet. */
export const OwnerDashboard: React.FC<OwnerDashboardProps> = (props) => (
  <DashboardAccessGate>
    <OwnerDashboardContent {...props} />
  </DashboardAccessGate>
)

const OwnerDashboardContent: React.FC<OwnerDashboardProps> = ({
  initialPage,
  initialGameTab,
  initialFnbTab,
  initialTechnicalTab: _initialTechnicalTab,
}) => {
  const [activePage, setActivePage] = useState<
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
  >(() => {
    if (initialPage) return initialPage
    if (typeof window !== 'undefined') {
      const path = appPathname()
      if (isSettingsPath(path)) {
        return 'settings'
      }
      if (path.startsWith('/history')) {
        return 'history'
      }
      if (path.startsWith('/technical')) {
        return 'technical'
      }
      if (path.startsWith('/fb')) {
        return 'fnb'
      }
      if (path.startsWith('/games')) {
        return 'games'
      }
      if (path.startsWith('/campaigns')) {
        return 'campaigns'
      }
      if (path.startsWith('/revenue')) {
        return 'revenue'
      }
      if (path.startsWith('/loyalty')) {
        return 'loyalty'
      }
      if (path.startsWith('/growth')) {
        return 'growth'
      }
    }
    return 'overview'
  })
  const [historyDeepLink, setHistoryDeepLink] = useState<HistoryDeepLinkPayload | null>(null)
  const [restoredSubTab, setRestoredSubTab] = useState<string | undefined>(undefined)
  const [historyReturnState, setHistoryReturnState] = useState<{
    page:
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
    sectionId: string
    subTab?: string
    scrollY: number
  } | null>(null)
  const [sharedFilterState, setSharedFilterState] = useState<GlobalAnalyticsFilterState>(() =>
    loadInitialGlobalFilterState(),
  )
  const [timeframe, setTimeframe] = useState<TimeframeKey>(() => {
    const initial = loadInitialGlobalFilterState()
    return initial.timeframe === 'today' ||
      initial.timeframe === '7d' ||
      initial.timeframe === '30d' ||
      initial.timeframe === 'all'
      ? initial.timeframe
      : '30d'
  })
  const [activeSectionId, setActiveSectionId] = useState<string>('sec-tongquan')
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null)
  const [hoveredGrowthIndex, setHoveredGrowthIndex] = useState<number | null>(null)
  const [pinnedGrowthIndex, setPinnedGrowthIndex] = useState<number | null>(6)
  const [activeLoyaltySlice, setActiveLoyaltySlice] = useState<'used' | 'remaining' | null>(null)
  const [activeGenreSlice, setActiveGenreSlice] = useState<'fps' | 'moba' | 'other' | null>(null)

  const [shopOwners, setShopOwners] = useState<ShopOwnerAccount[]>(() => loadShopOwners())
  // The account-perspective switch is gone from the header: always the wallet's own view.
  const [viewerSession, setViewerSession] = useState<ViewerSessionState>(() => ({
    ...loadViewerSession(),
    mode: 'vvp_owner',
  }))

  useEffect(() => {
    const handlePermissionsUpdated = () => {
      setShopOwners(loadShopOwners())
      setViewerSession({ ...loadViewerSession(), mode: 'vvp_owner' })
    }
    window.addEventListener('vvp-permissions-updated', handlePermissionsUpdated)
    return () => window.removeEventListener('vvp-permissions-updated', handlePermissionsUpdated)
  }, [])

  const dashboardAccess = React.useMemo(
    () =>
      computeDashboardAccess(viewerSession, shopOwners, sharedFilterState.selectedStoreId),
    [viewerSession, shopOwners, sharedFilterState.selectedStoreId],
  )

  const handleChangeViewerSession = (next: ViewerSessionState) => {
    setViewerSession(next)
    saveViewerSession(next)
    if (next.mode === 'shop_owner' && next.shopOwnerId) {
      const targetOwner = shopOwners.find((o) => o.id === next.shopOwnerId)
      const ownerStoreIds = targetOwner?.assignedStoreIds ?? []
      if (
        sharedFilterState.selectedStoreId !== 'all' &&
        !ownerStoreIds.includes(sharedFilterState.selectedStoreId)
      ) {
        handleUpdateSharedFilter({
          ...sharedFilterState,
          selectedStoreId: 'all',
          selectedRegion: 'Tất cả khu vực',
          scope: 'system',
        })
      }
    }
  }

  const handleUpdateSharedFilter: React.Dispatch<React.SetStateAction<GlobalAnalyticsFilterState>> = (
    updater,
  ) => {
    setSharedFilterState((prev) => {
      const rawNext = typeof updater === 'function' ? updater(prev) : updater
      const normalized = normalizeGlobalFilterState(rawNext)
      saveGlobalFilterState(normalized)
      if (
        normalized.timeframe === 'today' ||
        normalized.timeframe === '7d' ||
        normalized.timeframe === '30d' ||
        normalized.timeframe === 'all'
      ) {
        setTimeframe(normalized.timeframe)
      }
      return normalized
    })
  }

  useEffect(() => {
    saveGlobalFilterState(sharedFilterState)
  }, [sharedFilterState])

  // If the current page is not allowed by dashboardAccess (e.g. Shop Owner switches to a store without Mở máy), redirect to Overview
  useEffect(() => {
    if (activePage === 'overview' || activePage === 'settings' || activePage === 'history') return
    if (!dashboardAccess.allowedPages.includes(activePage)) {
      setActivePage('overview')
      if (typeof window !== 'undefined' && appPathname() !== '/') {
        pushAppRoute('/')
      }
    }
  }, [activePage, dashboardAccess.allowedPages])

  // Global listener for deep-linking from any module into Global History
  useEffect(() => {
    const handleNavigateHistory = (e: Event) => {
      const customEvt = e as CustomEvent<HistoryDeepLinkPayload>
      const payload = customEvt.detail
      if (!payload) return

      setHistoryReturnState({
        page: payload.sourceModule || activePage,
        sectionId: activeSectionId,
        subTab: payload.sourceSubTab,
        scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      })
      setHistoryDeepLink(payload)
      setActivePage('history')
      setActiveSectionId('sec-lichsu')

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams()
        if (payload.category && payload.category !== 'all') {
          params.set('category', payload.category)
        }
        if (payload.recordId) {
          params.set('recordId', payload.recordId)
        }
        if (payload.accountId) {
          params.set('accountId', payload.accountId)
        }
        if (payload.deviceId) {
          params.set('deviceId', payload.deviceId)
        }
        if (payload.searchQuery) {
          params.set('q', payload.searchQuery)
        }
        const qs = params.toString()
        pushAppRoute(qs ? `/history?${qs}` : '/history')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }

    window.addEventListener(HISTORY_NAVIGATION_EVENT, handleNavigateHistory)
    return () => window.removeEventListener(HISTORY_NAVIGATION_EVENT, handleNavigateHistory)
  }, [activePage, activeSectionId])

  const effectiveTimeframeKey: TimeframeKey =
    sharedFilterState.timeframe === 'today' ||
    sharedFilterState.timeframe === '7d' ||
    sharedFilterState.timeframe === '30d' ||
    sharedFilterState.timeframe === 'all'
      ? sharedFilterState.timeframe
      : timeframe
  // Period the chain is read for. A date picked in the filter ("Áp dụng lịch") becomes a
  // custom range; the quick pills keep their own key.
  const chainTimeframe: ChainTimeframe = React.useMemo(() => {
    if (sharedFilterState.timeframe !== 'custom') return effectiveTimeframeKey
    const picked = sharedFilterState.customDate
    const from = isoDayKey(picked.mode === 'single' ? picked.singleDate : picked.startDate)
    const to = isoDayKey(picked.mode === 'single' ? picked.singleDate : picked.endDate)
    return from != null && to != null && to >= from ? customTimeframe(from, to) : effectiveTimeframeKey
  }, [sharedFilterState.timeframe, sharedFilterState.customDate, effectiveTimeframeKey])
  // Sample snapshot with every figure blanked to '—'; chain values are layered on top.
  const baseData = React.useMemo(
    () => blankMock(DASHBOARD_DATA_BY_TIMEFRAME[effectiveTimeframeKey]),
    [effectiveTimeframeKey],
  )
  // ── On-chain branch directory (EnhancedAgentManagement) ─────────────────────
  const activeWallet = useGetActiveWallet()
  const walletAccess = useDashboardAccess()
  // An agent sees only its own branches; an admin / owner the whole system.
  const chainBranches = useChainBranches(
    activeWallet.data?.address,
    walletAccess?.role === 'agent' ? walletAccess.address : undefined,
  )
  const chainStores = chainBranches.stores
  const chainStoreOptions = React.useMemo<FilterStoreOption[]>(
    () =>
      chainStores.map((store) => ({
        id: store.id,
        name: store.name,
        region: store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực'),
        address: store.resolved.address || store.resolved.warning || '',
      })),
    [chainStores],
  )
  const activeChainStore = isChainStoreId(sharedFilterState.selectedStoreId)
    ? (chainStores.find((store) => store.id === sharedFilterState.selectedStoreId) ?? null)
    : null
  // Branches that the overview KPIs are computed on, following the filter:
  // one branch → that branch; a region → branches resolved into that region;
  // otherwise the whole system. `undefined` while the directory is loading.
  // Only branches that already existed by the last day of the period: a branch opened after
  // it has no figures there, and its current machines / games / sessions must not show.
  const scopedChainBranches = React.useMemo(() => {
    if (chainBranches.isLoading || chainBranches.isError) return undefined
    const periodEnd = periodWindow(chainTimeframe).toDay
    const existed = (store: (typeof chainStores)[number]) =>
      !(store.createdAt > 0) || dayKey(store.createdAt) <= periodEnd
    if (activeChainStore) return [activeChainStore].filter(existed)
    if (sharedFilterState.selectedRegion !== 'Tất cả khu vực') {
      return chainStores.filter(
        (store) => store.resolved.region === sharedFilterState.selectedRegion && existed(store),
      )
    }
    return chainStores.filter(existed)
  }, [
    chainBranches.isLoading,
    chainBranches.isError,
    activeChainStore,
    chainStores,
    sharedFilterState.selectedRegion,
    chainTimeframe,
  ])

  // Branches whose on-chain createdAt falls inside the selected period.
  const newChainBranches = React.useMemo(() => {
    if (!scopedChainBranches) return null
    const window = periodWindow(chainTimeframe)
    return scopedChainBranches.filter((branch) => {
      const created = dayKey(branch.createdAt)
      return branch.createdAt > 0 && created >= window.fromDay && created <= window.toDay
    }).length
  }, [scopedChainBranches, chainTimeframe])

  // "Tăng trưởng" section from branch createdAt. Machines have no history on chain,
  // so only the current count is shown (see docs/chain-dashboard-fields.md).
  const chainGrowthView = React.useMemo(() => {
    if (!scopedChainBranches) return null
    const growth = buildChainGrowth(scopedChainBranches, chainTimeframe)
    const maxCount = Math.max(1, ...growth.points.map((point) => point.storeCount))
    const step = Math.max(1, Math.ceil(maxCount / 4))
    const top = step * 4
    const toY = (count: number) => 160 - (count / top) * 140
    const points = growth.points.map((point, index) => ({
      x: 38 + (400 / (growth.points.length - 1)) * index,
      yBlue: toY(point.storeCount),
      dateLabel: point.dateLabel,
      axisLabel: point.axisLabel,
      stores: `${point.storeCount.toLocaleString('vi-VN')} tiệm`,
      machines:
        point.machineCount == null
          ? 'chưa có lịch sử'
          : `${point.machineCount.toLocaleString('vi-VN')} máy (hiện tại)`,
      growthText: point.growthText,
    }))
    return {
      ...growth,
      points,
      yTicks: [4, 3, 2, 1, 0].map((n) => ({
        label: (step * n).toLocaleString('vi-VN'),
        y: 160 - (n / 4) * 140,
      })),
    }
  }, [scopedChainBranches, chainTimeframe])

  const branchPeople =useBranchPeople(activeWallet.data?.address, activeChainStore)
  const branchManagerLabel = React.useMemo(() => {
    if (!activeChainStore) return null
    if (branchPeople.isLoading) return 'Quản lý: đang tải…'
    const people = branchPeople.data ?? []
    const managers = people.filter((person) => person.role === 'manager')
    const shown = managers.length > 0 ? managers : people
    if (shown.length === 0) return 'Quản lý: chưa gán'
    const names = shown.map((person) => person.name || shortenWalletAddress(person.wallet))
    return `${managers.length > 0 ? 'Quản lý' : 'Đồng sở hữu'}: ${names.join(', ')}`
  }, [activeChainStore, branchPeople.isLoading, branchPeople.data])

  // A persisted chain store id that no longer exists on chain → back to "all".
  const staleChainStoreId =
    !chainBranches.isLoading &&
    !chainBranches.isError &&
    isChainStoreId(sharedFilterState.selectedStoreId) &&
    !activeChainStore
  useEffect(() => {
    if (!staleChainStoreId) return
    handleUpdateSharedFilter((prev) => ({
      ...prev,
      selectedStoreId: 'all',
      scope: prev.selectedRegion === 'Tất cả khu vực' ? 'system' : 'region',
    }))
  }, [staleChainStoreId])

  const activeShopOwnerObj =
    viewerSession.mode === 'shop_owner' && viewerSession.shopOwnerId
      ? shopOwners.find((o) => o.id === viewerSession.shopOwnerId) ?? null
      : null

  const data = baseData

  const chainQuery = useChainOverview(
    activeWallet.data?.address,
    chainTimeframe,
    scopedChainBranches,
    sharedFilterState.comparePrev,
  )
  const view = React.useMemo(
    () =>
      chainQuery.data ? applyChainOverview(data, chainQuery.data) : pendingChainOverview(data),
    [data, chainQuery.data],
  )
  const loyaltyArc = React.useMemo(() => {
    const circ = 301.6
    const raw = chainQuery.data ? percentNumber(view.loyalty.redemptionRate) : null
    const rate = raw ?? 0
    const used = (Math.min(100, rate) / 100) * circ
    return {
      fromChain: chainQuery.data != null && raw != null,
      usedDash: `${used.toFixed(1)} ${circ}`,
      restDash: `${(circ - used).toFixed(1)} ${circ}`,
      restOffset: `-${used.toFixed(1)}`,
      restText: `${(100 - Math.min(100, rate)).toFixed(1).replace('.', ',')}%`,
    }
  }, [chainQuery.data, view.loyalty.redemptionRate])
  const gameShareLabel = chainQuery.data?.gameShareBasis === 'time' ? 'giờ chơi' : 'lượt chơi'
  const revenueSplit = React.useMemo(() => {
    if (!chainQuery.data) return { fnb: 50, machine: 50 }
    const fnb = percentNumber(view.revenue.fnbService.percent) ?? 0
    const machine = percentNumber(view.revenue.machineRental.percent) ?? 0
    const sum = fnb + machine
    if (sum <= 0) return { fnb: 0, machine: 100 }
    return { fnb: (fnb / sum) * 100, machine: (machine / sum) * 100 }
  }, [chainQuery.data, view.revenue.fnbService.percent, view.revenue.machineRental.percent])
  const chainStatus = chainBranches.isLoading
    ? 'Đang đọc danh sách chi nhánh trên chuỗi…'
    : chainBranches.isError
      ? chainBranches.error instanceof Error
        ? chainBranches.error.message
        : 'Không đọc được danh sách chi nhánh trên chuỗi'
      : chainQuery.isLoading
    ? 'Đang đọc dữ liệu trên chuỗi…'
    : chainQuery.isError
      ? chainQuery.error instanceof Error
        ? chainQuery.error.message
        : 'Không đọc được dữ liệu trên chuỗi'
      : chainQuery.data
        ? `Số liệu trên chuỗi${
            chainQuery.data.skippedBranches > 0
              ? ` · bỏ qua ${chainQuery.data.skippedBranches} tiệm không bật module`
              : ''
          }`
        : null
  const pointsSuffix = chainQuery.data ? chainQuery.data.loyaltyUnit || 'điểm' : ''
  const walletLive = chainQuery.data?.walletPoints != null
  const walletSuffix = chainQuery.data?.walletUnit || 'điểm'
  const walletNote =
    chainQuery.data == null || !walletLive
      ? null
      : chainQuery.data.walletMissed > 0
        ? `Không đọc được member của ${chainQuery.data.walletMissed} tiệm`
        : 'Số dư điểm hiện tại'
  const moneySuffix = chainQuery.data
    ? chainQuery.data.revenueUnit
      ? `${chainQuery.data.revenueUnit} VND`
      : 'VND'
    : ''

  // Detail-level chain reads (F&B, dishes, sessions…) shared with the detail pages.
  const chainAnalytics = useChainAnalytics(
    scopedChainBranches,
    chainTimeframe,
    sharedFilterState.comparePrev,
  )
  const ownerCampaigns = useChainCampaigns(scopedChainBranches)
  const machineMoves = React.useMemo(() => {
    const branches = chainAnalytics.data?.branches
    if (!branches) return null
    const series = branches.map((branch) => branch.fields.stationSeries)
    if (series.some((rows) => rows == null)) return null
    const totals = { added: 0, deactivated: 0, reactivated: 0 }
    for (const rows of series) {
      for (const row of rows ?? []) {
        totals.added += row.added
        totals.deactivated += row.deactivated
        totals.reactivated += row.reactivated
      }
    }
    return totals
  }, [chainAnalytics.data])
  const genreShares = React.useMemo(() => {
    if (!chainAnalytics.data) return null
    const buckets = chainCategoryBuckets(chainAnalytics.data)
    if (!buckets) return null
    const total = buckets.fps + buckets.moba + buckets.other || 1
    const circ = 2 * Math.PI * 38
    let offset = 0
    const arc = (seconds: number) => {
      const length = (seconds / total) * circ
      const item = {
        dash: `${length.toFixed(1)} ${circ.toFixed(1)}`,
        offset: `${-offset}`,
        pct: `${((seconds / total) * 100).toFixed(1).replace('.', ',')}%`,
        hours: `${Math.round(seconds / 3600).toLocaleString('vi-VN')} giờ`,
      }
      offset += length
      return item
    }
    return { fps: arc(buckets.fps), moba: arc(buckets.moba), other: arc(buckets.other) }
  }, [chainAnalytics.data])
  const fnbView = React.useMemo(() => {
    const branches = chainAnalytics.data?.branches
    if (!branches) return null
    const revenue = sumBy(branches, (b) => b.fnbRevenue)
    const previous = sumBy(branches, (b) => b.prevFnbRevenue)
    const orders = sumBy(branches, (b) => b.fnbOrders)
    const cancelled = sumBy(branches, (b) => b.fnbCancelled)
    const customers = sumBy(branches, (b) => b.fnbCustomers)
    const leader = [...branches].sort((a, b) => b.fnbRevenue - a.fnbRevenue)[0]
    const dishes = mergeDishes(branches).slice(0, 3)
    return {
      revenue: formatMoneyVN(revenue),
      growth: sharedFilterState.comparePrev ? formatGrowthVN(revenue, previous) : '',
      orders: formatCountVN(orders),
      cancelRate: formatShareVN(cancelled, orders + cancelled),
      cancelled: formatCountVN(cancelled),
      customers: formatCountVN(customers),
      aov: orders > 0 ? formatMoneyVN(revenue / orders) : '—',
      dishes,
      leader: leader && leader.fnbRevenue > 0 ? leader : null,
    }
  }, [chainAnalytics.data, sharedFilterState.comparePrev])

  const currentTimeframeOption =
    TIMEFRAME_OPTIONS.find((t) => t.key === effectiveTimeframeKey) ?? TIMEFRAME_OPTIONS[2]
  const overviewTimeSummary = getFilterTimeframeSummary(sharedFilterState)

  useEffect(() => {
    const handlePopState = () => {
      const path = appPathname()
      if (isSettingsPath(path)) {
        setActivePage('settings')
      } else if (path.startsWith('/history')) {
        setActivePage('history')
      } else if (path.startsWith('/technical')) {
        setActivePage('technical')
      } else if (path.startsWith('/fb')) {
        setActivePage('fnb')
      } else if (path.startsWith('/games')) {
        setActivePage('games')
      } else if (path.startsWith('/campaigns')) {
        setActivePage('campaigns')
      } else if (path.startsWith('/revenue')) {
        setActivePage('revenue')
      } else if (path.startsWith('/loyalty')) {
        setActivePage('loyalty')
      } else if (path.startsWith('/growth')) {
        setActivePage('growth')
      } else {
        setActivePage('overview')
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Scroll spy to highlight active nav tab on Overview
  useEffect(() => {
    if (activePage !== 'overview') return
    const handleScroll = () => {
      const scrollY = window.scrollY + 180
      let currentId = NAV_SECTIONS[0].id
      for (const sec of NAV_SECTIONS) {
        const el = document.getElementById(sec.id)
        if (el && el.offsetTop <= scrollY) {
          currentId = sec.id
        }
      }
      setActiveSectionId(currentId)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [activePage])

  const handleNavigatePage = (
    page:
      | 'overview'
      | 'growth'
      | 'loyalty'
      | 'revenue'
      | 'campaigns'
      | 'games'
      | 'fnb'
      | 'technical'
      | 'history'
      | 'settings',
    sectionId?: string,
  ) => {
    if (page !== 'history') {
      setHistoryDeepLink(null)
    }
    setActivePage(page)
    if (typeof window !== 'undefined') {
      const targetUrl =
        page === 'settings'
          ? '/settings'
          : page === 'history'
            ? '/history'
            : page === 'technical'
              ? '/technical/overview'
              : page === 'fnb'
                ? '/fb/services'
                : page === 'games'
                  ? '/games/apps'
                  : page === 'campaigns'
                    ? '/campaigns'
                    : page === 'revenue'
                      ? '/revenue'
                      : page === 'loyalty'
                        ? '/loyalty'
                        : page === 'growth'
                          ? '/growth'
                          : '/'
      if (appPathname() !== targetUrl.split('?')[0] && !(page === 'settings' && isSettingsPath(appPathname()))) {
        pushAppRoute(targetUrl)
      }
    }
    if (page === 'settings') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'history') {
      setActiveSectionId('sec-lichsu')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'growth') {
      setActiveSectionId('sec-tangtruong')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'loyalty') {
      setActiveSectionId('sec-diemthuong')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'revenue') {
      setActiveSectionId('sec-doanhthu')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'campaigns') {
      setActiveSectionId('sec-chiendich')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'games') {
      setActiveSectionId('sec-gameapp')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'fnb') {
      setActiveSectionId('sec-fnb')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else if (page === 'technical') {
      setActiveSectionId('sec-kythuat')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      const targetSec = sectionId ?? 'sec-tongquan'
      setActiveSectionId(targetSec)
      setTimeout(() => {
        if (targetSec === 'sec-tongquan') {
          window.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }
        const el = document.getElementById(targetSec)
        if (el) {
          const elementPosition = el.getBoundingClientRect().top + window.scrollY
          window.scrollTo({
            top: Math.max(0, elementPosition - 80),
            behavior: 'smooth',
          })
        } else if (SECTION_DETAILS[targetSec]) {
          setSelectedDetailId(targetSec)
        }
      }, 40)
    }
  }

  const handleSelectSection = (sectionId: string) => {
    if (sectionId === 'sec-tangtruong') {
      handleNavigatePage('growth', 'sec-tangtruong')
      return
    }
    if (sectionId === 'sec-diemthuong') {
      handleNavigatePage('loyalty', 'sec-diemthuong')
      return
    }
    if (sectionId === 'sec-doanhthu') {
      handleNavigatePage('revenue', 'sec-doanhthu')
      return
    }
    if (sectionId === 'sec-chiendich') {
      handleNavigatePage('campaigns', 'sec-chiendich')
      return
    }
    if (sectionId === 'sec-gameapp') {
      handleNavigatePage('games', 'sec-gameapp')
      return
    }
    if (sectionId === 'sec-fnb') {
      handleNavigatePage('fnb', 'sec-fnb')
      return
    }
    if (sectionId === 'sec-kythuat') {
      handleNavigatePage('technical', 'sec-kythuat')
      return
    }
    if (sectionId === 'sec-lichsu') {
      handleNavigatePage('history', 'sec-lichsu')
      return
    }
    setActiveSectionId(sectionId)
    const el = document.getElementById(sectionId)
    if (el) {
      const elementPosition = el.getBoundingClientRect().top + window.scrollY
      window.scrollTo({
        top: Math.max(0, elementPosition - 80),
        behavior: 'smooth',
      })
    } else if (SECTION_DETAILS[sectionId]) {
      setSelectedDetailId(targetSecFallback(sectionId))
    }
  }

  const targetSecFallback = (secId: string) => secId

  return (
    <GlobalFilterContext.Provider
      value={{
        filterState: sharedFilterState,
        setFilterState: handleUpdateSharedFilter,
        allowedStoreIds:
          viewerSession.mode === 'shop_owner' ? dashboardAccess.allowedStoreIds : undefined,
        isShopOwnerMode: viewerSession.mode === 'shop_owner',
        chainStores: chainStoreOptions,
      }}
    >
    <div className="bootrom-dashboard-root min-h-screen text-[#14233c] antialiased selection:bg-cyan-500 selection:text-white relative">
      {/* 3-SECTION RESPONSIVE BACKGROUND SYSTEM (Top, Middle, Bottom) */}
      <div className="bootrom-bg-system" aria-hidden="true">
        {/* SECTION B — MIDDLE BACKGROUND: Clean soft pastel blue-white middle region */}
        <div className="bootrom-bg-section-middle" />

        {/* SECTION A — TOP BACKGROUND: Proportional 1:1 unstretched top spheres & waves */}
        <div className="bootrom-bg-section-top">
          <img
            src={BG_TOP_URL}
            alt=""
            decoding="async"
            className="bootrom-bg-top-left"
          />
          <img
            src={BG_TOP_URL}
            alt=""
            decoding="async"
            className="bootrom-bg-top-right"
          />
        </div>

        {/* SECTION C — BOTTOM BACKGROUND: Proportional 1:1 unstretched bottom spheres & waves */}
        <div className="bootrom-bg-section-bottom">
          <img
            src={BG_BOTTOM_URL}
            alt=""
            decoding="async"
            className="bootrom-bg-bottom-left"
          />
          <img
            src={BG_BOTTOM_URL}
            alt=""
            decoding="async"
            className="bootrom-bg-bottom-right"
          />
        </div>
      </div>

      {/* Sticky Global Top Navigation Row */}
      <DashboardHeader
        activeSectionId={activeSectionId}
        activePage={activePage}
        onSelectSection={handleSelectSection}
        onOpenDetail={(id) => setSelectedDetailId(id)}
        onNavigatePage={handleNavigatePage}
        allowedNavSectionIds={dashboardAccess.allowedNavSectionIds}
        viewerSession={viewerSession}
        shopOwners={shopOwners}
        onChangeViewerSession={handleChangeViewerSession}
      />

      {activePage === 'settings' ? (
        <PlatformSettingsPage onBackToOverview={() => handleNavigatePage('overview', 'sec-tongquan')} />
      ) : activePage === 'growth' ? (
        <GrowthAnalyticsPage
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
          chainInactive={chainBranches.isLoading ? undefined : chainBranches.inactive}
        />
      ) : activePage === 'loyalty' ? (
        <LoyaltyAnalyticsPage
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
        />
      ) : activePage === 'revenue' ? (
        <RevenueAnalyticsPage
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
        />
      ) : activePage === 'campaigns' ? (
        <CampaignAnalyticsPage
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
        />
      ) : activePage === 'games' ? (
        <GameAnalyticsPage
          initialTab={
            (restoredSubTab as GameAnalyticsTabKey | undefined) || initialGameTab
          }
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
        />
      ) : activePage === 'fnb' ? (
        <FnbAnalyticsPage
          initialTab={(restoredSubTab as 'services' | 'brands') || initialFnbTab}
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          filterState={sharedFilterState}
          onFilterChange={handleUpdateSharedFilter}
          chainStores={scopedChainBranches}
          chainTimeframe={chainTimeframe}
        />
      ) : activePage === 'technical' ? (
        <section className="max-w-[1180px] mx-auto px-4 sm:px-6 py-8 space-y-4">
          <button
            type="button"
            onClick={() => handleNavigatePage('overview', 'sec-kythuat')}
            className="text-[12.5px] font-bold text-[#06B6D4] cursor-pointer"
          >
            ← Quay lại Tổng quan
          </button>
          <h1 className="text-[28px] sm:text-[34px] font-extrabold text-[#243746] tracking-tight">Kỹ thuật</h1>
          <div className="ref-glass-card p-10 flex flex-col items-center justify-center gap-2 text-center">
            <span className="text-[28px] font-extrabold text-[#94a3b8]">—</span>
            <span className="text-[13px] font-semibold text-[#475d75]">
              Chưa có dữ liệu kỹ thuật trên chuỗi (ticket hỗ trợ, sự cố máy, kỹ thuật viên).
            </span>
          </div>
        </section>
      ) : activePage === 'history' ? (
        <HistoryAnalyticsPage
          chainStores={chainBranches.isLoading || chainBranches.isError ? undefined : chainStores}
          chainMode
          onBackToOverview={(secId) => handleNavigatePage('overview', secId)}
          onNavigatePage={handleNavigatePage}
          dashboardAccess={dashboardAccess}
          deepLinkPayload={historyDeepLink}
          onClearDeepLink={() => setHistoryDeepLink(null)}
          onReturnToPreviousModule={() => {
            if (historyReturnState) {
              const targetPage = historyReturnState.page
              const targetSec = historyReturnState.sectionId
              const targetSubTab = historyReturnState.subTab
              const savedScroll = historyReturnState.scrollY
              setRestoredSubTab(targetSubTab)
              setHistoryDeepLink(null)
              setHistoryReturnState(null)
              handleNavigatePage(targetPage, targetSec)
              setTimeout(() => {
                window.scrollTo({ top: savedScroll, behavior: 'smooth' })
              }, 80)
            } else {
              handleNavigatePage('overview', 'sec-tongquan')
            }
          }}
        />
      ) : (
        <>
          {/* Top Hero Section */}
          <div id="sec-tongquan" className="w-full relative z-30">
            {/* Hero Heading, Subtitle, Date Selector & Filter Buttons */}
            <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-2 pb-6 space-y-5 relative z-30">
          {/* Centered Title & Subtitle */}
          <div className="text-center relative z-10 pt-2 sm:pt-3">
            <h1 className="text-[26px] sm:text-[38px] font-extrabold text-[#0c1e38] tracking-tight mt-1 leading-tight">
              {activeChainStore
                ? `${activeChainStore.name}${activeChainStore.isMain ? ' (chi nhánh chính)' : ''}`
                : viewerSession.mode === 'shop_owner'
                  ? `Tất cả tiệm của tôi (${dashboardAccess.allowedStoreIds.length} tiệm)`
                  : 'Tổng quan điều hành'}
            </h1>
            <p className="text-[13px] sm:text-[13.5px] text-[#5a718a] font-medium mt-1">
              {activeChainStore
                ? [
                    `${activeChainStore.resolved.address || 'Chưa có địa chỉ'}${
                      activeChainStore.resolved.warning ? ` (${activeChainStore.resolved.warning})` : ''
                    }`,
                    activeChainStore.phone ? `SĐT: ${activeChainStore.phone}` : null,
                    branchManagerLabel,
                    `Khu vực: ${activeChainStore.resolved.region ?? (activeChainStore.resolved.province || 'Chưa rõ')}`,
                  ]
                    .filter(Boolean)
                    .join(' • ')
                : viewerSession.mode === 'shop_owner' && activeShopOwnerObj
                  ? `Tài khoản Shop Owner: ${activeShopOwnerObj.fullName} (${shortenWalletAddress(activeShopOwnerObj.accountWalletAddress)}) • ${dashboardAccess.summaryLabel}`
                  : sharedFilterState.selectedRegion !== 'Tất cả khu vực'
                    ? `Toàn cảnh kinh doanh và vận hành hệ thống VVP — Khu vực ${sharedFilterState.selectedRegion}`
                    : 'Toàn cảnh kinh doanh và vận hành hệ thống VVP toàn quốc'}
            </p>
          </div>

          {/* Interactive Top Calendar Selector & Synchronized Quick Date Presets */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 relative z-30 pt-1">
            <TopDateFilterBar
              value={sharedFilterState}
              onChange={(next) => {
                handleUpdateSharedFilter(next)
              }}
              enableQuickReturnButton={true}
            />
          </div>

          {/* Shared Global Filter Bar on Overview */}
          <GlobalAnalyticsFilter
            value={sharedFilterState}
            onChange={handleUpdateSharedFilter}
          />
        </div>
      </div>

      {/* Main Content Container */}
      <main className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-16 space-y-9 relative z-10">
        {selectedDetailId && SECTION_DETAILS[selectedDetailId] ? (
          <SectionDetailModal
            detail={
              selectedDetailId === 'sec-tongquan' && chainQuery.data && scopedChainBranches
                ? buildChainOverviewDetail(
                    SECTION_DETAILS['sec-tongquan'],
                    scopedChainBranches,
                    chainQuery.data,
                    chainTimeframe,
                    chainQuery.data.compareLabel,
                    sharedFilterState.comparePrev,
                  )
                : blankSectionDetail(SECTION_DETAILS[selectedDetailId])
            }
            timeframeLabel={sharedFilterState.timeframe === 'custom' ? overviewTimeSummary.rangeText : currentTimeframeOption.label}
            onClose={() => setSelectedDetailId(null)}
          />
        ) : (
          <>
        {/* ==================================================== */}
        {/* OVERVIEW KPI SECTION                                 */}
        {/* ==================================================== */}
        <section className="space-y-6 relative">
          {/* Top Overview KPI Cards (Filtered by Active Services when viewing as Shop Owner) */}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1 relative z-10"
            data-purpose="executive-kpis"
          >
            {chainStatus && (
              <p className="sm:col-span-2 lg:col-span-4 text-[12px] font-semibold text-[#475d75]">
                {chainStatus}
              </p>
            )}
            {/* Card 1: Số tiệm */}
            <article
              onClick={() => setSelectedDetailId('sec-tongquan')}
              className="ref-glass-card p-5 relative overflow-hidden cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <div className="w-10 h-10 rounded-full bg-[#dceeff] text-[#1570ef] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M3 9.5L4.5 4h15L21 9.5M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5m-5 0V19a1 1 0 001 1h16a1 1 0 001-1V9.5m-13 0c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5m0 0c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5M9 20v-5h6v5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.9"
                    />
                  </svg>
                </div>
                <CrystalSphere variant="blue" size={44} className="-mt-0.5 -mr-0.5" />
              </div>

              <div className="mt-3">
                <span className="text-[12.5px] font-medium text-[#5a718a] block">Số tiệm</span>
                <div className="text-[31px] font-extrabold text-[#0c1e38] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={view.overview.totalBranches} />
                </div>
                <div className="text-[11.5px] text-[#788ca2] mt-1">
                  {scopedChainBranches ? 'Chi nhánh đang hoạt động' : 'Đang hoạt động'}
                </div>
                <div className="text-[12px] font-bold text-[#10b981] mt-1">
                  {newChainBranches == null
                    ? null
                    : newChainBranches > 0
                      ? `↑ +${newChainBranches} tiệm mới trong kỳ`
                      : 'Không có tiệm mới trong kỳ'}
                </div>
              </div>
            </article>

            {/* Card 2: Số máy cài (Hidden if machine_open is false) */}
            {dashboardAccess.effectiveServices.machine_open && (
              <article
                onClick={() => setSelectedDetailId('sec-tongquan')}
                className="ref-glass-card p-5 relative overflow-hidden cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-[#efe8ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="1.9" />
                      <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="1.9" />
                    </svg>
                  </div>
                  <CrystalSphere variant="purple" size={44} className="-mt-0.5 -mr-0.5" />
                </div>

              <div className="mt-3">
                <span className="text-[12.5px] font-medium text-[#5a718a] block">Số máy cài</span>
                <div className="text-[31px] font-extrabold text-[#0c1e38] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={view.overview.totalMachines} />
                </div>
                <div className="text-[11.5px] text-[#788ca2] mt-1">
                  {scopedChainBranches && scopedChainBranches.length > 0
                    ? `Cộng từ ${scopedChainBranches.filter((b) => b.machines != null).length}/${scopedChainBranches.length} chi nhánh có NetCafe`
                    : 'Tổng máy hiện tại'}
                </div>
                {scopedChainBranches && scopedChainBranches.some((b) => b.onlineMachines != null) && (
                  <div className="text-[12px] font-bold text-[#10b981] mt-1">
                    {`● ${formatVNNumber(
                      scopedChainBranches.reduce((total, b) => total + (b.onlineMachines ?? 0), 0),
                    )} máy đang online`}
                  </div>
                )}
              </div>
            </article>
            )}

            {/* Card 3: Điểm thưởng (Hidden if loyalty is false) */}
            {dashboardAccess.effectiveServices.loyalty && (
              <article
                onClick={() => handleNavigatePage('loyalty', 'sec-diemthuong')}
                className="ref-glass-card p-5 relative overflow-hidden cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-[#fff1dc] text-[#ea580c] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <ellipse cx="12" cy="7" rx="7" ry="3" strokeWidth="1.9" />
                      <path
                        d="M5 7v5c0 1.66 3.13 3 7 3s7-1.34 7-3V7M5 12v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.9"
                      />
                    </svg>
                  </div>
                  <CrystalSphere variant="amber" size={44} className="-mt-0.5 -mr-0.5" />
                </div>

                <div className="mt-3">
                  <span className="text-[12.5px] font-medium text-[#5a718a] block">Điểm thưởng</span>
                  <div className="text-[31px] font-extrabold tracking-tight leading-tight mt-0.5">
                    <AnimatedValue
                      value={view.overview.loyaltyPoints}
                      className="text-[#f97316]"
                    />{' '}
                    <span className="text-[#0c1e38] text-[27px]">{view.overview.loyaltyUnit}</span>
                  </div>
                </div>

                  {chainQuery.data && (
                    <div className="text-[11.5px] text-[#788ca2] mt-1">Điểm được tặng trong kỳ</div>
                  )}
                <div className="mt-3 flex items-end justify-between gap-2">
                  {sharedFilterState.comparePrev ? (
                    <GrowthLine
                      growth={view.overview.loyaltyGrowth}
                      label={view.overview.loyaltyCompareLabel}
                    />
                  ) : (
                    <div className="text-[11.5px] text-[#788ca2]">Đã tắt so sánh kỳ trước</div>
                  )}
                  {!chainQuery.data && <MiniSparkline color="#f59e0b" gradientId="spark-amber" />}
                </div>
              </article>
            )}

            {/* Card 4: Tổng doanh thu (Visible if machine_open or iqr is enabled) */}
            {(dashboardAccess.effectiveServices.machine_open ||
              dashboardAccess.effectiveServices.iqr) && (
              <article
                onClick={() => handleNavigatePage('revenue', 'sec-doanhthu')}
                className="ref-glass-card p-5 relative overflow-hidden cursor-pointer"
              >
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-full bg-[#dcfce7] text-[#10b981] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M6 20V14M12 20V10M18 20V4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2.4"
                      />
                    </svg>
                  </div>
                  <CrystalSphere variant="mint" size={44} className="-mt-0.5 -mr-0.5" />
                </div>

                <div className="mt-3">
                  <span className="text-[12.5px] font-medium text-[#5a718a] block">
                    {!dashboardAccess.effectiveServices.machine_open &&
                    dashboardAccess.effectiveServices.iqr
                      ? 'Doanh thu ăn uống (iQR)'
                      : 'Tổng doanh thu'}
                  </span>
                  <div className="text-[31px] font-extrabold text-[#0c1e38] tracking-tight leading-tight mt-0.5">
                    <AnimatedValue value={view.overview.totalRevenue} />{' '}
                    <span className="text-[27px]">{view.overview.revenueUnit}</span>
                  </div>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2">
                  {sharedFilterState.comparePrev ? (
                    <GrowthLine
                      growth={view.overview.revenueGrowth}
                      label={view.overview.revenueCompareLabel}
                    />
                  ) : (
                    <div className="text-[11.5px] text-[#788ca2]">Đã tắt so sánh kỳ trước</div>
                  )}
                  {!chainQuery.data && <MiniSparkline color="#10b981" gradientId="spark-mint" />}
                </div>
              </article>
            )}
          </div>
        </section>

        {/* ==================================================== */}
        {/* SECTION 01 — TĂNG TRƯỞNG                             */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-tangtruong') && (
        <section id="sec-tangtruong" className="space-y-4">
          <MasterSectionHeader
            numberText="01"
            title="Tăng trưởng"
            subtitle="Quy mô hệ thống tiệm, máy và người dùng"
            sectionId="sec-tangtruong"
            actionLabel="Xem chi tiết tăng trưởng"
            onOpenDetail={() => handleNavigatePage('growth', 'sec-tangtruong')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Column: 2 Stacked Growth Cards */}
            <div className="lg:col-span-3 flex flex-col justify-between gap-4">
              {/* Top Card: Tăng trưởng tiệm */}
              <div className="ref-glass-card p-5 flex items-center justify-between gap-3 flex-1">
                <div>
                  <span className="text-[12.5px] font-semibold text-[#475d75] block">
                    Tăng trưởng tiệm
                  </span>
                  <div className="text-[29px] font-extrabold text-[#0c1e38] tracking-tight mt-1 leading-none">
                    <AnimatedValue
                      value={chainGrowthView?.branchGrowthRate ?? data.growth.branchGrowthRate}
                    />
                  </div>
                  <div
                    className={`mt-2.5 flex items-center gap-1 text-[12px] font-bold ${
                      chainGrowthView && chainGrowthView.newBranches === 0
                        ? 'text-[#5a718a]'
                        : 'text-[#10b981]'
                    }`}
                  >
                    {(!chainGrowthView || chainGrowthView.newBranches > 0) && <span>↑</span>}
                    <span>{chainGrowthView?.newBranchesText ?? data.growth.newBranchesText}</span>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-full bg-[#e6f9f0] border border-[#bbf7d0] text-[#10b981] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M7 17L17 7M17 7H9M17 7V15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                    />
                  </svg>
                </div>
              </div>

              {/* Bottom Card: Tăng trưởng máy */}
              <div className="ref-glass-card p-5 flex items-center justify-between gap-3 flex-1">
                <div>
                  <span className="text-[12.5px] font-semibold text-[#475d75] block">
                    Tăng trưởng máy
                  </span>
                  <div className="text-[29px] font-extrabold text-[#0c1e38] tracking-tight mt-1 leading-none">
                    <AnimatedValue
                      value={
                        chainGrowthView
                          ? `${chainGrowthView.totalMachines.toLocaleString('vi-VN')} máy`
                          : data.growth.machineGrowthRate
                      }
                    />
                  </div>
                  {chainGrowthView ? (
                    <div className="mt-2.5 text-[12px] text-[#5a718a] font-medium">
                      {machineMoves
                        ? `+${machineMoves.added.toLocaleString('vi-VN')} thêm · ${machineMoves.deactivated.toLocaleString('vi-VN')} tắt · ${machineMoves.reactivated.toLocaleString('vi-VN')} bật lại`
                        : 'Số máy đang cài'}
                    </div>
                  ) : (
                    <div className="mt-2.5 text-[12px] flex items-center gap-1 whitespace-nowrap">
                      <span className="text-[#10b981] font-bold">
                        ↑ {data.growth.newMachinesCount}
                      </span>
                      <span className="text-[#5a718a] font-medium">
                        {data.growth.newMachinesSuffix}
                      </span>
                    </div>
                  )}
                </div>
                <div className="w-12 h-12 rounded-full bg-[#e0f0ff] border border-[#bae0ff] text-[#1570ef] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                    <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Center Column: Biểu đồ mở rộng tiệm và máy cài đặt */}
            <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[13.5px] font-bold text-[#0c1e38]">
                  Biểu đồ mở rộng tiệm và máy cài đặt
                </span>
                <div className="flex items-center gap-4 text-[11.5px] font-medium text-[#475d75]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1570ef]" />
                    <span>Tiệm</span>
                  </span>
                  {chainGrowthView ? (
                    <span>
                      {chainGrowthView.totalMachines.toLocaleString('vi-VN')} máy hiện tại
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7c3aed]" />
                      <span>Máy cài</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="relative w-full flex-1 flex flex-col justify-center">
                {(() => {
                  const mockGrowthPoints = [
                    {
                      x: 38,
                      yBlue: 136,
                      yPurple: 145,
                      dateLabel: '15/09/2026',
                      stores: '214 tiệm',
                      machines: '6.420 máy',
                      growthText: '+4,2%',
                    },
                    {
                      x: 104.7,
                      yBlue: 116,
                      yPurple: 133,
                      dateLabel: '20/09/2026',
                      stores: '228 tiệm',
                      machines: '6.980 máy',
                      growthText: '+5,8%',
                    },
                    {
                      x: 171.3,
                      yBlue: 97,
                      yPurple: 124,
                      dateLabel: '25/09/2026',
                      stores: '242 tiệm',
                      machines: '7.450 máy',
                      growthText: '+7,4%',
                    },
                    {
                      x: 238,
                      yBlue: 83,
                      yPurple: 111,
                      dateLabel: '30/09/2026',
                      stores: '254 tiệm',
                      machines: '7.890 máy',
                      growthText: '+9,1%',
                    },
                    {
                      x: 304.7,
                      yBlue: 60,
                      yPurple: 90,
                      dateLabel: '05/10/2026',
                      stores: '268 tiệm',
                      machines: '8.260 máy',
                      growthText: '+11,3%',
                    },
                    {
                      x: 371.3,
                      yBlue: 38,
                      yPurple: 72,
                      dateLabel: '15/10/2026',
                      stores: '279 tiệm',
                      machines: '8.540 máy',
                      growthText: '+13,8%',
                    },
                    {
                      x: 438,
                      yBlue: 20,
                      yPurple: 55,
                      dateLabel: 'Hôm nay',
                      stores: '286 tiệm',
                      machines: '8.740 máy',
                      growthText: '+15,4%',
                    },
                  ]
                  const growthPoints: Array<{
                    x: number
                    yBlue: number
                    yPurple: number | null
                    dateLabel: string
                    stores: string
                    machines: string
                    growthText: string
                  }> = chainGrowthView
                    ? chainGrowthView.points.map((point) => ({ ...point, yPurple: null }))
                    : mockGrowthPoints
                  const yTicks = chainGrowthView?.yTicks ?? [
                    { label: '400', y: 20 },
                    { label: '300', y: 55 },
                    { label: '200', y: 90 },
                    { label: '100', y: 125 },
                    { label: '0', y: 160 },
                  ]
                  const xLabels = chainGrowthView
                    ? chainGrowthView.points.map((point, index, all) => ({
                        label: point.axisLabel,
                        x: point.x,
                        anchor:
                          index === 0
                            ? ('start' as const)
                            : index === all.length - 1
                              ? ('end' as const)
                              : ('middle' as const),
                      }))
                    : [
                        { label: '15/09', x: 38, anchor: 'start' as const },
                        { label: '20/09', x: 112, anchor: 'middle' as const },
                        { label: '25/09', x: 184, anchor: 'middle' as const },
                        { label: '30/09', x: 256, anchor: 'middle' as const },
                        { label: '05/10', x: 330, anchor: 'middle' as const },
                        { label: 'Hôm nay', x: 438, anchor: 'end' as const },
                      ]
                  const bluePoints = growthPoints.map((pt) => `${pt.x},${pt.yBlue}`).join(' ')
                  const lastIdx = growthPoints.length - 1
                  const activeIdx = Math.min(hoveredGrowthIndex ?? pinnedGrowthIndex ?? lastIdx, lastIdx)
                  const activePoint = growthPoints[activeIdx] ?? growthPoints[lastIdx]

                  return (
                    <>
                      {/* Interactive Data Readout Bar above SVG */}
                      <div className="mb-2 px-3 py-1.5 rounded-xl bg-white/85 border border-white shadow-xs flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#e0f0ff] text-[#1570ef] font-extrabold tabular-nums">
                            {activePoint.dateLabel}
                          </span>
                          <span className="text-[#647a92] font-medium">
                            {chainGrowthView ? 'So với mốc đầu biểu đồ' : 'Tăng trưởng kỳ'}:{' '}
                            <strong className="text-[#10b981] font-bold">
                              {activePoint.growthText}
                            </strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#0c1e38]">
                            <span className="w-2 h-2 rounded-full bg-[#1570ef]" />
                            <span>Tiệm:</span>
                            <span className="text-[#1570ef] font-extrabold">
                              {activePoint.stores}
                            </span>
                          </span>
                          {!chainGrowthView && (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#0c1e38]">
                              <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
                              <span>Máy cài:</span>
                              <span className="text-[#7c3aed] font-extrabold">
                                {activePoint.machines}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <svg
                        viewBox="0 0 460 190"
                        className="w-full h-[185px] overflow-visible select-none"
                        onMouseLeave={() => setHoveredGrowthIndex(null)}
                      >
                        <defs>
                          <linearGradient id="growthBlueFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2589ff" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#2589ff" stopOpacity="0.01" />
                          </linearGradient>
                          <linearGradient id="growthPurpleFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.26" />
                            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>

                        {/* Y-axis labels & Horizontal grid lines */}
                        {yTicks.map((row) => (
                          <g key={row.label}>
                            <text
                              x="26"
                              y={row.y + 4}
                              textAnchor="end"
                              className="fill-[#647a92] text-[11px] font-medium"
                            >
                              {row.label}
                            </text>
                            <line
                              x1="38"
                              y1={row.y}
                              x2="438"
                              y2={row.y}
                              stroke="rgba(148, 163, 184, 0.22)"
                              strokeWidth="1"
                            />
                          </g>
                        ))}

                        {/* 7 Vertical grid lines (6 columns) */}
                        {growthPoints.map((pt) => pt.x).map((x, i) => (
                          <line
                            key={i}
                            x1={x}
                            y1="20"
                            x2={x}
                            y2="160"
                            stroke={
                              activeIdx === i
                                ? 'rgba(21, 112, 239, 0.45)'
                                : 'rgba(148, 163, 184, 0.16)'
                            }
                            strokeWidth={activeIdx === i ? '1.5' : '1'}
                            strokeDasharray={activeIdx === i ? '3 3' : undefined}
                          />
                        ))}

                        {/* X-axis labels matching reference */}
                        {xLabels.map((item) => (
                          <text
                            key={`${item.label}-${item.x}`}
                            x={item.x}
                            y="182"
                            textAnchor={item.anchor}
                            className="fill-[#5a718a] text-[11px] font-medium"
                          >
                            {item.label}
                          </text>
                        ))}

                        {/* Blue Area & Line (Tiệm - 7 nodes ending at 400 on right edge) */}
                        <path
                          d={`M${bluePoints.split(' ').join(' L')} L${growthPoints[lastIdx].x},160 L${growthPoints[0].x},160 Z`}
                          fill="url(#growthBlueFill)"
                        />
                        <polyline
                          fill="none"
                          stroke="#1570ef"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={bluePoints}
                        />

                        {/* Purple Area & Line (Máy cài) — mock only; no machine history on chain */}
                        {!chainGrowthView && (
                        <>
                        <path
                          d="M38,145 L104.7,133 L171.3,124 L238,111 L304.7,90 L371.3,72 L438,55 L438,160 L38,160 Z"
                          fill="url(#growthPurpleFill)"
                        />
                        <polyline
                          fill="none"
                          stroke="#7c3aed"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points="38,145 104.7,133 171.3,124 238,111 304.7,90 371.3,72 438,55"
                        />
                        </>
                        )}

                        {/* 7 Interactive Data Dots on Both Lines with stable hit areas */}
                        {growthPoints.map((pt, idx) => {
                          const isSelected = activeIdx === idx
                          return (
                            <g
                              key={idx}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredGrowthIndex(idx)}
                              onClick={() => {
                                setPinnedGrowthIndex(idx)
                                setHoveredGrowthIndex(idx)
                              }}
                            >
                              <circle
                                cx={pt.x}
                                cy={pt.yBlue}
                                r={isSelected ? 5 : 3.2}
                                fill="#1570ef"
                                stroke="#ffffff"
                                strokeWidth="1.5"
                              />
                              {pt.yPurple != null && (
                                <circle
                                  cx={pt.x}
                                  cy={pt.yPurple}
                                  r={isSelected ? 5 : 3.2}
                                  fill="#7c3aed"
                                  stroke="#ffffff"
                                  strokeWidth="1.5"
                                />
                              )}
                              {/* Wide transparent hit target so hovering/clicking never flickers */}
                              <rect
                                x={pt.x - 24}
                                y="15"
                                width="48"
                                height="155"
                                fill="transparent"
                              />
                            </g>
                          )
                        })}
                      </svg>
                    </>
                  )
                })()}
              </div>
            </div>

            {/* Right Column: Địa bàn đột phá */}
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
              <span className="text-[13.5px] font-bold text-[#0c1e38] block mb-2">
                Địa bàn đột phá
              </span>

              <div className="divide-y divide-slate-200/60 flex-1 flex flex-col justify-around">
                {(chainGrowthView?.topLocations ?? data.growth.topLocations).map((loc) => (
                  <div
                    key={loc.name}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-[13px] font-bold text-[#0c1e38]">{loc.name}</div>
                      <div className="text-[11.5px] text-[#647a92] mt-0.5 tabular-nums">
                        {loc.summary}
                      </div>
                    </div>
                    <span
                      className="px-3 py-1 rounded-full bg-[#e6f9f0] text-[#059669] text-[12px] font-bold tabular-nums whitespace-nowrap"
                      title="Tăng số tiệm so với trước kỳ, không phải tăng doanh thu"
                    >
                      {loc.growth}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 02 — ĐIỂM THƯỞNG                             */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-diemthuong') && (
        <section id="sec-diemthuong" className="space-y-4">
          <MasterSectionHeader
            numberText="02"
            title="Điểm thưởng"
            subtitle="Chương trình tích và sử dụng điểm của toàn hệ thống"
            sectionId="sec-diemthuong"
            actionLabel="Xem chi tiết điểm thưởng"
            onOpenDetail={() => handleNavigatePage('loyalty', 'sec-diemthuong')}
          />

          {/* Row 1: 4 Horizontal KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Tổng phát sinh */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#efe8ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3zm0 5v6m0 0l-2.5-2.5M12 14l2.5-2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">Tổng phát sinh</span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue value={view.loyalty.issuedPoints} />{' '}
                  <span className="text-[15px] font-semibold text-[#334155]">{pointsSuffix}</span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">Điểm được tích</span>
              </div>
            </div>

            {/* Card 2: Đã sử dụng */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e0f0ff] text-[#1570ef] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">Đã sử dụng</span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue value={view.loyalty.redeemedPoints} />{' '}
                  <span className="text-[15px] font-semibold text-[#334155]">{pointsSuffix}</span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  Tỷ lệ sử dụng {view.loyalty.redemptionRate}
                </span>
              </div>
            </div>

            {/* Card 3: Còn lại trong ví */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#fff1dc] text-[#ea580c] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="6" width="18" height="13" rx="2.5" strokeWidth="2" />
                  <path
                    d="M16 12.5h2M3 9.5h18"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  Còn lại trong ví
                </span>
                <div className="text-[24px] font-extrabold text-[#f97316] leading-tight mt-0.5">
                  <AnimatedValue value={walletLive ? chainQuery.data?.walletPoints ?? '' : '—'} />{' '}
                  <span className="text-[15px] font-semibold text-[#334155]">
                    {walletLive ? walletSuffix : ''}
                  </span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  {walletNote ?? (chainQuery.data ? 'Không đọc được số dư ví' : 'Đang đọc số dư ví…')}
                </span>
              </div>
            </div>

            {/* Card 4: Tỷ lệ sử dụng điểm */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e6f9f0] text-[#10b981] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" strokeWidth="2" />
                  <path
                    d="M12 8.5v7m0 0l-2.5-2.5M12 15.5l2.5-2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  Tỷ lệ sử dụng điểm
                </span>
                <div className="text-[24px] font-extrabold text-[#10b981] leading-tight mt-0.5">
                  <AnimatedValue value={view.loyalty.redemptionRate} />
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  Đã dùng trên điểm phát sinh
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: Donut Chart Card & Breakdown Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Card: Donut Chart (Interactive hover & tap tooltip) */}
            <div className="lg:col-span-5 ref-glass-card p-6 flex flex-col items-center justify-center relative">
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <defs>
                    <linearGradient id="loyaltyBlueGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#3898ff" />
                      <stop offset="100%" stopColor="#1268e5" />
                    </linearGradient>
                    <linearGradient id="loyaltyAmberGrad" x1="0" y1="1" x2="1" y2="0">
                      <stop offset="0%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="#e2edf8"
                    strokeWidth="12"
                  />
                  {/* Blue segment (66.9%) */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="url(#loyaltyBlueGrad)"
                    strokeWidth={activeLoyaltySlice === 'used' ? '14.5' : '12'}
                    strokeDasharray={loyaltyArc.usedDash}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveLoyaltySlice('used')}
                    onClick={() => setActiveLoyaltySlice('used')}
                  />
                  {/* Orange-yellow segment (33.1%) */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="url(#loyaltyAmberGrad)"
                    strokeWidth={activeLoyaltySlice === 'remaining' ? '14.5' : '12'}
                    strokeDasharray={loyaltyArc.restDash}
                    strokeDashoffset={loyaltyArc.restOffset}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveLoyaltySlice('remaining')}
                    onClick={() => setActiveLoyaltySlice('remaining')}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  {activeLoyaltySlice === 'used' ? (
                    <>
                      <span className="text-[11px] font-bold text-[#1570ef]">Đã sử dụng</span>
                      <span className="text-[18px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {loyaltyArc.fromChain
                          ? `${view.loyalty.redeemedPoints} ${pointsSuffix}`
                          : '—'}
                      </span>
                      <span className="text-[11px] font-bold text-[#10b981]">
                        {loyaltyArc.fromChain ? view.loyalty.redemptionRate : '—'}
                      </span>
                    </>
                  ) : activeLoyaltySlice === 'remaining' ? (
                    <>
                      <span className="text-[11px] font-bold text-[#ea580c]">
                        {loyaltyArc.fromChain ? 'Chưa dùng trong kỳ' : 'Còn lại ví'}
                      </span>
                      <span className="text-[18px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {loyaltyArc.fromChain
                          ? loyaltyArc.restText
                          : '—'}
                      </span>
                      {!loyaltyArc.fromChain && (
                        <span className="text-[11px] font-bold text-[#ea580c]">
                          —
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-[26px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {loyaltyArc.fromChain ? view.loyalty.redemptionRate : '—'}
                      </span>
                      <span className="text-[11.5px] text-[#5a718a] font-medium">
                        {loyaltyArc.fromChain ? 'Đã dùng trong kỳ' : 'Đã được đổi'}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-[12px] text-[#5a718a] mt-3 tabular-nums">
                Tổng phát sinh:{' '}
                <strong className="font-bold text-[#0c1e38]">
                  {loyaltyArc.fromChain
                    ? `${view.loyalty.issuedPoints} ${pointsSuffix}`
                    : '—'}
                </strong>
              </div>
            </div>

            {/* Right Card: Loyalty Breakdown & Green Target Banner */}
            <div className="lg:col-span-7 ref-glass-card p-6 flex flex-col justify-between">
              <div className="divide-y divide-slate-200/70">
                {/* Row 1 */}
                <div className="pb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#1d8cf8] shrink-0" />
                    <span className="text-[13.5px] font-bold text-[#0c1e38]">
                      Điểm đã sử dụng (đổi quà / chơi / Món ăn)
                    </span>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-[16px] font-extrabold text-[#1570ef]">
                      {loyaltyArc.fromChain
                        ? `${view.loyalty.redeemedPoints} ${pointsSuffix}`
                        : '—'}
                    </div>
                    <div className="text-[11.5px] font-semibold text-[#5a718a]">
                      {loyaltyArc.fromChain ? view.loyalty.redemptionRate : '—'}
                    </div>
                  </div>
                </div>

                {/* Row 2 */}
                <div className="py-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#f59e0b] shrink-0" />
                    <span className="text-[13.5px] font-bold text-[#0c1e38]">
                      Điểm khả dụng còn lại trong ví
                    </span>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-[16px] font-extrabold text-[#f97316]">
                      {walletLive
                        ? `${chainQuery.data?.walletPoints ?? ''} ${walletSuffix}`
                        : '—'}
                    </div>
                    {!walletLive && (
                      <div className="text-[11.5px] font-semibold text-[#5a718a]">
                        —
                      </div>
                    )}
                    {walletNote && (
                      <div className="text-[11.5px] font-semibold text-[#5a718a]">{walletNote}</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Green Target Achievement Banner */}
              <div className="mt-1 px-4 py-3 rounded-xl bg-[#d9f7e6]/90 border border-[#bbf7d0] flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <div className="flex items-center gap-2 text-[#065f46] font-semibold">
                  <svg
                    className="w-4 h-4 text-[#059669] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="9" strokeWidth="2" />
                    <path
                      d="M8.5 12.5l2.2 2.2 4.8-4.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                    />
                  </svg>
                  <span>
                    Tỷ lệ chuyển đổi đạt mục tiêu
                  </span>
                </div>
                <span className="font-bold text-[#047857]">{data.loyalty.targetComparison}</span>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 03 • DOANH THU TIỆM                          */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-doanhthu') && (
        <section id="sec-doanhthu" className="space-y-4 relative">
          <MasterSectionHeader
            numberText="03"
            showDot
            title="Doanh thu tiệm"
            subtitle="Các loại hình doanh thu tại tiệm, cập nhật theo thời gian thực"
            sectionId="sec-doanhthu"
            actionLabel="Xem chi tiết doanh thu"
            onOpenDetail={() => handleNavigatePage('revenue', 'sec-doanhthu')}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr] gap-4 items-stretch relative z-10">
            {/* Card 1: Tổng doanh thu & Stacked Bar */}
            <div className="ref-glass-card p-5 flex items-center justify-between gap-4">
              <div className="self-start">
                <span className="text-[12.5px] font-medium text-[#475d75] block">
                  Tổng doanh thu
                </span>
                <div className="text-[28px] font-extrabold text-[#0c1e38] tracking-tight mt-1 leading-tight whitespace-nowrap">
                  <AnimatedValue value={view.revenue.totalRevenue} />{' '}
                  <span className="text-[20px] font-bold">{moneySuffix}</span>
                </div>
              </div>

              <div className="flex flex-col items-center shrink-0 pt-2">
                <div className="w-[118px] h-[106px] rounded-xl overflow-hidden shadow-[0_6px_16px_rgba(30,80,150,0.14)] flex flex-col">
                  {/* Top Orange Segment (29%) */}
                  <div
                    className="bg-gradient-to-b from-[#ffb020] to-[#f97316] flex items-center justify-center text-white font-bold text-[13px] tabular-nums"
                    style={{ height: `${revenueSplit.fnb}%` }}
                  >
                    {chainQuery.data ? view.revenue.fnbService.percent : '—'}
                  </div>
                  <div
                    className="bg-gradient-to-b from-[#1e90ff] to-[#0066cc] flex items-center justify-center text-white font-bold text-[13.5px] tabular-nums"
                    style={{ height: `${revenueSplit.machine}%` }}
                  >
                    {chainQuery.data
                      ? view.revenue.machineRental.percent
                      : '—'}
                  </div>
                </div>
                <span className="text-[11px] text-[#5a718a] font-medium mt-2 whitespace-nowrap">
                  {chainQuery.data ? '100% tiền máy + F&B' : '100% Doanh thu tiêu chuẩn'}
                </span>
              </div>
            </div>

            {/* Card 2: Tiền máy */}
            <div className="ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#dceeff] text-[#1570ef] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect x="4" y="4" width="16" height="16" rx="3" strokeWidth="2" />
                    <path
                      d="M12 15V9m0 0l-2.5 2.5M12 9l2.5 2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#1e293b]">Tiền máy</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#dceeff] text-[#1570ef] text-[11.5px] font-bold tabular-nums">
                    {view.revenue.machineRental.percent}
                  </span>
                </div>

                <div className="text-[25px] font-extrabold text-[#0c1e38] tracking-tight mt-1.5 leading-tight">
                  <AnimatedValue value={view.revenue.machineRental.amount} />{' '}
                  <span className="text-[16px] font-semibold text-[#334155]">{moneySuffix}</span>
                </div>
              </div>

              <p className="text-[11.5px] text-[#5a718a] mt-3">
                Doanh thu giờ chơi
              </p>
            </div>

            {/* Card 3: F&B tại tiệm */}
            <div className="ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#fff1dc] text-[#ea580c] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M5 10h14l-1.2 9a2 2 0 01-2 1.8H8.2a2 2 0 01-2-1.8L5 10zm3-3a4 4 0 018 0"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#1e293b]">F&amp;B tại tiệm</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ffedd5] text-[#ea580c] text-[11.5px] font-bold tabular-nums">
                    {view.revenue.fnbService.percent}
                  </span>
                </div>

                <div className="text-[25px] font-extrabold text-[#0c1e38] tracking-tight mt-1.5 leading-tight">
                  <AnimatedValue value={view.revenue.fnbService.amount} />{' '}
                  <span className="text-[16px] font-semibold text-[#334155]">{moneySuffix}</span>
                </div>
              </div>

              <p className="text-[11.5px] text-[#5a718a] mt-3">
                Đồ ăn uống, combo order tại tiệm
              </p>
            </div>

            {/* Card 4: Dịch vụ khác */}
            <div className="ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#efe8ff] text-[#7c3aed] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M4 19h16M6 16V9a1 1 0 011-1h3v8m4 0V5a1 1 0 011-1h3a1 1 0 011 1v11"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#1e293b]">Dịch vụ khác</span>
                  {chainQuery.data ? (
                    <span className="text-[11.5px] font-bold text-[#5a718a]">—</span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#efe8ff] text-[#7c3aed] text-[11.5px] font-bold tabular-nums">
                      {data.revenue.otherService.percent}
                    </span>
                  )}
                </div>

                <div className="text-[25px] font-extrabold text-[#0c1e38] tracking-tight mt-1.5 leading-tight">
                  {chainQuery.data ? (
                    '—'
                  ) : (
                    <>
                      <AnimatedValue value={data.revenue.otherService.amount} />{' '}
                      <span className="text-[16px] font-semibold text-[#334155]">tỷ VND</span>
                    </>
                  )}
                </div>
              </div>

              <p className="text-[11.5px] text-[#5a718a] mt-3">
                {chainQuery.data
                  ? 'Chưa có trên chuỗi (thẻ nạp, in ấn, phụ kiện…)'
                  : 'Thẻ nạp, in ấn, phụ kiện, gaming'}
              </p>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 04 • CHIẾN DỊCH & KHUYẾN MÃI TIỆM            */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-chiendich') && (
        <section id="sec-chiendich" className="space-y-4 relative">
          <MasterSectionHeader
            numberText="04"
            showDot
            title="Chiến dịch & Khuyến mãi tiệm"
            badgeText="Đang kích hoạt"
            badgeTone="amber"
            subtitle="Chương trình khuyến mãi và hiệu quả tại tiệm (dữ liệu từ hệ thống Hiển thị Desktop)"
            sectionId="sec-chiendich"
            actionLabel="Xem chi tiết chiến dịch"
            onOpenDetail={() => handleNavigatePage('campaigns', 'sec-chiendich')}
          />


          {/* Row 1: 4 Horizontal Campaign KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
            {/* Card 1: Tổng chiến dịch */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e0f0ff] text-[#1570ef] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  Tổng chiến dịch
                </span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue
                    value={
                      chainQuery.data
                        ? String(ownerCampaigns.data?.campaigns.length ?? '…')
                        : data.campaigns.totalCampaigns
                    }
                  />{' '}
                  <span className="text-[15px] font-medium text-[#475d75]">chiến dịch</span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  {chainQuery.data ? 'Đã đọc từ Loyalty' : 'Hệ thống'}
                </span>
              </div>
            </div>

            {/* Card 2: Hiển thị Desktop */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e0f0ff] text-[#1570ef] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3zm0.5 4.5l-2 4h3l-1 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  Hiển thị Desktop
                </span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue value={data.campaigns.bannerImpressions} />{' '}
                  <span className="text-[15px] font-medium text-[#475d75]">triệu</span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  Màn hình hiển thị
                </span>
              </div>
            </div>

            {/* Card 3: CTR */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e0f0ff] text-[#1570ef] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M6 4l12 7-5.5 1.8L9.5 18 6 4z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  CTR
                </span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue value={data.campaigns.ctr} />
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  {data.campaigns.ctrComparison}
                </span>
              </div>
            </div>

            {/* Card 4: Máy tiếp cận */}
            <div className="ref-glass-card p-4.5 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#e0f0ff] text-[#1570ef] flex items-center justify-center shrink-0">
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
                <span className="text-[12px] font-medium text-[#5a718a] block">
                  Máy tiếp cận
                </span>
                <div className="text-[24px] font-extrabold text-[#0c1e38] leading-tight mt-0.5">
                  <AnimatedValue value={data.campaigns.machinesReached} />{' '}
                  <span className="text-[15px] font-medium text-[#475d75]">máy</span>
                </div>
                <span className="text-[11.5px] text-[#647a92] block mt-0.5">
                  {data.campaigns.reachRateText}
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: Highlight Campaign Banner Card */}
          <div className="ref-glass-card px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[#fff1dc] text-[#f59e0b] flex items-center justify-center shrink-0">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M5 4a1 1 0 011-1h12a1 1 0 011 1v1h2a1 1 0 011 1v2a5 5 0 01-4.25 4.94A6.01 6.01 0 0113 16.91V19h3a1 1 0 110 2H8a1 1 0 110-2h3v-2.09a6.01 6.01 0 01-4.75-3.97A5 5 0 012 8V6a1 1 0 011-1h2V4zm0 3H4v1a3 3 0 002.12 2.87A6.05 6.05 0 015 8V7zm14 0v1c0 1.03-.4 2-1.12 2.87A3 3 0 0020 8V7h-1z" />
                </svg>
              </div>
              <div>
                <h3 className="text-[15.5px] font-extrabold text-[#0c1e38]">
                  Chiến dịch nổi bật
                </h3>
                <p className="text-[12.5px] text-[#5a718a] mt-0.5">
                  — Chưa có số liệu hiển thị / quy đổi voucher trên chuỗi
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-6 shrink-0">
              <div className="text-right">
                <span className="text-[11.5px] text-[#5a718a] font-medium block">
                  Độ phủ voucher
                </span>
                <span className="text-[22px] font-extrabold text-[#10b981] tabular-nums leading-tight">
                  {data.campaigns.conversionRate}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleNavigatePage('campaigns', 'sec-chiendich')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#1e8efb] to-[#0a68e2] hover:from-[#1570ef] hover:to-[#0858c4] text-white text-[12.5px] font-bold shadow-[0_6px_18px_rgba(13,110,235,0.32)] transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Chi tiết chiến dịch</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 05 • GAME & ỨNG DỤNG                         */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-gameapp') && (
        <section id="sec-gameapp" className="space-y-4 relative">
          <MasterSectionHeader
            numberText="05"
            showDot
            title="Game & Ứng dụng"
            badgeText="Tối ưu hoá nội dung"
            badgeTone="blue"
            subtitle="Tình hình game và ứng dụng trên toàn hệ thống"
            sectionId="sec-gameapp"
            actionLabel="Xem chi tiết Game & Ứng dụng"
            onOpenDetail={() => handleNavigatePage('games', 'sec-gameapp')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch relative z-10">
            {/* Left Card: Genre Donut Chart (Interactive hover & tap tooltip) */}
            <div className="lg:col-span-4 ref-glass-card p-6 flex flex-col items-center justify-between relative">
              <div className="relative w-36 h-36 flex items-center justify-center my-auto">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#e2edf8" strokeWidth="10" />
                  {/* Blue FPS arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#2196f3"
                    strokeWidth={activeGenreSlice === 'fps' ? '12.5' : '10'}
                    strokeDasharray={genreShares?.fps.dash ?? '0 238.7'}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveGenreSlice('fps')}
                    onClick={() => setActiveGenreSlice('fps')}
                  />
                  {/* Purple MOBA arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth={activeGenreSlice === 'moba' ? '12.5' : '10'}
                    strokeDasharray={genreShares?.moba.dash ?? '0 238.7'}
                    strokeDashoffset={genreShares?.moba.offset ?? '0'}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveGenreSlice('moba')}
                    onClick={() => setActiveGenreSlice('moba')}
                  />
                  {/* Amber Khác arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={activeGenreSlice === 'other' ? '12.5' : '10'}
                    strokeDasharray={genreShares?.other.dash ?? '0 238.7'}
                    strokeDashoffset={genreShares?.other.offset ?? '0'}
                    strokeLinecap="butt"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveGenreSlice('other')}
                    onClick={() => setActiveGenreSlice('other')}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-1">
                  {activeGenreSlice === 'moba' ? (
                    <>
                      <span className="text-[11px] font-bold text-[#7c3aed]">MOBA</span>
                      <span className="text-[20px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {genreShares?.moba.pct ?? '—'}
                      </span>
                      <span className="text-[10px] text-[#5a718a]">{genreShares?.moba.hours ?? '—'}</span>
                    </>
                  ) : activeGenreSlice === 'other' ? (
                    <>
                      <span className="text-[11px] font-bold text-[#d97706]">Khác</span>
                      <span className="text-[20px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {genreShares?.other.pct ?? '—'}
                      </span>
                      <span className="text-[10px] text-[#5a718a]">{genreShares?.other.hours ?? '—'}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[12px] font-medium text-[#5a718a]">FPS</span>
                      <span className="text-[22px] font-extrabold text-[#0c1e38] leading-tight tabular-nums">
                        {genreShares?.fps.pct ?? data.games.fpsShare}
                      </span>
                      {activeGenreSlice === 'fps' && (
                        <span className="text-[10px] text-[#1570ef] font-bold">
                          {genreShares?.fps.hours ?? '—'}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-4 text-[12px] font-medium text-[#334155] mt-4">
                <button
                  type="button"
                  onClick={() =>
                    setActiveGenreSlice((prev) => (prev === 'fps' ? null : 'fps'))
                  }
                  className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#1570ef]"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2196f3]" />
                  <span>FPS ({genreShares?.fps.pct ?? data.games.fpsShare})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveGenreSlice((prev) => (prev === 'moba' ? null : 'moba'))
                  }
                  className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#7c3aed]"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#8b5cf6]" />
                  <span>MOBA ({genreShares?.moba.pct ?? '—'})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveGenreSlice((prev) => (prev === 'other' ? null : 'other'))
                  }
                  className="inline-flex items-center gap-1.5 cursor-pointer hover:text-[#d97706]"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                  <span>Khác ({genreShares?.other.pct ?? '—'})</span>
                </button>
              </div>
            </div>

            {/* Right Card: Top 3 game được chơi nhiều nhất */}
            <div className="lg:col-span-8 ref-glass-card p-6 flex flex-col justify-between">
              <h3 className="text-[14px] font-bold text-[#0c1e38] mb-3">
                Top 3 game được chơi nhiều nhất
              </h3>

              <div className="space-y-4 my-auto">
                {/* Game 1: Valorant */}
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-[#dceeff] text-[#0c2d57] flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M4 5l8 14h3L7 5H4zm13 0l-3.5 6.2L16 15.5 20 8.5V5h-3z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-bold text-[#0c1e38] mb-1.5">
                      {view.games.topGames[0]?.name}
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#e3eef9] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#3898ff] to-[#1570ef]"
                        style={{
                          width: chainQuery.data
                            ? `${Math.min(100, view.games.topGames[0]?.share ?? 0)}%`
                            : '0%',
                        }}
                      />
                    </div>
                  </div>
                  <div className="text-[12.5px] font-semibold text-[#475d75] w-24 text-right shrink-0 tabular-nums">
                    {chainQuery.data
                      ? `${formatVNDecimal(view.games.topGames[0]?.share ?? 0)}% ${gameShareLabel}`
                      : '—'}
                  </div>
                </div>

                {/* Game 2: League of Legends */}
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-[#ede9fe] text-[#6d28d9] flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="12,3 19,8 16,19 8,19 5,8" opacity="0.25" />
                      <path d="M9 7v10h6v-2h-4V7H9z" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-bold text-[#0c1e38] mb-1.5">
                      {view.games.topGames[1]?.name}
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#e3eef9] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#a78bfa] to-[#7c3aed]"
                        style={{
                          width: chainQuery.data
                            ? `${Math.min(100, view.games.topGames[1]?.share ?? 0)}%`
                            : '0%',
                        }}
                      />
                    </div>
                  </div>
                  <div className="text-[12.5px] font-semibold text-[#475d75] w-24 text-right shrink-0 tabular-nums">
                    {chainQuery.data
                      ? `${formatVNDecimal(view.games.topGames[1]?.share ?? 0)}% ${gameShareLabel}`
                      : '—'}
                  </div>
                </div>

                {/* Game 3: CS2 / FC Online */}
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="5" y="5" width="14" height="14" rx="4" />
                      <path d="M12 8v8M9 11h6" stroke="#ffffff" strokeWidth="2" />
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-bold text-[#0c1e38] mb-1.5">
                      {view.games.topGames[2]?.name}
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#e3eef9] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b]"
                        style={{
                          width: chainQuery.data
                            ? `${Math.min(100, view.games.topGames[2]?.share ?? 0)}%`
                            : '0%',
                        }}
                      />
                    </div>
                  </div>
                  <div className="text-[12.5px] font-semibold text-[#475d75] w-24 text-right shrink-0 tabular-nums">
                    {chainQuery.data
                      ? `${formatVNDecimal(view.games.topGames[2]?.share ?? 0)}% ${gameShareLabel}`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 06 • DỊCH VỤ F&B                             */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-fnb') && (
        <section id="sec-fnb" className="space-y-4 relative">
          <MasterSectionHeader
            numberText="06"
            showDot
            title="Dịch vụ F&B"
            badgeText="Vận hành & Thương hiệu"
            badgeTone="emerald"
            subtitle="Hiệu quả kinh doanh đồ ăn, thức uống và thị phần thương hiệu F&B trên toàn hệ thống"
            sectionId="sec-fnb"
            actionLabel="Xem chi tiết Dịch vụ F&B"
            onOpenDetail={() => handleNavigatePage('fnb', 'sec-fnb')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch relative z-10">
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <span className="text-[12.5px] font-semibold text-[#64748B] block">
                  Tổng doanh thu F&amp;B toàn mạng lưới
                </span>
                <div className="text-[30px] font-extrabold text-[#06B6D4] tracking-tight mt-1 tabular-nums">
                  {fnbView ? fnbView.revenue : '—'}
                </div>
                <div className="text-[12px] font-bold text-[#10B981] mt-1">
                  {fnbView ? (
                    `${fnbView.growth ? `${fnbView.growth} so với kỳ trước • ` : ''}${fnbView.orders} đơn hoàn tất`
                  ) : (
                    '—'
                  )}
                </div>
              </div>
              {fnbView ? (
                <div className="pt-4 mt-4 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[#243746]">
                    Giá trị TB/đơn: {fnbView.aov}
                  </span>
                  <span className="font-semibold text-[#D97706]">
                    Huỷ: {fnbView.cancelled} đơn ({fnbView.cancelRate})
                  </span>
                </div>
              ) : (
                <div className="pt-4 mt-4 border-t border-slate-200/60 text-[12px] text-[#64748B]">—</div>
              )}
            </div>

            <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                {fnbView ? (
                  <>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold">
                      <span>{fnbView.customers} khách mua F&amp;B trong kỳ</span>
                    </div>
                    <h3 className="text-[16px] font-extrabold text-[#243746]">
                      {fnbView.dishes.length > 0
                        ? `Món bán chạy: ${fnbView.dishes
                            .map((dish) => `${dish.name} (${formatCountVN(dish.orders)} đơn)`)
                            .join(', ')}`
                        : 'Chưa có món nào được bán trong kỳ'}
                    </h3>
                    <p className="text-[12.5px] text-[#64748B]">
                      {fnbView.leader
                        ? `Tiệm dẫn đầu: ${fnbView.leader.store.name} (${formatMoneyVN(fnbView.leader.fnbRevenue)})`
                        : 'Chưa có tiệm nào phát sinh doanh thu F&B'}
                    </p>
                  </>
                ) : (
                  <h3 className="text-[16px] font-extrabold text-[#243746]">—</h3>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleNavigatePage('fnb', 'sec-fnb')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12.5px] font-bold shadow-[0_4px_14px_rgba(6,182,212,0.32)] transition flex items-center gap-2 cursor-pointer shrink-0"
              >
                <span>Phân tích F&amp;B</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </section>
        )}

        {/* ==================================================== */}
        {/* SECTION 07 • KỸ THUẬT                                */}
        {/* ==================================================== */}
        {dashboardAccess.allowedNavSectionIds.includes('sec-kythuat') && (
        <section id="sec-kythuat" className="space-y-4 relative">
          <MasterSectionHeader
            numberText="07"
            showDot
            title="Kỹ thuật"
            badgeText="Vận hành & Hỗ trợ Kỹ thuật"
            badgeTone="cyan"
            subtitle="Giám sát sức khỏe thiết bị, yêu cầu hỗ trợ từ VVP Staff và hiệu suất xử lý sự cố trên toàn hệ thống"
            sectionId="sec-kythuat"
            actionLabel="Xem chi tiết Kỹ thuật"
            onOpenDetail={() => handleNavigatePage('technical', 'sec-kythuat')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch relative z-10">
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <span className="text-[12.5px] font-semibold text-[#64748B] block">
                  Tổng yêu cầu hỗ trợ kỹ thuật (30 ngày)
                </span>
                <div className="text-[30px] font-extrabold text-[#06B6D4] tracking-tight mt-1 tabular-nums">
                  —
                </div>
                <div className="text-[12px] font-bold text-[#10B981] mt-1">
                  Chưa có dữ liệu ticket trên chuỗi
                </div>
              </div>
              <div className="pt-4 mt-4 border-t border-slate-200/60 flex items-center justify-between text-[12px]">
                <span className="font-semibold text-[#243746]">Máy online: —</span>
                <span className="font-semibold text-[#EF4444]">Quá hạn SLA: —</span>
              </div>
            </div>

            <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold">
                  <span>— máy có ticket đang mở • — máy có sự cố xác nhận</span>
                </div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  4 phân hệ chuyên sâu: Tổng quan • Yêu cầu hỗ trợ • Hiệu suất xử lý • Thiết bị
                </h3>
                <p className="text-[12.5px] text-[#64748B]">
                  Tách bạch rõ máy Offline (tắt máy ngoài giờ/bảo trì) với máy có sự cố kỹ thuật được xác nhận qua VVP Staff &amp; Bootroom.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleNavigatePage('technical', 'sec-kythuat')}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12.5px] font-bold shadow-[0_4px_14px_rgba(6,182,212,0.32)] transition flex items-center gap-2 cursor-pointer shrink-0"
              >
                <span>Mở Kỹ thuật</span>
                <span>→</span>
              </button>
            </div>
          </div>
        </section>
        )}
          </>
        )}
      </main>
        </>
      )}
    </div>
    </GlobalFilterContext.Provider>
  )
}
