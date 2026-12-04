import React, { useEffect, useMemo, useState } from 'react'
import { MiniSparkline } from './crystal-graphics'
import { mergeGames } from '@/contracts/chain-analytics'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainAnalytics, useChainUsageByDay } from '@/hooks/useChainAnalytics'
import {
  AnimatedValue,
  ChainLoadingCard,
  ResponsiveTableContainer,
} from './glass-primitives'
import {
  DEFAULT_GLOBAL_FILTER_STATE,
  getFilterTimeframeSummary,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import {
  BASE_HEATMAP_MATRIX,
  type ChartGranularity,
  DAILY_TREND_POINTS,
  type DeviceRecord,
  formatVNDecimal,
  formatVNNumber,
  type GrowthScope,
  HEATMAP_DAYS,
  REGIONS,
  STORE_RECORDS,
  type TrendPoint,
} from './growth-mock-data'
import {
  chartRatios,
  toDeviceRecords,
  toGrowthCompare,
  toGrowthMetrics,
  toGrowthTrend,
  toHeatmap,
  toStoreRecords,
  type StoreChurn,
} from './growth-chain'
import type { InactiveBranch } from '@/contracts/chain-branches'
import { dayKey } from '@/contracts/chain-overview'
import { chainCategoryBuckets } from './game-chain'
import type { ChainTimeframe } from './mock-data'

interface GrowthAnalyticsPageProps {
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: (next: GlobalAnalyticsFilterState) => void
  /** Branches in the current filter scope (undefined while loading → mock data). */
  chainStores?: ChainStore[]
  chainTimeframe?: ChainTimeframe
  /** Turned-off branches of the whole directory (churn). */
  chainInactive?: InactiveBranch[]
}

type SortField = 'rank' | 'utilizationPct' | 'machineNetChange' | 'activeMachines30d' | 'totalUsageHours'


/** Heatmap shown before the chain hourly usage arrives: all zeros, no sample values. */
const EMPTY_HEATMAP = BASE_HEATMAP_MATRIX.map((row) => row.map(() => 0))
export const GrowthAnalyticsPage: React.FC<GrowthAnalyticsPageProps> = ({
  onBackToOverview,
  filterState,
  onFilterChange,
  chainStores,
  chainTimeframe,
  chainInactive,
}) => {
  // Fallback local state if not controlled from parent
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

  // On-chain data (see growth-chain.ts). null → keep the sample data.
  // Chain mode = the parent passes a timeframe; then never show sample totals while loading.
  const chainMode = chainTimeframe !== undefined
  const chainAnalytics = useChainAnalytics(chainStores, chainTimeframe ?? '30d', comparePrev)
  const chainUsageByDay = useChainUsageByDay(chainStores, chainTimeframe ?? '30d')
  // No sample data: until the chain answers (or when it fails) the page shows a status card.
  const chainPending = chainMode && !chainAnalytics.data
  const chainRecords = useMemo(
    () => (chainAnalytics.data ? toStoreRecords(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const isChain = chainRecords != null
  const genreBuckets = useMemo(
    () => (chainAnalytics.data ? chainCategoryBuckets(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const storeRecords = chainRecords ?? STORE_RECORDS

  const setScope = (nextScope: GrowthScope) => updateFilter({ ...currentFilter, scope: nextScope })
  const setSelectedRegion = (nextReg: string) =>
    updateFilter({ ...currentFilter, selectedRegion: nextReg })

  // Section 02 Chart states
  const [granularity, setGranularity] = useState<ChartGranularity>('day')
  const [activeStoreChartIdx, setActiveStoreChartIdx] = useState<number>(6) // default 15/10/2026
  const [activeMachineChartIdx, setActiveMachineChartIdx] = useState<number>(6) // default 15/10/2026

  // Section 03 Chart hover states
  const [hoveredUsageIdx, setHoveredUsageIdx] = useState<number | null>(null)
  const [hoveredCompareIdx, setHoveredCompareIdx] = useState<number | null>(null)
  const [hoveredHeatmapCell, setHoveredHeatmapCell] = useState<{
    day: string
    hour: number
    value: number
  } | null>(null)

  // Section 04 Store Table states
  const [tableSearch, setTableSearch] = useState<string>('')
  const [tableRegion, setTableRegion] = useState<string>('Tất cả khu vực')
  const [sortField, setSortField] = useState<SortField>('rank')
  const [sortAsc, setSortAsc] = useState<boolean>(true)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([])
  const [insightFilterMode, setInsightFilterMode] = useState<'all' | 'high_growth' | 'watch'>('all')

  // Store & Device Drill-down states
  const [detailStoreId, setDetailStoreId] = useState<string | null>(null)
  const [deviceStatusFilter, setDeviceStatusFilter] = useState<'all' | 'occupied' | 'online_idle' | 'offline'>('all')
  const [selectedDevice, setSelectedDevice] = useState<DeviceRecord | null>(null)
  const [activeGrowthGenreIdx, setActiveGrowthGenreIdx] = useState<number | null>(null)

  useEffect(() => {
    setDetailStoreId(selectedStoreId !== 'all' ? selectedStoreId : null)
  }, [selectedStoreId])

  // Active store object if selected via filter or drill-down
  const activeStore = useMemo(() => {
    const targetId = selectedStoreId !== 'all' ? selectedStoreId : detailStoreId
    if (!targetId) return null
    return storeRecords.find((s) => s.id === targetId) ?? null
  }, [detailStoreId, selectedStoreId, storeRecords])

  // Synchronize stores matching global filters
  const globallyFilteredStores = useMemo(() => {
    // Chain records are already scoped by the global filter (region / store).
    if (isChain) return storeRecords
    return storeRecords.filter((s) => {
      if (selectedStoreId !== 'all' && s.id !== selectedStoreId) return false
      if (selectedRegion !== 'Tất cả khu vực' && s.region !== selectedRegion) return false
      return true
    })
  }, [isChain, selectedRegion, selectedStoreId, storeRecords])

  // Scale factor based on selected scope/region/store so all numbers stay mathematically consistent
  const mockScaleMetrics = useMemo(() => {
    const tfInfo = tfSummary
    const isFullSystem =
      selectedRegion === 'Tất cả khu vực' && selectedStoreId === 'all' && !detailStoreId

    if (activeStore) {
      // Single store level
      const totalMachines = activeStore.totalMachines
      const active30d = activeStore.activeMachines30d
      const occupied = activeStore.occupiedMachines
      const onlineIdle = activeStore.onlineIdleMachines
      const offline = activeStore.offlineMachines
      const onlineTotal = occupied + onlineIdle
      const usageHours = Math.max(120, Math.round(activeStore.totalUsageHours * tfInfo.daysFactor))
      const idleHours = Math.max(60, Math.round(activeStore.availableIdleHours * tfInfo.daysFactor))
      const utilizationPct = Number(((usageHours / (usageHours + idleHours)) * 100).toFixed(1))
      const sessions = Math.max(240, Math.round(activeStore.totalSessions * tfInfo.daysFactor))

      return {
        scaleRatio: totalMachines / 10125,
        totalStores: 1,
        activeStores30d: activeStore.active30d ? 1 : 0,
        netNewStores: activeStore.isNewStore ? 1 : 0,
        churnRatePct: 0.0,
        totalMachines,
        activeMachines30d: active30d,
        netNewMachines: activeStore.machineNetChange,
        utilizationPct,
        onlineMachines: onlineTotal,
        onlinePct: Number(((onlineTotal / totalMachines) * 100).toFixed(1)),
        occupiedMachines: occupied,
        occupiedPct: Number(((occupied / totalMachines) * 100).toFixed(1)),
        onlineIdleMachines: onlineIdle,
        onlineIdlePct: Number(((onlineIdle / totalMachines) * 100).toFixed(1)),
        offlineMachines: offline,
        offlinePct: Number(((offline / totalMachines) * 100).toFixed(1)),
        totalUsageHours: usageHours,
        availableIdleHours: idleHours,
        totalSessions: sessions,
        avgSessionMinutes: activeStore.avgSessionMinutes,
        peakConcurrent: activeStore.peakConcurrent,
        goodGrowthStores: activeStore.growthPct > 10 ? 1 : 0,
        watchStores: activeStore.machineNetChange < 0 || activeStore.utilizationPct < 40 ? 1 : 0,
        expansionZones: 1,
      }
    }

    if (isFullSystem) {
      // Exact reference system numbers for 30d, scaled proportionally for today / 7d
      const usageHours = Math.round(168400 * tfInfo.daysFactor)
      const idleHours = Math.round(84200 * tfInfo.daysFactor)
      const sessions = Math.round(324500 * tfInfo.daysFactor)
      const netStores = timeframe === 'today' ? 2 : timeframe === '7d' ? 6 : 18
      const netMachines = timeframe === 'today' ? 45 : timeframe === '7d' ? 185 : 620

      return {
        scaleRatio: 1,
        totalStores: 286,
        activeStores30d: 234,
        netNewStores: netStores,
        churnRatePct: 2.1,
        totalMachines: 10125,
        activeMachines30d: 8740,
        netNewMachines: netMachines,
        utilizationPct: 66.9,
        onlineMachines: 6320,
        onlinePct: 62.4,
        occupiedMachines: 5840,
        occupiedPct: 57.7,
        onlineIdleMachines: 480,
        onlineIdlePct: 4.7,
        offlineMachines: 3805,
        offlinePct: 37.6,
        totalUsageHours: usageHours,
        availableIdleHours: idleHours,
        totalSessions: sessions,
        avgSessionMinutes: 31,
        peakConcurrent: 5920,
        goodGrowthStores: 78,
        watchStores: 36,
        expansionZones: 12,
      }
    }

    // Region-filtered aggregation
    const regionShareMap: Record<string, number> = {
      'TP. Hồ Chí Minh': 0.34,
      'TP. Thủ Đức': 0.12,
      'Hà Nội': 0.26,
      'Đà Nẵng': 0.11,
      'Hải Phòng': 0.1,
      'Cần Thơ': 0.07,
    }
    const share = regionShareMap[selectedRegion] ?? 0.2
    const totalStores = Math.max(1, Math.round(286 * share))
    const activeStores30d = Math.max(1, Math.round(234 * share))
    const netNewStores = Math.max(1, Math.round(18 * share * tfInfo.daysFactor))
    const totalMachines = Math.max(20, Math.round(10125 * share))
    const activeMachines30d = Math.max(15, Math.round(8740 * share))
    const netNewMachines = Math.round(620 * share * tfInfo.daysFactor)
    const occupiedMachines = Math.round(5840 * share)
    const onlineIdleMachines = Math.round(480 * share)
    const onlineMachines = occupiedMachines + onlineIdleMachines
    const offlineMachines = Math.max(0, totalMachines - onlineMachines)
    const totalUsageHours = Math.round(168400 * share * tfInfo.daysFactor)
    const availableIdleHours = Math.round(84200 * share * tfInfo.daysFactor)
    const utilizationPct = Number(
      ((totalUsageHours / Math.max(1, totalUsageHours + availableIdleHours)) * 100).toFixed(1),
    )

    return {
      scaleRatio: share,
      totalStores,
      activeStores30d,
      netNewStores,
      churnRatePct: 1.9,
      totalMachines,
      activeMachines30d,
      netNewMachines,
      utilizationPct,
      onlineMachines,
      onlinePct: Number(((onlineMachines / totalMachines) * 100).toFixed(1)),
      occupiedMachines,
      occupiedPct: Number(((occupiedMachines / totalMachines) * 100).toFixed(1)),
      onlineIdleMachines,
      onlineIdlePct: Number(((onlineIdleMachines / totalMachines) * 100).toFixed(1)),
      offlineMachines,
      offlinePct: Number(((offlineMachines / totalMachines) * 100).toFixed(1)),
      totalUsageHours,
      availableIdleHours,
      totalSessions: Math.round(324500 * share * tfInfo.daysFactor),
      avgSessionMinutes: 31,
      peakConcurrent: Math.round(5920 * share),
      goodGrowthStores: Math.max(1, Math.round(78 * share)),
      watchStores: Math.max(1, Math.round(36 * share)),
      expansionZones: Math.max(1, Math.round(12 * share)),
    }
  }, [activeStore, detailStoreId, selectedRegion, selectedStoreId, tfSummary, timeframe])

  // Analytics restricted to the store(s) on screen (drill-down → one branch).
  const chainScoped = useMemo(() => {
    if (!chainAnalytics.data) return null
    const records = activeStore ? [activeStore] : globallyFilteredStores
    const ids = new Set(records.map((r) => r.id))
    return {
      records,
      analytics: {
        ...chainAnalytics.data,
        branches: chainAnalytics.data.branches.filter((b) => ids.has(b.store.id)),
      },
    }
  }, [activeStore, chainAnalytics.data, globallyFilteredStores])

  // Churn input for the current scope: a single store has none; a region cannot be scoped
  // (turned-off branches are not geocoded); unknown deactivation time → null ('—').
  const chainChurn = useMemo<StoreChurn>(() => {
    if (!chainInactive) return null
    if (selectedStoreId !== 'all') return []
    if (selectedRegion !== 'Tất cả khu vực') return null
    const agents = new Set((chainStores ?? []).map((store) => store.agent.toLowerCase()))
    const list = chainInactive.filter((branch) => agents.has(branch.agent.toLowerCase()))
    if (list.some((branch) => branch.deactivatedAt == null)) return null
    return list.map((branch) => ({
      createdDay: branch.createdAt > 0 ? dayKey(branch.createdAt) : -Infinity,
      deactivatedDay: branch.deactivatedAt ? dayKey(branch.deactivatedAt) : 0,
    }))
  }, [chainInactive, chainStores, selectedRegion, selectedStoreId])
  const scaleMetrics = useMemo(
    () =>
      chainScoped
        ? toGrowthMetrics(chainScoped.analytics, chainScoped.records, chainChurn)
        : mockScaleMetrics,
    [chainScoped, chainChurn, mockScaleMetrics],
  )
  // Total machines vs the start of the period, from the add / remove series.
  const chainMachineNet = Number.isFinite(scaleMetrics.netNewMachines) ? scaleMetrics.netNewMachines : 0
  const chainMachineTrend = (() => {
    if (!Number.isFinite(scaleMetrics.netNewMachines)) return 'Chưa có lịch sử'
    const start = scaleMetrics.totalMachines - scaleMetrics.netNewMachines
    if (start <= 0) return scaleMetrics.totalMachines > 0 ? 'Mới cài trong kỳ' : 'Không đổi'
    const change = (scaleMetrics.netNewMachines / start) * 100
    return `${change >= 0 ? '+' : ''}${formatVNDecimal(change)}% so với đầu kỳ`
  })()
  const chainCompare = useMemo(
    () => (chainScoped ? toGrowthCompare(chainScoped.analytics, chainScoped.records) : null),
    [chainScoped],
  )
  const chainTopGames = useMemo(() => {
    if (!chainScoped) return null
    const games = mergeGames(chainScoped.analytics.branches)
    const total = games.reduce((sum, g) => sum + g.plays, 0)
    return games.slice(0, 3).map((g) => ({
      name: g.name,
      share: total > 0 ? (g.plays / total) * 100 : 0,
      plays: g.plays,
    }))
  }, [chainScoped])
  const heatmapMatrix = useMemo(() => {
    if (!isChain) return null
    if (!chainUsageByDay.data) return null
    return toHeatmap(chainUsageByDay.data, Math.max(1, scaleMetrics.totalMachines))
  }, [chainUsageByDay.data, isChain, scaleMetrics.totalMachines])

  // Scaled trend series by granularity (Day / Week / Month)
  const mockTrendSeries = useMemo<TrendPoint[]>(() => {
    const r = scaleMetrics.scaleRatio
    const scaled = DAILY_TREND_POINTS.map((pt) => ({
      ...pt,
      totalStores: activeStore ? 1 : Math.max(1, Math.round(pt.totalStores * r)),
      prevTotalStores: activeStore ? 1 : Math.max(1, Math.round(pt.prevTotalStores * r)),
      newStores: activeStore ? (activeStore.isNewStore ? 1 : 0) : Math.max(0, Math.round(pt.newStores * r)),
      churnedStores: activeStore ? 0 : Math.max(0, Math.round(pt.churnedStores * r)),
      totalMachines: Math.max(10, Math.round(pt.totalMachines * r)),
      prevTotalMachines: Math.max(10, Math.round(pt.prevTotalMachines * r)),
      newMachines: Math.max(1, Math.round(pt.newMachines * r)),
      removedMachines: Math.max(0, Math.round(pt.removedMachines * r)),
      dailyUsageHours: Math.max(50, Math.round(pt.dailyUsageHours * r)),
      weekdayHours: Math.max(40, Math.round(pt.weekdayHours * r)),
      weekendHours: Math.max(50, Math.round(pt.weekendHours * r)),
    }))

    if (granularity === 'week') {
      return [
        { ...scaled[1], label: 'Tuần 1', dateFull: 'Tuần 1 (01/10 - 07/10)' },
        { ...scaled[4], label: 'Tuần 2', dateFull: 'Tuần 2 (08/10 - 14/10)' },
        { ...scaled[6], label: 'Tuần 3', dateFull: 'Tuần 3 (15/10 - 21/10)' },
        { ...scaled[11], label: 'Tuần 4', dateFull: 'Tuần 4 (22/10 - 30/10)' },
      ]
    }
    if (granularity === 'month') {
      return [
        { ...scaled[0], label: 'Tháng 5', dateFull: 'Tháng 05/2026' },
        { ...scaled[2], label: 'Tháng 6', dateFull: 'Tháng 06/2026' },
        { ...scaled[4], label: 'Tháng 7', dateFull: 'Tháng 07/2026' },
        { ...scaled[6], label: 'Tháng 8', dateFull: 'Tháng 08/2026' },
        { ...scaled[8], label: 'Tháng 9', dateFull: 'Tháng 09/2026' },
        { ...scaled[11], label: 'Tháng 10', dateFull: 'Tháng 10/2026' },
      ]
    }
    return scaled
  }, [activeStore, granularity, scaleMetrics.scaleRatio])
  const trendSeries = useMemo<TrendPoint[]>(
    () => (chainScoped ? toGrowthTrend(chainScoped.analytics, granularity, chainChurn) : mockTrendSeries),
    [chainScoped, granularity, mockTrendSeries],
  )
  // Per-chart y-axis ratios (chain) or the shared sample scale.
  const ratios = useMemo(
    () =>
      isChain
        ? chartRatios(trendSeries)
        : {
            stores: scaleMetrics.scaleRatio,
            machines: scaleMetrics.scaleRatio,
            usage: scaleMetrics.scaleRatio,
          },
    [isChain, scaleMetrics.scaleRatio, trendSeries],
  )

  const safeStoreIdx = Math.min(activeStoreChartIdx, trendSeries.length - 1)
  const safeMachineIdx = Math.min(activeMachineChartIdx, trendSeries.length - 1)
  const selectedStoreTrendPt = trendSeries[safeStoreIdx] ?? trendSeries[0]
  const selectedMachineTrendPt = trendSeries[safeMachineIdx] ?? trendSeries[0]

  // Filtered & sorted stores for Section 04 Table
  const filteredTableStores = useMemo(() => {
    const effectiveRegion =
      selectedRegion !== 'Tất cả khu vực' ? selectedRegion : tableRegion
    return storeRecords.filter((s) => {
      if (selectedStoreId !== 'all' && s.id !== selectedStoreId) return false
      if (effectiveRegion !== 'Tất cả khu vực' && s.region !== effectiveRegion) return false
      if (
        tableSearch.trim() &&
        !s.name.toLowerCase().includes(tableSearch.trim().toLowerCase()) &&
        !s.region.toLowerCase().includes(tableSearch.trim().toLowerCase())
      ) {
        return false
      }
      if (insightFilterMode === 'high_growth' && s.growthPct <= 10) return false
      if (
        insightFilterMode === 'watch' &&
        !(s.machineNetChange < 0 || s.utilizationPct < 40)
      ) {
        return false
      }
      return true
    }).sort((a, b) => {
      const dir = sortAsc ? 1 : -1
      if (sortField === 'rank') return (a.rank - b.rank) * dir
      if (sortField === 'utilizationPct') return (b.utilizationPct - a.utilizationPct) * dir
      if (sortField === 'machineNetChange') return ((b.machineNetChange || 0) - (a.machineNetChange || 0)) * dir
      if (sortField === 'activeMachines30d') return (b.activeMachines30d - a.activeMachines30d) * dir
      return (b.totalUsageHours - a.totalUsageHours) * dir
    })
  }, [
    insightFilterMode,
    selectedRegion,
    selectedStoreId,
    sortAsc,
    sortField,
    storeRecords,
    tableRegion,
    tableSearch,
  ])

  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(filteredTableStores.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedStores = filteredTableStores.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  // Store devices when viewing a single store detail
  const allStoreDevices = useMemo(() => {
    if (!activeStore) return []
    if (chainAnalytics.data) {
      return toDeviceRecords(chainAnalytics.data.branches.find((b) => b.store.id === activeStore.id))
    }
    return []
  }, [activeStore, chainAnalytics.data])
  const storeDevices = useMemo(() => {
    if (deviceStatusFilter === 'all') return allStoreDevices
    return allStoreDevices.filter((d) => d.status === deviceStatusFilter)
  }, [allStoreDevices, deviceStatusFilter])

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev)
    } else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  const handleExportCSV = () => {
    const headers = [
      'STT',
      'Ten tiem',
      'Khu vuc',
      'Tong may',
      'May hoat dong 30 ngay',
      'Ty le su dung (%)',
      'Tong gio su dung',
      'May tang/giam',
      'Ngay hoat dong gan nhat',
    ]
    const rows = filteredTableStores.map((s, idx) => [
      idx + 1,
      `"${s.name}"`,
      `"${s.region}"`,
      s.totalMachines,
      s.activeMachines30d,
      s.utilizationPct,
      s.totalUsageHours,
      Number.isNaN(s.machineNetChange) ? '' : s.machineNetChange > 0 ? `+${s.machineNetChange}` : s.machineNetChange,
      `"${s.lastActiveAt}"`,
    ])
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `VVP_Growth_Stores_${timeframe}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const resetToFullSystem = () => {
    setSelectedDevice(null)
    setDetailStoreId(null)
    setTableRegion('Tất cả khu vực')
    setInsightFilterMode('all')
    updateFilter({
      ...currentFilter,
      scope: 'system',
      selectedRegion: 'Tất cả khu vực',
      selectedStoreId: 'all',
    })
  }

  useEffect(() => {
    if (selectedDevice) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [selectedDevice])

  // Helper to get strict Cyan shade for Heatmap intensity (0..100)
  const getCyanHeatmapColor = (val: number): string => {
    if (val >= 90) return '#0891B2'
    if (val >= 78) return '#06B6D4'
    if (val >= 64) return '#22D3EE'
    if (val >= 48) return '#67E8F9'
    if (val >= 32) return '#A5F3FC'
    if (val >= 20) return '#CFFAFE'
    return '#E0F7FA'
  }

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-20 space-y-8 relative z-10 text-[#243746]">
      {/* ==================================================== */}
      {/* 5. PAGE HEADER & BREADCRUMB                          */}
      {/* ==================================================== */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11.5px] font-bold tracking-[0.18em] text-[#64748B] uppercase">
              <button
                type="button"
                onClick={() => onBackToOverview('sec-tongquan')}
                className="hover:text-[#06B6D4] transition cursor-pointer"
              >
                VVP
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={resetToFullSystem}
                className="text-[#06B6D4] hover:underline cursor-pointer"
              >
                TĂNG TRƯỞNG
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
                    onClick={() => setSelectedDevice(null)}
                    className="text-[#FFAA24] font-extrabold hover:underline cursor-pointer"
                  >
                    {activeStore.name}
                  </button>
                </>
              )}
              {selectedDevice && (
                <>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-extrabold">
                    Thiết bị {selectedDevice.code}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              {selectedDevice
                ? `Lịch sử hoạt động máy • ${selectedDevice.code}`
                : activeStore
                  ? activeStore.name
                  : 'Tăng trưởng'}
            </h1>
            <p className="text-[13.5px] text-[#64748B] font-medium mt-1">
              {selectedDevice
                ? `${activeStore?.name ?? 'VVP Store'} — ${selectedDevice.zone} • Cấu hình: ${selectedDevice.cpuGpu}`
                : activeStore
                  ? `${activeStore.address} • Quản lý: ${activeStore.manager} • Khu vực: ${activeStore.region}`
                  : 'Quy mô hệ thống, máy và mức độ sử dụng'}
            </p>
          </div>

          {selectedDevice ? (
            <button
              type="button"
              onClick={() => setSelectedDevice(null)}
              className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-2 cursor-pointer"
            >
              <span>← Quay lại danh sách thiết bị</span>
            </button>
          ) : (activeStore || selectedRegion !== 'Tất cả khu vực' || insightFilterMode !== 'all') && (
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

        {/* ==================================================== */}
        {/* 6. GLOBAL GROWTH FILTER BAR (SHARED COMPONENT)       */}
        {/* ==================================================== */}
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
      {/* FULL-PAGE DEVICE HISTORY VIEW (BRIGHT GLASSMORPHISM LAYER)          */}
      {/* =================================================================== */}
      {chainPending ? (
        <ChainLoadingCard error={chainAnalytics.isError} />
      ) : selectedDevice ? (
        <section className="space-y-6">
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-extrabold text-xs">
                  LỊCH SỬ THIẾT BỊ • {selectedDevice.code}
                </span>
                <span className="px-3 py-1 rounded-full bg-white/90 border border-slate-200 text-xs font-bold text-[#243746]">
                  Hoạt động gần nhất: {selectedDevice.lastActive}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746]">
                {activeStore?.name ?? 'VVP Store'} — {selectedDevice.zone}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] font-mono">
                Cấu hình phần cứng: {selectedDevice.cpuGpu}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDevice(null)}
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] hover:opacity-95 transition cursor-pointer self-start sm:self-auto shrink-0"
            >
              ← Quay lại danh sách thiết bị
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Hiệu suất sử dụng</span>
              <span className="text-2xl font-extrabold text-[#06B6D4] tabular-nums block">
                {selectedDevice.utilizationPct}%
              </span>
              <span className="text-[11px] text-[#64748B]">Tỷ lệ giờ có khách / giờ khả dụng</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Tổng giờ sử dụng (30d)</span>
              <span className="text-2xl font-extrabold text-[#243746] tabular-nums block">
                {formatVNNumber(selectedDevice.usageHours30d)} giờ
              </span>
              <span className="text-[11px] text-[#06B6D4] font-semibold">Trong 30 ngày gần nhất</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Số phiên (30d)</span>
              <span className="text-2xl font-extrabold text-[#243746] tabular-nums block">
                {formatVNNumber(selectedDevice.sessions30d)} phiên
              </span>
              <span className="text-[11px] text-[#64748B]">Phiên mở máy hợp lệ</span>
            </div>
            <div className="ref-glass-card p-5 bg-white/85 backdrop-blur-xl border border-white space-y-1">
              <span className="text-[#64748B] font-semibold block">Thời lượng phiên TB</span>
              <span className="text-2xl font-extrabold text-[#243746] tabular-nums block">
                {selectedDevice.avgSessionMin} phút
              </span>
              <span className="text-[11px] text-[#64748B]">Trung bình / phiên</span>
            </div>
          </div>

          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white space-y-4">
            <h3 className="text-base font-extrabold text-[#243746] border-b border-slate-200/70 pb-3">
              Lịch sử sử dụng máy 7 ngày gần nhất • {selectedDevice.code}
            </h3>
            <ResponsiveTableContainer>
              <table className="w-full min-w-[560px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Ngày</th>
                    <th className="py-2.5 px-3">Khu vực phòng máy</th>
                    <th className="py-2.5 px-3 text-right">Số phiên mở máy</th>
                    <th className="py-2.5 px-3 text-right">Số giờ hoạt động</th>
                    <th className="py-2.5 px-3">Tỷ lệ lấp đầy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  <tr>
                    <td colSpan={5} className="py-4 px-3 text-center text-[#64748B] font-semibold">
                      — Chưa có giờ / phiên theo từng ngày của máy trên chuỗi
                    </td>
                  </tr>
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </div>
        </section>
      ) : (
        <>
      {/* ==================================================== */}
      {/* STORE DRILL-DOWN BANNER & DEVICE LIST (IF SELECTED)  */}
      {/* ==================================================== */}
      {activeStore && (
        <section className="ref-glass-card p-5 space-y-4 border-2 border-[#67E8F9]/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#06B6D4] text-white">
                  CHI TIẾT TIỆM
                </span>
                <span className="text-xs font-semibold text-[#64748B]">
                  Cập nhật gần nhất: {activeStore.lastActiveAt}
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-[#243746] mt-1">
                {activeStore.name} — Danh sách thiết bị ({activeStore.totalMachines} máy cài đặt)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { key: 'all', label: `Tất cả (${allStoreDevices.length})` },
                  { key: 'occupied', label: 'Đang sử dụng' },
                  { key: 'online_idle', label: 'Online trống' },
                  { key: 'offline', label: 'Offline' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setDeviceStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-full font-bold transition cursor-pointer ${
                    deviceStatusFilter === tab.key
                      ? 'bg-[#06B6D4] text-white'
                      : 'ref-glass-pill text-[#64748B] hover:text-[#243746]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <ResponsiveTableContainer className="max-h-72">
            <table className="w-full min-w-[720px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 text-[#64748B]">
                  <th className="py-2 px-3 font-semibold whitespace-nowrap vvp-sticky-col">Mã máy</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Khu vực phòng máy</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Cấu hình</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Trạng thái</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Hiệu suất sử dụng</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Giờ sử dụng (30d)</th>
                  <th className="py-2 px-3 font-semibold whitespace-nowrap">Số phiên</th>
                  <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50">
                {storeDevices.map((dev) => (
                  <tr
                    key={dev.id}
                    onClick={() => setSelectedDevice(dev)}
                    className="hover:bg-white/65 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-3 font-extrabold text-[#243746] tabular-nums whitespace-nowrap vvp-sticky-col">
                      {dev.code}
                    </td>
                    <td className="py-2.5 px-3 text-[#64748B]">{dev.zone}</td>
                    <td className="py-2.5 px-3 text-[#243746] font-mono text-[11px]">
                      {dev.cpuGpu}
                    </td>
                    <td className="py-2.5 px-3">
                      {dev.status === 'occupied' && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#06B6D4]">
                          <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                          Đang sử dụng
                        </span>
                      )}
                      {dev.status === 'online_idle' && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#0891B2]">
                          <span className="w-2 h-2 rounded-full bg-[#67E8F9]" />
                          Online trống
                        </span>
                      )}
                      {dev.status === 'offline' && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#D97706]">
                          <span className="w-2 h-2 rounded-full bg-[#FFAA24]" />
                          Offline
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#06B6D4] tabular-nums w-10">
                          {dev.utilizationPct}%
                        </span>
                        <div className="w-20 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                            style={{ width: `${dev.utilizationPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold tabular-nums">
                      {formatVNNumber(dev.usageHours30d)} giờ
                    </td>
                    <td className="py-2.5 px-3 text-[#64748B] tabular-nums">
                      {formatVNNumber(dev.sessions30d)} phiên
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedDevice(dev)
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px] hover:bg-[#06B6D4] hover:text-white transition cursor-pointer"
                      >
                        Chi tiết máy →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ResponsiveTableContainer>
        </section>
      )}

      {/* ==================================================== */}
      {/* 7. SECTION 01 — TỔNG QUAN TOÀN HỆ THỐNG              */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              01
            </span>
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                Tổng quan toàn hệ thống
              </h2>
              <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                Các chỉ số chính về quy mô mạng lưới và thiết bị
              </p>
            </div>
          </div>

          <div className="ref-glass-pill px-3.5 py-1.5 rounded-full inline-flex items-center gap-2 text-[11.5px] font-semibold text-[#243746]">
            <span className="w-4 h-4 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                />
              </svg>
            </span>
            <span>
              {comparePrev ? tfSummary.compareLabel : 'Đang tắt so sánh kỳ trước'}
            </span>
          </div>
        </div>

        {/* 8 KPI Cards (2 rows x 4 cols) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Tổng số tiệm */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M3 9.5L4.5 4h15L21 9.5M3 9.5c0 1.4 1.1 2.5 2.5 2.5S8 10.9 8 9.5m-5 0V19a1 1 0 001 1h16a1 1 0 001-1V9.5m-13 0c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5m0 0c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5M9 20v-5h6v5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.9"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">Tổng số tiệm</span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={formatVNNumber(scaleMetrics.totalStores)} />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>↑</span>
                <span>{comparePrev ? (chainCompare ? chainCompare.totalStores : '+6,4%') : 'Ổn định'}</span>
              </div>
              <MiniSparkline color="#06B6D4" gradientId="growth-spark-1" />
            </div>
          </article>

          {/* Card 2: Tiệm hoạt động 30 ngày */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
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
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Tiệm hoạt động 30 ngày
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={formatVNNumber(scaleMetrics.activeStores30d)} />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div>
                <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                  <span>↑</span>
                  <span>{comparePrev ? (chainCompare ? chainCompare.activeStores : '+8,1%') : 'Cố định 30d'}</span>
                </div>
              </div>
              <MiniSparkline color="#22D3EE" gradientId="growth-spark-2" />
            </div>
          </article>

          {/* Card 3: Tiệm tăng trưởng ròng */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Tiệm tăng trưởng ròng
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue
                    value={
                      scaleMetrics.netNewStores >= 0
                        ? `+${formatVNNumber(scaleMetrics.netNewStores)}`
                        : formatVNNumber(scaleMetrics.netNewStores)
                    }
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>↑</span>
                <span>{comparePrev ? (chainCompare ? chainCompare.netNewStores : '+12,3%') : 'Ròng trong kỳ'}</span>
              </div>
              <MiniSparkline color="#06B6D4" gradientId="growth-spark-3" />
            </div>
          </article>

          {/* Card 4: Tỷ lệ tiệm rời bỏ */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Tỷ lệ tiệm rời bỏ
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue
                    value={
                      isChain && !Number.isFinite(scaleMetrics.churnRatePct)
                        ? '—'
                        : `${formatVNDecimal(scaleMetrics.churnRatePct)}%`
                    }
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#D97706] flex items-center gap-1">
                <span>↓</span>
                <span>
                  {isChain
                    ? Number.isFinite(scaleMetrics.churnRatePct)
                      ? `${formatVNNumber(Number('churnedStores' in scaleMetrics ? scaleMetrics.churnedStores ?? 0 : 0))} tiệm ngừng trong kỳ`
                      : selectedRegion !== 'Tất cả khu vực'
                        ? 'Chưa tách được theo khu vực'
                        : 'Chưa có thời điểm ngừng trên chuỗi'
                    : comparePrev
                      ? '-0,5%'
                      : 'Thấp'}
                </span>
              </div>
              <MiniSparkline color="#FFAA24" gradientId="growth-spark-4" />
            </div>
          </article>

          {/* Card 5: Tổng máy */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                  <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">Tổng máy</span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={formatVNNumber(scaleMetrics.totalMachines)} />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>{isChain && chainMachineNet < 0 ? '↓' : '↑'}</span>
                <span>{isChain ? chainMachineTrend : comparePrev ? '+8,8%' : 'Toàn mạng lưới'}</span>
              </div>
              <MiniSparkline color="#06B6D4" gradientId="growth-spark-5" />
            </div>
          </article>

          {/* Card 6: Máy hoạt động 30 ngày */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="2" y="3" width="20" height="14" rx="2" strokeWidth="2" />
                  <path d="M8 21h8M12 17v4" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Máy hoạt động 30 ngày
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={formatVNNumber(scaleMetrics.activeMachines30d)} />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>↑</span>
                <span>{isChain ? 'Chưa có lịch sử' : comparePrev ? '+9,2%' : 'Cố định 30d'}</span>
              </div>
              <MiniSparkline color="#22D3EE" gradientId="growth-spark-6" />
            </div>
          </article>

          {/* Card 7: Máy tăng trưởng ròng */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Máy tăng trưởng ròng
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue
                    value={
                      isChain && !Number.isFinite(scaleMetrics.netNewMachines)
                        ? '—'
                        : scaleMetrics.netNewMachines >= 0
                          ? `+${formatVNNumber(scaleMetrics.netNewMachines)}`
                          : formatVNNumber(scaleMetrics.netNewMachines)
                    }
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>{scaleMetrics.netNewMachines >= 0 ? '↑' : '↓'}</span>
                <span>
                  {isChain
                    ? Number.isFinite(scaleMetrics.netNewMachines)
                      ? 'Thêm − gỡ trong kỳ'
                      : 'Chưa có lịch sử'
                    : comparePrev
                      ? '+11,5%'
                      : 'Trong kỳ'}
                </span>
              </div>
              <MiniSparkline color="#FFAA24" gradientId="growth-spark-7" />
            </div>
          </article>

          {/* Card 8: Tỷ lệ sử dụng máy */}
          <article className="ref-glass-card p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                  <path
                    d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-medium text-[#64748B] block">
                  Tỷ lệ sử dụng máy
                </span>
                <div className="text-[28px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                  <AnimatedValue value={`${formatVNDecimal(scaleMetrics.utilizationPct)}%`} />
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div className="text-[12.5px] font-bold text-[#06B6D4] flex items-center gap-1">
                <span>↑</span>
                <span>{comparePrev ? (chainCompare ? chainCompare.utilization : '+8,4%') : 'Hiệu suất thực'}</span>
              </div>
              <MiniSparkline color="#06B6D4" gradientId="growth-spark-8" />
            </div>
          </article>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 8. SECTION 02 — PHÂN TÍCH TĂNG TRƯỞNG                */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              02
            </span>
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                Phân tích tăng trưởng
              </h2>
              <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                Xu hướng số tiệm và số máy trong hệ thống
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#64748B]">Hiển thị theo:</span>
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Chart A: Xu hướng số tiệm */}
          <div className="ref-glass-card p-5 space-y-3 relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-extrabold text-[#243746]">Xu hướng số tiệm</h3>
              <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>Tổng số tiệm</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
                  <span>Tiệm mới</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Tiệm rời bỏ</span>
                </span>
              </div>
            </div>

            <div className="relative pt-2">
              <svg viewBox="0 0 520 210" className="w-full h-[215px] overflow-visible">
                <defs>
                  <linearGradient id="storeLineArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines & Y labels */}
                {[
                  { y: 20, label: formatVNNumber(Math.round(400 * ratios.stores)) },
                  { y: 60, label: formatVNNumber(Math.round(300 * ratios.stores)) },
                  { y: 100, label: formatVNNumber(Math.round(200 * ratios.stores)) },
                  { y: 140, label: formatVNNumber(Math.round(100 * ratios.stores)) },
                  { y: 180, label: '0' },
                ].map((row) => (
                  <g key={row.y}>
                    <line
                      x1="42"
                      y1={row.y}
                      x2="504"
                      y2={row.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="34"
                      y={row.y + 4}
                      textAnchor="end"
                      className="text-[10px] fill-[#64748B] font-medium"
                    >
                      {row.label}
                    </text>
                  </g>
                ))}

                {/* Bars for New Stores (Light Cyan) and Churned Stores (Orange) */}
                {trendSeries.map((pt, idx) => {
                  const step = 440 / Math.max(1, trendSeries.length - 1)
                  const cx = 54 + idx * step
                  const maxBar = Math.max(25, Math.round(30 * ratios.stores))
                  const newH = Math.min(42, Math.max(4, (pt.newStores / maxBar) * 42))
                  const churnH = Math.min(32, Math.max(2, (pt.churnedStores / maxBar) * 42))
                  return (
                    <g
                      key={pt.label}
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveStoreChartIdx(idx)}
                      onClick={() => setActiveStoreChartIdx(idx)}
                    >
                      <rect
                        x={cx - 6}
                        y={180 - newH}
                        width="5"
                        height={newH}
                        rx="2"
                        fill="#22D3EE"
                      />
                      <rect
                        x={cx + 1}
                        y={180 - churnH}
                        width="5"
                        height={churnH}
                        rx="2"
                        fill="#FFAA24"
                      />
                      <text
                        x={cx}
                        y="198"
                        textAnchor="middle"
                        className="text-[10px] fill-[#64748B] font-medium"
                      >
                        {pt.label}
                      </text>
                    </g>
                  )
                })}

                {/* Area & Line for Total Stores */}
                {(() => {
                  const maxVal = Math.max(1, Math.round(400 * ratios.stores))
                  const step = 440 / Math.max(1, trendSeries.length - 1)
                  const coords = trendSeries.map((pt, idx) => {
                    const x = 54 + idx * step
                    const y = 180 - Math.min(155, (pt.totalStores / maxVal) * 160)
                    return { x, y, pt, idx }
                  })
                  const prevCoords = trendSeries.map((pt, idx) => {
                    const x = 54 + idx * step
                    const y = 180 - Math.min(155, (pt.prevTotalStores / maxVal) * 160)
                    return { x, y }
                  })
                  const linePath = coords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const areaPath = `${linePath} L${coords[coords.length - 1].x},180 L${coords[0].x},180 Z`
                  const prevPath = prevCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')

                  const activeCoord = coords[safeStoreIdx] ?? coords[0]

                  return (
                    <>
                      <path d={areaPath} fill="url(#storeLineArea)" />
                      {comparePrev && (
                        <path
                          d={prevPath}
                          fill="none"
                          stroke="#67E8F9"
                          strokeWidth="1.8"
                          strokeDasharray="4 4"
                        />
                      )}
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {activeCoord && (
                        <line
                          x1={activeCoord.x}
                          y1={20}
                          x2={activeCoord.x}
                          y2={180}
                          stroke="#06B6D4"
                          strokeOpacity="0.4"
                          strokeDasharray="3 3"
                        />
                      )}
                      {coords.map((c) => {
                        const isSelected = c.idx === safeStoreIdx
                        return (
                          <circle
                            key={c.idx}
                            cx={c.x}
                            cy={c.y}
                            r={isSelected ? 5.5 : 3.5}
                            fill={isSelected ? '#FFAA24' : '#06B6D4'}
                            stroke="#ffffff"
                            strokeWidth="2"
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setActiveStoreChartIdx(c.idx)}
                            onClick={() => setActiveStoreChartIdx(c.idx)}
                          />
                        )
                      })}
                    </>
                  )
                })()}
              </svg>

              {/* Floating Tooltip Box matching reference screenshot */}
              {selectedStoreTrendPt && (
                <div className="absolute top-3 left-1/2 -translate-x-1/4 ref-glass-card px-3.5 py-2.5 text-[11.5px] border border-white shadow-lg pointer-events-none">
                  <div className="font-bold text-[#243746] mb-1 tabular-nums">
                    {selectedStoreTrendPt.dateFull}
                  </div>
                  <div className="space-y-0.5 tabular-nums">
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                      <span>Tổng:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedStoreTrendPt.totalStores)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />
                      <span>Mới:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedStoreTrendPt.newStores)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#FFAA24]" />
                      <span>Rời bỏ:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedStoreTrendPt.churnedStores)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chart B: Xu hướng số máy */}
          <div className="ref-glass-card p-5 space-y-3 relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-extrabold text-[#243746]">Xu hướng số máy</h3>
              <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>Tổng số máy</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" />
                  <span>Máy mới</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Máy gỡ</span>
                </span>
              </div>
            </div>

            <div className="relative pt-2">
              <svg viewBox="0 0 520 210" className="w-full h-[215px] overflow-visible">
                <defs>
                  <linearGradient id="machineLineArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines & Y labels */}
                {[
                  { y: 20, label: ratios.machines === 1 ? '12K' : formatVNNumber(Math.round(12000 * ratios.machines)) },
                  { y: 47, label: ratios.machines === 1 ? '10K' : formatVNNumber(Math.round(10000 * ratios.machines)) },
                  { y: 74, label: ratios.machines === 1 ? '8K' : formatVNNumber(Math.round(8000 * ratios.machines)) },
                  { y: 101, label: ratios.machines === 1 ? '6K' : formatVNNumber(Math.round(6000 * ratios.machines)) },
                  { y: 128, label: ratios.machines === 1 ? '4K' : formatVNNumber(Math.round(4000 * ratios.machines)) },
                  { y: 155, label: ratios.machines === 1 ? '2K' : formatVNNumber(Math.round(2000 * ratios.machines)) },
                  { y: 180, label: '0' },
                ].map((row) => (
                  <g key={row.y}>
                    <line
                      x1="42"
                      y1={row.y}
                      x2="504"
                      y2={row.y}
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeDasharray="3 3"
                    />
                    <text
                      x="34"
                      y={row.y + 4}
                      textAnchor="end"
                      className="text-[10px] fill-[#64748B] font-medium"
                    >
                      {row.label}
                    </text>
                  </g>
                ))}

                {/* Bars for New Machines (Light Cyan) and Removed Machines (Orange) */}
                {trendSeries.map((pt, idx) => {
                  const step = 440 / Math.max(1, trendSeries.length - 1)
                  const cx = 54 + idx * step
                  const maxBar = Math.max(50, Math.round(320 * ratios.machines))
                  const newH = Math.min(44, Math.max(5, (pt.newMachines / maxBar) * 44))
                  const remH = Math.min(32, Math.max(2, (pt.removedMachines / maxBar) * 44))
                  return (
                    <g
                      key={pt.label}
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveMachineChartIdx(idx)}
                      onClick={() => setActiveMachineChartIdx(idx)}
                    >
                      <rect
                        x={cx - 6}
                        y={180 - newH}
                        width="5"
                        height={newH}
                        rx="2"
                        fill="#22D3EE"
                      />
                      <rect
                        x={cx + 1}
                        y={180 - remH}
                        width="5"
                        height={remH}
                        rx="2"
                        fill="#FFAA24"
                      />
                      <text
                        x={cx}
                        y="198"
                        textAnchor="middle"
                        className="text-[10px] fill-[#64748B] font-medium"
                      >
                        {pt.label}
                      </text>
                    </g>
                  )
                })}

                {/* Area & Line for Total Machines */}
                {(() => {
                  const maxVal = Math.max(20, Math.round(12000 * ratios.machines))
                  const step = 440 / Math.max(1, trendSeries.length - 1)
                  const coords = trendSeries.map((pt, idx) => {
                    const x = 54 + idx * step
                    const y = 180 - Math.min(155, (pt.totalMachines / maxVal) * 160)
                    return { x, y, pt, idx }
                  })
                  const prevCoords = trendSeries.map((pt, idx) => {
                    const x = 54 + idx * step
                    const y = 180 - Math.min(155, (pt.prevTotalMachines / maxVal) * 160)
                    return { x, y }
                  })
                  const linePath = coords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')
                  const areaPath = `${linePath} L${coords[coords.length - 1].x},180 L${coords[0].x},180 Z`
                  const prevPath = prevCoords
                    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                    .join(' ')

                  const activeCoord = coords[safeMachineIdx] ?? coords[0]

                  return (
                    <>
                      <path d={areaPath} fill="url(#machineLineArea)" />
                      {comparePrev && (
                        <path
                          d={prevPath}
                          fill="none"
                          stroke="#67E8F9"
                          strokeWidth="1.8"
                          strokeDasharray="4 4"
                        />
                      )}
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {activeCoord && (
                        <line
                          x1={activeCoord.x}
                          y1={20}
                          x2={activeCoord.x}
                          y2={180}
                          stroke="#06B6D4"
                          strokeOpacity="0.4"
                          strokeDasharray="3 3"
                        />
                      )}
                      {coords.map((c) => {
                        const isSelected = c.idx === safeMachineIdx
                        return (
                          <circle
                            key={c.idx}
                            cx={c.x}
                            cy={c.y}
                            r={isSelected ? 5.5 : 3.5}
                            fill={isSelected ? '#FFAA24' : '#06B6D4'}
                            stroke="#ffffff"
                            strokeWidth="2"
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setActiveMachineChartIdx(c.idx)}
                            onClick={() => setActiveMachineChartIdx(c.idx)}
                          />
                        )
                      })}
                    </>
                  )
                })()}
              </svg>

              {/* Floating Tooltip Box matching reference screenshot */}
              {selectedMachineTrendPt && (
                <div className="absolute top-3 left-1/2 -translate-x-1/4 ref-glass-card px-3.5 py-2.5 text-[11.5px] border border-white shadow-lg pointer-events-none">
                  <div className="font-bold text-[#243746] mb-1 tabular-nums">
                    {selectedMachineTrendPt.dateFull}
                  </div>
                  <div className="space-y-0.5 tabular-nums">
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
                      <span>Tổng:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedMachineTrendPt.totalMachines)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />
                      <span>Mới:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedMachineTrendPt.newMachines)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#243746]">
                      <span className="w-2 h-2 rounded-full bg-[#FFAA24]" />
                      <span>Gỡ:</span>
                      <span className="font-extrabold">
                        {formatVNNumber(selectedMachineTrendPt.removedMachines)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 9. SECTION 03 — HIỆU SUẤT SỬ DỤNG MÁY                */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              03
            </span>
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                Hiệu suất sử dụng máy
              </h2>
              <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                Tình trạng hoạt động và mức độ sử dụng máy trong hệ thống
              </p>
            </div>
          </div>

          <div className="text-right text-[11px] text-[#64748B]">
            <div className="font-semibold text-[#243746]">
              Công thức: Utilization = Giờ có người dùng / Tổng giờ máy khả dụng × 100
            </div>
            <div>
              Kỳ báo cáo: {tfSummary.label} • Đồng bộ:{' '}
              {chainAnalytics.dataUpdatedAt
                ? new Date(chainAnalytics.dataUpdatedAt).toLocaleString('vi-VN')
                : '30/10/2026 14:55'}
            </div>
          </div>
        </div>

        {/* Row 1: 4 Primary Operational Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[12px] text-[#64748B] font-medium block">Máy online</span>
              <div className="text-[24px] font-extrabold text-[#243746] leading-tight tabular-nums">
                {formatVNNumber(scaleMetrics.onlineMachines)}
              </div>
              <span className="text-[12px] text-[#64748B] font-semibold tabular-nums">
                {formatVNDecimal(scaleMetrics.onlinePct)}%
              </span>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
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
              <span className="text-[12px] text-[#64748B] font-medium block">
                Đang có người sử dụng
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] leading-tight tabular-nums">
                {formatVNNumber(scaleMetrics.occupiedMachines)}
              </div>
              <span className="text-[12px] text-[#64748B] font-semibold tabular-nums">
                {formatVNDecimal(scaleMetrics.occupiedPct)}%
              </span>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" strokeWidth="2" strokeDasharray="4 2" />
              </svg>
            </div>
            <div>
              <span className="text-[12px] text-[#64748B] font-medium block">
                Online đang trống
              </span>
              <div className="text-[24px] font-extrabold text-[#243746] leading-tight tabular-nums">
                {formatVNNumber(scaleMetrics.onlineIdleMachines)}
              </div>
              <span className="text-[12px] text-[#64748B] font-semibold tabular-nums">
                {formatVNDecimal(scaleMetrics.onlineIdlePct)}%
              </span>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[12px] text-[#64748B] font-medium block">Máy offline</span>
              <div className="text-[24px] font-extrabold text-[#243746] leading-tight tabular-nums">
                {formatVNNumber(scaleMetrics.offlineMachines)}
              </div>
              <span className="text-[12px] text-[#64748B] font-semibold tabular-nums">
                {formatVNDecimal(scaleMetrics.offlinePct)}%
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: 5 Secondary Operational Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="ref-glass-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
                <path d="M12 7v5l3 3" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] text-[#64748B] font-medium block">
                Tổng giờ sử dụng
              </span>
              <div className="text-[21px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(scaleMetrics.totalUsageHours)}
              </div>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" strokeWidth="2" />
                <path d="M12 8v4l2 2" strokeLinecap="round" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] text-[#64748B] font-medium block">
                Giờ trống khả dụng
              </span>
              <div className="text-[21px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(scaleMetrics.availableIdleHours)}
              </div>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] text-[#64748B] font-medium block">
                Số phiên sử dụng
              </span>
              <div className="text-[21px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(scaleMetrics.totalSessions)}
              </div>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path d="M6 20V10M12 20V4M18 20v-6" strokeLinecap="round" strokeWidth="2.4" />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] text-[#64748B] font-medium block">
                Thời lượng phiên TB
              </span>
              <div className="text-[21px] font-extrabold text-[#243746] tabular-nums">
                {scaleMetrics.avgSessionMinutes} phút
              </div>
            </div>
          </div>

          <div className="ref-glass-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                />
              </svg>
            </div>
            <div>
              <span className="text-[11.5px] text-[#64748B] font-medium block leading-tight">
                Mức sử dụng đồng thời cao nhất
              </span>
              <div className="text-[21px] font-extrabold text-[#243746] tabular-nums mt-0.5">
                {formatVNNumber(scaleMetrics.peakConcurrent)}
              </div>
            </div>
          </div>
        </div>

        {/* 2x2 Visualizations Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* A. Tình trạng máy (Donut Chart) */}
          <div className="ref-glass-card p-5 flex flex-col justify-between">
            <h3 className="text-[14px] font-extrabold text-[#243746]">Tình trạng máy</h3>
            <div className="flex flex-col sm:flex-row items-center justify-around gap-6 py-3">
              {/* SVG Donut */}
              <div className="relative w-40 h-40 flex items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="14"
                  />
                  {/* Occupied: 57.7% -> circumference = 289 */}
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="14"
                    strokeDasharray={`${(scaleMetrics.occupiedPct / 100) * 289} 289`}
                    strokeDashoffset="0"
                  />
                  {/* Online Idle: 4.7% */}
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="14"
                    strokeDasharray={`${(scaleMetrics.onlineIdlePct / 100) * 289} 289`}
                    strokeDashoffset={-((scaleMetrics.occupiedPct / 100) * 289)}
                  />
                  {/* Offline: 37.6% */}
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="#FFAA24"
                    strokeWidth="14"
                    strokeDasharray={`${(scaleMetrics.offlinePct / 100) * 289} 289`}
                    strokeDashoffset={
                      -(((scaleMetrics.occupiedPct + scaleMetrics.onlineIdlePct) / 100) * 289)
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[21px] font-extrabold text-[#243746] tabular-nums">
                    {formatVNNumber(scaleMetrics.totalMachines)}
                  </span>
                  <span className="text-[11px] font-medium text-[#64748B]">Tổng máy</span>
                </div>
              </div>

              {/* Donut Legend */}
              <div className="flex-1 w-full max-w-xs space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-medium text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#06B6D4]" />
                    <span>Đang sử dụng</span>
                  </span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-extrabold text-[#243746]">
                      {formatVNNumber(scaleMetrics.occupiedMachines)}
                    </span>
                    <span className="text-[#64748B] w-11 text-right">
                      {formatVNDecimal(scaleMetrics.occupiedPct)}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-medium text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#22D3EE]" />
                    <span>Online trống</span>
                  </span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-extrabold text-[#243746]">
                      {formatVNNumber(scaleMetrics.onlineIdleMachines)}
                    </span>
                    <span className="text-[#64748B] w-11 text-right">
                      {formatVNDecimal(scaleMetrics.onlineIdlePct)}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-medium text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#FFAA24]" />
                    <span>Offline</span>
                  </span>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-extrabold text-[#243746]">
                      {formatVNNumber(scaleMetrics.offlineMachines)}
                    </span>
                    <span className="text-[#64748B] w-11 text-right">
                      {formatVNDecimal(scaleMetrics.offlinePct)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* B. Tổng giờ sử dụng theo ngày (Cyan Area Chart) */}
          <div className="ref-glass-card p-5 space-y-3 relative">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                Tổng giờ sử dụng theo ngày
              </h3>
              {hoveredUsageIdx !== null && trendSeries[hoveredUsageIdx] && (
                <span className="text-xs font-bold text-[#06B6D4] tabular-nums">
                  {trendSeries[hoveredUsageIdx].dateFull}:{' '}
                  {formatVNNumber(trendSeries[hoveredUsageIdx].dailyUsageHours)} giờ
                </span>
              )}
            </div>

            <svg viewBox="0 0 520 175" className="w-full h-[175px] overflow-visible">
              <defs>
                <linearGradient id="dailyUsageCyan" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[
                { y: 18, label: ratios.usage === 1 ? '30K' : formatVNNumber(Math.round(30000 * ratios.usage)) },
                { y: 62, label: ratios.usage === 1 ? '20K' : formatVNNumber(Math.round(20000 * ratios.usage)) },
                { y: 106, label: ratios.usage === 1 ? '10K' : formatVNNumber(Math.round(10000 * ratios.usage)) },
                { y: 150, label: '0' },
              ].map((r) => (
                <g key={r.y}>
                  <line
                    x1="42"
                    y1={r.y}
                    x2="504"
                    y2={r.y}
                    stroke="#cbd5e1"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="34"
                    y={r.y + 4}
                    textAnchor="end"
                    className="text-[10px] fill-[#64748B] font-medium"
                  >
                    {r.label}
                  </text>
                </g>
              ))}

              {(() => {
                const maxVal = Math.max(100, Math.round(30000 * ratios.usage))
                const step = 440 / Math.max(1, trendSeries.length - 1)
                const coords = trendSeries.map((pt, idx) => ({
                  x: 54 + idx * step,
                  y: 150 - Math.min(130, (pt.dailyUsageHours / maxVal) * 132),
                  pt,
                  idx,
                }))
                const linePath = coords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')
                const areaPath = `${linePath} L${coords[coords.length - 1].x},150 L${coords[0].x},150 Z`
                return (
                  <>
                    <path d={areaPath} fill="url(#dailyUsageCyan)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {coords.map((c) => (
                      <g key={c.idx}>
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={hoveredUsageIdx === c.idx ? 5 : 3}
                          fill={hoveredUsageIdx === c.idx ? '#FFAA24' : '#06B6D4'}
                          stroke="#fff"
                          strokeWidth="1.5"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredUsageIdx(c.idx)}
                          onMouseLeave={() => setHoveredUsageIdx(null)}
                        />
                        <text
                          x={c.x}
                          y="168"
                          textAnchor="middle"
                          className="text-[10px] fill-[#64748B] font-medium"
                        >
                          {c.pt.label}
                        </text>
                      </g>
                    ))}
                  </>
                )
              })()}
            </svg>
          </div>

          {/* C. Heatmap sử dụng máy (24h x 7 ngày) */}
          <div className="ref-glass-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                Heatmap sử dụng máy (24h × 7 ngày)
              </h3>
              <span className="text-[11px] font-semibold text-[#06B6D4] tabular-nums">
                {hoveredHeatmapCell
                  ? `${hoveredHeatmapCell.day} • ${hoveredHeatmapCell.hour}:00 — Sử dụng: ${hoveredHeatmapCell.value}%`
                  : 'Rê chuột vào ô để xem % theo giờ'}
              </span>
            </div>

            <div className="flex items-stretch gap-3 pt-1">
              <div className="flex-1 space-y-1">
                {HEATMAP_DAYS.map((day, dIdx) => (
                  <div key={day} className="flex items-center gap-2">
                    <span className="w-6 text-[10.5px] font-semibold text-[#64748B] shrink-0">
                      {day}
                    </span>
                    <div className="grid grid-cols-24 gap-1 flex-1">
                      {(heatmapMatrix ?? EMPTY_HEATMAP)[dIdx].map((rawVal, hIdx) => {
                        const adjustedVal = heatmapMatrix
                          ? rawVal
                          : Math.min(
                              99,
                              Math.max(8, Math.round(rawVal * (scaleMetrics.utilizationPct / 66.9))),
                            )
                        return (
                          <div
                            key={hIdx}
                            onMouseEnter={() =>
                              setHoveredHeatmapCell({
                                day,
                                hour: hIdx,
                                value: adjustedVal,
                              })
                            }
                            onMouseLeave={() => setHoveredHeatmapCell(null)}
                            className="h-3.5 rounded-[3px] transition-transform hover:scale-125 cursor-pointer"
                            style={{ backgroundColor: getCyanHeatmapColor(adjustedVal) }}
                            title={`${day} ${hIdx}:00 - ${adjustedVal}%`}
                          />
                        )
                      })}
                    </div>
                  </div>
                ))}

                {/* Hour X-axis ticks */}
                <div className="flex items-center justify-between pl-8 pr-2 pt-1.5 text-[10px] text-[#64748B] font-medium tabular-nums">
                  <span>0</span>
                  <span>4</span>
                  <span>8</span>
                  <span>12</span>
                  <span>16</span>
                  <span>20</span>
                </div>
              </div>

              {/* Right Legend Bar (Cao -> Thấp) */}
              <div className="flex items-center gap-1.5 pl-2">
                <div className="w-2.5 h-32 rounded-full bg-gradient-to-b from-[#0891B2] via-[#22D3EE] to-[#E0F7FA]" />
                <div className="h-32 flex flex-col justify-between text-[10px] font-medium text-[#64748B]">
                  <span>Cao</span>
                  <span>Thấp</span>
                </div>
              </div>
            </div>
          </div>

          {/* D. So sánh ngày thường và cuối tuần */}
          <div className="ref-glass-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                So sánh ngày thường và cuối tuần
              </h3>
              <div className="flex items-center gap-4 text-[11.5px] font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>Ngày thường</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>Cuối tuần</span>
                </span>
              </div>
            </div>

            <svg viewBox="0 0 520 175" className="w-full h-[175px] overflow-visible">
              <defs>
                <linearGradient id="weekdayCyanArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="weekendOrangeArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFAA24" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#FFAA24" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[
                { y: 18, label: ratios.usage === 1 ? '30K' : formatVNNumber(Math.round(30000 * ratios.usage)) },
                { y: 62, label: ratios.usage === 1 ? '20K' : formatVNNumber(Math.round(20000 * ratios.usage)) },
                { y: 106, label: ratios.usage === 1 ? '10K' : formatVNNumber(Math.round(10000 * ratios.usage)) },
                { y: 150, label: '0' },
              ].map((r) => (
                <g key={r.y}>
                  <line
                    x1="42"
                    y1={r.y}
                    x2="504"
                    y2={r.y}
                    stroke="#cbd5e1"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="34"
                    y={r.y + 4}
                    textAnchor="end"
                    className="text-[10px] fill-[#64748B] font-medium"
                  >
                    {r.label}
                  </text>
                </g>
              ))}

              {(() => {
                const maxVal = Math.max(100, Math.round(30000 * ratios.usage))
                const step = 440 / Math.max(1, trendSeries.length - 1)
                const wkCoords = trendSeries.map((pt, idx) => ({
                  x: 54 + idx * step,
                  y: 150 - Math.min(130, (pt.weekdayHours / maxVal) * 132),
                  pt,
                  idx,
                }))
                const weCoords = trendSeries.map((pt, idx) => ({
                  x: 54 + idx * step,
                  y: 150 - Math.min(130, (pt.weekendHours / maxVal) * 132),
                  pt,
                  idx,
                }))

                const wkLine = wkCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')
                const wkArea = `${wkLine} L${wkCoords[wkCoords.length - 1].x},150 L${wkCoords[0].x},150 Z`

                const weLine = weCoords
                  .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.y}`)
                  .join(' ')
                const weArea = `${weLine} L${weCoords[weCoords.length - 1].x},150 L${weCoords[0].x},150 Z`

                return (
                  <>
                    <path d={weArea} fill="url(#weekendOrangeArea)" />
                    <path d={wkArea} fill="url(#weekdayCyanArea)" />
                    <path
                      d={weLine}
                      fill="none"
                      stroke="#FFAA24"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d={wkLine}
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {wkCoords.map((c, idx) => (
                      <g
                        key={c.idx}
                        onMouseEnter={() => setHoveredCompareIdx(idx)}
                        onMouseLeave={() => setHoveredCompareIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle cx={c.x} cy={c.y} r="3" fill="#06B6D4" stroke="#fff" strokeWidth="1.2" />
                        <circle
                          cx={weCoords[idx].x}
                          cy={weCoords[idx].y}
                          r="3"
                          fill="#FFAA24"
                          stroke="#fff"
                          strokeWidth="1.2"
                        />
                        <text
                          x={c.x}
                          y="168"
                          textAnchor="middle"
                          className="text-[10px] fill-[#64748B] font-medium"
                        >
                          {c.pt.label}
                        </text>
                      </g>
                    ))}
                  </>
                )
              })()}
            </svg>

            {hoveredCompareIdx !== null && trendSeries[hoveredCompareIdx] && (
              <div className="text-[11px] font-semibold text-[#243746] flex items-center justify-end gap-4 tabular-nums">
                <span>{trendSeries[hoveredCompareIdx].dateFull}</span>
                <span className="text-[#06B6D4]">
                  Ngày thường: {formatVNNumber(trendSeries[hoveredCompareIdx].weekdayHours)} giờ
                </span>
                <span className="text-[#D97706]">
                  Cuối tuần: {formatVNNumber(trendSeries[hoveredCompareIdx].weekendHours)} giờ
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 10. SECTION 04 — DANH SÁCH TIỆM                      */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
              04
            </span>
            <div>
              <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
                Danh sách tiệm
              </h2>
              <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
                Hiệu suất của từng tiệm trong hệ thống
              </p>
            </div>
          </div>

          {/* Search, Region Filter & Export Controls */}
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
                  const val = e.target.value
                  setTableRegion(val)
                  setSelectedRegion(val)
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-8 pr-7 py-1.5 text-xs font-semibold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                {REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <span className="w-3.5 h-3.5 text-[#06B6D4] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </span>
              <span className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" />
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
          <ResponsiveTableContainer>
            <table className="w-full min-w-[920px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[#64748B]">
                  <th className="py-2.5 px-2.5 w-8">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      checked={
                        paginatedStores.length > 0 &&
                        paginatedStores.every((s) => selectedRowIds.includes(s.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedRowIds(paginatedStores.map((s) => s.id))
                        } else {
                          setSelectedRowIds([])
                        }
                      }}
                      className="rounded border-slate-300 accent-[#06B6D4] cursor-pointer"
                    />
                  </th>
                  <th
                    onClick={() => handleSortColumn('rank')}
                    className="py-2.5 px-2 font-semibold cursor-pointer hover:text-[#06B6D4]"
                  >
                    #
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap vvp-sticky-col">Tên tiệm</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Khu vực</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tổng máy</th>
                  <th
                    onClick={() => handleSortColumn('activeMachines30d')}
                    className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                  >
                    Máy hoạt động 30 ngày ↕
                  </th>
                  <th
                    onClick={() => handleSortColumn('utilizationPct')}
                    className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                  >
                    Tỷ lệ sử dụng ↕
                  </th>
                  <th
                    onClick={() => handleSortColumn('totalUsageHours')}
                    className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                  >
                    Tổng giờ sử dụng ↕
                  </th>
                  <th
                    onClick={() => handleSortColumn('machineNetChange')}
                    className="py-2.5 px-3 font-semibold cursor-pointer hover:text-[#06B6D4] whitespace-nowrap"
                  >
                    Máy tăng/giảm ↕
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Ngày hoạt động gần nhất
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-[#243746]">
                {paginatedStores.map((store) => {
                  const isSelected = activeStore?.id === store.id
                  return (
                    <tr
                      key={store.id}
                      onClick={() => {
                        setDetailStoreId(store.id)
                        updateFilter({
                          ...currentFilter,
                          scope: 'store',
                          selectedRegion: store.region,
                          selectedStoreId: store.id,
                        })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                      className={`transition cursor-pointer ${
                        isSelected ? 'bg-[#E0F7FA]/75' : 'hover:bg-white/65'
                      }`}
                    >
                      <td
                        className="py-3 px-2.5"
                        onClick={(e) => {
                          e.stopPropagation()
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedRowIds.includes(store.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedRowIds((prev) => [...prev, store.id])
                            } else {
                              setSelectedRowIds((prev) => prev.filter((id) => id !== store.id))
                            }
                          }}
                          className="rounded border-slate-300 accent-[#06B6D4] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#64748B] tabular-nums">
                        {store.rank}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#243746] whitespace-nowrap vvp-sticky-col">
                        {store.name}
                      </td>
                      <td className="py-3 px-3 text-[#64748B] whitespace-nowrap">
                        {store.region}
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums">
                        {store.totalMachines}
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums">
                        {store.activeMachines30d}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-[#06B6D4] tabular-nums w-11">
                            {formatVNDecimal(store.utilizationPct)}%
                          </span>
                          <div className="w-20 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                              style={{ width: `${store.utilizationPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums">
                        {formatVNNumber(store.totalUsageHours)}
                      </td>
                      <td className="py-3 px-3 font-extrabold tabular-nums">
                        {Number.isNaN(store.machineNetChange) ? (
                          <span className="text-[#94a3b8]" title="Chưa có lịch sử thêm/gỡ máy trên chuỗi">—</span>
                        ) : store.machineNetChange >= 0 ? (
                          <span className="text-[#06B6D4]">+{store.machineNetChange}</span>
                        ) : (
                          <span className="text-[#D97706]">{store.machineNetChange}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#64748B] tabular-nums whitespace-nowrap">
                        {store.lastActiveAt}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setDetailStoreId(store.id)
                            updateFilter({
                              ...currentFilter,
                              scope: 'store',
                              selectedRegion: store.region,
                              selectedStoreId: store.id,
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

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/60 text-xs text-[#64748B]">
            <div>
              Hiển thị {(safePage - 1) * pageSize + 1} -{' '}
              {Math.min(safePage * pageSize, filteredTableStores.length)} của{' '}
              {!isChain && selectedRegion === 'Tất cả khu vực' && !tableSearch && insightFilterMode === 'all'
                ? '286 tiệm'
                : `${filteredTableStores.length} tiệm`}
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
              {(isChain
                ? Array.from({ length: Math.min(3, totalPages) }, (_, i) => i + 1)
                : [1, 2, 3]
              ).map((p) => (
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
              {(!isChain || totalPages > 3) && (
                <>
                  <span className="px-1">...</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    className="px-2 h-7 rounded-lg hover:bg-white/60 text-[#64748B] font-semibold cursor-pointer"
                  >
                    {isChain ? totalPages : 29}
                  </button>
                </>
              )}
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
      {/* 11. SECTION 05 — GAME & ỨNG DỤNG                     */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex items-center gap-3.5">
          <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
            05
          </span>
          <div>
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
              Game & Ứng dụng
            </h2>
            <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
              Tình hình game và ứng dụng trên toàn hệ thống
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Donut Card with Interactive Hover & Tap Tooltip */}
          {(() => {
            const circ = 2 * Math.PI * 46
            const sampleSlices = [
              {
                label: 'FPS (Bắn súng)',
                short: 'FPS',
                seconds: 0,
                color: '#06B6D4',
              },
              {
                label: 'MOBA (Chiến thuật)',
                short: 'MOBA',
                seconds: 0,
                color: '#67E8F9',
              },
              {
                label: 'Thể loại khác',
                short: 'Khác',
                seconds: 0,
                color: '#FFAA24',
              },
            ]
            const liveSlices = genreBuckets
              ? [
                  { label: 'FPS (Bắn súng)', short: 'FPS', seconds: genreBuckets.fps, color: '#06B6D4' },
                  { label: 'MOBA (Chiến thuật)', short: 'MOBA', seconds: genreBuckets.moba, color: '#67E8F9' },
                  { label: 'Thể loại khác', short: 'Khác', seconds: genreBuckets.other, color: '#FFAA24' },
                ]
              : null
            const sourceSlices = liveSlices ?? sampleSlices
            const sliceTotal = sourceSlices.reduce((sum, slice) => sum + slice.seconds, 0) || 1
            let sliceOffset = 0
            const genreSlices = sourceSlices.map((slice) => {
              const length = (slice.seconds / sliceTotal) * circ
              const item = {
                label: slice.label,
                short: slice.short,
                pct: liveSlices
                  ? `${((slice.seconds / sliceTotal) * 100).toFixed(1).replace('.', ',')}%`
                  : '—',
                valueText: `${formatVNNumber(Math.round(slice.seconds / 3600))} giờ`,
                color: slice.color,
                dash: `${length.toFixed(1)} ${circ.toFixed(1)}`,
                offset: `${-sliceOffset}`,
              }
              sliceOffset += length
              return item
            })
            const activeSlice =
              activeGrowthGenreIdx !== null ? genreSlices[activeGrowthGenreIdx] : null

            return (
              <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col items-center justify-between relative">
                <div className="relative w-36 h-36 flex items-center justify-center my-auto">
                  <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                    <circle cx="60" cy="60" r="46" fill="none" stroke="#E2E8F0" strokeWidth="13" />
                    {genreSlices.map((s, idx) => (
                      <circle
                        key={s.short}
                        cx="60"
                        cy="60"
                        r="46"
                        fill="none"
                        stroke={s.color}
                        strokeWidth={activeGrowthGenreIdx === idx ? '16' : '13'}
                        strokeDasharray={s.dash}
                        strokeDashoffset={s.offset}
                        className="cursor-pointer transition-all duration-200"
                        onMouseEnter={() => setActiveGrowthGenreIdx(idx)}
                        onMouseLeave={() => setActiveGrowthGenreIdx(null)}
                        onClick={() =>
                          setActiveGrowthGenreIdx((prev) => (prev === idx ? null : idx))
                        }
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                    <span className="text-xs font-semibold text-[#64748B]">
                      {activeSlice ? activeSlice.short : liveSlices ? 'FPS' : 'Thể loại'}
                    </span>
                    <span className="text-[22px] font-extrabold text-[#243746] tabular-nums leading-tight">
                      {activeSlice ? activeSlice.pct : liveSlices ? genreSlices[0]?.pct ?? '—' : '—'}
                    </span>
                    {activeSlice && (
                      <span className="text-[10px] font-bold text-[#06B6D4] tabular-nums mt-0.5">
                        {activeSlice.valueText}
                      </span>
                    )}
                  </div>
                </div>

                {activeSlice && (
                  <div className="w-full mt-2 px-3 py-1.5 rounded-xl bg-white/90 border border-[#67E8F9] text-[11px] flex items-center justify-between gap-2 shadow-xs">
                    <span className="font-bold text-[#243746] truncate">{activeSlice.label}</span>
                    <span className="font-extrabold text-[#06B6D4] tabular-nums shrink-0">
                      {activeSlice.valueText} ({activeSlice.pct})
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-4 pt-3 text-xs font-semibold text-[#243746]">
                  {genreSlices.map((s, idx) => (
                    <button
                      key={s.short}
                      type="button"
                      onMouseEnter={() => setActiveGrowthGenreIdx(idx)}
                      onMouseLeave={() => setActiveGrowthGenreIdx(null)}
                      onClick={() =>
                        setActiveGrowthGenreIdx((prev) => (prev === idx ? null : idx))
                      }
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full transition cursor-pointer ${
                        activeGrowthGenreIdx === idx ? 'bg-[#E0F7FA] text-[#06B6D4]' : ''
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.short}</span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })()}

          {/* Right Top 3 Games Card */}
          <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-extrabold text-[#243746]">
                Top 3 game được chơi nhiều nhất
              </h3>
              <span className="text-xs text-[#64748B] font-medium tabular-nums">
                Tổng giờ: {formatVNNumber(scaleMetrics.totalUsageHours)} giờ
              </span>
            </div>

            {chainTopGames ? (
              <div className="space-y-4 my-auto">
                {chainTopGames.length === 0 && (
                  <p className="text-xs text-[#64748B]">Chưa có lượt chơi game nào trong kỳ.</p>
                )}
                {chainTopGames.map((game, idx) => (
                  <div key={game.name} className="flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center font-extrabold text-xs shrink-0">
                      {game.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#243746]">
                          {idx + 1}. {game.name}
                        </span>
                        <span className="font-bold text-[#64748B] tabular-nums">
                          {formatVNDecimal(game.share)}% • {formatVNNumber(game.plays)} lượt
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-200/75 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                          style={{ width: `${Math.min(100, game.share)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="space-y-4 my-auto">
              {/* 1. Valorant */}
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center font-extrabold text-xs shrink-0">
                  V
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#243746]">1. Valorant (Riot Games)</span>
                    <span className="font-bold text-[#64748B] tabular-nums">41%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200/75 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                      style={{ width: '82%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 2. League of Legends */}
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-[#E0F7FA] text-[#0891B2] flex items-center justify-center font-extrabold text-xs shrink-0">
                  L
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#243746]">
                      2. League of Legends (Riot Games)
                    </span>
                    <span className="font-bold text-[#64748B] tabular-nums">38%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200/75 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#22D3EE]"
                      style={{ width: '74%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 3. CS2 / FC Online */}
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center font-extrabold text-xs shrink-0">
                  C
                </div>
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#243746]">
                      3. CS2 / FC Online (Valve / Nexon)
                    </span>
                    <span className="font-bold text-[#64748B] tabular-nums">21%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200/75 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                      style={{ width: '48%' }}
                    />
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 12. SECTION 06 — PHÂN TÍCH & NHẬN ĐỊNH               */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="flex items-center gap-3.5">
          <span className="text-[36px] sm:text-[42px] font-extrabold text-[#9cb4cd] leading-none tracking-tight select-none">
            06
          </span>
          <div>
            <h2 className="text-[19px] sm:text-[21px] font-extrabold text-[#243746] tracking-tight leading-snug">
              Phân tích & Nhận định
            </h2>
            <p className="text-[12.5px] text-[#64748B] font-medium mt-0.5">
              Các điểm nổi bật trong kỳ
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Insight 1: Tiệm tăng trưởng tốt */}
          <article
            onClick={() =>
              setInsightFilterMode((prev) => (prev === 'high_growth' ? 'all' : 'high_growth'))
            }
            className={`ref-glass-card p-5 cursor-pointer transition ${
              insightFilterMode === 'high_growth' ? 'ring-2 ring-[#06B6D4]' : ''
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M12 19V5m0 0l-6 6m6-6l6 6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.4"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12.5px] font-semibold text-[#64748B] block">
                  Tiệm tăng trưởng tốt
                </span>
                <div className="text-[29px] font-extrabold text-[#243746] leading-tight mt-0.5 tabular-nums">
                  {scaleMetrics.goodGrowthStores}
                </div>
                <div className="text-[12px] font-bold text-[#06B6D4] mt-1 flex items-center gap-1">
                  <span>↑</span>
                  <span>{isChain ? 'Tăng giờ sử dụng > 10% so với kỳ trước' : '+ 27% so với kỳ trước'}</span>
                </div>
              </div>
            </div>
            <p className="text-[12px] text-[#64748B] mt-3.5 leading-relaxed">
              {isChain
                ? 'Số tiệm có giờ sử dụng máy tăng trên 10% so với kỳ trước.'
                : 'Số tiệm có mức tăng trưởng máy trên 10%.'}
            </p>
          </article>

          {/* Insight 2: Tiệm cần theo dõi */}
          <article
            onClick={() => setInsightFilterMode((prev) => (prev === 'watch' ? 'all' : 'watch'))}
            className={`ref-glass-card p-5 cursor-pointer transition ${
              insightFilterMode === 'watch' ? 'ring-2 ring-[#FFAA24]' : ''
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#FFF3DB] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12.5px] font-semibold text-[#64748B] block">
                  Tiệm cần theo dõi
                </span>
                <div className="text-[29px] font-extrabold text-[#243746] leading-tight mt-0.5 tabular-nums">
                  {scaleMetrics.watchStores}
                </div>
                <div className="text-[12px] font-bold text-[#D97706] mt-1 flex items-center gap-1">
                  <span>↓</span>
                  <span>{isChain ? 'Tỷ lệ sử dụng < 40%' : '- 12% so với kỳ trước'}</span>
                </div>
              </div>
            </div>
            <p className="text-[12px] text-[#64748B] mt-3.5 leading-relaxed">
              Số tiệm có mức giảm máy hoặc tỷ lệ sử dụng dưới 40%.
            </p>
          </article>

          {/* Insight 3: Cơ hội mở rộng */}
          <article
            onClick={() => {
              setSelectedRegion('TP. Thủ Đức')
              setTableRegion('TP. Thủ Đức')
              setScope('region')
            }}
            className="ref-glass-card p-5 cursor-pointer transition"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div>
                <span className="text-[12.5px] font-semibold text-[#64748B] block">
                  Cơ hội mở rộng
                </span>
                <div className="text-[29px] font-extrabold text-[#243746] leading-tight mt-0.5 tabular-nums">
                  {scaleMetrics.expansionZones}
                </div>
                <div className="text-[12px] font-bold text-[#06B6D4] mt-1">
                  Khu vực tiềm năng
                </div>
              </div>
            </div>
            <p className="text-[12px] text-[#64748B] mt-3.5 leading-relaxed">
              {isChain
                ? 'Số khu vực có tiệm mới mở trong kỳ.'
                : 'Các khu vực có nhu cầu cao nhưng mật độ tiệm còn thấp.'}
            </p>
          </article>
        </div>
      </section>
        </>
      )}
    </div>
  )
}

