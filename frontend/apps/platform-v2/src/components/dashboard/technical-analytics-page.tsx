import React, { useEffect, useMemo, useState } from 'react'
import { MiniSparkline } from './crystal-graphics'
import { AnimatedValue, ResponsiveTableContainer } from './glass-primitives'
import {
  getFilterTimeframeSummary,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import { formatVNDecimal, formatVNNumber, STORE_RECORDS } from './growth-mock-data'
import { appPathname, pushAppRoute } from '@/lib/app-url'
import { navigateToGlobalHistory } from './history-mock-data'
import {
  formatMinutesToDurationVN,
  getTicketPriorityMeta,
  getTicketStatusMeta,
  ISSUE_CATEGORIES,
  type IssueCategoryKey,
  STORE_TECHNICAL_RECORDS,
  TECHNICAL_DAILY_SERIES,
  TECHNICAL_DEVICES,
  TECHNICAL_ROLES,
  TECHNICAL_TICKETS,
  type TechnicalAnalyticsTabKey,
  type TechnicalDeviceRecord,
  type TechnicalRoleKey,
  type TechnicalTicketRecord,
  TECHNICIAN_RECORDS,
  type TicketPriority,
  type TicketStatus,
} from './technical-mock-data'

interface TechnicalAnalyticsPageProps {
  initialTab?: TechnicalAnalyticsTabKey
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: React.Dispatch<React.SetStateAction<GlobalAnalyticsFilterState>>
}

type GranularityMode = 'day' | 'week' | 'month'

export const TechnicalAnalyticsPage: React.FC<TechnicalAnalyticsPageProps> = ({
  initialTab = 'overview',
  onBackToOverview,
  filterState: externalFilterState,
  onFilterChange: externalOnFilterChange,
}) => {
  const [internalFilter, setInternalFilter] = useState<GlobalAnalyticsFilterState>({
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
  })

  const filter = externalFilterState ?? internalFilter

  // Role-based access control state (Role A: VVP Owner, Role B: Multi-store Owner, Role C: Single-store Owner)
  const [activeRoleKey] = useState<TechnicalRoleKey>('vvp_owner')
  const activeRole = useMemo(
    () => TECHNICAL_ROLES.find((r) => r.id === activeRoleKey) ?? TECHNICAL_ROLES[0],
    [activeRoleKey],
  )

  // SLA Configuration state (supports demonstrating both configured SLA and "Chưa thiết lập SLA")
  const [slaConfigured] = useState<boolean>(true)
  // Historical device telemetry availability state (supports demonstrating both recorded telemetry and "Chưa có dữ liệu lịch sử trạng thái máy")
  const [hasDeviceHistoryTelemetry, setHasDeviceHistoryTelemetry] = useState<boolean>(true)

  // Enforce role-based scope on filter changes
  const handleRoleSafeFilterChange = (
    updater:
      | GlobalAnalyticsFilterState
      | ((prev: GlobalAnalyticsFilterState) => GlobalAnalyticsFilterState),
  ) => {
    const rawNext = typeof updater === 'function' ? updater(filter) : updater
    let safeNext = { ...rawNext }

    if (activeRoleKey === 'single_store_owner') {
      const ownedStore = STORE_RECORDS[0]
      safeNext = {
        ...rawNext,
        scope: 'store',
        selectedRegion: ownedStore.region,
        selectedStoreId: ownedStore.id,
      }
    } else if (activeRoleKey === 'multi_store_owner') {
      const allowedIds = Array.isArray(activeRole.allowedStoreIds)
        ? activeRole.allowedStoreIds
        : []
      if (rawNext.selectedStoreId !== 'all' && !allowedIds.includes(rawNext.selectedStoreId)) {
        safeNext = {
          ...rawNext,
          selectedStoreId: allowedIds[0] ?? 'all',
        }
      }
    }

    if (externalOnFilterChange) {
      externalOnFilterChange(safeNext)
    } else {
      setInternalFilter(safeNext)
    }
  }


  // Active internal tab (4 tabs: Tổng quan | Yêu cầu hỗ trợ | Hiệu suất xử lý | Thiết bị)
  const [activeTab, setActiveTab] = useState<TechnicalAnalyticsTabKey>(() => {
    if (typeof window !== 'undefined') {
      const p = appPathname()
      if (p.includes('/technical/tickets')) return 'tickets'
      if (p.includes('/technical/performance')) return 'performance'
      if (p.includes('/technical/devices')) return 'devices'
      if (p.includes('/technical/overview')) return 'overview'
    }
    return initialTab
  })

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  // Detail drill-down states
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const [ticketLocalStatuses, setTicketLocalStatuses] = useState<Record<string, TicketStatus>>({})
  const [workflowToast, setWorkflowToast] = useState<string | null>(null)

  // Chart granularity & interactive states
  const [trendGranularity, setTrendGranularity] = useState<GranularityMode>('day')
  const [perfGranularity, setPerfGranularity] = useState<GranularityMode>('day')
  const [selectedTrendIndex, setSelectedTrendIndex] = useState<number>(10)
  const [selectedStatusSlice, setSelectedStatusSlice] = useState<string | null>(null)
  const [selectedConnectivitySlice, setSelectedConnectivitySlice] = useState<
    'online' | 'offline' | 'unknown' | null
  >(null)
  const [selectedBacklogIdx, setSelectedBacklogIdx] = useState<number>(10)
  const [selectedConnTrendIdx, setSelectedConnTrendIdx] = useState<number>(10)

  // Tab 02 — Ticket table filter states
  const [ticketIdSearch, setTicketIdSearch] = useState<string>('')
  const [ticketStoreSearch, setTicketStoreSearch] = useState<string>('')
  const [ticketDeviceSearch, setTicketDeviceSearch] = useState<string>('')
  const [ticketCategoryFilter, setTicketCategoryFilter] = useState<'all' | IssueCategoryKey>('all')
  const [ticketPriorityFilter, setTicketPriorityFilter] = useState<'all' | TicketPriority>('all')
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | TicketStatus>('all')
  const [ticketAssigneeFilter, setTicketAssigneeFilter] = useState<string>('all')
  const [ticketSortField, setTicketSortField] = useState<
    'createdAt' | 'priority' | 'responseMinutes' | 'resolutionMinutes'
  >('createdAt')
  const [ticketSortAsc, setTicketSortAsc] = useState<boolean>(false)

  // Tab 03 — Performance store table sort
  const [perfStoreSortField, setPerfStoreSortField] = useState<
    'ticketsCreatedInPeriod' | 'openTicketsNow' | 'avgResponseMinutes' | 'avgResolutionMinutes' | 'slaOnTimeRatePct'
  >('ticketsCreatedInPeriod')
  const [perfStoreSortAsc, setPerfStoreSortAsc] = useState<boolean>(false)

  // Tab 04 — Device table filter & sort states
  const [incidentStoreFilter, setIncidentStoreFilter] = useState<string>('all')
  const [incidentCategoryFilter, setIncidentCategoryFilter] = useState<'all' | IssueCategoryKey>('all')
  const [deviceSearchQuery, setDeviceSearchQuery] = useState<string>('')
  const [deviceConnectivityFilter, setDeviceConnectivityFilter] = useState<
    'all' | 'online' | 'offline'
  >('all')
  const [deviceUsageFilter, setDeviceUsageFilter] = useState<'all' | 'in_use' | 'idle' | 'offline'>(
    'all',
  )
  const [deviceSortField, setDeviceSortField] = useState<
    'deviceCode' | 'openTicketsCount' | 'ticketsInPeriodCount'
  >('openTicketsCount')
  const [deviceSortAsc, setDeviceSortAsc] = useState<boolean>(false)

  const handleTabSwitch = (nextTab: TechnicalAnalyticsTabKey) => {
    setActiveTab(nextTab)
    setSelectedTicketId(null)
    setSelectedDeviceId(null)
    if (typeof window !== 'undefined') {
      const targetPath = `/technical/${nextTab}`
      if (appPathname() !== targetPath) {
        pushAppRoute(targetPath)
      }
    }
  }

  const tfSummary = useMemo(() => getFilterTimeframeSummary(filter), [filter])

  // Authorized stores based on Role + Global Filter
  const authorizedStoreIds = useMemo(() => {
    if (activeRole.allowedStoreIds === 'all') {
      return STORE_RECORDS.map((s) => s.id)
    }
    return activeRole.allowedStoreIds
  }, [activeRole])

  const scopedStoreRecords = useMemo(() => {
    return STORE_TECHNICAL_RECORDS.filter((s) => {
      if (!authorizedStoreIds.includes(s.storeId)) return false
      if (filter.selectedRegion !== 'Tất cả khu vực' && s.region !== filter.selectedRegion) {
        return false
      }
      if (filter.selectedStoreId !== 'all' && s.storeId !== filter.selectedStoreId) {
        return false
      }
      return true
    })
  }, [authorizedStoreIds, filter.selectedRegion, filter.selectedStoreId])

  // Scale ratio for aggregate system metrics
  const scaleRatio = useMemo(() => {
    let roleRatio = 1
    if (activeRoleKey === 'single_store_owner') {
      roleRatio = 1 / 42
    } else if (activeRoleKey === 'multi_store_owner') {
      roleRatio = 12 / 286
    }

    if (filter.selectedStoreId !== 'all') {
      return 1 / 42
    }
    if (filter.selectedRegion !== 'Tất cả khu vực') {
      const regionShares: Record<string, number> = {
        'TP. Hồ Chí Minh': 0.34,
        'TP. Thủ Đức': 0.12,
        'Hà Nội': 0.26,
        'Đà Nẵng': 0.11,
        'Hải Phòng': 0.1,
        'Cần Thơ': 0.07,
      }
      return (regionShares[filter.selectedRegion] ?? 0.2) * roleRatio
    }
    return roleRatio
  }, [activeRoleKey, filter.selectedRegion, filter.selectedStoreId])

  // Computed KPI Metrics (strictly separating historical period counts vs current snapshot counts)
  const kpiMetrics = useMemo(() => {
    const periodFactor = tfSummary.daysFactor * scaleRatio
    const snapshotFactor = scaleRatio

    // Historical period counts (respect selected reporting period)
    const totalCreatedInPeriod = Math.max(
      2,
      Math.round(568 * periodFactor),
    )
    const closedFromCohort = Math.max(
      1,
      Math.min(totalCreatedInPeriod, Math.round(totalCreatedInPeriod * 0.884)),
    )
    const totalClosedInPeriod = Math.max(
      1,
      Math.round(514 * periodFactor),
    )
    const reopenedInPeriod = Math.max(
      0,
      Math.round(14 * periodFactor),
    )

    // Cohort closure rate: Tickets created in selected period and closed as of reporting time / Tickets created in selected period * 100
    const cohortClosureRatePct = Number(
      ((closedFromCohort / Math.max(1, totalCreatedInPeriod)) * 100).toFixed(1),
    )

    // Current operational snapshot counts (as of latest snapshot 31/10/2026 10:00)
    const waitingNow = Math.max(1, Math.round(11 * snapshotFactor))
    const acceptedNow = Math.max(1, Math.round(6 * snapshotFactor))
    const inProgressNow = Math.max(1, Math.round(16 * snapshotFactor))
    const resolvedPendingCloseNow = Math.max(1, Math.round(8 * snapshotFactor))
    const reopenedOpenNow = Math.max(0, Math.round(3 * snapshotFactor))
    const totalOpenSnapshotNow =
      waitingNow + acceptedNow + inProgressNow + resolvedPendingCloseNow + reopenedOpenNow
    const overdueNow = Math.max(0, Math.round(5 * snapshotFactor))

    // Processing time averages (calculated ONLY from tickets with valid completion timestamps)
    const avgResponseMinutes = filter.selectedStoreId !== 'all' ? 8 : 9
    const avgResolutionMinutes = filter.selectedStoreId !== 'all' ? 38 : 42
    const avgClosureMinutes = filter.selectedStoreId !== 'all' ? 51 : 56
    const avgOpenTicketAgeMinutes = 74

    // SLA on-time rate (only when SLA is configured)
    const slaOnTimePct = 94.6

    // Device inventory & connectivity snapshot (Bootroom)
    const totalDevices =
      activeRoleKey === 'single_store_owner' || filter.selectedStoreId !== 'all'
        ? 120
        : activeRoleKey === 'multi_store_owner'
          ? 1140
          : Math.max(60, Math.round(10125 * snapshotFactor))
    const onlineDevices = Math.round(totalDevices * 0.624)
    const offlineDevices = Math.max(0, totalDevices - onlineDevices)
    const inUseDevices = Math.round(totalDevices * 0.577)
    const onlineIdleDevices = Math.max(0, onlineDevices - inUseDevices)
    const devicesWithOpenTickets = Math.max(1, Math.round(24 * snapshotFactor))
    const confirmedFaultDevices = Math.max(1, Math.round(15 * snapshotFactor))

    return {
      totalCreatedInPeriod,
      closedFromCohort,
      totalClosedInPeriod,
      reopenedInPeriod,
      cohortClosureRatePct,
      waitingNow,
      acceptedNow,
      inProgressNow,
      resolvedPendingCloseNow,
      reopenedOpenNow,
      totalOpenSnapshotNow,
      overdueNow,
      avgResponseMinutes,
      avgResolutionMinutes,
      avgClosureMinutes,
      avgOpenTicketAgeMinutes,
      slaOnTimePct,
      totalDevices,
      onlineDevices,
      offlineDevices,
      inUseDevices,
      onlineIdleDevices,
      devicesWithOpenTickets,
      confirmedFaultDevices,
    }
  }, [activeRoleKey, filter.selectedStoreId, scaleRatio, tfSummary.daysFactor])

  // Scaled time series for Trend & Grouped Bar charts
  const buildScaledSeries = (granularity: GranularityMode) => {
    const r = Math.max(0.05, scaleRatio * (filter.timeframe === 'today' ? 0.35 : 1))
    const base = TECHNICAL_DAILY_SERIES.map((pt) => ({
      ...pt,
      ticketsCreated: Math.max(1, Math.round(pt.ticketsCreated * r)),
      ticketsClosed: Math.max(1, Math.round(pt.ticketsClosed * r)),
      openBacklogEnd: Math.max(1, Math.round(pt.openBacklogEnd * Math.max(0.08, scaleRatio))),
      onlineDevicesCount: Math.max(
        10,
        Math.round(pt.onlineDevicesCount * Math.max(0.012, scaleRatio)),
      ),
      offlineDevicesCount: Math.max(
        4,
        Math.round(pt.offlineDevicesCount * Math.max(0.012, scaleRatio)),
      ),
    }))

    if (granularity === 'week') {
      return [
        { ...base[1], label: 'Tuần 1', dateFull: 'Tuần 1 (01/10 - 07/10/2026)' },
        { ...base[4], label: 'Tuần 2', dateFull: 'Tuần 2 (08/10 - 14/10/2026)' },
        { ...base[7], label: 'Tuần 3', dateFull: 'Tuần 3 (15/10 - 21/10/2026)' },
        { ...base[10], label: 'Tuần 4', dateFull: 'Tuần 4 (22/10 - 31/10/2026)' },
      ]
    }
    if (granularity === 'month') {
      return [
        { ...base[0], label: 'Tháng 6', dateFull: 'Tháng 06/2026' },
        { ...base[2], label: 'Tháng 7', dateFull: 'Tháng 07/2026' },
        { ...base[5], label: 'Tháng 8', dateFull: 'Tháng 08/2026' },
        { ...base[8], label: 'Tháng 9', dateFull: 'Tháng 09/2026' },
        { ...base[10], label: 'Tháng 10', dateFull: 'Tháng 10/2026' },
      ]
    }
    return base
  }

  const overviewTrendSeries = useMemo(
    () => buildScaledSeries(trendGranularity),
    [trendGranularity, scaleRatio, filter.timeframe],
  )
  const perfTrendSeries = useMemo(
    () => buildScaledSeries(perfGranularity),
    [perfGranularity, scaleRatio, filter.timeframe],
  )

  // Issue categories scaled to scope & period
  const scaledCategories = useMemo(() => {
    const f = Math.max(0.06, tfSummary.daysFactor * scaleRatio)
    return ISSUE_CATEGORIES.map((cat) => {
      const count = Math.max(1, Math.round(cat.baseCount30d * f))
      const completed = Math.max(1, Math.round(cat.completedTicketsCount * f))
      return {
        ...cat,
        scaledCount: count,
        scaledCompleted: completed,
      }
    })
  }, [scaleRatio, tfSummary.daysFactor])

  // Tickets list with local status overrides + role & filter scoping
  const ticketsWithOverrides = useMemo(() => {
    return TECHNICAL_TICKETS.map((tk) => {
      const override = ticketLocalStatuses[tk.ticketId]
      if (!override) return tk
      return {
        ...tk,
        status: override,
      }
    })
  }, [ticketLocalStatuses])

  const filteredTickets = useMemo(() => {
    const qId = ticketIdSearch.trim().toLowerCase()
    const qStore = ticketStoreSearch.trim().toLowerCase()
    const qDev = ticketDeviceSearch.trim().toLowerCase()

    return ticketsWithOverrides
      .filter((tk) => {
        if (!authorizedStoreIds.includes(tk.storeId)) return false
        if (filter.selectedRegion !== 'Tất cả khu vực' && tk.region !== filter.selectedRegion) {
          return false
        }
        if (filter.selectedStoreId !== 'all' && tk.storeId !== filter.selectedStoreId) {
          return false
        }
        if (qId && !tk.ticketId.toLowerCase().includes(qId) && !tk.summary.toLowerCase().includes(qId)) {
          return false
        }
        if (
          qStore &&
          !tk.storeName.toLowerCase().includes(qStore) &&
          !tk.storeCode.toLowerCase().includes(qStore)
        ) {
          return false
        }
        if (
          qDev &&
          !tk.deviceCode.toLowerCase().includes(qDev) &&
          !tk.deviceName.toLowerCase().includes(qDev)
        ) {
          return false
        }
        if (ticketCategoryFilter !== 'all' && tk.categoryKey !== ticketCategoryFilter) {
          return false
        }
        if (ticketPriorityFilter !== 'all' && tk.priority !== ticketPriorityFilter) {
          return false
        }
        if (ticketStatusFilter !== 'all' && tk.status !== ticketStatusFilter) {
          return false
        }
        if (ticketAssigneeFilter !== 'all' && tk.assigneeId !== ticketAssigneeFilter) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        const dir = ticketSortAsc ? 1 : -1
        if (ticketSortField === 'priority') {
          const rank: Record<TicketPriority, number> = {
            urgent: 4,
            high: 3,
            medium: 2,
            low: 1,
          }
          return (rank[a.priority] - rank[b.priority]) * dir
        }
        if (ticketSortField === 'responseMinutes') {
          return ((a.responseMinutes ?? 999) - (b.responseMinutes ?? 999)) * dir
        }
        if (ticketSortField === 'resolutionMinutes') {
          return ((a.resolutionMinutes ?? 999) - (b.resolutionMinutes ?? 999)) * dir
        }
        return a.ticketId.localeCompare(b.ticketId) * dir
      })
  }, [
    authorizedStoreIds,
    filter.selectedRegion,
    filter.selectedStoreId,
    ticketAssigneeFilter,
    ticketCategoryFilter,
    ticketDeviceSearch,
    ticketIdSearch,
    ticketPriorityFilter,
    ticketSortAsc,
    ticketSortField,
    ticketStatusFilter,
    ticketStoreSearch,
    ticketsWithOverrides,
  ])

  const selectedTicket = useMemo<TechnicalTicketRecord | null>(() => {
    if (!selectedTicketId) return null
    return ticketsWithOverrides.find((t) => t.ticketId === selectedTicketId) ?? null
  }, [selectedTicketId, ticketsWithOverrides])

  // Devices list filtered by role, global filter, and Tab 04 filters
  const scopedDevices = useMemo(() => {
    return TECHNICAL_DEVICES.filter((d) => {
      if (!authorizedStoreIds.includes(d.storeId)) return false
      if (filter.selectedRegion !== 'Tất cả khu vực' && d.region !== filter.selectedRegion) {
        return false
      }
      if (filter.selectedStoreId !== 'all' && d.storeId !== filter.selectedStoreId) {
        return false
      }
      return true
    })
  }, [authorizedStoreIds, filter.selectedRegion, filter.selectedStoreId])

  const highIncidentDevices = useMemo(() => {
    return scopedDevices
      .filter((d) => {
        if (d.ticketsInPeriodCount === 0 && d.openTicketsCount === 0) return false
        if (incidentStoreFilter !== 'all' && d.storeId !== incidentStoreFilter) return false
        if (incidentCategoryFilter !== 'all') {
          const matchingTicket = ticketsWithOverrides.some(
            (tk) =>
              d.relatedTicketIds.includes(tk.ticketId) &&
              tk.categoryKey === incidentCategoryFilter,
          )
          if (!matchingTicket) return false
        }
        return true
      })
      .sort((a, b) => b.ticketsInPeriodCount - a.ticketsInPeriodCount)
  }, [incidentCategoryFilter, incidentStoreFilter, scopedDevices, ticketsWithOverrides])

  const filteredDevicesTable = useMemo(() => {
    const q = deviceSearchQuery.trim().toLowerCase()
    return scopedDevices
      .filter((d) => {
        if (deviceConnectivityFilter !== 'all' && d.connectivityStatus !== deviceConnectivityFilter) {
          return false
        }
        if (deviceUsageFilter !== 'all' && d.usageStatus !== deviceUsageFilter) {
          return false
        }
        if (
          q &&
          !d.deviceCode.toLowerCase().includes(q) &&
          !d.deviceName.toLowerCase().includes(q) &&
          !d.storeName.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        const dir = deviceSortAsc ? 1 : -1
        if (deviceSortField === 'openTicketsCount') {
          return (a.openTicketsCount - b.openTicketsCount) * dir
        }
        if (deviceSortField === 'ticketsInPeriodCount') {
          return (a.ticketsInPeriodCount - b.ticketsInPeriodCount) * dir
        }
        return a.deviceCode.localeCompare(b.deviceCode) * dir
      })
  }, [
    deviceConnectivityFilter,
    deviceSearchQuery,
    deviceSortAsc,
    deviceSortField,
    deviceUsageFilter,
    scopedDevices,
  ])

  const selectedDevice = useMemo<TechnicalDeviceRecord | null>(() => {
    if (!selectedDeviceId) return null
    return TECHNICAL_DEVICES.find((d) => d.deviceId === selectedDeviceId) ?? null
  }, [selectedDeviceId])

  const sortedPerformanceStores = useMemo(() => {
    return [...scopedStoreRecords].sort((a, b) => {
      const dir = perfStoreSortAsc ? 1 : -1
      return (a[perfStoreSortField] - b[perfStoreSortField]) * dir
    })
  }, [perfStoreSortAsc, perfStoreSortField, scopedStoreRecords])

  const renderStatusBadge = (status: TicketStatus) => {
    const meta = getTicketStatusMeta(status)
    if (meta.tone === 'orange') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] text-[11px] font-bold whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FFAA24]" />
          <span>{meta.label}</span>
        </span>
      )
    }
    if (meta.tone === 'cyan') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#0891B2] text-[11px] font-bold whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#06B6D4]" />
          <span>{meta.label}</span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[#64748B] text-[11px] font-bold whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-[#64748B]" />
        <span>{meta.label}</span>
      </span>
    )
  }

  const renderPriorityBadge = (priority: TicketPriority) => {
    const meta = getTicketPriorityMeta(priority)
    if (meta.tone === 'orange') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] text-[11px] font-bold whitespace-nowrap">
          <span>▲</span>
          <span>{meta.label}</span>
        </span>
      )
    }
    if (meta.tone === 'cyan') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#0891B2] text-[11px] font-bold whitespace-nowrap">
          <span>●</span>
          <span>{meta.label}</span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[#64748B] text-[11px] font-semibold whitespace-nowrap">
        <span>▽</span>
        <span>{meta.label}</span>
      </span>
    )
  }

  const tabHeaderMeta: Record<
    TechnicalAnalyticsTabKey,
    { title: string; subtitle: string; breadcrumb: string }
  > = {
    overview: {
      title: 'Tổng quan kỹ thuật',
      subtitle: 'Tình trạng hỗ trợ kỹ thuật và vận hành thiết bị trên toàn hệ thống',
      breadcrumb: 'Tổng quan',
    },
    tickets: {
      title: 'Yêu cầu hỗ trợ',
      subtitle: 'Theo dõi và tra cứu các yêu cầu kỹ thuật được gửi từ VVP Staff',
      breadcrumb: 'Yêu cầu hỗ trợ',
    },
    performance: {
      title: 'Hiệu suất xử lý',
      subtitle: 'Đánh giá tốc độ phản hồi, thời gian giải quyết và chất lượng hỗ trợ kỹ thuật',
      breadcrumb: 'Hiệu suất xử lý',
    },
    devices: {
      title: 'Thiết bị',
      subtitle: 'Giám sát tình trạng máy và lịch sử sự cố kỹ thuật trên toàn hệ thống',
      breadcrumb: 'Thiết bị',
    },
  }

  return (
    <main className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-4 pb-16 space-y-6 relative z-10">
      {/* =================================================================== */}
      {/* 1. PAGE HEADING & TOP DATE FILTER BAR                               */}
      {/* =================================================================== */}
      <section className="space-y-4 relative z-30">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <div className="flex items-center gap-1.5 font-semibold">
            <button
              type="button"
              onClick={() => onBackToOverview('sec-tongquan')}
              className="hover:text-[#06B6D4] transition cursor-pointer"
            >
              VVP
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => {
                setSelectedTicketId(null)
                setSelectedDeviceId(null)
              }}
              className="text-[#243746] font-bold hover:text-[#06B6D4] transition cursor-pointer"
            >
              Kỹ thuật
            </button>
            <span>/</span>
            <span className="text-[#06B6D4] font-bold">
              {tabHeaderMeta[activeTab].breadcrumb}
            </span>
            {selectedTicket && (
              <>
                <span>/</span>
                <span className="font-mono font-extrabold text-[#243746]">
                  {selectedTicket.ticketId}
                </span>
              </>
            )}
            {selectedDevice && (
              <>
                <span>/</span>
                <span className="font-mono font-extrabold text-[#243746]">
                  {selectedDevice.deviceCode}
                </span>
              </>
            )}
            {filter.selectedStoreId !== 'all' && (
              <>
                <span>/</span>
                <span className="text-[#FFAA24] font-extrabold">
                  {STORE_RECORDS.find((s) => s.id === filter.selectedStoreId)?.name ??
                    filter.selectedStoreId}
                </span>
              </>
            )}
          </div>

          {/* Data Source & Development Mock Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-semibold text-[#243746] inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
              <span>Nguồn: Bootroom • Hiển thị Desktop • VVP Staff</span>
            </span>
            <span className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#64748B]">
              Dữ liệu minh họa
            </span>
          </div>
        </div>

        {/* Main Page Title + Shared TopDateFilterBar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#243746] tracking-tight leading-tight">
              Kỹ thuật
            </h1>
            <p className="text-[13px] text-[#64748B] font-medium">
              {filter.selectedStoreId !== 'all'
                ? `Giám sát tình trạng thiết bị, yêu cầu hỗ trợ và hiệu quả xử lý sự cố — Đang lọc tiệm: ${
                    STORE_RECORDS.find((s) => s.id === filter.selectedStoreId)?.name ??
                    filter.selectedStoreId
                  }`
                : 'Giám sát tình trạng thiết bị, yêu cầu hỗ trợ và hiệu quả xử lý sự cố trên toàn hệ thống'}
            </p>
          </div>

          <TopDateFilterBar value={filter} onChange={handleRoleSafeFilterChange} />
        </div>

        {/* Shared Global Analytics Filter (Phạm vi | Khu vực | Chọn tiệm | So sánh với kỳ trước) */}
        <GlobalAnalyticsFilter value={filter} onChange={handleRoleSafeFilterChange} />
      </section>

      {/* =================================================================== */}
      {/* 2. FOUR-TAB MODULE NAVIGATION                                       */}
      {/* =================================================================== */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="ref-glass-pill p-1.5 rounded-full grid grid-cols-2 sm:inline-flex items-center gap-1 w-full sm:w-auto"
          role="tablist"
          aria-label="Phân hệ Kỹ thuật"
        >
          {(
            [
              { id: 'overview', label: 'Tổng quan' },
              { id: 'tickets', label: 'Yêu cầu hỗ trợ' },
              { id: 'performance', label: 'Hiệu suất xử lý' },
              { id: 'devices', label: 'Thiết bị' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabSwitch(tab.id)}
                className={
                  active
                    ? 'px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold text-xs shadow-[0_4px_12px_rgba(6,182,212,0.35)] transition cursor-pointer text-center whitespace-nowrap'
                    : 'px-4 py-2 rounded-full text-[#64748B] hover:text-[#243746] font-semibold text-xs transition cursor-pointer text-center whitespace-nowrap'
                }
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Active Tab Sub-heading & Period vs Snapshot Distinction Note */}
        <div className="text-xs text-[#64748B] flex items-center gap-2">
          <span className="font-bold text-[#243746]">{tabHeaderMeta[activeTab].title}:</span>
          <span>Kỳ báo cáo: {tfSummary.label}</span>
          <span>•</span>
          <span className="text-[#0891B2] font-semibold">Snapshot: 31/10/2026 10:00</span>
        </div>
      </section>

      {/* =================================================================== */}
      {/* DETAIL VIEW 1: TICKET DETAIL (Kỹ thuật / Yêu cầu hỗ trợ / Mã ticket) */}
      {/* =================================================================== */}
      {selectedTicket ? (
        <section className="space-y-5">
          <div className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#06B6D4]">
                    {selectedTicket.ticketId}
                  </span>
                  {renderStatusBadge(selectedTicket.status)}
                  {renderPriorityBadge(selectedTicket.priority)}
                  {selectedTicket.isReopened && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] text-[11px] font-bold">
                      Đã mở lại ({selectedTicket.reopenCount} lần)
                    </span>
                  )}
                  {slaConfigured ? (
                    selectedTicket.isOverdueSla ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706] text-[11px] font-bold">
                        ⚠ Quá hạn SLA ({selectedTicket.slaTargetMinutes} phút)
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#0891B2] text-[11px] font-bold">
                        ✓ Trong hạn SLA ({selectedTicket.slaTargetMinutes} phút)
                      </span>
                    )
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[#64748B] text-[11px] font-semibold">
                      Chưa thiết lập SLA
                    </span>
                  )}
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#243746]">
                  {selectedTicket.summary}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    navigateToGlobalHistory({
                      sourceModule: 'technical',
                      sourceLabel: `Kỹ thuật • Ticket ${selectedTicket.ticketId}`,
                      category: 'ticket',
                      recordId: selectedTicket.ticketId,
                    })
                  }
                  className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
                >
                  Xem bản ghi trong Lịch sử →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const matchedDev = TECHNICAL_DEVICES.find(
                      (d) => d.deviceId === selectedTicket.deviceId,
                    )
                    if (matchedDev) {
                      setSelectedTicketId(null)
                      setActiveTab('devices')
                      setSelectedDeviceId(matchedDev.deviceId)
                    }
                  }}
                  className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-[#0891B2] hover:text-[#06B6D4] cursor-pointer"
                >
                  Xem thiết bị {selectedTicket.deviceCode} →
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(null)}
                  className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] cursor-pointer"
                >
                  ← Quay lại danh sách
                </button>
              </div>
            </div>

            {/* Ticket Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Tiệm &amp; Khu vực</span>
                <div className="font-extrabold text-[#243746] text-[13px]">
                  {selectedTicket.storeName} ({selectedTicket.storeCode})
                </div>
                <div className="text-[#64748B]">{selectedTicket.region}</div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Thiết bị &amp; Loại lỗi</span>
                <div className="font-extrabold text-[#06B6D4] text-[13px]">
                  {selectedTicket.deviceCode} — {selectedTicket.deviceName}
                </div>
                <div className="text-[#243746] font-semibold">{selectedTicket.categoryLabel}</div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Người báo &amp; Người xử lý</span>
                <div className="font-bold text-[#243746]">
                  Báo lỗi: {selectedTicket.reporterName}
                </div>
                <div className="text-[#0891B2] font-bold">
                  Xử lý:{' '}
                  {activeRole.canViewStaffPerformanceDetail
                    ? selectedTicket.assigneeName
                    : `${selectedTicket.assigneeName} (Kỹ thuật VVP)`}
                </div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Thời gian ghi nhận</span>
                <div className="font-bold text-[#243746] tabular-nums">
                  Tạo: {selectedTicket.createdAt}
                </div>
                <div className="text-[#64748B] tabular-nums">
                  Cập nhật: {selectedTicket.updatedAt}
                </div>
              </div>
            </div>

            {/* Detailed Description & Duration Metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 glass-nested p-4 rounded-2xl space-y-2">
                <div className="text-xs font-extrabold text-[#243746]">
                  Mô tả chi tiết từ VVP Staff
                </div>
                <p className="text-xs text-[#243746] leading-relaxed">
                  {selectedTicket.description}
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                  <span>Hệ thống liên kết:</span>
                  {selectedTicket.sourceSystems.map((sys) => (
                    <span
                      key={sys}
                      className="px-2.5 py-0.5 rounded-full bg-white/80 border border-white text-[#243746] font-semibold"
                    >
                      {sys}
                    </span>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 glass-nested p-4 rounded-2xl grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-white/70 border border-white">
                  <span className="text-[10.5px] text-[#64748B] block">TG Phản hồi</span>
                  <span className="text-sm font-extrabold text-[#06B6D4] tabular-nums">
                    {formatMinutesToDurationVN(selectedTicket.responseMinutes)}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-white/70 border border-white">
                  <span className="text-[10.5px] text-[#64748B] block">TG Giải quyết</span>
                  <span className="text-sm font-extrabold text-[#243746] tabular-nums">
                    {formatMinutesToDurationVN(selectedTicket.resolutionMinutes)}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-white/70 border border-white">
                  <span className="text-[10.5px] text-[#64748B] block">
                    {selectedTicket.closedAt ? 'TG Đóng ticket' : 'Tuổi ticket mở'}
                  </span>
                  <span className="text-sm font-extrabold text-[#FFAA24] tabular-nums">
                    {selectedTicket.closedAt
                      ? formatMinutesToDurationVN(selectedTicket.closureMinutes)
                      : formatMinutesToDurationVN(selectedTicket.openAgeMinutes)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Timeline + History + Evidence + Role-Aware Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Vertical Lifecycle Timeline */}
            <div className="lg:col-span-6 ref-glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#243746]">
                    Tiến trình xử lý (Ticket Lifecycle Timeline)
                  </h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    Khách báo lỗi → Staff tạo yêu cầu → Tiếp nhận → Đang xử lý → Đã giải quyết → Đóng yêu cầu
                  </p>
                </div>
              </div>

              <div className="space-y-3 relative before:absolute before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                {selectedTicket.timeline.map((step, idx) => (
                  <div key={step.stageKey} className="relative pl-9">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold absolute left-0 top-0.5 border-2 border-white shadow-xs ${
                        step.recorded
                          ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white'
                          : 'bg-slate-200 text-[#64748B]'
                      }`}
                    >
                      {step.recorded ? '✓' : idx + 1}
                    </span>
                    <div
                      className={`p-3 rounded-2xl border text-xs ${
                        step.recorded
                          ? 'bg-white/80 border-white text-[#243746]'
                          : 'bg-slate-50/70 border-slate-200/70 text-[#64748B]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-extrabold text-[12.5px]">{step.stageLabel}</span>
                        <span className="font-mono text-[11px] font-semibold">
                          {step.timestamp ?? 'Chưa ghi nhận timestamp'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                        <span>
                          Thực hiện: <strong>{step.actor}</strong> ({step.actorRole})
                        </span>
                        <span className="font-semibold text-[#0891B2]">{step.statusText}</span>
                      </div>
                      {step.note && (
                        <div className="mt-1.5 text-[11px] text-[#64748B] bg-[#F5F9FD] px-2.5 py-1.5 rounded-xl">
                          {step.note}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Supporting Evidence, History & Authorized Actions */}
            <div className="lg:col-span-6 space-y-5">
              {/* Supporting Evidence */}
              <div className="ref-glass-card p-5 space-y-3">
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Dữ liệu đối chứng &amp; Nhật ký kỹ thuật
                </h3>
                {selectedTicket.evidence.length > 0 ? (
                  <div className="space-y-2.5">
                    {selectedTicket.evidence.map((ev) => (
                      <div
                        key={ev.id}
                        className="glass-nested p-3.5 rounded-2xl space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#243746]">{ev.title}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10.5px] font-bold">
                            {ev.source}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          Ghi nhận: {ev.timestamp}
                        </div>
                        <pre className="p-3 rounded-xl bg-white/85 border border-white text-[#0891B2] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap shadow-2xs">
                          {ev.content}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="glass-nested p-4 rounded-2xl text-xs text-[#64748B]">
                    Chưa có tệp đính kèm hoặc ảnh chụp màn hình được tải lên cho yêu cầu này (Không tự tạo dữ liệu đính kèm giả định).
                  </div>
                )}
              </div>

              {/* Ticket History Audit Log */}
              <div className="ref-glass-card p-5 space-y-3">
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Lịch sử thay đổi trạng thái (Audit History)
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {selectedTicket.history.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-2xl bg-white/75 border border-white text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#243746]">
                          {h.previousStatus ? `${h.previousStatus} → ${h.newStatus}` : h.newStatus}
                        </span>
                        <span className="font-mono text-[11px] text-[#64748B]">{h.timestamp}</span>
                      </div>
                      <div className="text-[11px] text-[#0891B2] font-semibold">
                        {h.actor} ({h.actorRole})
                      </div>
                      <p className="text-[11.5px] text-[#64748B]">{h.note}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Role-Aware Ticket Actions */}
              <div className="ref-glass-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-extrabold text-[#243746]">
                    Thao tác theo phân quyền ({activeRole.shortLabel})
                  </h3>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    Chế độ Analytics Read-Only
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Phân hệ Kỹ thuật trên VVP Dashboard phục vụ giám sát và phân tích vận hành. Việc chỉnh sửa trực tiếp trạng thái ticket được thực hiện trên hệ thống tác nghiệp VVP Staff được phân quyền.
                </p>
                {activeRole.canTriggerWorkflowLink ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setWorkflowToast(
                          `Đã đồng bộ liên kết tác nghiệp VVP Staff cho mã yêu cầu ${selectedTicket.ticketId}.`,
                        )
                      }
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Mở liên kết quy trình VVP Staff →
                    </button>
                    {selectedTicket.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setTicketLocalStatuses((prev) => ({
                            ...prev,
                            [selectedTicket.ticketId]:
                              selectedTicket.status === 'waiting'
                                ? 'in_progress'
                                : selectedTicket.status === 'in_progress'
                                  ? 'resolved'
                                  : 'closed',
                          }))
                          setWorkflowToast(
                            `Đã mô phỏng đồng bộ trạng thái mới từ VVP Staff cho ${selectedTicket.ticketId}.`,
                          )
                        }}
                        className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] cursor-pointer"
                      >
                        Đồng bộ trạng thái mới nhất từ VVP Staff
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-xs font-semibold text-[#D97706]">
                    Vai trò hiện tại ({activeRole.shortLabel}) chỉ có quyền xem báo cáo kỹ thuật của tiệm sở hữu, không có quyền chỉnh sửa ticket của kỹ thuật viên.
                  </div>
                )}
                {workflowToast && (
                  <div className="px-3.5 py-2 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-xs font-bold text-[#0891B2] flex items-center justify-between">
                    <span>{workflowToast}</span>
                    <button
                      type="button"
                      onClick={() => setWorkflowToast(null)}
                      className="text-[#0891B2] font-extrabold cursor-pointer ml-2"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : selectedDevice ? (
        /* =================================================================== */
        /* DETAIL VIEW 2: DEVICE DETAIL (Kỹ thuật / Thiết bị / Mã máy)         */
        /* =================================================================== */
        <section className="space-y-5">
          <div className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#06B6D4]">
                    {selectedDevice.deviceCode}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      selectedDevice.connectivityStatus === 'online'
                        ? 'bg-[#E0F7FA] border border-[#67E8F9] text-[#0891B2]'
                        : 'bg-slate-100 border border-slate-200 text-[#64748B]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        selectedDevice.connectivityStatus === 'online'
                          ? 'bg-[#06B6D4]'
                          : 'bg-[#64748B]'
                      }`}
                    />
                    <span>
                      {selectedDevice.connectivityStatus === 'online'
                        ? 'Đang Online'
                        : 'Đang Offline (Không đồng nghĩa máy lỗi)'}
                    </span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      selectedDevice.hasConfirmedFault
                        ? 'bg-[#FFF3DB] border border-[#FFD08A] text-[#D97706]'
                        : 'bg-[#E0F7FA] border border-[#67E8F9] text-[#0891B2]'
                    }`}
                  >
                    <span>
                      {selectedDevice.hasConfirmedFault
                        ? '⚠ Có sự cố kỹ thuật xác nhận'
                        : '✓ Không có sự cố xác nhận'}
                    </span>
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#243746]">
                  {selectedDevice.deviceName} — {selectedDevice.storeName} ({selectedDevice.storeCode})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    navigateToGlobalHistory({
                      sourceModule: 'technical',
                      sourceLabel: `Kỹ thuật • Máy ${selectedDevice.deviceCode}`,
                      category: 'ticket',
                      deviceId: selectedDevice.deviceCode,
                    })
                  }
                  className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
                >
                  Xem lịch sử ticket máy này →
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDeviceId(null)}
                  className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] cursor-pointer"
                >
                  ← Quay lại danh sách thiết bị
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Định danh thiết bị (Bootroom)</span>
                <div className="font-mono font-extrabold text-[#243746] text-[13px]">
                  ID: {selectedDevice.deviceId}
                </div>
                <div className="text-[#64748B]">Khu vực máy: {selectedDevice.zoneName}</div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Trạng thái phiên hiện tại</span>
                <div className="font-extrabold text-[#06B6D4] text-[13px]">
                  {selectedDevice.usageStatus === 'in_use'
                    ? `Đang sử dụng (${selectedDevice.activeGameTitle ?? 'Desktop'})`
                    : selectedDevice.usageStatus === 'idle'
                      ? 'Online — Đang chờ khách'
                      : 'Tắt máy / Offline'}
                </div>
                <div className="text-[#64748B]">
                  {selectedDevice.activeSessionUser
                    ? `${selectedDevice.activeSessionUser} • Bắt đầu ${selectedDevice.activeSessionStartedAt}`
                    : 'Không có phiên hoạt động'}
                </div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Phiên bản phần mềm</span>
                <div className="font-bold text-[#243746]">
                  Image: {selectedDevice.bootroomImageVersion}
                </div>
                <div className="text-[#0891B2] font-semibold">
                  Launcher: {selectedDevice.desktopLauncherVersion}
                </div>
              </div>

              <div className="glass-nested p-3.5 rounded-2xl space-y-1">
                <span className="text-[#64748B] font-medium">Thống kê sự cố</span>
                <div className="font-extrabold text-[#243746]">
                  Ticket đang mở: {selectedDevice.openTicketsCount}
                </div>
                <div className="text-[#64748B]">
                  Tổng ticket trong kỳ: {selectedDevice.ticketsInPeriodCount}
                </div>
              </div>
            </div>

            <div className="glass-nested p-3.5 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[#64748B] font-medium">Cấu hình phần cứng: </span>
                <span className="font-bold text-[#243746]">{selectedDevice.hardwareSpec}</span>
              </div>
              <div className="text-[#0891B2] font-semibold">
                Kết nối cuối: {selectedDevice.lastSeenAt}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Related Support Tickets */}
            <div className="lg:col-span-6 ref-glass-card p-5 space-y-3">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Yêu cầu hỗ trợ liên quan tới máy {selectedDevice.deviceCode}
              </h3>
              {selectedDevice.relatedTicketIds.length > 0 ? (
                <div className="space-y-2.5">
                  {ticketsWithOverrides
                    .filter((t) => selectedDevice.relatedTicketIds.includes(t.ticketId))
                    .map((tk) => (
                      <div
                        key={tk.ticketId}
                        className="p-3.5 rounded-2xl bg-white/80 border border-white text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-[#06B6D4]">
                            {tk.ticketId}
                          </span>
                          {renderStatusBadge(tk.status)}
                        </div>
                        <div className="font-bold text-[#243746]">{tk.summary}</div>
                        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>
                            {tk.categoryLabel} • Tạo lúc {tk.createdAt}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              navigateToGlobalHistory({
                                sourceModule: 'technical',
                                sourceSubTab: activeTab,
                                sourceLabel: `Kỹ thuật • Máy ${selectedDevice.deviceCode}`,
                                category: 'ticket',
                                recordId: tk.ticketId,
                                deviceId: selectedDevice.deviceCode,
                              })
                            }
                            className="text-[#0891B2] font-extrabold hover:underline cursor-pointer"
                          >
                            Mở chi tiết ticket →
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="glass-nested p-4 rounded-2xl text-xs text-[#64748B]">
                  Thiết bị này không có ticket hỗ trợ kỹ thuật nào trong kỳ báo cáo.
                </div>
              )}
            </div>

            {/* Authorized Device Telemetry Logs */}
            <div className="lg:col-span-6 ref-glass-card p-5 space-y-3">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Nhật ký Telemetry (Bootroom &amp; Hiển thị Desktop)
              </h3>
              <div className="space-y-2">
                {selectedDevice.telemetryLogs.map((log, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-2xl bg-white/85 border border-white text-xs font-mono space-y-1 shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span
                        className={
                          log.level === 'ERROR' || log.level === 'WARN'
                            ? 'text-[#D97706] font-extrabold'
                            : 'text-[#06B6D4] font-extrabold'
                        }
                      >
                        [{log.source} • {log.level}]
                      </span>
                      <span className="text-[#64748B]">{log.timestamp}</span>
                    </div>
                    <div className="text-[#243746] text-[11px] leading-relaxed font-medium">{log.message}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : activeTab === 'overview' ? (
        /* =================================================================== */
        /* TAB 01 — TỔNG QUAN (EXECUTIVE TECHNICAL SUMMARY)                    */
        /* =================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — TỔNG QUAN YÊU CẦU (6 KPI CARDS) */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[28px] font-extrabold text-[#64748B]/40 leading-none select-none">
                  01
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                <h2 className="text-[18px] sm:text-[20px] font-extrabold text-[#243746]">
                  Tổng quan yêu cầu hỗ trợ
                </h2>
              </div>
              <span className="text-xs text-[#64748B]">
                Phân tách rõ chỉ số lũy kế trong kỳ ({tfSummary.shortRangeLabel}) và trạng thái mở tại thời điểm hiện tại
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
              {/* KPI 1 — Tổng yêu cầu */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#0891B2] bg-[#E0F7FA] px-2 py-0.5 rounded-full">
                    Trong kỳ
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Tổng yêu cầu</div>
                  <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                    <AnimatedValue value={formatVNNumber(kpiMetrics.totalCreatedInPeriod)} />
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">ticket phát sinh</div>
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#06B6D4]">
                    {filter.comparePrev ? '↓ -4,2% so kỳ trước' : 'Ticket duy nhất'}
                  </span>
                  <MiniSparkline color="#06B6D4" gradientId="tech-kpi-1" />
                </div>
              </article>

              {/* KPI 2 — Đang chờ tiếp nhận */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" strokeWidth="2" />
                      <path d="M12 7v5l3 2" strokeLinecap="round" strokeWidth="2" />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#D97706] bg-[#FFF3DB] px-2 py-0.5 rounded-full">
                    Hiện tại
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Đang chờ tiếp nhận</div>
                  <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums leading-tight mt-0.5">
                    <AnimatedValue value={formatVNNumber(kpiMetrics.waitingNow)} />
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">ticket chờ phản hồi</div>
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[10.5px] font-semibold text-[#D97706]">
                    Snapshot tức thời
                  </span>
                  <MiniSparkline color="#FFAA24" gradientId="tech-kpi-2" />
                </div>
              </article>

              {/* KPI 3 — Đang xử lý */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#0891B2] bg-[#E0F7FA] px-2 py-0.5 rounded-full">
                    Hiện tại
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Đang xử lý</div>
                  <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums leading-tight mt-0.5">
                    <AnimatedValue value={formatVNNumber(kpiMetrics.inProgressNow)} />
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">ticket đang khắc phục</div>
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[10.5px] font-semibold text-[#0891B2]">
                    KTV đang tác nghiệp
                  </span>
                  <MiniSparkline color="#22D3EE" gradientId="tech-kpi-3" />
                </div>
              </article>

              {/* KPI 4 — Đã hoàn tất */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#0891B2] bg-[#E0F7FA] px-2 py-0.5 rounded-full">
                    Trong kỳ
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Đã hoàn tất</div>
                  <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight mt-0.5">
                    <AnimatedValue value={formatVNNumber(kpiMetrics.totalClosedInPeriod)} />
                  </div>
                  <div className="text-[10.5px] text-[#64748B]">ticket đóng trong kỳ</div>
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#06B6D4]">
                    {filter.comparePrev ? '↑ +6,8% so kỳ trước' : 'Đã nghiệm thu'}
                  </span>
                  <MiniSparkline color="#06B6D4" gradientId="tech-kpi-4" />
                </div>
              </article>

              {/* KPI 5 — Yêu cầu quá hạn */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#D97706] bg-[#FFF3DB] px-2 py-0.5 rounded-full">
                    SLA
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Yêu cầu quá hạn</div>
                  {slaConfigured ? (
                    <>
                      <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums leading-tight mt-0.5">
                        <AnimatedValue value={formatVNNumber(kpiMetrics.overdueNow)} />
                      </div>
                      <div className="text-[10.5px] text-[#64748B]">ticket mở vượt SLA</div>
                    </>
                  ) : (
                    <>
                      <div className="text-[14px] font-extrabold text-[#D97706] leading-snug mt-1">
                        Chưa thiết lập SLA
                      </div>
                      <div className="text-[10px] text-[#64748B]">Cần cấu hình ngưỡng SLA</div>
                    </>
                  )}
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[10.5px] font-semibold text-[#D97706]">
                    {slaConfigured ? 'Cần ưu tiên xử lý' : 'Chưa áp dụng SLA'}
                  </span>
                  <MiniSparkline color="#FFAA24" gradientId="tech-kpi-5" />
                </div>
              </article>

              {/* KPI 6 — Tỷ lệ hoàn tất (Cohort Closure Rate) */}
              <article className="ref-glass-card p-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[10px] font-bold text-[#0891B2] bg-[#E0F7FA] px-2 py-0.5 rounded-full">
                    Cohort kỳ
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-[11.5px] font-bold text-[#243746]">Tỷ lệ hoàn tất</div>
                  <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums leading-tight mt-0.5">
                    {formatVNDecimal(kpiMetrics.cohortClosureRatePct)}%
                  </div>
                  <div className="text-[10px] text-[#64748B] leading-snug">
                    {formatVNNumber(kpiMetrics.closedFromCohort)} /{' '}
                    {formatVNNumber(kpiMetrics.totalCreatedInPeriod)} ticket tạo trong kỳ đã đóng
                  </div>
                </div>
                <div className="mt-2.5 flex items-end justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-[#06B6D4]">Tỷ lệ đóng theo Cohort</span>
                  <MiniSparkline color="#06B6D4" gradientId="tech-kpi-6" />
                </div>
              </article>
            </div>
          </section>

          {/* SECTION 02 — THỜI GIAN XỬ LÝ (3 KPI CARDS) */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[28px] font-extrabold text-[#64748B]/40 leading-none select-none">
                  02
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                <h2 className="text-[18px] sm:text-[20px] font-extrabold text-[#243746]">
                  Thời gian xử lý trung bình
                </h2>
              </div>
              <span className="text-xs text-[#64748B]">
                Chỉ tính trên các ticket đã có mốc hoàn tất hợp lệ • Tuổi TB của {kpiMetrics.totalOpenSnapshotNow} ticket chưa đóng hiện tại:{' '}
                <strong className="text-[#D97706]">
                  {formatMinutesToDurationVN(kpiMetrics.avgOpenTicketAgeMinutes)}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Response Time */}
              <div className="ref-glass-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#243746]">
                    Thời gian phản hồi trung bình
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10.5px] font-bold">
                    Tiếp nhận đầu tiên − Lúc tạo
                  </span>
                </div>
                <div className="text-[28px] font-extrabold text-[#06B6D4] tabular-nums">
                  {formatMinutesToDurationVN(kpiMetrics.avgResponseMinutes)}
                </div>
                <p className="text-[11.5px] text-[#64748B]">
                  Tính trên các yêu cầu đã được kỹ thuật viên tiếp nhận hợp lệ lần đầu.
                </p>
              </div>

              {/* Resolution Time */}
              <div className="ref-glass-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#243746]">
                    Thời gian giải quyết trung bình
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10.5px] font-bold">
                    Giải quyết hợp lệ − Lúc tạo
                  </span>
                </div>
                <div className="text-[28px] font-extrabold text-[#243746] tabular-nums">
                  {formatMinutesToDurationVN(kpiMetrics.avgResolutionMinutes)}
                </div>
                <p className="text-[11.5px] text-[#64748B]">
                  Loại trừ các ticket đang mở chưa có timestamp giải quyết để không làm sai lệch trung bình.
                </p>
              </div>

              {/* Closure Time */}
              <div className="ref-glass-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#243746]">
                    Thời gian đóng yêu cầu trung bình
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] text-[10.5px] font-bold">
                    Đóng yêu cầu − Lúc tạo
                  </span>
                </div>
                <div className="text-[28px] font-extrabold text-[#FFAA24] tabular-nums">
                  {formatMinutesToDurationVN(kpiMetrics.avgClosureMinutes)}
                </div>
                <p className="text-[11.5px] text-[#64748B]">
                  Bao gồm bước VVP Staff nghiệm thu tại tiệm và xác nhận đóng ticket hoàn tất.
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 03 — XU HƯỚNG YÊU CẦU & SECTION 04 — PHÂN BỐ TRẠNG THÁI */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Section 03: Large Dual-Series Area/Line Chart */}
            <div className="lg:col-span-7 ref-glass-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    03. Xu hướng yêu cầu kỹ thuật
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    So sánh số lượng yêu cầu phát sinh và yêu cầu hoàn tất theo kỳ đã chọn
                  </p>
                </div>

                {/* Aggregation Control (Not a separate date filter) */}
                <div className="ref-glass-pill p-1 rounded-full inline-flex items-center gap-1 self-start">
                  {(
                    [
                      { id: 'day', label: 'Ngày' },
                      { id: 'week', label: 'Tuần' },
                      { id: 'month', label: 'Tháng' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setTrendGranularity(g.id)
                        setSelectedTrendIndex(0)
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        trendGranularity === g.id
                          ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white'
                          : 'text-[#64748B] hover:text-[#243746]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-[#0891B2]">
                  <span className="w-3 h-3 rounded-full bg-[#06B6D4]" />
                  <span>Yêu cầu phát sinh</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#D97706]">
                  <span className="w-3 h-3 rounded-full bg-[#FFAA24]" />
                  <span>Yêu cầu hoàn tất</span>
                </span>
              </div>

              {(() => {
                const maxVal = Math.max(
                  10,
                  ...overviewTrendSeries.map((d) => Math.max(d.ticketsCreated, d.ticketsClosed) * 1.2),
                )
                const stepX = 420 / Math.max(1, overviewTrendSeries.length - 1)
                const safeIdx = Math.min(selectedTrendIndex, overviewTrendSeries.length - 1)
                const createdPts = overviewTrendSeries.map((pt, idx) => ({
                  x: 42 + idx * stepX,
                  y: 165 - (pt.ticketsCreated / maxVal) * 130,
                  pt,
                  idx,
                }))
                const closedPts = overviewTrendSeries.map((pt, idx) => ({
                  x: 42 + idx * stepX,
                  y: 165 - (pt.ticketsClosed / maxVal) * 130,
                  pt,
                  idx,
                }))
                const createdLine = createdPts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`)
                  .join(' ')
                const createdArea = `${createdLine} L${createdPts[createdPts.length - 1].x},165 L${createdPts[0].x},165 Z`
                const closedLine = closedPts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`)
                  .join(' ')
                const activePt = overviewTrendSeries[safeIdx] ?? overviewTrendSeries[0]

                return (
                  <div className="space-y-2.5">
                    <svg viewBox="0 0 490 190" className="w-full h-[195px] overflow-visible select-none">
                      <defs>
                        <linearGradient id="techCreatedArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.35" />
                          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[0, 0.5, 1].map((ratio, i) => {
                        const y = 165 - ratio * 130
                        const val = Math.round(maxVal * ratio)
                        return (
                          <g key={i}>
                            <line
                              x1="36"
                              y1={y}
                              x2="468"
                              y2={y}
                              stroke="#cbd5e1"
                              strokeDasharray="3 3"
                              strokeOpacity="0.6"
                            />
                            <text
                              x="30"
                              y={y + 3}
                              textAnchor="end"
                              className="text-[9.5px] fill-[#64748B] font-medium"
                            >
                              {val}
                            </text>
                          </g>
                        )
                      })}

                      <path d={createdArea} fill="url(#techCreatedArea)" />
                      <path
                        d={createdLine}
                        fill="none"
                        stroke="#06B6D4"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                      <path
                        d={closedLine}
                        fill="none"
                        stroke="#FFAA24"
                        strokeWidth="2.4"
                        strokeDasharray="5 3"
                        strokeLinecap="round"
                      />

                      {createdPts.map((c, idx) => {
                        const isSel = idx === safeIdx
                        return (
                          <g
                            key={c.pt.label}
                            className="cursor-pointer"
                            onClick={() => setSelectedTrendIndex(idx)}
                          >
                            <rect
                              x={c.x - 16}
                              y="20"
                              width="32"
                              height="155"
                              fill="transparent"
                            />
                            {isSel && (
                              <line
                                x1={c.x}
                                y1="25"
                                x2={c.x}
                                y2="165"
                                stroke="#06B6D4"
                                strokeDasharray="3 3"
                              />
                            )}
                            <circle
                              cx={c.x}
                              cy={c.y}
                              r={isSel ? 5 : 3.5}
                              fill="#06B6D4"
                              stroke="#fff"
                              strokeWidth="1.8"
                            />
                            <circle
                              cx={closedPts[idx].x}
                              cy={closedPts[idx].y}
                              r={isSel ? 5 : 3.5}
                              fill="#FFAA24"
                              stroke="#fff"
                              strokeWidth="1.8"
                            />
                            <text
                              x={c.x}
                              y="182"
                              textAnchor="middle"
                              className={`text-[9.5px] ${
                                isSel ? 'fill-[#06B6D4] font-extrabold' : 'fill-[#64748B] font-medium'
                              }`}
                            >
                              {c.pt.label}
                            </text>
                          </g>
                        )
                      })}
                    </svg>

                    {activePt && (
                      <div className="glass-nested px-3.5 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-[#243746]">
                          Mốc chọn: {activePt.dateFull}
                        </span>
                        <div className="flex items-center gap-4 tabular-nums">
                          <span className="font-bold text-[#0891B2]">
                            Phát sinh: {formatVNNumber(activePt.ticketsCreated)} ticket
                          </span>
                          <span className="font-bold text-[#D97706]">
                            Hoàn tất: {formatVNNumber(activePt.ticketsClosed)} ticket
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            {/* Section 04: Ticket Status Distribution Donut Chart */}
            <div className="lg:col-span-5 ref-glass-card p-5 space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  04. Phân bố trạng thái yêu cầu
                </h3>
                <p className="text-xs text-[#64748B]">
                  Tổng hợp trên {formatVNNumber(kpiMetrics.totalCreatedInPeriod)} yêu cầu trong kỳ báo cáo (Chạm vào từng phần để xem chi tiết)
                </p>
              </div>

              {(() => {
                const slices = [
                  {
                    key: 'closed',
                    label: 'Đã đóng',
                    count: kpiMetrics.totalClosedInPeriod,
                    color: '#06B6D4',
                  },
                  {
                    key: 'in_progress',
                    label: 'Đang xử lý',
                    count: kpiMetrics.inProgressNow,
                    color: '#22D3EE',
                  },
                  {
                    key: 'waiting',
                    label: 'Chờ tiếp nhận',
                    count: kpiMetrics.waitingNow,
                    color: '#FFAA24',
                  },
                  {
                    key: 'resolved',
                    label: 'Đã giải quyết (chờ đóng)',
                    count: kpiMetrics.resolvedPendingCloseNow,
                    color: '#67E8F9',
                  },
                  {
                    key: 'reopened',
                    label: 'Đã tiếp nhận / Mở lại',
                    count: kpiMetrics.acceptedNow + kpiMetrics.reopenedOpenNow,
                    color: '#FFD08A',
                  },
                ]
                const total = Math.max(
                  1,
                  slices.reduce((acc, s) => acc + s.count, 0),
                )
                const circumference = 2 * Math.PI * 52
                let accumulated = 0
                const activeSlice =
                  slices.find((s) => s.key === selectedStatusSlice) ?? slices[0]

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex justify-center">
                      <svg viewBox="0 0 140 140" className="w-36 h-36">
                        <circle
                          cx="70"
                          cy="70"
                          r="52"
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="16"
                        />
                        {slices.map((s) => {
                          const pct = s.count / total
                          const dash = pct * circumference
                          const offset = -accumulated * circumference
                          accumulated += pct
                          const isSelected = activeSlice.key === s.key
                          return (
                            <circle
                              key={s.key}
                              cx="70"
                              cy="70"
                              r="52"
                              fill="none"
                              stroke={s.color}
                              strokeWidth={isSelected ? 19 : 15}
                              strokeDasharray={`${dash} ${circumference}`}
                              strokeDashoffset={offset}
                              transform="rotate(-90 70 70)"
                              className="cursor-pointer transition-all"
                              onClick={() => setSelectedStatusSlice(s.key)}
                            />
                          )
                        })}
                        <text
                          x="70"
                          y="66"
                          textAnchor="middle"
                          className="text-[16px] font-extrabold fill-[#243746]"
                        >
                          {formatVNNumber(total)}
                        </text>
                        <text
                          x="70"
                          y="82"
                          textAnchor="middle"
                          className="text-[9.5px] font-semibold fill-[#64748B]"
                        >
                          Tổng ticket
                        </text>
                      </svg>
                    </div>

                    <div className="sm:col-span-7 space-y-1.5 text-xs">
                      {slices.map((s) => {
                        const pct = ((s.count / total) * 100).toFixed(1).replace('.', ',')
                        const isSel = activeSlice.key === s.key
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setSelectedStatusSlice(s.key)}
                            className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between transition cursor-pointer ${
                              isSel ? 'bg-white/90 shadow-2xs font-bold' : 'hover:bg-white/50'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 text-[#243746] truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: s.color }}
                              />
                              <span className="truncate">{s.label}</span>
                            </span>
                            <span className="tabular-nums text-[#243746] shrink-0 ml-2">
                              {formatVNNumber(s.count)} ({pct}%)
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          </section>

          {/* SECTION 05 — LOẠI LỖI PHỔ BIẾN & SECTION 06 — TIỆM CẦN CHÚ Ý */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Section 05: Common Issue Categories Horizontal Bar Chart */}
            <div className="lg:col-span-5 ref-glass-card p-5 space-y-4">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  05. Loại lỗi kỹ thuật phổ biến
                </h3>
                <p className="text-xs text-[#64748B]">
                  Phân loại từ yêu cầu thực tế của VVP Staff (Không tự quy kết máy Offline là lỗi kỹ thuật)
                </p>
              </div>

              <div className="space-y-3">
                {(() => {
                  const maxCat = Math.max(1, ...scaledCategories.map((c) => c.scaledCount))
                  const totalCat = Math.max(
                    1,
                    scaledCategories.reduce((acc, c) => acc + c.scaledCount, 0),
                  )
                  return scaledCategories.map((cat, idx) => {
                    const widthPct = Math.max(6, Math.round((cat.scaledCount / maxCat) * 100))
                    const sharePct = ((cat.scaledCount / totalCat) * 100)
                      .toFixed(1)
                      .replace('.', ',')
                    const isOrange = idx === 2 || idx === 3
                    return (
                      <div key={cat.key} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#243746]">
                            {cat.label}{' '}
                            <span className="text-[10.5px] font-normal text-[#64748B]">
                              ({cat.sourceSystem})
                            </span>
                          </span>
                          <span className="font-extrabold text-[#243746] tabular-nums">
                            {formatVNNumber(cat.scaledCount)} ({sharePct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isOrange
                                ? 'bg-gradient-to-r from-[#FFAA24] to-[#FFD08A]'
                                : 'bg-gradient-to-r from-[#06B6D4] to-[#22D3EE]'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            </div>

            {/* Section 06: Stores Requiring Attention Table */}
            <div className="lg:col-span-7 ref-glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    06. Tiệm cần chú ý theo dõi kỹ thuật
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Xác định tiệm có ticket đang mở hoặc quá hạn để điều phối hỗ trợ (Số lượng ticket cao không đồng nghĩa tiệm kém hiệu quả)
                  </p>
                </div>
              </div>

              <ResponsiveTableContainer>
                <table className="w-full text-left border-collapse min-w-[600px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B]">
                      <th className="py-2.5 pr-3">Tên tiệm</th>
                      <th className="py-2.5 px-2 text-right">Ticket đang mở</th>
                      <th className="py-2.5 px-2 text-right">Ticket quá hạn</th>
                      <th className="py-2.5 px-2 text-right">TG xử lý TB</th>
                      <th className="py-2.5 px-2 text-right">Máy có ticket chưa đóng</th>
                      <th className="py-2.5 pl-2 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50">
                    {scopedStoreRecords.slice(0, 6).map((st) => (
                      <tr key={st.storeId} className="hover:bg-white/60 transition">
                        <td className="py-2.5 pr-3">
                          <div className="font-extrabold text-[#243746]">{st.storeName}</div>
                          <div className="text-[10.5px] text-[#64748B]">
                            {st.storeCode} • {st.region}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums">
                          {st.openTicketsNow}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {slaConfigured ? (
                            st.overdueTicketsNow > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] font-extrabold">
                                {st.overdueTicketsNow} quá hạn
                              </span>
                            ) : (
                              <span className="text-[#64748B] font-semibold">0</span>
                            )
                          ) : (
                            <span className="text-[10.5px] text-[#64748B]">Chưa thiết lập SLA</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-[#243746] tabular-nums">
                          {formatMinutesToDurationVN(st.avgResolutionMinutes)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-[#243746] tabular-nums">
                          {st.machinesWithOpenTickets} máy
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setTicketStoreSearch(st.storeName)
                              handleTabSwitch('tickets')
                            }}
                            className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-bold text-[#0891B2] hover:text-[#06B6D4] cursor-pointer whitespace-nowrap"
                          >
                            Xem chi tiết →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTableContainer>
            </div>
          </section>
        </div>
      ) : activeTab === 'tickets' ? (
        /* =================================================================== */
        /* TAB 02 — YÊU CẦU HỖ TRỢ (TICKETS LIST & SEARCH)                     */
        /* =================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — TICKET SUMMARY (4 KPI CARDS) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ref-glass-card p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#64748B]">Tổng yêu cầu trong kỳ</span>
                <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10px] font-bold">
                  Kỳ báo cáo
                </span>
              </div>
              <div className="text-[28px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(kpiMetrics.totalCreatedInPeriod)}
              </div>
              <div className="text-[11px] text-[#06B6D4] font-semibold">
                Ghi nhận từ VVP Staff ({tfSummary.shortRangeLabel})
              </div>
            </div>

            <div className="ref-glass-card p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#64748B]">Chờ tiếp nhận hiện tại</span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706] text-[10px] font-bold">
                  Snapshot
                </span>
              </div>
              <div className="text-[28px] font-extrabold text-[#FFAA24] tabular-nums">
                {formatVNNumber(kpiMetrics.waitingNow)}
              </div>
              <div className="text-[11px] text-[#D97706] font-semibold">
                Đang chờ kỹ thuật viên tiếp nhận
              </div>
            </div>

            <div className="ref-glass-card p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#64748B]">Đang xử lý hiện tại</span>
                <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10px] font-bold">
                  Snapshot
                </span>
              </div>
              <div className="text-[28px] font-extrabold text-[#06B6D4] tabular-nums">
                {formatVNNumber(kpiMetrics.inProgressNow)}
              </div>
              <div className="text-[11px] text-[#0891B2] font-semibold">
                Đang được xử lý kỹ thuật
              </div>
            </div>

            <div className="ref-glass-card p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#64748B]">Đã đóng trong kỳ</span>
                <span className="px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#0891B2] text-[10px] font-bold">
                  Kỳ báo cáo
                </span>
              </div>
              <div className="text-[28px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(kpiMetrics.totalClosedInPeriod)}
              </div>
              <div className="text-[11px] text-[#64748B] font-semibold">
                Đã nghiệm thu &amp; đóng hoàn tất
              </div>
            </div>
          </section>

          {/* SECTION 02 — DANH SÁCH TICKET */}
          <section className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-extrabold text-[#243746]">
                  Danh sách yêu cầu hỗ trợ kỹ thuật
                </h2>
                <p className="text-xs text-[#64748B]">
                  Nhấp vào bất kỳ dòng ticket nào hoặc nút Xem chi tiết để mở tiến trình xử lý 6 bước và nhật ký thiết bị
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTicketIdSearch('')
                  setTicketStoreSearch('')
                  setTicketDeviceSearch('')
                  setTicketCategoryFilter('all')
                  setTicketPriorityFilter('all')
                  setTicketStatusFilter('all')
                  setTicketAssigneeFilter('all')
                }}
                className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-bold text-[#64748B] hover:text-[#06B6D4] cursor-pointer self-start"
              >
                Đặt lại bộ lọc bảng
              </button>
            </div>

            {/* 7 Ticket Filter Controls (No duplicate date selector) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
              <input
                type="text"
                value={ticketIdSearch}
                onChange={(e) => setTicketIdSearch(e.target.value)}
                placeholder="Tìm mã ticket / nội dung..."
                className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-medium text-[#243746] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              />
              <input
                type="text"
                value={ticketStoreSearch}
                onChange={(e) => setTicketStoreSearch(e.target.value)}
                placeholder="Tìm tên tiệm / mã tiệm..."
                className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-medium text-[#243746] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              />
              <input
                type="text"
                value={ticketDeviceSearch}
                onChange={(e) => setTicketDeviceSearch(e.target.value)}
                placeholder="Tìm mã máy (VD: MAY-014)..."
                className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-medium text-[#243746] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              />
              <select
                value={ticketCategoryFilter}
                onChange={(e) => setTicketCategoryFilter(e.target.value as 'all' | IssueCategoryKey)}
                className="ref-glass-pill px-3 py-2 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
              >
                <option value="all">Tất cả loại lỗi</option>
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={ticketPriorityFilter}
                onChange={(e) => setTicketPriorityFilter(e.target.value as 'all' | TicketPriority)}
                className="ref-glass-pill px-3 py-2 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
              >
                <option value="all">Tất cả mức ưu tiên</option>
                <option value="urgent">Khẩn cấp</option>
                <option value="high">Cao</option>
                <option value="medium">Trung bình</option>
                <option value="low">Thấp</option>
              </select>
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value as 'all' | TicketStatus)}
                className="ref-glass-pill px-3 py-2 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="waiting">Chờ tiếp nhận</option>
                <option value="accepted">Đã tiếp nhận</option>
                <option value="in_progress">Đang xử lý</option>
                <option value="resolved">Đã giải quyết</option>
                <option value="closed">Đã đóng</option>
                <option value="reopened">Mở lại</option>
              </select>
              <select
                value={ticketAssigneeFilter}
                onChange={(e) => setTicketAssigneeFilter(e.target.value)}
                className="ref-glass-pill px-3 py-2 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
              >
                <option value="all">Tất cả người xử lý</option>
                {TECHNICIAN_RECORDS.map((tech) => (
                  <option key={tech.techId} value={tech.techId}>
                    {tech.techName}
                  </option>
                ))}
              </select>
            </div>

            <ResponsiveTableContainer>
              <table className="w-full text-left border-collapse min-w-[1060px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                    <th className="py-2.5 pr-3">Mã yêu cầu</th>
                    <th className="py-2.5 px-2">Tiệm</th>
                    <th className="py-2.5 px-2">Mã máy</th>
                    <th className="py-2.5 px-2">Loại lỗi</th>
                    <th className="py-2.5 px-2">Nội dung báo lỗi</th>
                    <th className="py-2.5 px-2">Người báo</th>
                    <th className="py-2.5 px-2">Người xử lý</th>
                    <th
                      className="py-2.5 px-2 cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (ticketSortField === 'priority') setTicketSortAsc((p) => !p)
                        else {
                          setTicketSortField('priority')
                          setTicketSortAsc(false)
                        }
                      }}
                    >
                      Mức ưu tiên ↕
                    </th>
                    <th className="py-2.5 px-2">Trạng thái</th>
                    <th className="py-2.5 px-2">Thời gian tạo</th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (ticketSortField === 'responseMinutes') setTicketSortAsc((p) => !p)
                        else {
                          setTicketSortField('responseMinutes')
                          setTicketSortAsc(true)
                        }
                      }}
                    >
                      TG phản hồi ↕
                    </th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (ticketSortField === 'resolutionMinutes') setTicketSortAsc((p) => !p)
                        else {
                          setTicketSortField('resolutionMinutes')
                          setTicketSortAsc(true)
                        }
                      }}
                    >
                      TG giải quyết ↕
                    </th>
                    <th className="py-2.5 pl-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {filteredTickets.map((tk) => (
                    <tr
                      key={tk.ticketId}
                      onClick={() =>
                        navigateToGlobalHistory({
                          sourceModule: 'technical',
                          sourceSubTab: 'tickets',
                          sourceLabel: 'Kỹ thuật • Yêu cầu hỗ trợ',
                          category: 'ticket',
                          recordId: tk.ticketId,
                          deviceId: tk.deviceCode,
                        })
                      }
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-3 pr-3 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                        {tk.ticketId}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="font-bold text-[#243746]">{tk.storeName}</div>
                        <div className="text-[10.5px] text-[#64748B]">{tk.storeCode}</div>
                      </td>
                      <td className="py-3 px-2 font-mono font-bold text-[#243746] whitespace-nowrap">
                        {tk.deviceCode}
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#243746] whitespace-nowrap">
                        {tk.categoryLabel}
                      </td>
                      <td className="py-3 px-2 max-w-[240px]">
                        <div className="font-bold text-[#243746] truncate">{tk.summary}</div>
                        <div className="text-[10.5px] text-[#64748B] truncate">{tk.description}</div>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="font-semibold text-[#243746]">{tk.reporterName}</div>
                        <div className="text-[10px] text-[#64748B]">VVP Staff</div>
                      </td>
                      <td className="py-3 px-2 font-semibold text-[#0891B2] whitespace-nowrap">
                        {tk.assigneeName}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        {renderPriorityBadge(tk.priority)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">{renderStatusBadge(tk.status)}</td>
                      <td className="py-3 px-2 font-mono text-[11px] text-[#243746] whitespace-nowrap">
                        {tk.createdAt}
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatMinutesToDurationVN(tk.responseMinutes)}
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                        {formatMinutesToDurationVN(tk.resolutionMinutes)}
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigateToGlobalHistory({
                                sourceModule: 'technical',
                                sourceSubTab: 'tickets',
                                sourceLabel: 'Kỹ thuật • Yêu cầu hỗ trợ',
                                category: 'ticket',
                                recordId: tk.ticketId,
                                deviceId: tk.deviceCode,
                              })
                            }}
                            className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] hover:bg-[#06B6D4] hover:text-white text-[11px] font-bold transition cursor-pointer"
                          >
                            Xem chi tiết →
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedTicketId(tk.ticketId)
                            }}
                            className="ref-glass-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-[#64748B] hover:text-[#243746] cursor-pointer"
                          >
                            SLA
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTickets.length === 0 && (
                    <tr>
                      <td colSpan={13} className="py-8 text-center text-[#64748B]">
                        Không tìm thấy yêu cầu hỗ trợ nào khớp với điều kiện lọc hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </section>
        </div>
      ) : activeTab === 'performance' ? (
        /* =================================================================== */
        /* TAB 03 — HIỆU SUẤT XỬ LÝ (RESOLUTION & SLA PERFORMANCE)             */
        /* =================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — PERFORMANCE KPIs (6 KPI CARDS) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Yêu cầu phát sinh</span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(kpiMetrics.totalCreatedInPeriod)}
              </div>
              <span className="text-[10.5px] text-[#0891B2] font-semibold block">
                Trong kỳ báo cáo
              </span>
            </div>

            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Yêu cầu hoàn tất</span>
              <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums">
                {formatVNNumber(kpiMetrics.totalClosedInPeriod)}
              </div>
              <span className="text-[10.5px] text-[#0891B2] font-semibold block">
                Đã đóng hoàn tất
              </span>
            </div>

            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Thời gian phản hồi TB</span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums">
                {formatMinutesToDurationVN(kpiMetrics.avgResponseMinutes)}
              </div>
              <span className="text-[10.5px] text-[#64748B] block">Mốc tiếp nhận đầu tiên</span>
            </div>

            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Thời gian giải quyết TB</span>
              <div className="text-[24px] font-extrabold text-[#243746] tabular-nums">
                {formatMinutesToDurationVN(kpiMetrics.avgResolutionMinutes)}
              </div>
              <span className="text-[10.5px] text-[#64748B] block">Trên các ticket đã hoàn tất</span>
            </div>

            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Tỷ lệ xử lý đúng hạn</span>
              {slaConfigured ? (
                <>
                  <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums">
                    {formatVNDecimal(kpiMetrics.slaOnTimePct)}%
                  </div>
                  <span className="text-[10.5px] text-[#0891B2] font-semibold block">
                    Theo chuẩn SLA hiện hành
                  </span>
                </>
              ) : (
                <>
                  <div className="text-[14px] font-extrabold text-[#D97706] pt-1">
                    Chưa thiết lập SLA
                  </div>
                  <span className="text-[10px] text-[#64748B] block">
                    Không tự suy diễn ngưỡng SLA
                  </span>
                </>
              )}
            </div>

            <div className="ref-glass-card p-4 space-y-1">
              <span className="text-[11.5px] font-bold text-[#64748B]">Ticket mở lại</span>
              <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums">
                {formatVNNumber(kpiMetrics.reopenedInPeriod)}
              </div>
              <span className="text-[10.5px] text-[#D97706] font-semibold block">
                Bảo toàn lịch sử lần giải quyết đầu
              </span>
            </div>
          </section>

          {/* SECTION 02 — YÊU CẦU PHÁT SINH VS HOÀN TẤT & SECTION 03 — THỜI GIAN XỬ LÝ THEO LOẠI LỖI */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Section 02: Grouped Bar Chart */}
            <div className="lg:col-span-6 ref-glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    02. Yêu cầu phát sinh vs Hoàn tất
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Biểu đồ cột ghép theo ngày, tuần hoặc tháng trong kỳ báo cáo
                  </p>
                </div>
                <div className="ref-glass-pill p-1 rounded-full inline-flex items-center gap-1">
                  {(
                    [
                      { id: 'day', label: 'Ngày' },
                      { id: 'week', label: 'Tuần' },
                      { id: 'month', label: 'Tháng' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setPerfGranularity(g.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                        perfGranularity === g.id
                          ? 'bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white'
                          : 'text-[#64748B] hover:text-[#243746]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const series = perfTrendSeries.slice(-7)
                const maxBar = Math.max(
                  10,
                  ...series.map((s) => Math.max(s.ticketsCreated, s.ticketsClosed) * 1.15),
                )
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4 px-2 border-b border-slate-200/70">
                      {series.map((item) => {
                        const hCreated = Math.max(8, Math.round((item.ticketsCreated / maxBar) * 130))
                        const hClosed = Math.max(8, Math.round((item.ticketsClosed / maxBar) * 130))
                        return (
                          <div key={item.label} className="flex flex-col items-center gap-1.5">
                            <div className="flex items-end gap-1 h-[135px]">
                              <div
                                className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-[#06B6D4] to-[#22D3EE]"
                                style={{ height: `${hCreated}px` }}
                                title={`Phát sinh: ${item.ticketsCreated}`}
                              />
                              <div
                                className="w-3 sm:w-4 rounded-t-md bg-gradient-to-t from-[#FFAA24] to-[#FFD08A]"
                                style={{ height: `${hClosed}px` }}
                                title={`Hoàn tất: ${item.ticketsClosed}`}
                              />
                            </div>
                            <span className="text-[10px] font-bold text-[#64748B]">{item.label}</span>
                          </div>
                        )
                      })}
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#64748B]">
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#0891B2]">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#06B6D4]" />
                          <span>Ticket phát sinh</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#D97706]">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#FFAA24]" />
                          <span>Ticket đã đóng</span>
                        </span>
                      </div>
                      <span>Đơn vị: Số lượng ticket</span>
                    </div>
                  </div>
                )
              })()}
            </div>

            {/* Section 03: Resolution Duration by Issue Category */}
            <div className="lg:col-span-6 ref-glass-card p-5 space-y-4">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  03. Thời gian xử lý theo loại lỗi
                </h3>
                <p className="text-xs text-[#64748B]">
                  Hiển thị số lượng ticket hoàn tất, thời gian giải quyết trung bình (TB) và trung vị (Median)
                </p>
              </div>

              <div className="space-y-2.5">
                {scaledCategories.map((cat) => {
                  const widthPct = Math.min(100, Math.round((cat.avgResolutionMinutes / 120) * 100))
                  const isLowSample = cat.scaledCompleted < 5
                  return (
                    <div key={cat.key} className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-[#243746]">
                          {cat.label}{' '}
                          <span className="text-[10.5px] font-normal text-[#64748B]">
                            ({cat.scaledCompleted} ticket hoàn tất)
                          </span>
                          {isLowSample && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-[#FFF3DB] text-[#D97706] text-[9.5px] font-bold">
                              Mẫu nhỏ (&lt;5 ticket)
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums font-bold text-[#243746]">
                          TB: <strong className="text-[#0891B2]">{cat.avgResolutionMinutes}p</strong> •
                          Trung vị: <strong>{cat.medianResolutionMinutes}p</strong>
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            cat.avgResolutionMinutes > 80
                              ? 'bg-gradient-to-r from-[#FFAA24] to-[#FFD08A]'
                              : 'bg-gradient-to-r from-[#06B6D4] to-[#22D3EE]'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          {/* SECTION 04 — HIỆU SUẤT THEO TIỆM */}
          <section className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  04. Hiệu suất xử lý theo tiệm
                </h3>
                <p className="text-xs text-[#64748B]">
                  Đánh giá toàn diện theo quy mô ticket, độ phức tạp sự cố và SLA (Không xếp hạng tốt/xấu chỉ dựa trên thời gian trung bình)
                </p>
              </div>
            </div>

            <ResponsiveTableContainer>
              <table className="w-full text-left border-collapse min-w-[780px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                    <th className="py-2.5 pr-3">Tên tiệm</th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (perfStoreSortField === 'ticketsCreatedInPeriod')
                          setPerfStoreSortAsc((p) => !p)
                        else {
                          setPerfStoreSortField('ticketsCreatedInPeriod')
                          setPerfStoreSortAsc(false)
                        }
                      }}
                    >
                      Ticket phát sinh ↕
                    </th>
                    <th className="py-2.5 px-2 text-right">Ticket hoàn tất</th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (perfStoreSortField === 'openTicketsNow') setPerfStoreSortAsc((p) => !p)
                        else {
                          setPerfStoreSortField('openTicketsNow')
                          setPerfStoreSortAsc(false)
                        }
                      }}
                    >
                      Ticket đang mở ↕
                    </th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (perfStoreSortField === 'avgResponseMinutes')
                          setPerfStoreSortAsc((p) => !p)
                        else {
                          setPerfStoreSortField('avgResponseMinutes')
                          setPerfStoreSortAsc(true)
                        }
                      }}
                    >
                      TG phản hồi TB ↕
                    </th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (perfStoreSortField === 'avgResolutionMinutes')
                          setPerfStoreSortAsc((p) => !p)
                        else {
                          setPerfStoreSortField('avgResolutionMinutes')
                          setPerfStoreSortAsc(true)
                        }
                      }}
                    >
                      TG xử lý TB ↕
                    </th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (perfStoreSortField === 'slaOnTimeRatePct') setPerfStoreSortAsc((p) => !p)
                        else {
                          setPerfStoreSortField('slaOnTimeRatePct')
                          setPerfStoreSortAsc(false)
                        }
                      }}
                    >
                      Tỷ lệ đúng hạn ↕
                    </th>
                    <th className="py-2.5 pl-2 text-right">Xem chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {sortedPerformanceStores.map((st) => (
                    <tr key={st.storeId} className="hover:bg-white/60 transition">
                      <td className="py-2.5 pr-3">
                        <div className="font-extrabold text-[#243746]">{st.storeName}</div>
                        <div className="text-[10.5px] text-[#64748B]">
                          {st.storeCode} • {st.region}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#243746] tabular-nums">
                        {st.ticketsCreatedInPeriod}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#06B6D4] tabular-nums">
                        {st.ticketsClosedInPeriod}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#FFAA24] tabular-nums">
                        {st.openTicketsNow}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums">
                        {formatMinutesToDurationVN(st.avgResponseMinutes)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums">
                        {formatMinutesToDurationVN(st.avgResolutionMinutes)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#0891B2] tabular-nums">
                        {slaConfigured ? `${formatVNDecimal(st.slaOnTimeRatePct)}%` : 'Chưa thiết lập SLA'}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setTicketStoreSearch(st.storeName)
                            handleTabSwitch('tickets')
                          }}
                          className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-bold text-[#0891B2] hover:text-[#06B6D4] cursor-pointer"
                        >
                          Xem chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </section>

          {/* SECTION 05 — HIỆU SUẤT THEO NGƯỜI XỬ LÝ & SECTION 06 — XU HƯỚNG TỒN ĐỌNG */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Section 05: Technician Performance Table */}
            <div className="lg:col-span-7 ref-glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    05. Hiệu suất theo người xử lý
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Tuân thủ phân quyền dữ liệu nhân sự VVP Staff ({activeRole.shortLabel})
                  </p>
                </div>
              </div>

              {activeRole.canViewStaffPerformanceDetail ? (
                <ResponsiveTableContainer>
                  <table className="w-full text-left border-collapse min-w-[600px] text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                        <th className="py-2.5 pr-3">Người xử lý</th>
                        <th className="py-2.5 px-2 text-right">Được giao</th>
                        <th className="py-2.5 px-2 text-right">Đã giải quyết</th>
                        <th className="py-2.5 px-2 text-right">Đang xử lý</th>
                        <th className="py-2.5 px-2 text-right">TG phản hồi TB</th>
                        <th className="py-2.5 px-2 text-right">TG giải quyết TB</th>
                        <th className="py-2.5 pl-2 text-right">Đúng hạn SLA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50">
                      {TECHNICIAN_RECORDS.map((tech) => (
                        <tr key={tech.techId} className="hover:bg-white/60 transition">
                          <td className="py-2.5 pr-3">
                            <div className="font-extrabold text-[#243746]">{tech.techName}</div>
                            <div className="text-[10.5px] text-[#64748B]">{tech.teamZone}</div>
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#243746] tabular-nums">
                            {tech.assignedTickets}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#06B6D4] tabular-nums">
                            {tech.resolvedTickets}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-[#FFAA24] tabular-nums">
                            {tech.inProgressTickets}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums">
                            {tech.avgResponseMinutes} phút
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums">
                            {tech.avgResolutionMinutes} phút
                          </td>
                          <td className="py-2.5 pl-2 text-right font-extrabold text-[#0891B2] tabular-nums">
                            {slaConfigured
                              ? `${formatVNDecimal(tech.slaOnTimeRatePct)}%`
                              : 'Chưa thiết lập SLA'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ResponsiveTableContainer>
              ) : (
                <div className="glass-nested p-4 rounded-2xl space-y-2 text-xs">
                  <div className="font-extrabold text-[#243746]">
                    Bảo mật dữ liệu nhân sự nội bộ VVP Staff
                  </div>
                  <p className="text-[#64748B] leading-relaxed">
                    Theo quy định phân quyền ({activeRole.label}), thông tin đánh giá hiệu suất cá nhân của từng kỹ thuật viên nội bộ VVP chỉ hiển thị cho cấp quản trị hệ thống (VVP Owner). Chủ phòng máy vẫn xem được đầy đủ tiến độ xử lý của từng ticket thuộc tiệm mình.
                  </p>
                </div>
              )}
            </div>

            {/* Section 06: Backlog Snapshot Trend Chart */}
            <div className="lg:col-span-5 ref-glass-card p-5 space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  06. Xu hướng ticket chưa hoàn tất
                </h3>
                <p className="text-xs text-[#64748B]">
                  Số lượng ticket còn mở (Backlog Snapshot) tại thời điểm cuối mỗi kỳ, không phải số ticket phát sinh mới
                </p>
              </div>

              {(() => {
                const maxBacklog = Math.max(
                  10,
                  ...overviewTrendSeries.map((pt) => pt.openBacklogEnd * 1.25),
                )
                const stepX = 360 / Math.max(1, overviewTrendSeries.length - 1)
                const safeIdx = Math.min(selectedBacklogIdx, overviewTrendSeries.length - 1)
                const pts = overviewTrendSeries.map((pt, idx) => ({
                  x: 34 + idx * stepX,
                  y: 140 - (pt.openBacklogEnd / maxBacklog) * 105,
                  pt,
                  idx,
                }))
                const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
                const area = `${line} L${pts[pts.length - 1].x},140 L${pts[0].x},140 Z`
                const activePt = overviewTrendSeries[safeIdx] ?? overviewTrendSeries[0]

                return (
                  <div className="space-y-2">
                    <svg viewBox="0 0 420 165" className="w-full h-40 overflow-visible select-none">
                      <defs>
                        <linearGradient id="techBacklogArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FFAA24" stopOpacity="0.35" />
                          <stop offset="100%" stopColor="#FFAA24" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <path d={area} fill="url(#techBacklogArea)" />
                      <path
                        d={line}
                        fill="none"
                        stroke="#FFAA24"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      {pts.map((p, idx) => {
                        const isSel = idx === safeIdx
                        return (
                          <g
                            key={p.pt.label}
                            className="cursor-pointer"
                            onClick={() => setSelectedBacklogIdx(idx)}
                          >
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isSel ? 5 : 3.2}
                              fill="#FFAA24"
                              stroke="#fff"
                              strokeWidth="1.6"
                            />
                            {idx % 2 === 0 && (
                              <text
                                x={p.x}
                                y="156"
                                textAnchor="middle"
                                className="text-[9px] fill-[#64748B] font-medium"
                              >
                                {p.pt.label}
                              </text>
                            )}
                          </g>
                        )
                      })}
                    </svg>

                    {activePt && (
                      <div className="glass-nested px-3 py-2 rounded-xl flex items-center justify-between text-xs">
                        <span className="font-bold text-[#243746]">Cuối kỳ {activePt.dateFull}</span>
                        <span className="font-extrabold text-[#D97706] tabular-nums">
                          Tồn đọng: {formatVNNumber(activePt.openBacklogEnd)} ticket đang mở
                        </span>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          </section>
        </div>
      ) : (
        /* =================================================================== */
        /* TAB 04 — THIẾT BỊ (DEVICE HEALTH & INCIDENT HISTORY)                */
        /* =================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — DEVICE KPIs (6 KPI CARDS) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-[#243746]">
                  Nguyên tắc toàn vẹn dữ liệu thiết bị:
                </span>
                <span className="text-xs text-[#64748B]">
                  Máy <strong>Offline</strong> (tắt máy ngoài giờ/chờ khách) <strong>không tự động bị tính là máy lỗi</strong>. Chỉ các máy có bản ghi sự cố xác thực mới tính vào <em>Máy có sự cố được xác nhận</em>.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">Tổng máy</span>
                <div className="text-[24px] font-extrabold text-[#243746] tabular-nums">
                  {formatVNNumber(kpiMetrics.totalDevices)}
                </div>
                <span className="text-[10.5px] text-[#64748B] block">Đăng ký trên Bootroom</span>
              </div>

              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">Máy online</span>
                <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums">
                  {formatVNNumber(kpiMetrics.onlineDevices)}
                </div>
                <span className="text-[10.5px] text-[#0891B2] font-semibold block">
                  Có tín hiệu Heartbeat (62,4%)
                </span>
              </div>

              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">Máy offline</span>
                <div className="text-[24px] font-extrabold text-[#64748B] tabular-nums">
                  {formatVNNumber(kpiMetrics.offlineDevices)}
                </div>
                <span className="text-[10.5px] text-[#64748B] block">
                  Đang tắt máy (Offline ≠ Lỗi)
                </span>
              </div>

              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">Máy đang sử dụng</span>
                <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums">
                  {formatVNNumber(kpiMetrics.inUseDevices)}
                </div>
                <span className="text-[10.5px] text-[#0891B2] font-semibold block">
                  Có phiên chơi xác thực
                </span>
              </div>

              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">Máy có ticket đang mở</span>
                <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums">
                  {formatVNNumber(kpiMetrics.devicesWithOpenTickets)}
                </div>
                <span className="text-[10.5px] text-[#D97706] font-semibold block">
                  Liên kết ≥ 1 ticket chưa đóng
                </span>
              </div>

              <div className="ref-glass-card p-4 space-y-1">
                <span className="text-[11.5px] font-bold text-[#64748B]">
                  Máy có sự cố xác nhận
                </span>
                <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums">
                  {formatVNNumber(kpiMetrics.confirmedFaultDevices)}
                </div>
                <span className="text-[10.5px] text-[#D97706] font-semibold block">
                  Đã xác nhận lỗi kỹ thuật
                </span>
              </div>
            </div>
          </section>

          {/* SECTION 02 — TÌNH TRẠNG THIẾT BỊ & SECTION 03 — XU HƯỚNG ONLINE/OFFLINE */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Section 02: Mutually Exclusive Connectivity Donut + Separate Dimensions */}
            <div className="lg:col-span-5 ref-glass-card p-5 space-y-4 flex flex-col justify-between">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  02. Tình trạng kết nối thiết bị
                </h3>
                <p className="text-xs text-[#64748B]">
                  Biểu đồ Donut chỉ biểu diễn trạng thái kết nối loại trừ lẫn nhau (Online vs Offline); tách riêng trạng thái phiên và ticket
                </p>
              </div>

              {(() => {
                const total = Math.max(1, kpiMetrics.totalDevices)
                const onlinePct = kpiMetrics.onlineDevices / total
                const offlinePct = kpiMetrics.offlineDevices / total
                const circumference = 2 * Math.PI * 50

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-5 flex justify-center">
                        <svg viewBox="0 0 130 130" className="w-32 h-32">
                          <circle
                            cx="65"
                            cy="65"
                            r="50"
                            fill="none"
                            stroke="#cbd5e1"
                            strokeWidth="15"
                          />
                          <circle
                            cx="65"
                            cy="65"
                            r="50"
                            fill="none"
                            stroke="#06B6D4"
                            strokeWidth={selectedConnectivitySlice === 'online' ? 18 : 15}
                            strokeDasharray={`${onlinePct * circumference} ${circumference}`}
                            transform="rotate(-90 65 65)"
                            className="cursor-pointer transition-all"
                            onClick={() => setSelectedConnectivitySlice('online')}
                          />
                          <circle
                            cx="65"
                            cy="65"
                            r="50"
                            fill="none"
                            stroke="#94a3b8"
                            strokeWidth={selectedConnectivitySlice === 'offline' ? 18 : 15}
                            strokeDasharray={`${offlinePct * circumference} ${circumference}`}
                            strokeDashoffset={-onlinePct * circumference}
                            transform="rotate(-90 65 65)"
                            className="cursor-pointer transition-all"
                            onClick={() => setSelectedConnectivitySlice('offline')}
                          />
                          <text
                            x="65"
                            y="62"
                            textAnchor="middle"
                            className="text-[14px] font-extrabold fill-[#243746]"
                          >
                            {formatVNNumber(total)}
                          </text>
                          <text
                            x="65"
                            y="77"
                            textAnchor="middle"
                            className="text-[9.5px] font-semibold fill-[#64748B]"
                          >
                            Tổng máy
                          </text>
                        </svg>
                      </div>

                      <div className="sm:col-span-7 space-y-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-white/80 border border-white flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 font-bold text-[#243746]">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                            <span>Máy Online</span>
                          </span>
                          <span className="font-extrabold text-[#06B6D4] tabular-nums">
                            {formatVNNumber(kpiMetrics.onlineDevices)} (62,4%)
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white/80 border border-white flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 font-bold text-[#64748B]">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#94a3b8]" />
                            <span>Máy Offline</span>
                          </span>
                          <span className="font-extrabold text-[#64748B] tabular-nums">
                            {formatVNNumber(kpiMetrics.offlineDevices)} (37,6%)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Separate Non-Overlapping Operational Dimensions */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70 text-xs">
                      <div className="glass-nested p-3 rounded-2xl">
                        <span className="text-[11px] text-[#64748B] block">
                          Chiều sử dụng (Trong nhóm Online)
                        </span>
                        <div className="font-extrabold text-[#06B6D4] text-sm mt-0.5 tabular-nums">
                          {formatVNNumber(kpiMetrics.inUseDevices)} máy đang có khách
                        </div>
                        <span className="text-[10.5px] text-[#64748B]">
                          {formatVNNumber(kpiMetrics.onlineIdleDevices)} máy Online đang rảnh
                        </span>
                      </div>
                      <div className="glass-nested p-3 rounded-2xl">
                        <span className="text-[11px] text-[#64748B] block">
                          Chiều kỹ thuật (Độc lập kết nối)
                        </span>
                        <div className="font-extrabold text-[#FFAA24] text-sm mt-0.5 tabular-nums">
                          {formatVNNumber(kpiMetrics.devicesWithOpenTickets)} máy có ticket mở
                        </div>
                        <span className="text-[10.5px] text-[#D97706] font-semibold">
                          {formatVNNumber(kpiMetrics.confirmedFaultDevices)} máy xác nhận lỗi
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })()}
            </div>

            {/* Section 03: Historical Online/Offline Telemetry Trend */}
            <div className="lg:col-span-7 ref-glass-card p-5 space-y-4 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    03. Xu hướng thiết bị Online / Offline
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Dữ liệu từ các bản ghi snapshot trạng thái máy thực tế của Bootroom theo thời gian
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setHasDeviceHistoryTelemetry((prev) => !prev)}
                  className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-bold text-[#0891B2] cursor-pointer"
                >
                  {hasDeviceHistoryTelemetry
                    ? 'Đang bật: Có snapshot lịch sử'
                    : 'Đang kiểm thử: Thiếu snapshot lịch sử'}
                </button>
              </div>

              {hasDeviceHistoryTelemetry ? (
                (() => {
                  const stepX = 410 / Math.max(1, overviewTrendSeries.length - 1)
                  const safeIdx = Math.min(selectedConnTrendIdx, overviewTrendSeries.length - 1)
                  const activePt = overviewTrendSeries[safeIdx] ?? overviewTrendSeries[0]
                  const onlinePts = overviewTrendSeries.map((pt, idx) => ({
                    x: 40 + idx * stepX,
                    y: 150 - (pt.onlineDevicesPct / 100) * 115,
                    pt,
                    idx,
                  }))
                  const offlinePts = overviewTrendSeries.map((pt, idx) => ({
                    x: 40 + idx * stepX,
                    y: 150 - (pt.offlineDevicesPct / 100) * 115,
                    pt,
                    idx,
                  }))
                  const onlineLine = onlinePts
                    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`)
                    .join(' ')
                  const offlineLine = offlinePts
                    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`)
                    .join(' ')

                  return (
                    <div className="space-y-2.5">
                      <svg
                        viewBox="0 0 480 175"
                        className="w-full h-[175px] overflow-visible select-none"
                      >
                        {[25, 50, 75].map((pct) => {
                          const y = 150 - (pct / 100) * 115
                          return (
                            <g key={pct}>
                              <line
                                x1="34"
                                y1={y}
                                x2="460"
                                y2={y}
                                stroke="#cbd5e1"
                                strokeDasharray="3 3"
                              />
                              <text
                                x="28"
                                y={y + 3}
                                textAnchor="end"
                                className="text-[9.5px] fill-[#64748B]"
                              >
                                {pct}%
                              </text>
                            </g>
                          )
                        })}
                        <path
                          d={onlineLine}
                          fill="none"
                          stroke="#06B6D4"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                        />
                        <path
                          d={offlineLine}
                          fill="none"
                          stroke="#94a3b8"
                          strokeWidth="2.2"
                          strokeDasharray="4 4"
                          strokeLinecap="round"
                        />
                        {onlinePts.map((p, idx) => {
                          const isSel = idx === safeIdx
                          return (
                            <g
                              key={p.pt.label}
                              className="cursor-pointer"
                              onClick={() => setSelectedConnTrendIdx(idx)}
                            >
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={isSel ? 5 : 3.2}
                                fill="#06B6D4"
                                stroke="#fff"
                                strokeWidth="1.6"
                              />
                              <circle
                                cx={offlinePts[idx].x}
                                cy={offlinePts[idx].y}
                                r={isSel ? 4.5 : 3}
                                fill="#94a3b8"
                                stroke="#fff"
                                strokeWidth="1.5"
                              />
                              <text
                                x={p.x}
                                y="168"
                                textAnchor="middle"
                                className="text-[9.5px] fill-[#64748B]"
                              >
                                {p.pt.label}
                              </text>
                            </g>
                          )
                        })}
                      </svg>

                      {activePt && (
                        <div className="glass-nested px-3.5 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#243746]">
                            Snapshot ngày {activePt.dateFull}
                          </span>
                          <div className="flex items-center gap-4 tabular-nums">
                            <span className="font-bold text-[#0891B2]">
                              Online: {formatVNNumber(activePt.onlineDevicesCount)} máy (
                              {formatVNDecimal(activePt.onlineDevicesPct)}%)
                            </span>
                            <span className="font-bold text-[#64748B]">
                              Offline: {formatVNNumber(activePt.offlineDevicesCount)} máy (
                              {formatVNDecimal(activePt.offlineDevicesPct)}%)
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })()
              ) : (
                <div className="glass-nested p-8 rounded-2xl text-center space-y-1.5">
                  <div className="text-sm font-extrabold text-[#243746]">
                    Chưa có dữ liệu lịch sử trạng thái máy
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Hệ thống không tự suy diễn biểu đồ lịch sử Online/Offline từ trạng thái snapshot hiện tại khi chưa có bản ghi telemetry lưu trữ.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* SECTION 04 — THIẾT BỊ CÓ NHIỀU SỰ CỐ */}
          <section className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  04. Thiết bị có nhiều sự cố trong kỳ
                </h3>
                <p className="text-xs text-[#64748B]">
                  Xếp hạng các máy có số lượng ticket hỗ trợ kỹ thuật lặp lại để ưu tiên kiểm tra bảo trì
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={incidentStoreFilter}
                  onChange={(e) => setIncidentStoreFilter(e.target.value)}
                  className="ref-glass-pill px-3 py-1.5 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
                >
                  <option value="all">Tất cả tiệm được phép</option>
                  {scopedStoreRecords.map((s) => (
                    <option key={s.storeId} value={s.storeId}>
                      {s.storeName}
                    </option>
                  ))}
                </select>
                <select
                  value={incidentCategoryFilter}
                  onChange={(e) =>
                    setIncidentCategoryFilter(e.target.value as 'all' | IssueCategoryKey)
                  }
                  className="ref-glass-pill px-3 py-1.5 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
                >
                  <option value="all">Tất cả loại lỗi</option>
                  {ISSUE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <ResponsiveTableContainer>
              <table className="w-full text-left border-collapse min-w-[760px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                    <th className="py-2.5 pr-3">Mã máy</th>
                    <th className="py-2.5 px-2">Tiệm</th>
                    <th className="py-2.5 px-2 text-right">Số ticket trong kỳ</th>
                    <th className="py-2.5 px-2 text-right">Ticket đang mở</th>
                    <th className="py-2.5 px-2">Lỗi gần nhất</th>
                    <th className="py-2.5 px-2">Thời gian xảy ra</th>
                    <th className="py-2.5 px-2">Trạng thái hiện tại</th>
                    <th className="py-2.5 pl-2 text-right">Xem chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {highIncidentDevices.map((dev) => (
                    <tr
                      key={dev.deviceId}
                      onClick={() => setSelectedDeviceId(dev.deviceId)}
                      className="hover:bg-white/60 transition cursor-pointer"
                    >
                      <td className="py-2.5 pr-3 font-mono font-extrabold text-[#06B6D4]">
                        {dev.deviceCode}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-bold text-[#243746]">{dev.storeName}</div>
                        <div className="text-[10.5px] text-[#64748B]">{dev.storeCode}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#243746] tabular-nums">
                        {dev.ticketsInPeriodCount}
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#FFAA24] tabular-nums">
                        {dev.openTicketsCount}
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-[#243746]">
                        {dev.latestIssueLabel ?? '—'}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-[#64748B]">
                        {dev.latestIssueTime ?? '—'}
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            dev.hasConfirmedFault
                              ? 'bg-[#FFF3DB] text-[#D97706]'
                              : 'bg-[#E0F7FA] text-[#0891B2]'
                          }`}
                        >
                          {dev.hasConfirmedFault ? '⚠ Có sự cố xác nhận' : '✓ Đang ổn định'}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedDeviceId(dev.deviceId)
                          }}
                          className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-bold text-[#0891B2] hover:text-[#06B6D4] cursor-pointer"
                        >
                          Xem chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </section>

          {/* SECTION 05 — DANH SÁCH THIẾT BỊ */}
          <section className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#243746]">
                  05. Danh sách thiết bị toàn hệ thống
                </h3>
                <p className="text-xs text-[#64748B]">
                  Tra cứu máy trạm Bootroom, trạng thái kết nối, phiên sử dụng và lịch sử sự cố
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={deviceSearchQuery}
                  onChange={(e) => setDeviceSearchQuery(e.target.value)}
                  placeholder="Tìm mã máy, tên máy, tiệm..."
                  className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-[#243746] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
                />
                <select
                  value={deviceConnectivityFilter}
                  onChange={(e) =>
                    setDeviceConnectivityFilter(e.target.value as 'all' | 'online' | 'offline')
                  }
                  className="ref-glass-pill px-3 py-1.5 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
                >
                  <option value="all">Tất cả kết nối</option>
                  <option value="online">Đang Online</option>
                  <option value="offline">Đang Offline</option>
                </select>
                <select
                  value={deviceUsageFilter}
                  onChange={(e) =>
                    setDeviceUsageFilter(e.target.value as 'all' | 'in_use' | 'idle' | 'offline')
                  }
                  className="ref-glass-pill px-3 py-1.5 rounded-full text-xs font-bold text-[#243746] cursor-pointer focus:outline-none"
                >
                  <option value="all">Tất cả trạng thái sử dụng</option>
                  <option value="in_use">Đang có phiên chơi</option>
                  <option value="idle">Online chờ khách</option>
                  <option value="offline">Đang tắt máy</option>
                </select>
              </div>
            </div>

            <ResponsiveTableContainer>
              <table className="w-full text-left border-collapse min-w-[920px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                    <th
                      className="py-2.5 pr-3 cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (deviceSortField === 'deviceCode') setDeviceSortAsc((p) => !p)
                        else {
                          setDeviceSortField('deviceCode')
                          setDeviceSortAsc(true)
                        }
                      }}
                    >
                      Mã máy ↕
                    </th>
                    <th className="py-2.5 px-2">Tên máy</th>
                    <th className="py-2.5 px-2">Tiệm</th>
                    <th className="py-2.5 px-2">Khu vực</th>
                    <th className="py-2.5 px-2">Trạng thái kết nối</th>
                    <th className="py-2.5 px-2">Trạng thái sử dụng</th>
                    <th
                      className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                      onClick={() => {
                        if (deviceSortField === 'openTicketsCount') setDeviceSortAsc((p) => !p)
                        else {
                          setDeviceSortField('openTicketsCount')
                          setDeviceSortAsc(false)
                        }
                      }}
                    >
                      Ticket đang mở ↕
                    </th>
                    <th className="py-2.5 px-2">Sự cố gần nhất</th>
                    <th className="py-2.5 px-2">Lần kết nối cuối</th>
                    <th className="py-2.5 pl-2 text-right">Xem chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {filteredDevicesTable.map((dev) => (
                    <tr
                      key={dev.deviceId}
                      onClick={() => setSelectedDeviceId(dev.deviceId)}
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-3 pr-3 font-mono font-extrabold text-[#06B6D4] whitespace-nowrap">
                        {dev.deviceCode}
                      </td>
                      <td className="py-3 px-2 font-bold text-[#243746] whitespace-nowrap">
                        {dev.deviceName}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="font-bold text-[#243746]">{dev.storeName}</div>
                        <div className="text-[10.5px] text-[#64748B]">{dev.storeCode}</div>
                      </td>
                      <td className="py-3 px-2 text-[#64748B] whitespace-nowrap">{dev.region}</td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            dev.connectivityStatus === 'online'
                              ? 'bg-[#E0F7FA] text-[#0891B2]'
                              : 'bg-slate-100 text-[#64748B]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              dev.connectivityStatus === 'online' ? 'bg-[#06B6D4]' : 'bg-[#64748B]'
                            }`}
                          />
                          <span>{dev.connectivityStatus === 'online' ? 'Online' : 'Offline'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        {dev.usageStatus === 'in_use' ? (
                          <span className="font-bold text-[#06B6D4]">
                            Đang chơi ({dev.activeGameTitle})
                          </span>
                        ) : dev.usageStatus === 'idle' ? (
                          <span className="text-[#243746] font-medium">Online chờ khách</span>
                        ) : (
                          <span className="text-[#64748B]">Tắt máy bình thường</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-extrabold tabular-nums whitespace-nowrap">
                        {dev.openTicketsCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFF3DB] text-[#D97706]">
                            {dev.openTicketsCount} ticket
                          </span>
                        ) : (
                          <span className="text-[#64748B]">0</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-[#243746] whitespace-nowrap">
                        {dev.latestIssueLabel ?? 'Không có sự cố'}
                      </td>
                      <td className="py-3 px-2 text-[11px] text-[#64748B] whitespace-nowrap">
                        {dev.lastSeenAt}
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedDeviceId(dev.deviceId)
                          }}
                          className="ref-glass-pill px-3 py-1 rounded-full text-[11px] font-bold text-[#0891B2] hover:text-[#06B6D4] cursor-pointer"
                        >
                          Xem chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </section>
        </div>
      )}
    </main>
  )
}
