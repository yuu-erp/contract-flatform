import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { periodWindow } from '@/contracts/chain-overview'
import { loadCampaignDaily, loadCampaignExecLogByCampaign } from '@/contracts/chain-fields'
import {
  CAMPAIGN_STATUS_META,
  type CampaignStatusKey,
  type CampaignTypeKey,
  type StoreCampaignRecord,
} from './campaign-mock-data'
import { MiniSparkline } from './crystal-graphics'
import { AnimatedValue, ChainLoadingCard, ResponsiveTableContainer } from './glass-primitives'
import {
  CHAIN_CAMPAIGN_TYPES,
  chainCampaignCondition,
  chainCampaignReward,
  chainTypeLabel,
  toCampaignRecords,
  toChainCampaignMetrics,
} from './campaign-chain'
import type { ChainTimeframe } from './mock-data'
import type { ChainCampaign } from '@/contracts/chain-campaigns'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainCampaigns } from '@/hooks/useChainCampaigns'
import { storeLabels } from '@/contracts/chain-analytics'
import {
  DEFAULT_GLOBAL_FILTER_STATE,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import {
  formatVNDecimal,
  formatVNNumber,
} from './growth-mock-data'
import { navigateToGlobalHistory } from './history-mock-data'

interface CampaignAnalyticsPageProps {
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: (next: GlobalAnalyticsFilterState) => void
  /** On-chain branches in scope; with chainTimeframe set the page reads LoyaltySystem campaigns. */
  chainStores?: ChainStore[]
  chainTimeframe?: ChainTimeframe
}

/** Funnel steps the chain records (getCampaignStats); the rest have no source. */
const CHAIN_FUNNEL_STAGES = new Set<string>(['claims', 'point_tx', 'points_redeemed'])

/** Campaign figures with no chain source: '—' on screen. */
const NO_CHAIN_SOURCE = {
  reachedDevices: Number.NaN,
  totalImpressions: Number.NaN,
  totalClicks: Number.NaN,
  ctrPct: Number.NaN,
  offersRedeemed: Number.NaN,
  redemptionRatePct: Number.NaN,
  incrementalSpendVND: null as number | null,
  avgRevPerReachedDeviceVND: Number.NaN,
}

type CampaignSortField =
  | 'rank'
  | 'impressions'
  | 'clicks'
  | 'offersRedeemed'
  | 'attributedTotalRevenueVND'

type FunnelStageKey =
  | 'impressions'
  | 'clicks'
  | 'ctr'
  | 'claims'
  | 'redemptions'
  | 'redemption_rate'
  | 'point_tx'
  | 'points_redeemed'

const fmtDateTime = (seconds: number) => {
  if (!seconds) return '—'
  const d = new Date(seconds * 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** Campaign settings from getAllCampaigns / change history that the summary line leaves out. */
function chainConfigRows(campaign: ChainCampaign) {
  const short = (wallet: string) => (wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : '—')
  const tiers = [
    campaign.minTier ? `Từ hạng ${campaign.minTier}` : '',
    campaign.allowedTiers.length > 0 ? `Chỉ hạng: ${campaign.allowedTiers.join(', ')}` : '',
  ].filter(Boolean)
  return [
    { label: 'Hạng áp dụng', value: tiers.length > 0 ? tiers.join(' • ') : 'Mọi hạng' },
    { label: 'Cộng dồn với CD khác', value: campaign.stackable ? 'Có' : 'Không' },
    { label: 'Nhóm loại trừ', value: campaign.exclusiveGroup > 0 ? `Nhóm ${campaign.exclusiveGroup}` : 'Không' },
    { label: 'Độ ưu tiên', value: String(campaign.priority) },
    {
      label: 'Phạm vi chi nhánh',
      value: campaign.branchScope > 0 ? `Chỉ CN ${campaign.branchScope}` : 'Mọi chi nhánh của hệ thống',
    },
    {
      label: 'Hạn dùng xu thưởng',
      value: campaign.rewardExpiryDays > 0 ? `${campaign.rewardExpiryDays} ngày` : 'Theo chính sách mặc định',
    },
    { label: 'Người tạo', value: short(campaign.createdBy) },
    { label: 'Tạm dừng lần cuối', value: fmtDateTime(campaign.pausedAt) },
  ]
}

export const CampaignAnalyticsPage: React.FC<CampaignAnalyticsPageProps> = ({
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

  // On-chain campaigns (LoyaltySystem reward-point campaigns, see campaign-chain.ts).
  const chainCampaigns = useChainCampaigns(chainStores)
  // No sample data: until the chain answers (or when it fails) the page shows a status card.
  const chainPending = !chainCampaigns.data
  const chainRecords = useMemo(
    () =>
      chainCampaigns.data
        ? toCampaignRecords(
            chainCampaigns.data,
            new Map(
              (chainStores ?? []).map((store) => [
                store.id,
                store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực'),
              ]),
            ),
            storeLabels((chainStores ?? []).map((store) => ({ store }))),
          )
        : null,
    [chainCampaigns.data, chainStores],
  )
  const campaigns = useMemo(() => chainRecords ?? [], [chainRecords])
  const chainStoreOptions = useMemo(
    () => (chainStores ?? []).map((store) => ({ id: store.id, name: `${store.name} (CN ${store.branchId})` })),
    [chainStores],
  )

  // Interactive Funnel & Type distribution states
  const [hoveredFunnelStage, setHoveredFunnelStage] = useState<FunnelStageKey | null>(null)
  const [selectedFunnelStage, setSelectedFunnelStage] = useState<FunnelStageKey | null>(null)
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<CampaignTypeKey | 'all'>('all')

  // Section 05 Table filter & sort states
  const [tableSearch, setTableSearch] = useState<string>('')
  const [tableStoreFilter, setTableStoreFilter] = useState<string>('all')
  const [tableStatusFilter, setTableStatusFilter] = useState<CampaignStatusKey | 'all'>('all')
  const [sortField, setSortField] = useState<CampaignSortField>('rank')
  const [sortAsc, setSortAsc] = useState<boolean>(true)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Selected campaign for Campaign Detail page view
  const [detailCampaignId, setDetailCampaignId] = useState<string | null>(null)

  const activeCampaignDetail = useMemo<StoreCampaignRecord | null>(() => {
    if (!detailCampaignId) return null
    return campaigns.find((c) => c.campaignId === detailCampaignId) ?? null
  }, [campaigns, detailCampaignId])

  const activeChainCampaign = useMemo(() => {
    if (!chainCampaigns.data || !activeCampaignDetail) return null
    return chainCampaigns.data.campaigns.find((item) => item.key === activeCampaignDetail.campaignId) ?? null
  }, [activeCampaignDetail, chainCampaigns.data])

  const campaignDaily = useQuery({
    queryKey: ['campaign-daily', activeChainCampaign?.key, chainTimeframe],
    enabled: !!activeChainCampaign?.agent && !!activeChainCampaign.loyalty,
    queryFn: () => {
      const window = periodWindow(chainTimeframe ?? '30d')
      return loadCampaignDaily(
        activeChainCampaign!.agent,
        activeChainCampaign!.loyalty,
        activeChainCampaign!.id,
        window.fromDay,
        window.toDay,
      )
    },
  })
  const dailyLive = !!campaignDaily.data?.some((row) => row.grants > 0 || row.points > 0)
  const execLog = activeChainCampaign ? chainCampaigns.data?.execByStore[activeChainCampaign.storeId] : undefined
  // Grant rows of this campaign; falls back to the branch log when the per-campaign view fails.
  const campaignExec = useQuery({
    queryKey: ['campaign-exec', activeChainCampaign?.key],
    enabled: !!activeChainCampaign?.agent && !!activeChainCampaign.loyalty,
    staleTime: 60_000,
    queryFn: () =>
      loadCampaignExecLogByCampaign(
        activeChainCampaign!.agent,
        activeChainCampaign!.loyalty,
        activeChainCampaign!.id,
        0,
        50,
      ),
  })
  const execRows =
    campaignExec.data?.rows ??
    (execLog == null
      ? null
      : execLog.rows.filter((row) => !activeChainCampaign || row.campaignId === activeChainCampaign.id))

  const activeStoreName = useMemo<string | null>(() => {
    const effStoreId =
      selectedStoreId !== 'all'
        ? selectedStoreId
        : tableStoreFilter !== 'all'
          ? tableStoreFilter
          : null
    if (!effStoreId) return null
    return chainStoreOptions.find((s) => s.id === effStoreId)?.name ?? null
  }, [selectedStoreId, tableStoreFilter, chainStoreOptions])

  // Chain mode: counts from the campaign list (scoped by the table store filter); funnel and
  // revenue figures keep the sample values and are tagged "Dữ liệu mẫu" in the UI.
  const chainMetrics = useMemo(() => {
    if (!chainCampaigns.data) return null
    const storeId = tableStoreFilter
    const scoped =
      storeId === 'all'
        ? chainCampaigns.data
        : { ...chainCampaigns.data, campaigns: chainCampaigns.data.campaigns.filter((c) => c.storeId === storeId) }
    return toChainCampaignMetrics(scoped, storeId === 'all' ? (chainStores?.length ?? 0) : 1)
  }, [chainCampaigns.data, chainStores, tableStoreFilter])
  // Before the chain answers the page shows a loading card, so empty data is enough here.
  const emptyChainMetrics = useMemo(
    () =>
      toChainCampaignMetrics(
        { campaigns: [], execByStore: {} } as unknown as Parameters<typeof toChainCampaignMetrics>[0],
        0,
      ),
    [],
  )
  const metrics = { ...NO_CHAIN_SOURCE, ...(chainMetrics ?? emptyChainMetrics) }

  // Filtered & sorted campaign list for Section 05
  const filteredCampaigns = useMemo(() => {
    const q = tableSearch.trim().toLowerCase()
    return campaigns
      .filter((c) => {
        // Chain list is already scoped to the region / store of the global filter.
        if (tableStoreFilter !== 'all' && c.storeId !== tableStoreFilter) {
          return false
        }
        if (selectedTypeFilter !== 'all' && c.campaignType !== selectedTypeFilter) {
          return false
        }
        if (tableStatusFilter !== 'all' && c.status !== tableStatusFilter) {
          return false
        }
        // Funnel stage click filter
        if (
          (selectedFunnelStage === 'point_tx' ||
            selectedFunnelStage === 'points_redeemed') &&
          c.pointRedemptionCount === null
        ) {
          return false
        }
        if (
          selectedFunnelStage === 'redemptions' &&
          c.offersRedeemed <= 0
        ) {
          return false
        }
        if (
          q &&
          !c.campaignName.toLowerCase().includes(q) &&
          !c.campaignCode.toLowerCase().includes(q) &&
          !c.storeName.toLowerCase().includes(q) &&
          !c.campaignTypeLabel.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        const dir = sortAsc ? 1 : -1
        if (sortField === 'rank') return (a.rank - b.rank) * dir
        if (sortField === 'impressions') return (b.impressions - a.impressions) * dir
        if (sortField === 'clicks') return (b.clicks - a.clicks) * dir
        if (sortField === 'offersRedeemed')
          return (b.offersRedeemed - a.offersRedeemed) * dir
        return (b.attributedTotalRevenueVND - a.attributedTotalRevenueVND) * dir
      })
  }, [
    campaigns,
    selectedFunnelStage,
    selectedRegion,
    selectedStoreId,
    selectedTypeFilter,
    sortAsc,
    sortField,
    tableSearch,
    tableStatusFilter,
    tableStoreFilter,
  ])

  const pageSize = 5
  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedCampaigns = filteredCampaigns.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )

  const handleSort = (field: CampaignSortField) => {
    if (sortField === field) {
      setSortAsc((p) => !p)
    } else {
      setSortField(field)
      setSortAsc(true)
    }
  }

  const handleExportCSV = () => {
    const headers = [
      'STT',
      'Ma chien dich',
      'Ten chien dich',
      'Loai chien dich',
      'Tiem ap dung',
      'Khu vuc',
      'Thoi gian',
      'Dieu kien',
      'Muc thuong',
      'Luot thuong ghi nhan',
      'Xu da tang',
      'Trang thai',
    ]
    const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`
    const rows = filteredCampaigns.map((c, idx) => {
      const chainRow = chainCampaigns.data?.campaigns.find((item) => item.key === c.campaignId) ?? null
      return [
        idx + 1,
        c.campaignCode,
        csvCell(c.campaignName),
        csvCell(c.campaignTypeLabel),
        csvCell(c.storeName),
        csvCell(c.region),
        csvCell(c.periodDisplay),
        csvCell(chainRow ? chainCampaignCondition(chainRow) : ''),
        csvCell(chainRow ? chainCampaignReward(chainRow) : ''),
        chainRow ? chainRow.grants : '',
        chainRow ? chainRow.grantedPoints : '',
        csvCell(c.statusLabel),
      ]
    })
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `VVP_ChienDich_${timeframe}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const resetAllCampaignFilters = () => {
    setDetailCampaignId(null)
    setSelectedTypeFilter('all')
    setSelectedFunnelStage(null)
    setTableStoreFilter('all')
    setTableStatusFilter('all')
    setTableSearch('')
    updateFilter({
      ...currentFilter,
      scope: 'system',
      selectedRegion: 'Tất cả khu vực',
      selectedStoreId: 'all',
    })
  }

  // Format impressions display (e.g., "5,82" triệu lượt or exact number)
  const impressionsFormatted = useMemo(() => {
    if (metrics.totalImpressions >= 1000000) {
      return {
        main: formatVNDecimal(metrics.totalImpressions / 1000000, 2),
        unit: 'triệu lượt',
      }
    }
    return {
      main: formatVNNumber(metrics.totalImpressions),
      unit: 'lượt hiển thị',
    }
  }, [metrics.totalImpressions])

  // Format attributed revenue for Section 03 KPI 1
  const attributedRevFormatted = useMemo(() => {
    if (!Number.isFinite(metrics.attributedRevenueVND)) return { main: '—', unit: '' }
    if (metrics.attributedRevenueVND === 0) {
      return { main: '0', unit: 'VND' }
    }
    if (metrics.attributedRevenueVND >= 1000000000) {
      return {
        main: formatVNDecimal(metrics.attributedRevenueVND / 1000000000, 2),
        unit: 'tỷ VND',
      }
    }
    return {
      main: formatVNDecimal(metrics.attributedRevenueVND / 1000000, 1),
      unit: 'triệu VND',
    }
  }, [metrics.attributedRevenueVND])

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pb-16 space-y-8 relative z-10 text-[#243746]">
      {/* ==================================================== */}
      {/* 3. PAGE HEADING, BREADCRUMB & SHARED FILTER BAR      */}
      {/* ==================================================== */}
      <div className="pt-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            {/* Breadcrumb: VVP / Chiến dịch */}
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
                onClick={resetAllCampaignFilters}
                className="text-[#06B6D4] hover:underline cursor-pointer"
              >
                Chiến dịch
              </button>
              {selectedRegion !== 'Tất cả khu vực' && (
                <>
                  <span>/</span>
                  <span className="text-[#243746]">{selectedRegion}</span>
                </>
              )}
              {activeStoreName && (
                <>
                  <span>/</span>
                  <span className="text-[#243746] font-extrabold">{activeStoreName}</span>
                </>
              )}
              {activeCampaignDetail && (
                <>
                  <span>/</span>
                  <span className="text-[#FFAA24] font-extrabold">
                    {activeCampaignDetail.campaignName}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              {activeCampaignDetail ? activeCampaignDetail.campaignName : 'Chiến dịch'}
              
            </h1>
            <p className="text-[13.5px] text-[#64748B] font-medium mt-1">
              {activeCampaignDetail
                ? `${activeCampaignDetail.storeName} (${activeCampaignDetail.region}) • Loại: ${activeCampaignDetail.campaignTypeLabel} • Thời gian: ${activeCampaignDetail.startDate} – ${activeCampaignDetail.endDate}`
                : 'Theo dõi hiệu quả các chiến dịch marketing và khuyến mãi do tiệm triển khai'}
            </p>
          </div>

          {/* Synchronized Interactive Top Calendar + Quick Timeframe Presets (Hôm nay FIRST) */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center w-full lg:w-auto justify-between lg:justify-end">
            {(activeCampaignDetail ||
              selectedTypeFilter !== 'all' ||
              selectedFunnelStage !== null ||
              selectedRegion !== 'Tất cả khu vực' ||
              selectedStoreId !== 'all') && (
              <button
                type="button"
                onClick={resetAllCampaignFilters}
                className="ref-glass-pill px-3.5 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA]/80 transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>← Toàn bộ chiến dịch</span>
              </button>
            )}

            <TopDateFilterBar
              value={currentFilter}
              onChange={(next) => {
                updateFilter(next)
                setTableStoreFilter(next.selectedStoreId)
                setCurrentPage(1)
              }}
            />
          </div>
        </div>

        {/* 4. GLOBAL FILTER BAR — REUSE EXACT SHARED FILTER COMPONENT */}
        <GlobalAnalyticsFilter
          value={currentFilter}
          onChange={(next) => {
            updateFilter(next)
            setTableStoreFilter(next.selectedStoreId)
            setCurrentPage(1)
          }}
        />
      </div>


      {/* ==================================================== */}
      {/* CAMPAIGN DETAIL VIEW (WHEN A CAMPAIGN IS SELECTED)   */}
      {/* ==================================================== */}
      {activeCampaignDetail && (
        <section className="ref-glass-card p-6 space-y-5 border-2 border-[#67E8F9]/85">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/70 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white">
                  CHI TIẾT CHIẾN DỊCH • {activeCampaignDetail.campaignCode}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                    CAMPAIGN_STATUS_META[activeCampaignDetail.status].badgeBg
                  } ${CAMPAIGN_STATUS_META[activeCampaignDetail.status].badgeText}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      CAMPAIGN_STATUS_META[activeCampaignDetail.status].dotColor
                    }`}
                  />
                  <span>{activeCampaignDetail.statusLabel}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3DB] text-[#FFAA24] text-[11px] font-bold">
                  {activeCampaignDetail.campaignTypeLabel}
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-[#243746] mt-1.5">
                {activeCampaignDetail.campaignName} — {activeCampaignDetail.storeName}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Cấu hình: {activeCampaignDetail.configSummary} • Đối tượng:{' '}
                {activeCampaignDetail.targetAudience}
              </p>
              {activeChainCampaign && (
                <dl className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 text-[11.5px]">
                  {chainConfigRows(activeChainCampaign).map((row) => (
                    <div key={row.label} className="min-w-0">
                      <dt className="text-[#64748B]">{row.label}</dt>
                      <dd className="font-bold text-[#243746] truncate" title={row.value}>
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'campaigns',
                    sourceLabel: 'Chiến dịch',
                    category: 'campaign',
                    recordId: activeCampaignDetail.campaignCode,
                  })
                }
                className="ref-date-pill px-4 py-2 rounded-full text-xs font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
              >
                Xem sự kiện trong Lịch sử →
              </button>
              <button
                type="button"
                onClick={() => setDetailCampaignId(null)}
                className="ref-glass-pill px-4 py-2 rounded-full text-xs font-bold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
              >
                ← Quay lại danh sách chiến dịch
              </button>
            </div>
          </div>

          {/* Campaign Detail KPIs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Máy tiếp cận / Đủ ĐK</span>
              <span className="text-sm font-extrabold text-[#06B6D4] tabular-nums mt-0.5 block">
                {'—'}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Lượt hiển thị</span>
              <span className="text-sm font-extrabold text-[#243746] tabular-nums mt-0.5 block">
                {'—'}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Lượt nhấp (CTR)</span>
              <span className="text-sm font-extrabold text-[#06B6D4] tabular-nums mt-0.5 block">
                {'—'}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Khách nhận thưởng</span>
              <span className="text-sm font-extrabold text-[#243746] tabular-nums mt-0.5 block">
                {formatVNNumber(chainCampaigns.data?.campaigns.find((c) => c.key === activeCampaignDetail.campaignId)?.grantCustomers ?? 0)}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Lượt thưởng ghi nhận</span>
              <span className="text-sm font-extrabold text-[#06B6D4] tabular-nums mt-0.5 block">
                {formatVNNumber(activeCampaignDetail.offersRedeemed)}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Hết hạn</span>
              <span className="text-sm font-extrabold text-[#FFAA24] tabular-nums mt-0.5 block">
                {activeCampaignDetail.endDate}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Xu đã tặng</span>
              <span className="text-sm font-extrabold text-[#FFAA24] tabular-nums mt-0.5 block">
                {activeCampaignDetail.pointsRedeemed !== null
                  ? `${formatVNNumber(activeCampaignDetail.pointsRedeemed)} xu`
                  : 'Không áp dụng'}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-white/75 border border-white">
              <span className="text-[10.5px] text-[#64748B] block">Doanh thu phát sinh</span>
              <span className="text-sm font-extrabold text-[#06B6D4] tabular-nums mt-0.5 block">
                {'—'}
              </span>
              {activeChainCampaign?.statsLive && (
                <span className="text-[10.5px] text-[#64748B] block mt-1">
                  Tiền giao dịch đã kích hoạt chiến dịch này:{' '}
                  {formatVNNumber(activeChainCampaign.triggerAmount)} đ
                </span>
              )}
            </div>
          </div>

          {/* Campaign Performance Over Time & Linked Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Daily Performance Table/Chart */}
            <div className="lg:col-span-5 p-4 rounded-2xl bg-white/70 border border-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#243746]">
                  Diễn biến hiệu quả chiến dịch theo thời gian
                </h3>
                <span className="text-[11px] text-[#64748B]">
                  {activeCampaignDetail.periodDisplay}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                {!dailyLive && (
                  <div className="py-4 text-center text-[#64748B]">
                    Chưa có số liệu theo ngày của chiến dịch trên chuỗi.
                  </div>
                )}
                {dailyLive &&
                  campaignDaily.data?.map((row) => {
                    const date = new Date(row.day * 86_400 * 1000)
                    const label = `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}`
                    return (
                      <div
                        key={row.day}
                        className="py-1.5 px-2.5 rounded-xl bg-white/80 flex items-center justify-between gap-2 tabular-nums"
                      >
                        <span className="font-bold text-[#243746]">{label}</span>
                        <span className="text-[#64748B]">{formatVNNumber(row.grants)} lần tặng</span>
                        <span className="font-bold text-[#FFAA24]">{formatVNNumber(row.points)} xu</span>
                        <span className="font-extrabold text-[#94A3B8]">— đ</span>
                      </div>
                    )
                  })}
              </div>
            </div>

            {/* Right: Verified Campaign-Linked Transaction History */}
            <div className="lg:col-span-7 p-4 rounded-2xl bg-white/70 border border-white space-y-3 overflow-x-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#243746]">
                  Nhật ký tặng xu của chiến dịch
                </h3>
                <span className="text-[10.5px] font-semibold text-[#06B6D4]">
                  Không tính tiền nạp ví hoặc điểm vào VND
                </span>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[10.5px] font-bold text-[#64748B]">
                    <th className="py-2 px-2">Thời gian</th>
                    <th className="py-2 px-2">Khách hàng</th>
                    <th className="py-2 px-2">Chiến dịch</th>
                    <th className="py-2 px-2 text-right">Xu tặng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {execRows
                    ? execRows.map((row) => {
                        const when = new Date(row.timestamp * 1000)
                        const stamp = `${String(when.getDate()).padStart(2, '0')}/${String(when.getMonth() + 1).padStart(2, '0')} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`
                        return (
                          <tr key={`${row.campaignId}-${row.timestamp}-${row.customer}`}>
                            <td className="py-2 px-2 font-mono text-[#06B6D4]">{stamp}</td>
                            <td className="py-2 px-2 font-mono text-[#243746]">{row.customer}</td>
                            <td className="py-2 px-2 text-[#243746]">
                              {activeChainCampaign?.name ?? `Chiến dịch #${row.campaignId}`}
                            </td>
                            <td className="py-2 px-2 text-right font-bold text-[#FFAA24] tabular-nums">
                              {formatVNNumber(row.finalAmount)} xu
                            </td>
                          </tr>
                        )
                      })
                    : null}
                  {(execRows ?? []).length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#64748B]">
                        {execRows
                          ? 'Chưa có lần tặng trong nhật ký.'
                          : '— Chưa đọc được nhật ký chiến dịch trên chuỗi'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {chainPending ? (
        <ChainLoadingCard error={chainCampaigns.isError} />
      ) : (
      <>
      {/* ==================================================== */}
      {/* 5. SECTION 01 — TỔNG QUAN CHIẾN DỊCH (6 KPI CARDS)   */}
      {/* ==================================================== */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* KPI 1 — Tổng chiến dịch đã tạo */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.9"
                  />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Tổng chiến dịch
                <br />
                đã tạo
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[27px] font-extrabold text-[#06B6D4] tracking-tight tabular-nums leading-none">
                <AnimatedValue value={formatVNNumber(metrics.totalCreatedCampaigns)} />
              </div>
              <div className="text-[12px] font-bold text-[#06B6D4] mt-1">chiến dịch</div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {`${metrics.endedCampaigns} đã kết thúc`}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Kỳ hiện tại</span>
              )}
              <MiniSparkline color="#06B6D4" gradientId="cmp-kpi-1" />
            </div>
          </article>

          {/* KPI 2 — Chiến dịch đang chạy */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Chiến dịch
                <br />
                đang chạy
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[27px] font-extrabold text-[#06B6D4] tracking-tight tabular-nums leading-none">
                <AnimatedValue value={formatVNNumber(metrics.runningCampaigns)} />
              </div>
              <div className="text-[12px] font-bold text-[#243746] mt-1">chiến dịch</div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  {`${metrics.pausedCampaigns} tạm dừng`}
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Đang hoạt động</span>
              )}
              <MiniSparkline color="#22D3EE" gradientId="cmp-kpi-2" />
            </div>
          </article>

          {/* KPI 3 — Tiệm có tạo chiến dịch */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M3 9.5L4.5 4h15L21 9.5M4 10v9a1 1 0 001 1h14a1 1 0 001-1v-9M9 20v-5h6v5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.9"
                  />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Tiệm có tạo
                <br />
                chiến dịch
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[25px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-none">
                {metrics.storesWithCampaigns} / {metrics.eligibleStores}
              </div>
              <div className="text-[12px] font-bold text-[#FFAA24] mt-1">tiệm</div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  Tiệm tham gia
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Tiệm tham gia</span>
              )}
              <MiniSparkline color="#FFAA24" gradientId="cmp-kpi-3" />
            </div>
          </article>

          {/* KPI 4 — Tiệm đang có chiến dịch active */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="8" strokeWidth="2" />
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <circle cx="12" cy="12" r="1" fill="currentColor" />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Tiệm đang có
                <br />
                chiến dịch active
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[27px] font-extrabold text-[#06B6D4] tracking-tight tabular-nums leading-none">
                <AnimatedValue value={formatVNNumber(metrics.activeCampaignStores)} />
              </div>
              <div className="text-[12px] font-bold text-[#06B6D4] mt-1">tiệm</div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  Đang chạy
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Đang chạy</span>
              )}
              <MiniSparkline color="#FFAA24" gradientId="cmp-kpi-4" />
            </div>
          </article>

          {/* KPI 5 — Máy được tiếp cận */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                  <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Máy được
                <br />
                tiếp cận
                
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[27px] font-extrabold text-[#06B6D4] tracking-tight tabular-nums leading-none">
                {'—'}
              </div>
              <div className="text-[12px] font-bold text-[#243746] mt-1">máy</div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  Chưa có trên chuỗi
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Máy hiển thị thực tế</span>
              )}
              <MiniSparkline color="#06B6D4" gradientId="cmp-kpi-5" />
            </div>
          </article>

          {/* KPI 6 — Tổng lượt hiển thị */}
          <article className="ref-glass-card p-4 flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                  <path
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div className="text-[12px] font-bold text-[#243746] leading-snug">
                Tổng lượt
                <br />
                hiển thị
                
              </div>
            </div>

            <div className="my-3 text-center">
              <div className="text-[27px] font-extrabold text-[#243746] tracking-tight tabular-nums leading-none">
                {'—'}
              </div>
              <div className="text-[12px] font-bold text-[#06B6D4] mt-1">
                lượt
              </div>
            </div>

            <div className="flex items-end justify-between gap-1">
              {comparePrev ? (
                <span className="text-[11.5px] font-extrabold text-[#06B6D4] tabular-nums">
                  Chưa có trên chuỗi
                </span>
              ) : (
                <span className="text-[10.5px] text-[#64748B]">Hiển thị xác thực</span>
              )}
              <MiniSparkline color="#22D3EE" gradientId="cmp-kpi-6" />
            </div>
          </article>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 6 & 7. SECTION 02 (FUNNEL) + SECTION 03 (REVENUE)    */}
      {/* ==================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left (8 cols): 01 — Hiệu quả chuyển đổi chiến dịch */}
        <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[16.5px] font-extrabold text-[#243746]">
                Hiệu quả chuyển đổi chiến dịch
              </h2>
              <span
                title="Lượt tặng, khách nhận và xu đã tặng đọc từ getCampaignStats; xu không cộng vào doanh thu VND"
                className="w-4.5 h-4.5 rounded-full border border-[#64748B] text-[#64748B] text-[10px] font-bold inline-flex items-center justify-center cursor-help"
              >
                i
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {selectedFunnelStage && (
                <button
                  type="button"
                  onClick={() => setSelectedFunnelStage(null)}
                  className="px-2.5 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold cursor-pointer"
                >
                  Đang lọc theo bước chuyển đổi ✕
                </button>
              )}
              <span className="text-[11px] text-[#64748B]">
                Nhấn vào từng bước để lọc chiến dịch
              </span>
            </div>
          </div>

          {/* Conversion funnel: only the steps the chain records (getCampaignStats). */}
          <div className="overflow-x-auto pb-1">
            <div className="grid grid-cols-3 gap-1.5 min-w-[420px] items-stretch">
              {(
                [
                  {
                    key: 'impressions' as FunnelStageKey,
                    label: 'Tổng lượt\nhiển thị',
                    value: impressionsFormatted.main,
                    unit: impressionsFormatted.unit,
                    accent: 'cyan' as const,
                    isRatio: false,
                    formula: 'Tổng số lần hiển thị chiến dịch xác thực trên màn hình Hiển thị Desktop',
                  },
                  {
                    key: 'clicks' as FunnelStageKey,
                    label: 'Tổng lượt\nnhấp',
                    value: formatVNNumber(metrics.totalClicks),
                    unit: 'lượt',
                    accent: 'cyan' as const,
                    isRatio: false,
                    formula: 'Số lượt tương tác / nhấp chuột hợp lệ của khách hàng',
                  },
                  {
                    key: 'ctr' as FunnelStageKey,
                    label: 'CTR\ntrung bình',
                    value: `${formatVNDecimal(metrics.ctrPct, 1)}%`,
                    unit: 'Tỷ lệ nhấp',
                    accent: 'cyan' as const,
                    isRatio: true,
                    formula: 'CTR = (Tổng lượt nhấp / Tổng lượt hiển thị) × 100',
                  },
                  {
                    key: 'claims' as FunnelStageKey,
                    label: 'Lượt tặng\nxu thưởng',
                    value: formatVNNumber(metrics.offersClaimed),
                    unit: 'lượt',
                    accent: 'cyan' as const,
                    isRatio: false,
                    formula: 'Số lần chiến dịch tặng xu cho khách (getCampaignStats)',
                  },
                  {
                    key: 'redemptions' as FunnelStageKey,
                    label: 'Lượt sử dụng\nưu đãi',
                    value: formatVNNumber(metrics.offersRedeemed),
                    unit: 'lượt',
                    accent: 'cyan' as const,
                    isRatio: false,
                    formula: 'Số sự kiện hoàn tất sử dụng ưu đãi tại tiệm',
                  },
                  {
                    key: 'redemption_rate' as FunnelStageKey,
                    label: 'Tỷ lệ sử dụng\nưu đãi',
                    value: `${formatVNDecimal(metrics.redemptionRatePct, 1)}%`,
                    unit: 'Tỷ lệ dùng',
                    accent: 'cyan' as const,
                    isRatio: true,
                    formula: 'Tỷ lệ sử dụng = (Lượt sử dụng / Lượt nhận ưu đãi) × 100',
                  },
                  {
                    key: 'point_tx' as FunnelStageKey,
                    label: 'Khách nhận\nthưởng',
                    value:
                      metrics.pointRedemptionCount !== null
                        ? formatVNNumber(metrics.pointRedemptionCount)
                        : 'Không áp dụng',
                    unit: 'khách',
                    accent: 'orange' as const,
                    isRatio: false,
                    formula: 'Số khách được tặng xu, cộng theo từng chiến dịch (1 khách nhận từ 2 chiến dịch tính 2 lần)',
                  },
                  {
                    key: 'points_redeemed' as FunnelStageKey,
                    label: 'Xu đã tặng\nqua chiến dịch',
                    value:
                      metrics.pointsRedeemedTotal !== null
                        ? metrics.pointsRedeemedTotal >= 1000000
                          ? formatVNDecimal(metrics.pointsRedeemedTotal / 1000000, 1)
                          : formatVNNumber(metrics.pointsRedeemedTotal)
                        : 'Không áp dụng',
                    unit:
                      metrics.pointsRedeemedTotal !== null
                        ? metrics.pointsRedeemedTotal >= 1000000
                          ? 'triệu xu'
                          : 'xu'
                        : 'Chỉ tính điểm, không phải VND',
                    accent: 'orange' as const,
                    isRatio: false,
                    formula: 'Tổng xu thưởng (token B) chiến dịch đã tặng, không cộng vào doanh thu VND',
                  },
                ] as const
              )
                .filter((stage) => CHAIN_FUNNEL_STAGES.has(stage.key))
                .map((stage, idx, stages) => {
                const isSelected = selectedFunnelStage === stage.key
                const isHovered = hoveredFunnelStage === stage.key
                const isOrange = stage.accent === 'orange'

                return (
                  <div key={stage.key} className="relative flex items-stretch">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFunnelStage((prev) =>
                          prev === stage.key ? null : stage.key,
                        )
                      }
                      onMouseEnter={() => setHoveredFunnelStage(stage.key)}
                      onMouseLeave={() => setHoveredFunnelStage(null)}
                      className={`w-full rounded-2xl p-2.5 flex flex-col items-center justify-between text-center transition cursor-pointer border ${
                        isSelected
                          ? 'ring-2 ring-[#06B6D4] bg-[#E0F7FA]/90 border-[#22D3EE]'
                          : isOrange
                            ? 'bg-gradient-to-b from-[#FFF3DB]/85 to-white/75 border-[#FFD08A]/80 hover:border-[#FFAA24]'
                            : stage.isRatio
                              ? 'bg-gradient-to-b from-[#E0F7FA]/90 to-white/80 border-[#67E8F9]/90 hover:border-[#06B6D4]'
                              : 'bg-gradient-to-b from-[#E0F7FA]/65 to-white/75 border-white hover:border-[#22D3EE]'
                      } ${isHovered ? 'scale-[1.01] shadow-md' : ''}`}
                    >
                      {/* Stage Icon Circle */}
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-1 ${
                          isOrange
                            ? 'bg-[#FFF3DB] text-[#FFAA24] border border-[#FFD08A]'
                            : 'bg-[#E0F7FA] text-[#06B6D4] border border-[#67E8F9]'
                        }`}
                      >
                        {stage.key === 'claims' && (
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                            />
                          </svg>
                        )}
                        {stage.key === 'point_tx' && (
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <ellipse cx="12" cy="7" rx="7" ry="3" strokeWidth="2" />
                            <path
                              d="M5 7v5c0 1.66 3.13 3 7 3s7-1.34 7-3V7M5 12v5c0 1.66 3.13 3 7 3s7-1.34 7-3v-5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                            />
                          </svg>
                        )}
                        {stage.key === 'points_redeemed' && (
                          <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <polygon
                              points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2"
                            />
                          </svg>
                        )}
                      </div>

                      {/* Stage Label */}
                      <div className="text-[11px] font-semibold text-[#243746] whitespace-pre-line leading-snug my-3">
                        {stage.label}
                      </div>

                      {/* Stage Value & Unit */}
                      <div className="mb-1">
                        <div
                          className={`text-[15.5px] font-extrabold tabular-nums leading-tight ${
                            isOrange ? 'text-[#FFAA24]' : 'text-[#06B6D4]'
                          }`}
                        >
                          {stage.value}
                        </div>
                        <div className="text-[10px] font-semibold text-[#64748B] mt-0.5">
                          {stage.unit}
                        </div>
                      </div>
                    </button>

                    {/* Directional arrow connector */}
                    {idx < stages.length - 1 && (
                      <span className="absolute -right-2 top-1/2 -translate-y-1/2 z-10 text-[11px] font-extrabold text-[#06B6D4] pointer-events-none">
                        →
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Funnel Stage Tooltip / Note */}
          <div className="mt-3 px-3.5 py-2 rounded-xl bg-white/75 border border-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span>
              {hoveredFunnelStage === 'point_tx' || hoveredFunnelStage === 'points_redeemed'
                ? 'Lưu ý: Xu tặng qua chiến dịch được thống kê riêng bằng đơn vị xu, không cộng vào doanh thu VND.'
                : 'Chuỗi chỉ ghi lượt tặng, khách nhận và xu đã tặng; lượt hiển thị / nhấp / sử dụng ưu đãi chưa có nguồn nên không hiện.'}
            </span>
            <span className="font-bold text-[#06B6D4]">
              {chainMetrics?.statsLive ? 'Lượt / xu / khách đọc từ getCampaignStats' : '— Contract chưa có getCampaignStats'}
            </span>
          </div>
        </div>

        {/* Right (4 cols): 02 — Hiệu quả doanh thu từ chiến dịch */}
        <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-[16.5px] font-extrabold text-[#243746]">
              Hiệu quả doanh thu từ chiến dịch
            </h2>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Chỉ tính doanh thu giờ chơi & F&B liên kết xác thực với chiến dịch
            </p>
          </div>

          {/* 2x2 Grid of 4 Revenue KPI Cards */}
          <div className="grid grid-cols-2 gap-3 my-3">
            {/* KPI 1 — Doanh thu phát sinh từ chiến dịch */}
            <div className="p-3.5 rounded-2xl bg-white/70 border border-white flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0 font-extrabold text-sm">
                  $
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#243746] leading-snug block">
                    Tiền giao dịch kích hoạt chiến dịch
                  </span>
                  <span className="text-[10px] text-[#64748B] block">
                    1 giao dịch kích hoạt nhiều chiến dịch sẽ được tính nhiều lần
                  </span>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="text-[19px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                  {attributedRevFormatted.main}
                </div>
                <div className="text-[11px] font-semibold text-[#64748B]">
                  {attributedRevFormatted.unit}
                </div>
              </div>

              <div className="mt-2 flex items-end justify-between">
                {comparePrev ? (
                  <span className="text-[11px] font-extrabold text-[#06B6D4]">
                    {'—'}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#64748B]">Đã xác thực</span>
                )}
                <MiniSparkline color="#06B6D4" gradientId="cmp-rev-1" />
              </div>
            </div>

            {/* KPI 2 — Chi tiêu tăng thêm ước tính */}
            <div className="p-3.5 rounded-2xl bg-white/70 border border-white flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#243746] leading-snug block">
                    Chi tiêu tăng thêm ước tính
                  </span>
                </div>
              </div>

              <div className="mt-2.5">
                {metrics.incrementalSpendVND !== null ? (
                  <>
                    <div className="text-[19px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                      {formatVNNumber(Math.round(metrics.incrementalSpendVND / 1000000))}
                    </div>
                    <div className="text-[11px] font-semibold text-[#64748B]">
                      triệu VND
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[13.5px] font-extrabold text-[#64748B] leading-tight">
                      Chưa đủ dữ liệu
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-0.5">
                      Cần nhóm đối chứng cơ sở
                    </div>
                  </>
                )}
              </div>

              <div className="mt-2 flex items-end justify-between">
                {comparePrev && metrics.incrementalSpendVND !== null ? (
                  <span className="text-[11px] font-extrabold text-[#06B6D4]">
                    {'—'}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#64748B]">So với nền cơ sở</span>
                )}
                <MiniSparkline color="#22D3EE" gradientId="cmp-rev-2" />
              </div>
            </div>

            {/* KPI 3 — Doanh thu TB/máy tiếp cận */}
            <div className="p-3.5 rounded-2xl bg-white/70 border border-white flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                    <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                  </svg>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#243746] leading-snug block">
                    Doanh thu TB/máy tiếp cận
                  </span>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="text-[17.5px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                  {formatVNNumber(metrics.avgRevPerReachedDeviceVND)} đ
                </div>
                <div className="text-[10px] font-medium text-[#64748B]">
                  DT chiến dịch / Máy tiếp cận
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between">
                {comparePrev ? (
                  <span className="text-[11px] font-extrabold text-[#06B6D4]">
                    {'—'}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#64748B]">Kỳ hiện tại</span>
                )}
              </div>
            </div>

            {/* KPI 4 — Doanh thu TB/tiệm có chiến dịch */}
            <div className="p-3.5 rounded-2xl bg-white/70 border border-white flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF3DB] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                  <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M3 9.5L4.5 4h15L21 9.5M4 10v9a1 1 0 001 1h14a1 1 0 001-1v-9M9 20v-5h6v5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.9"
                    />
                  </svg>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#243746] leading-snug block">
                    Doanh thu TB/tiệm có chiến dịch
                  </span>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="text-[18.5px] font-extrabold text-[#243746] tabular-nums leading-tight">
                  {formatVNDecimal(metrics.avgRevPerCampaignStoreVND / 1000000, 2)}
                </div>
                <div className="text-[11px] font-semibold text-[#64748B]">triệu VND</div>
              </div>

              <div className="mt-2 flex items-center justify-between">
                {comparePrev ? (
                  <span className="text-[11px] font-extrabold text-[#06B6D4]">
                    {'—'}
                  </span>
                ) : (
                  <span className="text-[10px] text-[#64748B]">Kỳ hiện tại</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 8. SECTION 04 — CƠ CẤU LOẠI CHIẾN DỊCH DO TIỆM TẠO   */}
      {/* ==================================================== */}
      <section className="ref-glass-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-extrabold text-[#243746]">
              Cơ cấu loại chiến dịch do tiệm tạo
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Nhấn vào từng loại chiến dịch để lọc danh sách chiến dịch và phễu chuyển đổi
            </p>
          </div>

          {selectedTypeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setSelectedTypeFilter('all')
                setCurrentPage(1)
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-xs font-bold hover:bg-[#22D3EE] hover:text-white transition cursor-pointer"
            >
              Bỏ lọc: {chainTypeLabel(selectedTypeFilter)} ✕
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-200/60">
          {metrics.typeBreakdown.map((item, idx) => {
            const isSelected = selectedTypeFilter === item.key
            const maxShare = 35
            const barWidthPct = Math.min(100, Math.max(12, (item.sharePct / maxShare) * 100))
            const isCyan = idx % 2 === 0

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setSelectedTypeFilter((prev) => (prev === item.key ? 'all' : item.key))
                  setCurrentPage(1)
                }}
                className={`w-full py-3 px-3 rounded-xl transition flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-4 text-left cursor-pointer ${
                  isSelected ? 'bg-[#E0F7FA]/75 ring-1 ring-[#22D3EE]' : 'hover:bg-white/60'
                }`}
              >
                {/* Icon + Campaign Type Name */}
                <div className="w-full sm:w-64 flex items-center gap-3 shrink-0 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isCyan
                        ? 'bg-[#E0F7FA] text-[#06B6D4] border border-[#67E8F9]'
                        : 'bg-[#FFF3DB] text-[#FFAA24] border border-[#FFD08A]'
                    }`}
                  >
                    {idx === 0 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" strokeWidth="2" />
                        <path d="M8 10v4M6 12h4" strokeLinecap="round" strokeWidth="2" />
                      </svg>
                    )}
                    {idx === 1 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M5 11h14l-1.2 8.2a2 2 0 01-2 1.8H8.2a2 2 0 01-2-1.8L5 11zm2-4h10l1 4H6l1-4z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                    {idx === 2 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                    {idx === 3 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M12 4v16m8-8H4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                    {idx === 4 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                    {idx === 5 && (
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <polygon
                          points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    )}
                  </span>
                  <span className="text-[13.5px] font-bold text-[#243746]">
                    {item.label}
                  </span>
                </div>

                {/* Horizontal Progress Bar */}
                <div className="flex-1 h-3.5 rounded-full bg-slate-200/45 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isCyan
                        ? 'bg-gradient-to-r from-[#67E8F9] via-[#22D3EE] to-[#06B6D4]'
                        : 'bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                    }`}
                    style={{ width: `${barWidthPct}%` }}
                  />
                </div>

                {/* Count & Percentage */}
                <div className="w-20 text-right font-extrabold text-[14px] text-[#243746] tabular-nums shrink-0">
                  {formatVNNumber(item.count)}
                </div>
                <div className="w-16 text-right font-bold text-[13.5px] text-[#243746] tabular-nums shrink-0">
                  {formatVNDecimal(item.sharePct, 1)}%
                </div>
              </button>
            )
          })}
        </div>

        {/* Total Summary Row */}
        <div className="py-3 px-4 rounded-2xl bg-[#E0F7FA]/55 border border-white flex items-center justify-between text-sm font-extrabold text-[#243746]">
          <span>Tổng</span>
          <div className="flex items-center gap-6 tabular-nums">
            <span className="w-20 text-right text-[#06B6D4] text-base">
              {formatVNNumber(metrics.sumTypeCounts)}
            </span>
            <span className="w-16 text-right text-[#243746] text-base">100%</span>
          </div>
        </div>
      </section>

      {/* ==================================================== */}
      {/* 9 & 10. SECTION 05 — DANH SÁCH CHIẾN DỊCH            */}
      {/* ==================================================== */}
      <section className="ref-glass-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-[18px] font-extrabold text-[#243746]">
              Danh sách chiến dịch
            </h2>

          </div>

          {/* Search, Store Selector, Type Selector, Status Selector, Export & Create */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Search campaign name */}
            <div className="relative">
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder="Tìm tên chiến dịch..."
                className="ref-glass-pill rounded-full pl-8 pr-3.5 py-1.5 text-xs font-medium text-[#243746] placeholder:text-[#64748B] w-44 sm:w-52 focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              />
              <span className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="7" strokeWidth="2" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" strokeWidth="2" />
                </svg>
              </span>
            </div>

            {/* Store selector */}
            <div className="relative">
              <select
                value={selectedStoreId !== 'all' ? selectedStoreId : tableStoreFilter}
                onChange={(e) => {
                  const val = e.target.value
                  setTableStoreFilter(val)
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-3.5 pr-7 py-1.5 text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                <option value="all">Tất cả tiệm</option>
                {(chainStoreOptions).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <span className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                ▼
              </span>
            </div>

            {/* Campaign type selector */}
            <div className="relative">
              <select
                value={selectedTypeFilter}
                onChange={(e) => {
                  setSelectedTypeFilter(e.target.value as CampaignTypeKey | 'all')
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-3.5 pr-7 py-1.5 text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                <option value="all">Tất cả loại chiến dịch</option>
                {(Object.values(CHAIN_CAMPAIGN_TYPES).map((t) => ({ key: t.key, label: t.label }))).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
              <span className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                ▼
              </span>
            </div>

            {/* Campaign status selector */}
            <div className="relative">
              <select
                value={tableStatusFilter}
                onChange={(e) => {
                  setTableStatusFilter(e.target.value as CampaignStatusKey | 'all')
                  setCurrentPage(1)
                }}
                className="ref-glass-pill rounded-full pl-3.5 pr-7 py-1.5 text-xs font-bold text-[#243746] appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#22D3EE]"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="draft">Bản nháp</option>
                <option value="scheduled">Đã lên lịch</option>
                <option value="running">Đang chạy</option>
                <option value="paused">Tạm dừng</option>
                <option value="ended">Đã kết thúc</option>
                <option value="cancelled">Đã hủy</option>
              </select>
              <span className="w-3 h-3 text-[#64748B] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                ▼
              </span>
            </div>

            {/* Export Excel / CSV */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="ref-glass-pill px-3 py-1.5 rounded-full text-xs font-bold text-[#243746] hover:text-[#06B6D4] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Xuất Excel</span>
            </button>

            {/* Campaigns are created / edited in the Điểm thưởng module, not here. */}
            <span className="px-3 py-1.5 rounded-full ref-glass-pill text-[#64748B] text-[11px] font-semibold">
              Tạo / sửa chiến dịch trong module Điểm thưởng
            </span>
          </div>
        </div>

        {/* Campaigns Table */}
        <ResponsiveTableContainer>
          <table className="w-full min-w-[920px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 bg-white/35 text-[11px] font-bold text-[#64748B]">
                <th className="py-3.5 px-3 w-10">#</th>
                <th className="py-3.5 px-3 whitespace-nowrap vvp-sticky-col">Tên chiến dịch</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Loại chiến dịch</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Tiệm áp dụng</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Thời gian</th>
                <th
                  onClick={() => handleSort('impressions')}
                  className="py-3.5 px-3 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                >
                  Điều kiện
                </th>
                <th
                  onClick={() => handleSort('clicks')}
                  className="py-3.5 px-3 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                >
                  Mức thưởng
                </th>
                <th
                  onClick={() => handleSort('offersRedeemed')}
                  className="py-3.5 px-3 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                >
                  Lượt thưởng ghi nhận ↕
                </th>
                <th
                  onClick={() => handleSort('attributedTotalRevenueVND')}
                  className="py-3.5 px-3 cursor-pointer hover:text-[#06B6D4] select-none whitespace-nowrap"
                >
                  Xu đã tặng (ghi nhận)
                </th>
                <th className="py-3.5 px-3 whitespace-nowrap">Trạng thái</th>
                <th className="py-3.5 px-3 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {paginatedCampaigns.map((cmp, idx) => {
                const rowNum = (safePage - 1) * pageSize + idx + 1
                const chainRow =
                  chainCampaigns.data?.campaigns.find((c) => c.key === cmp.campaignId) ?? null
                const stMeta = CAMPAIGN_STATUS_META[cmp.status]
                const isSelected = activeCampaignDetail?.campaignId === cmp.campaignId

                return (
                  <tr
                    key={cmp.campaignId}
                    onClick={() => {
                      setDetailCampaignId(cmp.campaignId)
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                    className={`transition cursor-pointer ${
                      isSelected ? 'bg-[#E0F7FA]/65' : 'hover:bg-white/60'
                    }`}
                  >
                    <td className="py-3.5 px-3 font-bold text-[#64748B] tabular-nums">
                      {rowNum}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-[#243746] whitespace-nowrap vvp-sticky-col">
                      {cmp.campaignName}
                    </td>
                    <td className="py-3.5 px-3 text-[#243746] whitespace-nowrap">{cmp.shortTypeLabel}</td>
                    <td className="py-3.5 px-3 text-[#243746] whitespace-nowrap">{cmp.storeName}</td>
                    <td className="py-3.5 px-3 text-[#64748B] tabular-nums whitespace-nowrap">
                      {cmp.periodDisplay}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                      {chainRow ? chainCampaignCondition(chainRow) : '—'}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                      {chainRow ? chainCampaignReward(chainRow) : '—'}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                      {chainRow ? formatVNNumber(chainRow.grants) : '—'}
                    </td>
                    <td className="py-3.5 px-3 font-bold text-[#243746] tabular-nums whitespace-nowrap">
                      {chainRow ? `${formatVNNumber(chainRow.grantedPoints)} xu` : '—'}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-bold text-[11.5px] ${stMeta.badgeText}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${stMeta.dotColor}`} />
                        <span>{cmp.statusLabel}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDetailCampaignId(cmp.campaignId)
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
              {paginatedCampaigns.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-[#64748B]">
                    Chưa có chiến dịch nào khớp với điều kiện lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTableContainer>

        {/* Pagination Footer */}
        <div className="pt-3 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>
            Hiển thị {filteredCampaigns.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{' '}
            {Math.min(safePage * pageSize, filteredCampaigns.length)} của {filteredCampaigns.length} chiến dịch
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
            {(Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1)).map((p) => (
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
      </section>
      </>
      )}
    </div>
  )
}
