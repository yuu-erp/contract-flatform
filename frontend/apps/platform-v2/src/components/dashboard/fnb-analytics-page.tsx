import React, { useEffect, useMemo, useState } from 'react'
import {
  computeFnbAnalyticsData,
  type FnbAnalyticsTabKey,
  type FnbBrandItem,
  type FnbProductItem,
  type FnbStorePerformanceItem,
  formatVnDecimal,
  formatVnNumber,
} from './fnb-mock-data'
import { ChainLoadingCard, ResponsiveTableContainer } from './glass-primitives'
import { toChainFnbData } from './fnb-chain'
import type { ChainTimeframe } from './mock-data'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainAnalytics } from '@/hooks/useChainAnalytics'
import { appPathname, pushAppRoute } from '@/lib/app-url'
import {
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import { STORE_RECORDS } from './growth-mock-data'
import { navigateToGlobalHistory } from './history-mock-data'
import { generateStoreFnBOrders, STORE_REVENUE_RECORDS } from './revenue-mock-data'

function hourWindowStart(label: string) {
  const match = label.match(/(\d{1,2})/)
  return match ? Number(match[1]) : 0
}

/** Share of each hour bucket for the selected metric. Y-scale stays inside the plot. */
function hourlyChartSeries(
  buckets: Array<{
    id: string
    label: string
    shortLabel: string
    sharePercent: number
    revenueMillions: number
    ordersCount: number
  }>,
  metric: 'revenue' | 'orders',
) {
  const orderTotal = buckets.reduce(
    (sum, bucket) => sum + (Number.isFinite(bucket.ordersCount) ? bucket.ordersCount : 0),
    0,
  )
  const values = buckets.map((bucket) => {
    if (metric === 'orders') return orderTotal > 0 ? (bucket.ordersCount / orderTotal) * 100 : 0
    return Number.isFinite(bucket.sharePercent) ? bucket.sharePercent : 0
  })
  const max = values.reduce((best, value) => Math.max(best, value), 0)
  const peakIndex = max > 0 ? values.findIndex((value) => value === max) : -1
  const eveningShare = buckets.reduce(
    (sum, bucket, index) => (hourWindowStart(bucket.shortLabel) >= 15 ? sum + values[index] : sum),
    0,
  )
  return { buckets, values, max, peakIndex, eveningShare }
}

/** Chain revenue is shown in VND grouped by thousands. Mock stays in triệu / tỷ. */
function formatServiceRevenue(amount: number, chain: boolean, unit: 'triệu' | 'tr' | 'tỷ' = 'triệu') {
  if (!Number.isFinite(amount)) return '—'
  if (chain) {
    const vnd = unit === 'tỷ' ? amount * 1_000_000_000 : amount * 1_000_000
    return `${formatVnNumber(vnd)} VND`
  }
  if (unit === 'tỷ') return `${formatVnDecimal(amount, 2)} tỷ`
  if (unit === 'tr') return `${formatVnDecimal(amount, 1)} tr`
  return `${formatVnDecimal(amount, 1)} triệu`
}

interface FnbAnalyticsPageProps {
  initialTab?: FnbAnalyticsTabKey
  onBackToOverview: (sectionId?: string) => void
  filterState: GlobalAnalyticsFilterState
  onFilterChange: (next: GlobalAnalyticsFilterState) => void
  /** On-chain branches in scope; with chainTimeframe set the page reads the chain. */
  chainStores?: ChainStore[]
  chainTimeframe?: ChainTimeframe
}

/** "+12,3%" / "-4,1%" (growth can be negative with chain data). */
const signedPct = (value: number) => `${value >= 0 ? '+' : ''}${formatVnDecimal(value, 1)}%`
const growthArrow = (value: number) => `${value >= 0 ? '↑' : '↓'} ${signedPct(value)}`

type BrandSortField =
  | 'rank'
  | 'ordersWithBrand'
  | 'itemsSold'
  | 'revenueMillions'
  | 'avgBrandSpendPerOrderVnd'
  | 'sharePercent'
  | 'growthPercent'

type StoreSortField = 'rank' | 'fnbRevenueMillions' | 'fnbOrders' | 'avgOrderValueVnd'

export const FnbAnalyticsPage: React.FC<FnbAnalyticsPageProps> = ({
  initialTab = 'services',
  onBackToOverview,
  filterState,
  onFilterChange,
  chainStores,
  chainTimeframe,
}) => {
  const [activeTab, setActiveTab] = useState<FnbAnalyticsTabKey>(() => {
    if (typeof window !== 'undefined') {
      const path = appPathname()
      if (path.includes('/fb/brands')) return 'brands'
      if (path.includes('/fb/services')) return 'services'
    }
    return initialTab
  })

  // Drill-down states
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null)
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null)
  const [catalogModalGroup, setCatalogModalGroup] = useState<'drink' | 'food' | null>(null)

  // Tab 1 interactive states
  const [hourlyMetric, setHourlyMetric] = useState<'revenue' | 'orders'>('revenue')
  const [hoveredHourIndex, setHoveredHourIndex] = useState<number | null>(null)
  const [sessionLinkageAvailable, setSessionLinkageAvailable] = useState<boolean>(true)
  const [costDataAvailable, setCostDataAvailable] = useState<boolean>(true)
  const [drinkSortBy, setDrinkSortBy] = useState<'revenue' | 'quantity'>('revenue')
  const [drinkSearch, setDrinkSearch] = useState<string>('')
  const [foodSortBy, setFoodSortBy] = useState<'revenue' | 'quantity'>('revenue')
  const [foodSearch, setFoodSearch] = useState<string>('')
  const [storeSearch, setStoreSearch] = useState<string>('')
  const [storeRegionFilter, setStoreRegionFilter] = useState<string>('ALL')
  const [storeSortField, setStoreSortField] = useState<StoreSortField>('fnbRevenueMillions')
  const [storeSortAsc, setStoreSortAsc] = useState<boolean>(false)
  const [storePage, setStorePage] = useState<number>(1)

  // Tab 2 interactive states
  const [trendMetric, setTrendMetric] = useState<'revenue' | 'quantity' | 'orders'>('revenue')
  const [hiddenBrandIds, setHiddenBrandIds] = useState<string[]>([])
  const [hoveredTrendIndex, setHoveredTrendIndex] = useState<number | null>(null)
  const [brandSearch, setBrandSearch] = useState<string>('')
  const [brandCategoryFilter, setBrandCategoryFilter] = useState<string>('ALL')
  const [brandSortField, setBrandSortField] = useState<BrandSortField>('revenueMillions')
  const [brandSortAsc, setBrandSortAsc] = useState<boolean>(false)
  const [brandPage, setBrandPage] = useState<number>(1)
  const [coverageMode, setCoverageMode] = useState<'stores' | 'percent'>('stores')

  // Interactive Donut / Ring tooltip states
  const [activeFnbRatioSlice, setActiveFnbRatioSlice] = useState<'drink' | 'food' | null>(null)
  const [activeClockSlice, setActiveClockSlice] = useState<'peak' | 'evening' | 'other' | null>(null)
  const [activeBrandDonutId, setActiveBrandDonutId] = useState<string | null>(null)

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const handleSwitchTab = (tab: FnbAnalyticsTabKey) => {
    setActiveTab(tab)
    setSelectedBrandId(null)
    setSelectedStoreId(null)
    if (typeof window !== 'undefined') {
      const nextPath = tab === 'brands' ? '/fb/brands' : '/fb/services'
      if (appPathname() !== nextPath) {
        pushAppRoute(nextPath)
      }
    }
  }

  // On-chain data (see fnb-chain.ts). Chain mode never shows sample totals while loading.
  const chainMode = chainTimeframe !== undefined
  const chainAnalytics = useChainAnalytics(
    chainStores,
    chainTimeframe ?? '30d',
    filterState.comparePrev,
  )
  // No sample data: until the chain answers (or when it fails) the page shows a status card.
  const chainPending = chainMode && !chainAnalytics.data
  const mockData = useMemo(() => computeFnbAnalyticsData(filterState), [filterState])
  const chainData = useMemo(
    () => (chainAnalytics.data ? toChainFnbData(chainAnalytics.data, mockData) : null),
    [chainAnalytics.data, mockData],
  )
  const isChain = chainData != null
  const data = chainData ?? mockData
  const hourlySeries = useMemo(
    () => hourlyChartSeries(data.hourlyBuckets, hourlyMetric),
    [data.hourlyBuckets, hourlyMetric],
  )
  const hourlyPeak =
    hourlySeries.peakIndex >= 0 ? hourlySeries.buckets[hourlySeries.peakIndex] : null

  const selectedBrand: FnbBrandItem | null = useMemo(
    () => data.brandItems.find((b) => b.id === selectedBrandId) ?? null,
    [data.brandItems, selectedBrandId],
  )

  const selectedStore: FnbStorePerformanceItem | null = useMemo(
    () => data.storePerformances.find((s) => s.storeId === selectedStoreId) ?? null,
    [data.storePerformances, selectedStoreId],
  )

  const activeFilteredStore = useMemo(
    () =>
      filterState.selectedStoreId !== 'all'
        ? STORE_RECORDS.find((s) => s.id === filterState.selectedStoreId) ?? null
        : null,
    [filterState.selectedStoreId],
  )

  // Filtered & sorted Drinks (Tab 1 Section 07)
  const filteredDrinks = useMemo(() => {
    const q = drinkSearch.trim().toLowerCase()
    const list = data.topDrinks.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.brandName.toLowerCase().includes(q),
    )
    return [...list].sort((a, b) =>
      drinkSortBy === 'revenue'
        ? b.revenueMillions - a.revenueMillions
        : b.quantitySold - a.quantitySold,
    )
  }, [data.topDrinks, drinkSearch, drinkSortBy])

  // Filtered & sorted Foods (Tab 1 Section 08)
  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase()
    const list = data.topFoods.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q),
    )
    return [...list].sort((a, b) =>
      foodSortBy === 'revenue'
        ? b.revenueMillions - a.revenueMillions
        : b.quantitySold - a.quantitySold,
    )
  }, [data.topFoods, foodSearch, foodSortBy])

  // Filtered & sorted Stores (Tab 1 Section 11)
  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase()
    const list = data.storePerformances.filter((st) => {
      const matchQuery =
        !q ||
        st.storeName.toLowerCase().includes(q) ||
        st.region.toLowerCase().includes(q)
      const matchRegion = storeRegionFilter === 'ALL' || st.region === storeRegionFilter
      return matchQuery && matchRegion
    })
    return [...list].sort((a, b) => {
      const dir = storeSortAsc ? 1 : -1
      return (a[storeSortField] - b[storeSortField]) * dir
    })
  }, [data.storePerformances, storeSearch, storeRegionFilter, storeSortField, storeSortAsc])

  const storesPerPage = 5
  const totalStorePages = Math.max(1, Math.ceil(filteredStores.length / storesPerPage))
  const paginatedStores = filteredStores.slice(
    (storePage - 1) * storesPerPage,
    storePage * storesPerPage,
  )

  // Filtered & sorted Brands (Tab 2 Section 04)
  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase()
    const list = data.brandItems.filter((b) => {
      const matchQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.categoryType.toLowerCase().includes(q)
      const matchCat = brandCategoryFilter === 'ALL' || b.categoryType === brandCategoryFilter
      return matchQuery && matchCat
    })
    return [...list].sort((a, b) => {
      const dir = brandSortAsc ? 1 : -1
      return (a[brandSortField] - b[brandSortField]) * dir
    })
  }, [data.brandItems, brandSearch, brandCategoryFilter, brandSortField, brandSortAsc])

  const brandsPerPage = 10
  const totalBrandPages = Math.max(1, Math.ceil(filteredBrands.length / brandsPerPage))
  const paginatedBrands = filteredBrands.slice(
    (brandPage - 1) * brandsPerPage,
    brandPage * brandsPerPage,
  )

  const handleExportBrandCsv = () => {
    const headers = [
      'Hang',
      'Thuong hieu',
      'Nhom nganh',
      'So don co san pham thuong hieu',
      'So luong ban',
      'Doanh thu F&B (trieu VND)',
      'Chi tieu TB / don co thuong hieu (VND)',
      'Ty trong (%)',
      'Tang truong (%)',
      'So tiem co ban',
    ]
    const rows = filteredBrands.map((b) => [
      b.rank,
      `"${b.name}"`,
      `"${b.categoryType}"`,
      b.ordersWithBrand,
      b.itemsSold,
      b.revenueMillions,
      b.avgBrandSpendPerOrderVnd,
      b.sharePercent,
      b.growthPercent,
      `${b.activeStores}/${b.totalStores}`,
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vvp-fnb-brands-${filterState.timeframe}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportStoreCsv = () => {
    const headers = [
      'Hang',
      'Ten tiem',
      'Khu vuc',
      'Doanh thu F&B (trieu VND)',
      'So don F&B',
      'Gia tri don TB (VND)',
      'Ty le Do uong (%)',
      'Tang truong (%)',
    ]
    const rows = filteredStores.map((s) => [
      s.rank,
      `"${s.storeName}"`,
      `"${s.region}"`,
      s.fnbRevenueMillions,
      s.fnbOrders,
      s.avgOrderValueVnd,
      s.drinkSharePercent,
      s.growthPercent,
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vvp-fnb-stores-${filterState.timeframe}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const renderProductIcon = (iconType: FnbProductItem['iconType']) => {
    switch (iconType) {
      case 'sting':
      case 'coca':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FFF4E5] border border-[#FFD08A]/70 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#FFAA24]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9 2h6v2l1.5 3v13a2 2 0 01-2 2h-5a2 2 0 01-2-2V7L9 4V2zm1.5 6v10h3V8h-3z" />
            </svg>
          </div>
        )
      case 'pepsi':
      case 'c2':
      case 'juice':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] border border-[#67E8F9]/70 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#06B6D4]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 3h8v2l1 2.5V19a2 2 0 01-2 2H9a2 2 0 01-2-2V7.5L8 5V3zm1.5 5v9h5V8h-5z" />
            </svg>
          </div>
        )
      case 'boba':
      case 'coffee':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] border border-[#22D3EE]/50 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#0891B2]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2l-1 5M7 7h10l-1.2 12.2A2 2 0 0113.8 21h-3.6a2 2 0 01-1.99-1.8L7 7z" strokeLinecap="round" />
              <circle cx="10" cy="17" r="1" fill="currentColor" />
              <circle cx="13.5" cy="17.5" r="1" fill="currentColor" />
              <circle cx="11.8" cy="15" r="1" fill="currentColor" />
            </svg>
          </div>
        )
      case 'noodle':
      case 'rice':
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FFF4E5] border border-[#FFD08A]/70 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#FFAA24]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 11h16a7 7 0 01-7 7h-2a7 7 0 01-7-7zM7 6v3M11 5v4M15 6v3" strokeLinecap="round" />
            </svg>
          </div>
        )
      default:
        return (
          <div className="w-8 h-8 rounded-xl bg-[#FFF4E5] border border-[#FFD08A]/70 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-[#D97706]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 10h14l-1.5 9.5a2 2 0 01-2 1.5h-7a2 2 0 01-2-1.5L5 10zM8 10V6m4 4V5m4 5V6" strokeLinecap="round" />
            </svg>
          </div>
        )
    }
  }

  return (
    <main className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-3 pb-16 space-y-6 relative z-10">
      {/* ===================================================================== */}
      {/* PAGE HEADER & BREADCRUMB                                              */}
      {/* ===================================================================== */}
      <div className="space-y-4">
        {/* Top Row: Breadcrumb + Title + Quick Date Presets */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            {/* Rounded Glass F&B Icon Badge */}
            <div className="w-13 h-13 rounded-2xl ref-glass-card border border-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(6,182,212,0.16)]">
              {activeTab === 'services' ? (
                <svg className="w-7 h-7 text-[#06B6D4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M5 10h14l-1.5 9a2 2 0 01-2 1.7h-7a2 2 0 01-2-1.7L5 10z" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M8 10V6.5a2.5 2.5 0 015 0V10M15 7l2-3" strokeLinecap="round" />
                </svg>
              ) : (
                <svg className="w-7 h-7 text-[#06B6D4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M14 2l-1 5M7 7h10l-1.3 12.2a2 2 0 01-2 1.8h-3.4a2 2 0 01-2-1.8L7 7z" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="10.5" cy="16.5" r="1" fill="currentColor" />
                  <circle cx="13.5" cy="16.5" r="1" fill="currentColor" />
                </svg>
              )}
            </div>

            <div>
              {/* Breadcrumb */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-[#64748B]">
                <button
                  type="button"
                  onClick={() => onBackToOverview('sec-fnb')}
                  className="hover:text-[#06B6D4] transition cursor-pointer"
                >
                  Tổng quan
                </button>
                <span>›</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBrandId(null)
                    setSelectedStoreId(null)
                  }}
                  className="hover:text-[#06B6D4] transition cursor-pointer"
                >
                  Dịch vụ F&amp;B
                </button>
                <span>›</span>
                <span className="text-[#06B6D4] font-bold">
                  {activeTab === 'services' ? 'Dịch vụ F&B' : 'Thương hiệu F&B'}
                </span>
                {selectedBrand && (
                  <>
                    <span>›</span>
                    <span className="text-[#243746] font-bold">{selectedBrand.name}</span>
                  </>
                )}
                {selectedStore && (
                  <>
                    <span>›</span>
                    <span className="text-[#243746] font-bold">{selectedStore.storeName}</span>
                  </>
                )}
                {!selectedStore && activeFilteredStore && (
                  <>
                    <span>›</span>
                    <span className="text-[#FFAA24] font-extrabold">{activeFilteredStore.name}</span>
                  </>
                )}
              </div>

              <h1 className="text-[24px] sm:text-[32px] font-extrabold text-[#243746] tracking-tight leading-tight mt-0.5">
                {selectedBrand
                  ? `Thương hiệu: ${selectedBrand.name}`
                  : selectedStore
                    ? `Chi tiết F&B: ${selectedStore.storeName}`
                    : activeTab === 'services'
                      ? 'Đồ ăn & thức uống (Dịch vụ F&B)'
                      : 'Thương hiệu F&B'}
              </h1>
              <p className="text-[13px] text-[#64748B] font-medium mt-0.5">
                {selectedBrand
                  ? `Phân tích chuyên sâu doanh thu, đơn hàng, độ phủ tiệm và danh mục món của ${selectedBrand.name}`
                  : selectedStore
                    ? `Phân tích hiệu quả vận hành F&B, cơ cấu đồ ăn/đồ uống và khung giờ cao điểm tại ${selectedStore.storeName}`
                    : activeFilteredStore
                      ? `${activeTab === 'services' ? 'Phân tích hiệu quả kinh doanh F&B' : 'Phân tích hiệu quả thương hiệu F&B'} — Đang lọc tiệm: ${activeFilteredStore.name} (${activeFilteredStore.region})`
                      : activeTab === 'services'
                        ? 'Phân tích hiệu quả kinh doanh F&B trên toàn hệ thống'
                        : 'Phân tích hiệu quả theo từng thương hiệu F&B trên hệ thống'}
              </p>
            </div>
          </div>

          {/* Right: Interactive Calendar Selector & Quick Presets (Hôm nay FIRST) */}
          <TopDateFilterBar value={filterState} onChange={onFilterChange} />
        </div>

        {/* Shared Global Filter Bar */}
        <GlobalAnalyticsFilter value={filterState} onChange={onFilterChange} />

        {/* TWO-TAB MODULE SWITCHER: Dịch vụ F&B | Thương hiệu F&B */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="ref-glass-pill p-1.5 rounded-full inline-flex items-center gap-1.5"
            role="tablist"
            aria-label="Chuyển đổi chế độ phân tích Dịch vụ F&B"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'services'}
              onClick={() => handleSwitchTab('services')}
              className={
                activeTab === 'services'
                  ? 'px-6 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[13px] font-extrabold shadow-[0_4px_14px_rgba(6,182,212,0.35)] transition cursor-pointer flex items-center gap-2'
                  : 'px-6 py-2 rounded-full text-[#64748B] hover:text-[#243746] hover:bg-white/60 text-[13px] font-semibold transition cursor-pointer flex items-center gap-2'
              }
            >
              <span>Dịch vụ F&amp;B</span>
              <span
                className={
                  activeTab === 'services'
                    ? 'px-2 py-0.5 rounded-full bg-white/25 text-white text-[10.5px] font-bold'
                    : 'px-2 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[10.5px] font-bold'
                }
              >
                Vận hành
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'brands'}
              onClick={() => handleSwitchTab('brands')}
              className={
                activeTab === 'brands'
                  ? 'px-6 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[13px] font-extrabold shadow-[0_4px_14px_rgba(6,182,212,0.35)] transition cursor-pointer flex items-center gap-2'
                  : 'px-6 py-2 rounded-full text-[#64748B] hover:text-[#243746] hover:bg-white/60 text-[13px] font-semibold transition cursor-pointer flex items-center gap-2'
              }
            >
              <span>Thương hiệu F&amp;B</span>
              <span
                className={
                  activeTab === 'brands'
                    ? 'px-2 py-0.5 rounded-full bg-white/25 text-white text-[10.5px] font-bold'
                    : 'px-2 py-0.5 rounded-full bg-[#FFF4E5] text-[#D97706] text-[10.5px] font-bold'
                }
              >
                {formatVnNumber(data.activeBrandsCount)} thương hiệu
              </span>
            </button>
          </div>

          {(selectedBrand || selectedStore || catalogModalGroup) && (
            <button
              type="button"
              onClick={() => {
                setSelectedBrandId(null)
                setSelectedStoreId(null)
                setCatalogModalGroup(null)
              }}
              className="ref-glass-pill px-4 py-2 rounded-full text-[12px] font-bold text-[#06B6D4] hover:bg-[#E0F7FA] transition flex items-center gap-1.5 cursor-pointer"
            >
              <span>← Quay lại danh sách tổng hợp</span>
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DRILL-DOWN 0: CATALOG GROUP FULL PAGE VIEW                            */}
      {/* ===================================================================== */}
      {chainPending ? (
        <ChainLoadingCard error={chainAnalytics.isError} />
      ) : catalogModalGroup ? (
        <section className="space-y-6">
          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white shadow-[0_14px_34px_rgba(6,182,212,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="px-3 py-1 rounded-full bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] font-extrabold text-xs">
                CHI TIẾT NHÓM DANH MỤC F&amp;B
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#243746] mt-1">
                {catalogModalGroup === 'drink'
                  ? 'Chi tiết toàn bộ nhóm Đồ uống bán chạy'
                  : 'Chi tiết toàn bộ nhóm Đồ ăn bán chạy'}
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B]">
                Thống kê số lượng bán, doanh thu, tỷ trọng đóng góp và tốc độ tăng trưởng theo nhóm món
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCatalogModalGroup(null)}
              className="px-4 py-2.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-xs font-bold shadow-[0_4px_14px_rgba(6,182,212,0.28)] cursor-pointer self-start sm:self-auto"
            >
              ← Quay lại Dịch vụ F&amp;B
            </button>
          </div>

          <div className="ref-glass-card p-6 bg-white/85 backdrop-blur-xl border border-white space-y-4">
            <ResponsiveTableContainer minWidthClass="min-w-[520px]">
              <table className="w-full text-left border-collapse text-[12.5px] min-w-[520px]">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                    <th className="py-2.5 pr-2">#</th>
                    <th className="py-2.5 px-2 vvp-sticky-col">Nhóm món</th>
                    <th className="py-2.5 px-2 text-right">Số lượng bán</th>
                    <th className="py-2.5 px-2 text-right">Doanh thu</th>
                    <th className="py-2.5 px-2 text-right">Tỷ trọng nhóm</th>
                    <th className="py-2.5 pl-2 text-right">Tăng trưởng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {(catalogModalGroup === 'drink'
                    ? data.drinkGroupRanks
                    : data.foodGroupRanks
                  ).map((item) => (
                    <tr key={item.id} className="hover:bg-white/80 transition">
                      <td className="py-3 pr-2 font-bold text-[#06B6D4] whitespace-nowrap">
                        {item.rank}
                      </td>
                      <td className="py-3 px-2 font-bold text-[#243746] vvp-sticky-col whitespace-nowrap">
                        {item.name}
                      </td>
                      <td className="py-3 px-2 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatVnNumber(item.quantitySold)}
                      </td>
                      <td className="py-3 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                        {formatServiceRevenue(item.revenueMillions, isChain)}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap">
                        {formatVnDecimal(item.shareOfGroupPercent, 1)}%
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-[#10B981] tabular-nums whitespace-nowrap">
                        {signedPct(item.growthPercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </div>
        </section>
      ) : selectedBrand ? (
        <div className="space-y-6">
          {/* Brand Summary Header Card */}
          <div className="ref-glass-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-[18px] shadow-md shrink-0"
                style={{ background: selectedBrand.logoBg, color: selectedBrand.logoColor }}
              >
                {selectedBrand.logoText}
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[22px] font-extrabold text-[#243746]">
                    {selectedBrand.name}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold">
                    Hạng #{selectedBrand.rank} toàn hệ thống
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4E5] text-[#D97706] text-[11px] font-bold">
                    {selectedBrand.categoryType}
                  </span>
                </div>
                <p className="text-[12.5px] text-[#64748B] mt-1">
                  Độ phủ hiện tại:{' '}
                  <strong className="text-[#243746]">
                    {selectedBrand.activeStores} / {selectedBrand.totalStores} tiệm
                  </strong>{' '}
                  ({formatVnDecimal(selectedBrand.coveragePercent, 1)}%) • Đóng góp{' '}
                  <strong className="text-[#06B6D4]">
                    {formatVnDecimal(selectedBrand.sharePercent, 1)}%
                  </strong>{' '}
                  tổng doanh thu F&amp;B
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'fnb',
                    sourceLabel: `Dịch vụ F&B • ${selectedBrand.name}`,
                    category: 'fnb_order',
                    searchQuery: selectedBrand.name,
                  })
                }
                className="ref-glass-pill px-4 py-2 rounded-full text-[12px] font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
              >
                Xem đơn hàng trong Lịch sử →
              </button>
              <button
                type="button"
                onClick={() => setSelectedBrandId(null)}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12px] font-bold shadow-sm cursor-pointer"
              >
                Đóng chi tiết thương hiệu
              </button>
            </div>
          </div>

          {/* 6 KPI Cards for Brand Detail */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Doanh thu thương hiệu
              </span>
              <div className="text-[28px] font-extrabold text-[#243746] mt-1 tabular-nums">
                {formatVnDecimal(selectedBrand.revenueMillions, 1)} triệu
              </div>
              <div className="text-[12px] font-bold text-[#10B981] mt-1">
                {growthArrow(selectedBrand.growthPercent)} so với kỳ trước
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Số đơn có sản phẩm thương hiệu
              </span>
              <div className="text-[28px] font-extrabold text-[#243746] mt-1 tabular-nums">
                {formatVnNumber(selectedBrand.ordersWithBrand)} đơn
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                Đơn đa thương hiệu được ghi nhận cho từng thương hiệu tham gia
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Số lượng sản phẩm đã bán
              </span>
              <div className="text-[28px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                {formatVnNumber(selectedBrand.itemsSold)} SP
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                Trung bình{' '}
                {formatVnDecimal(
                  selectedBrand.itemsSold / Math.max(1, selectedBrand.ordersWithBrand),
                  2,
                )}{' '}
                SP / đơn có thương hiệu
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Chi tiêu TB thương hiệu / đơn
              </span>
              <div className="text-[28px] font-extrabold text-[#FFAA24] mt-1 tabular-nums">
                {formatVnNumber(selectedBrand.avgBrandSpendPerOrderVnd)}đ
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                = Doanh thu thương hiệu / Số đơn có thương hiệu
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Thị phần trong F&amp;B
              </span>
              <div className="text-[28px] font-extrabold text-[#243746] mt-1 tabular-nums">
                {formatVnDecimal(selectedBrand.sharePercent, 1)}%
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                Trên tổng doanh thu F&amp;B ({data.totalFnbRevenueFormatted})
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">
                Độ phủ tiệm đang bán
              </span>
              <div className="text-[28px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                {selectedBrand.activeStores} / {selectedBrand.totalStores} tiệm
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                Tỷ lệ độ phủ đạt {formatVnDecimal(selectedBrand.coveragePercent, 1)}% toàn mạng lưới
              </div>
            </div>
          </div>

          {/* Brand Top SKUs & Hourly Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 ref-glass-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Danh sách sản phẩm thuộc thương hiệu {selectedBrand.name}
                </h3>
                <span className="text-[11.5px] font-semibold text-[#64748B]">
                  {selectedBrand.topSkus.length} SKU chủ lực
                </span>
              </div>
              <ResponsiveTableContainer minWidthClass="min-w-[580px]">
                <table className="w-full text-left border-collapse min-w-[580px]">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11.5px] font-bold text-[#64748B] whitespace-nowrap">
                      <th className="py-2.5 pr-3 vvp-sticky-col">Sản phẩm (SKU)</th>
                      <th className="py-2.5 px-3">Nhóm</th>
                      <th className="py-2.5 px-3 text-right">Đơn giá</th>
                      <th className="py-2.5 px-3 text-right">SL bán</th>
                      <th className="py-2.5 px-3 text-right">Doanh thu</th>
                      <th className="py-2.5 pl-3 text-right">Tăng trưởng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 text-[12.5px]">
                    {selectedBrand.topSkus.map((sku) => (
                      <tr key={sku.skuId} className="hover:bg-white/50">
                        <td className="py-3 pr-3 font-bold text-[#243746] vvp-sticky-col whitespace-nowrap">
                          {sku.name}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={
                              sku.category === 'Đồ uống'
                                ? 'px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold'
                                : 'px-2.5 py-0.5 rounded-full bg-[#FFF4E5] text-[#D97706] text-[11px] font-bold'
                            }
                          >
                            {sku.category}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatVnNumber(sku.unitPriceVnd)}đ
                        </td>
                        <td className="py-3 px-3 text-right font-bold tabular-nums text-[#243746] whitespace-nowrap">
                          {formatVnNumber(sku.quantitySold)}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold tabular-nums text-[#06B6D4] whitespace-nowrap">
                          {formatVnDecimal(sku.revenueMillions, 1)} triệu
                        </td>
                        <td
                          className={`py-3 pl-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            sku.growthPercent >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {sku.growthPercent >= 0 ? '+' : ''}
                          {formatVnDecimal(sku.growthPercent, 1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTableContainer>
            </div>

            <div className="lg:col-span-5 ref-glass-card p-5 space-y-4">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Phân bổ khung giờ tiêu thụ &amp; Top tiệm bán tốt nhất
              </h3>
              <div className="space-y-3">
                {selectedBrand.hourlyMix.map((hm) => (
                  <div key={hm.window} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-[#243746]">{hm.window}</span>
                      <span className="font-bold text-[#06B6D4] tabular-nums">
                        {formatVnDecimal(hm.sharePercent, 1)}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#E2F2F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                        style={{ width: `${hm.sharePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200/60 space-y-2.5">
                <div className="text-[12.5px] font-bold text-[#243746]">
                  Top tiệm doanh thu cao nhất của {selectedBrand.name}
                </div>
                {selectedBrand.topStoresForBrand.map((st, idx) => (
                  <div
                    key={st.storeId}
                    className="p-3 rounded-xl bg-white/60 border border-white flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-[#FFF4E5] text-[#D97706] font-extrabold text-[11px] flex items-center justify-center">
                        #{idx + 1}
                      </span>
                      <div>
                        <div className="text-[12.5px] font-bold text-[#243746]">
                          {st.storeName}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {st.region} • {formatVnNumber(st.ordersCount)} đơn
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[13px] font-extrabold text-[#06B6D4] tabular-nums">
                        {formatVnDecimal(st.revenueMillions, 1)} triệu
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {formatVnDecimal(st.shareOfBrandPercent, 1)}% thương hiệu
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : selectedStore ? (
        /* ===================================================================== */
        /* DRILL-DOWN 2: STORE F&B DETAIL VIEW                                   */
        /* ===================================================================== */
        <div className="space-y-6">
          <div className="ref-glass-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#22D3EE] to-[#06B6D4] text-white font-extrabold text-[18px] flex items-center justify-center shadow-md">
                #{selectedStore.rank}
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[22px] font-extrabold text-[#243746]">
                    {selectedStore.storeName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold">
                    {selectedStore.region}
                  </span>
                </div>
                <p className="text-[12.5px] text-[#64748B] mt-1">
                  Khung giờ cao điểm F&amp;B:{' '}
                  <strong className="text-[#243746]">{selectedStore.peakHourWindow}</strong> • Tỷ lệ
                  Đồ uống {formatVnDecimal(selectedStore.drinkSharePercent, 1)}% / Đồ ăn{' '}
                  {formatVnDecimal(selectedStore.foodSharePercent, 1)}%
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'fnb',
                    sourceLabel: `Dịch vụ F&B • ${selectedStore.storeName}`,
                    category: 'fnb_order',
                    searchQuery: selectedStore.storeName,
                  })
                }
                className="ref-glass-pill px-4 py-2 rounded-full text-[12px] font-extrabold text-[#06B6D4] hover:bg-[#E0F7FA] transition cursor-pointer"
              >
                Xem đơn hàng F&amp;B của tiệm →
              </button>
              <button
                type="button"
                onClick={() => setSelectedStoreId(null)}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12px] font-bold shadow-sm cursor-pointer"
              >
                Đóng chi tiết tiệm
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">Doanh thu F&amp;B tiệm</span>
              <div className="text-[26px] font-extrabold text-[#243746] mt-1 tabular-nums">
                {formatServiceRevenue(selectedStore.fnbRevenueMillions, isChain)}
              </div>
              <div className="text-[12px] font-bold text-[#10B981] mt-1">
                {growthArrow(selectedStore.growthPercent)} so với kỳ trước
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">Số đơn F&amp;B hoàn tất</span>
              <div className="text-[26px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                {formatVnNumber(selectedStore.fnbOrders)} đơn
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                {formatVnNumber(selectedStore.itemsSold)} sản phẩm đã phục vụ
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">Giá trị đơn trung bình</span>
              <div className="text-[26px] font-extrabold text-[#FFAA24] mt-1 tabular-nums">
                {formatVnNumber(selectedStore.avgOrderValueVnd)}đ
              </div>
              <div className="text-[11.5px] text-[#64748B] mt-1">
                = Doanh thu F&amp;B / Số đơn hoàn tất
              </div>
            </div>

            <div className="ref-glass-card p-5">
              <span className="text-[12px] font-semibold text-[#64748B]">Cơ cấu Đồ uống / Đồ ăn</span>
              <div className="text-[24px] font-extrabold text-[#243746] mt-1 tabular-nums">
                {formatVnDecimal(selectedStore.drinkSharePercent, 1)}% /{' '}
                {formatVnDecimal(selectedStore.foodSharePercent, 1)}%
              </div>
              <div className="w-full h-2 rounded-full bg-[#FFF4E5] overflow-hidden mt-2 flex">
                <div
                  className="h-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                  style={{ width: `${selectedStore.drinkSharePercent}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                  style={{ width: `${selectedStore.foodSharePercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="ref-glass-card p-5 space-y-3.5">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Top món bán chạy tại {selectedStore.storeName}
              </h3>
              <div className="space-y-2.5">
                {selectedStore.topProducts.map((prd, i) => (
                  <div
                    key={prd.name}
                    className="p-3 rounded-xl bg-white/60 border border-white flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-extrabold text-[11px] flex items-center justify-center">
                        {i + 1}
                      </span>
                      <div>
                        <div className="text-[13px] font-bold text-[#243746]">{prd.name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {prd.category} • {formatVnNumber(prd.quantity)} phần
                        </div>
                      </div>
                    </div>
                    <div className="text-[13.5px] font-extrabold text-[#06B6D4] tabular-nums">
                      {formatServiceRevenue(prd.revenueMillions, isChain)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="ref-glass-card p-5 space-y-3.5">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Doanh thu theo khung giờ &amp; Thương hiệu dẫn đầu tại tiệm
              </h3>
              <div className="space-y-2.5">
                {selectedStore.hourlyDistribution.map((hd) => (
                  <div key={hd.slot} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-[#243746]">{hd.slot}</span>
                      <span className="font-bold text-[#06B6D4] tabular-nums">
                        {formatServiceRevenue(hd.revenueMillions, isChain)} ({hd.sharePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#E2F2F8] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                        style={{ width: `${hd.sharePercent * 2.5}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Clickable Recent F&B Orders for this Store */}
          <div className="ref-glass-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Đơn hàng F&amp;B phát sinh tại {selectedStore.storeName}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Nhấn vào đơn hàng bất kỳ để mở Chi tiết đơn hàng trong Lịch sử / Đơn hàng F&amp;B
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'fnb',
                    sourceSubTab: activeTab,
                    sourceLabel: `Dịch vụ F&B • ${selectedStore.storeName}`,
                    category: 'fnb_order',
                  })
                }
                className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0891B2] cursor-pointer"
              >
                Xem tất cả đơn F&amp;B →
              </button>
            </div>

            <ResponsiveTableContainer minWidthClass="min-w-[760px]">
              <table className="w-full text-left border-collapse text-xs min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Mã đơn</th>
                    <th className="py-2.5 px-3">Khách hàng / Máy</th>
                    <th className="py-2.5 px-3">Sản phẩm F&amp;B</th>
                    <th className="py-2.5 px-3 text-right">Giá trị đơn</th>
                    <th className="py-2.5 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {isChain && (
                    <tr>
                      <td colSpan={10} className="py-4 px-3 text-center text-[#64748B] font-semibold">
                        — Chưa có danh sách đơn F&amp;B trên chuỗi
                      </td>
                    </tr>
                  )}
                  {(isChain
                    ? []
                    : generateStoreFnBOrders(
                        STORE_REVENUE_RECORDS.find((s) => s.storeId === selectedStore.storeId) ??
                          STORE_REVENUE_RECORDS[0],
                      )
                  ).map((ord) => (
                    <tr
                      key={ord.orderId}
                      onClick={() =>
                        navigateToGlobalHistory({
                          sourceModule: 'fnb',
                          sourceSubTab: activeTab,
                          sourceLabel: `Dịch vụ F&B • ${selectedStore.storeName}`,
                          category: 'fnb_order',
                          recordId: ord.orderId,
                          accountId: ord.accountCode,
                          deviceId: ord.deviceCode,
                        })
                      }
                      className="hover:bg-white/65 transition cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono font-extrabold text-[#06B6D4]">
                        {ord.orderId}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-[#243746]">{ord.customerName}</span>{' '}
                        <span className="font-mono text-[#64748B]">({ord.deviceCode})</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#243746]">
                        {ord.itemsSummary}
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#FFAA24] tabular-nums">
                        {formatVnNumber(ord.netRevenueVND || ord.grossAmountVND)} đ
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                          Xem đơn →
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </div>
        </div>
      ) : activeTab === 'services' ? (
        /* ===================================================================== */
        /* TAB 1 — DỊCH VỤ F&B (OPERATIONS ANALYTICS)                            */
        /* ===================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — PRIMARY F&B KPI ROW (4 CARDS) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Tổng doanh thu F&B */}
            <div className="ref-glass-card p-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <rect x="3" y="6" width="18" height="13" rx="2.5" />
                  <path d="M3 10h18M7 15h4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[12px] font-bold text-[#243746] block">
                  Tổng doanh thu F&amp;B
                </span>
                <div
                  className={`font-extrabold text-[#06B6D4] leading-tight mt-1 tabular-nums ${isChain ? 'text-[20px] xl:text-[24px]' : 'text-[28px]'}`}
                >
                  {data.totalFnbRevenueFormatted}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-[12px]">
                  <span className="text-[#10B981] font-bold">
                    {growthArrow(data.totalFnbRevenueGrowth)}
                  </span>
                  <span className="text-[#64748B] text-[11px]">kỳ đã chọn</span>
                </div>
              </div>
            </div>

            {/* KPI 2: Doanh thu F&B hôm nay */}
            <div className="ref-glass-card p-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#0891B2] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="17" rx="2.5" />
                  <path d="M8 2.5v3M16 2.5v3M3 9.5h18" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[12px] font-bold text-[#243746] block">
                  Doanh thu F&amp;B hôm nay
                </span>
                <div
                  className={`font-extrabold text-[#0891B2] leading-tight mt-1 tabular-nums ${isChain ? 'text-[20px] xl:text-[24px]' : 'text-[28px]'}`}
                >
                  {data.todayFnbRevenueFormatted}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-[12px]">
                  <span className="text-[#10B981] font-bold">
                    {growthArrow(data.todayFnbRevenueGrowth)}
                  </span>
                  <span className="text-[#64748B] text-[11px]">so với hôm qua</span>
                </div>
              </div>
            </div>

            {/* KPI 3: Doanh thu F&B trung bình / tiệm */}
            <div className="ref-glass-card p-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path d="M3 9l1.5-5h15L21 9M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9M9 14h6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[12px] font-bold text-[#243746] block">
                  Doanh thu F&amp;B TB / tiệm
                </span>
                <div
                  className={`font-extrabold text-[#06B6D4] leading-tight mt-1 tabular-nums ${isChain ? 'text-[20px] xl:text-[24px]' : 'text-[28px]'}`}
                >
                  {data.avgStoreFnbRevenueFormatted}
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-[12px]">
                  <span className="text-[#10B981] font-bold">
                    {growthArrow(data.avgStoreFnbRevenueGrowth)}
                  </span>
                  <span className="text-[#64748B] text-[11px]">
                    ({data.activeStoresCount} tiệm)
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 4: Số đơn F&B */}
            <div className="ref-glass-card p-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF4E5] border border-[#FFD08A]/70 text-[#FFAA24] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[12px] font-bold text-[#243746] block">Số đơn F&amp;B</span>
                <div className="text-[28px] font-extrabold text-[#FFAA24] leading-tight mt-1 tabular-nums">
                  {data.completedOrdersFormatted}{' '}
                  <span className="text-[16px] font-bold">đơn</span>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 text-[12px]">
                  <span className="text-[#10B981] font-bold">
                    {growthArrow(data.completedOrdersGrowth)}
                  </span>
                  <span className="text-[#64748B] text-[11px]">đơn hoàn tất</span>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 02 — OPERATIONAL BREAKDOWN ROW (4 CARDS) */}
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
            {/* Card A: Số sản phẩm đã bán */}
            <div className="lg:col-span-3 ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <span className="text-[13px] font-bold text-[#243746] block">
                  Số sản phẩm đã bán
                </span>
                <div className="text-[30px] font-extrabold text-[#06B6D4] leading-tight mt-1.5 tabular-nums">
                  {data.totalItemsSoldFormatted}
                </div>
                <span className="text-[13px] font-bold text-[#0891B2] block">sản phẩm</span>
              </div>

              {/* Clean Cyan-Orange F&B Basket SVG Illustration */}
              <div className="mt-3 flex items-center justify-center">
                <svg viewBox="0 0 160 95" className="w-36 h-22">
                  <defs>
                    <linearGradient id="basketCyan" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#67E8F9" />
                      <stop offset="100%" stopColor="#06B6D4" />
                    </linearGradient>
                    <linearGradient id="bottleOrange" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFD08A" />
                      <stop offset="100%" stopColor="#FFAA24" />
                    </linearGradient>
                  </defs>
                  <ellipse cx="80" cy="84" rx="58" ry="8" fill="#E0F7FA" />
                  {/* Bottles inside basket */}
                  <rect x="46" y="18" width="18" height="42" rx="6" fill="url(#basketCyan)" />
                  <rect x="71" y="12" width="20" height="48" rx="6" fill="url(#bottleOrange)" />
                  <rect x="96" y="22" width="18" height="38" rx="6" fill="#22D3EE" />
                  {/* Basket body */}
                  <path
                    d="M28 46h104l-12 34a6 6 0 01-5.6 4H45.6a6 6 0 01-5.6-4L28 46z"
                    fill="url(#basketCyan)"
                    opacity="0.88"
                  />
                  <rect x="24" y="42" width="112" height="7" rx="3.5" fill="#0891B2" />
                  {/* Basket slots */}
                  <line x1="54" y1="54" x2="58" y2="74" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="80" y1="54" x2="80" y2="74" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="106" y1="54" x2="102" y2="74" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </div>
            </div>

            {/* Card B: Giá trị đơn trung bình */}
            <div className="lg:col-span-3 ref-glass-card p-5 flex flex-col justify-between">
              <div>
                <span className="text-[13px] font-bold text-[#243746] block">
                  Giá trị đơn trung bình
                </span>
                <div className="text-[30px] font-extrabold text-[#0891B2] leading-tight mt-1.5 tabular-nums">
                  {data.avgOrderValueFormatted}
                </div>
                <span className="text-[11.5px] text-[#64748B] block mt-0.5">
                  = Doanh thu F&amp;B / Số đơn hoàn tất
                </span>
              </div>

              {/* Circular Receipt Ring Indicator */}
              <div className="mt-3 flex items-center justify-center">
                <div className="relative w-24 h-24 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" fill="none" stroke="#E0F7FA" strokeWidth="12" />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="12"
                      strokeDasharray="175 238.7"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-[#06B6D4]">
                    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
                      <path d="M9 12h6m-6 4h4m5 5l-3-1.5L12 21l-3-1.5L6 21V4a1 1 0 011-1h10a1 1 0 011 1v17z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Card C: Doanh thu F&B theo đơn vị (Đồ uống vs Đồ ăn summing to 100%) */}
            <div className="lg:col-span-3 ref-glass-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#243746]">
                  Doanh thu F&amp;B theo nhóm
                </span>
                <span className="text-[11px] font-semibold text-[#64748B]">Tổng: 100%</span>
              </div>

              <div className="space-y-4 my-auto pt-2">
                {/* Row 1: Doanh thu đồ uống (60.5%) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-bold text-[#243746] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                      Doanh thu đồ uống
                    </span>
                    <span className="font-extrabold text-[#06B6D4] tabular-nums">
                      {formatServiceRevenue(data.drinkRevenueBillions, isChain, 'tỷ')}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#E0F7FA] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#67E8F9] to-[#06B6D4]"
                      style={{ width: `${data.drinkSharePercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>Pha chế &amp; đóng chai</span>
                    <span className="font-bold text-[#06B6D4] tabular-nums">
                      {formatVnDecimal(data.drinkSharePercent, 1)}%
                    </span>
                  </div>
                </div>

                {/* Row 2: Doanh thu đồ ăn (39.5%) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-bold text-[#243746] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                      Doanh thu đồ ăn
                    </span>
                    <span className="font-extrabold text-[#D97706] tabular-nums">
                      {formatServiceRevenue(data.foodRevenueBillions, isChain, 'tỷ')}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#FFF4E5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                      style={{ width: `${data.foodSharePercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>Món chính, ăn nhanh &amp; combo</span>
                    <span className="font-bold text-[#D97706] tabular-nums">
                      {formatVnDecimal(data.foodSharePercent, 1)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card D: Tỷ lệ đồ ăn đồ uống trong F&B */}
            <div className="lg:col-span-3 ref-glass-card p-5 flex flex-col items-center justify-between">
              <span className="text-[13px] font-bold text-[#243746] self-start">
                Tỷ lệ đồ ăn đồ uống trong F&amp;B
              </span>

              <div className="relative w-32 h-32 flex items-center justify-center my-1">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#FFF4E5" strokeWidth="11" />
                  {/* Drink 60.5% arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth={activeFnbRatioSlice === 'drink' ? '14' : '11'}
                    strokeDasharray={`${((data.drinkSharePercent || 0) / 100) * 238.76} 238.76`}
                    strokeLinecap="round"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveFnbRatioSlice('drink')}
                    onMouseLeave={() => setActiveFnbRatioSlice(null)}
                    onClick={() =>
                      setActiveFnbRatioSlice((prev) => (prev === 'drink' ? null : 'drink'))
                    }
                  />
                  {/* Food 39.5% arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#FFAA24"
                    strokeWidth={activeFnbRatioSlice === 'food' ? '14' : '11'}
                    strokeDasharray={`${((data.foodSharePercent || 0) / 100) * 238.76} 238.76`}
                    strokeDashoffset={`-${((data.drinkSharePercent || 0) / 100) * 238.76}`}
                    strokeLinecap="round"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setActiveFnbRatioSlice('food')}
                    onMouseLeave={() => setActiveFnbRatioSlice(null)}
                    onClick={() =>
                      setActiveFnbRatioSlice((prev) => (prev === 'food' ? null : 'food'))
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  {activeFnbRatioSlice === 'food' ? (
                    <>
                      <span className="text-[18px] font-extrabold text-[#D97706] leading-none tabular-nums">
                        {formatVnDecimal(data.foodSharePercent, 1)}%
                      </span>
                      <span className="text-[11px] font-bold text-[#243746] mt-0.5">Đồ ăn</span>
                      <span className="text-[10px] font-extrabold text-[#D97706] tabular-nums">
                        {formatServiceRevenue(data.foodRevenueBillions, isChain, 'tỷ')}
                      </span>
                    </>
                  ) : activeFnbRatioSlice === 'drink' ? (
                    <>
                      <span className="text-[18px] font-extrabold text-[#06B6D4] leading-none tabular-nums">
                        {formatVnDecimal(data.drinkSharePercent, 1)}%
                      </span>
                      <span className="text-[11px] font-bold text-[#243746] mt-0.5">Đồ uống</span>
                      <span className="text-[10px] font-extrabold text-[#06B6D4] tabular-nums">
                        {formatServiceRevenue(data.drinkRevenueBillions, isChain, 'tỷ')}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[20px] font-extrabold text-[#06B6D4] leading-none tabular-nums">
                        {formatVnDecimal(data.drinkSharePercent, 1)}%
                      </span>
                      <span className="text-[11px] font-bold text-[#243746] mt-0.5">Đồ uống</span>
                      <span className="text-[10.5px] font-bold text-[#D97706] tabular-nums">
                        {formatVnDecimal(data.foodSharePercent, 1)}% Đồ ăn
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-4 text-[11.5px] font-semibold text-[#243746]">
                <button
                  type="button"
                  onClick={() =>
                    setActiveFnbRatioSlice((prev) => (prev === 'drink' ? null : 'drink'))
                  }
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                  <span>{isChain ? 'Đồ uống (—)' : 'Đồ uống (60,5%)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveFnbRatioSlice((prev) => (prev === 'food' ? null : 'food'))
                  }
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAA24]" />
                  <span>{isChain ? 'Đồ ăn (—)' : 'Đồ ăn (39,5%)'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* SECTION 03 — SALES EFFICIENCY ROW */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Card A: Số đơn trung bình mỗi phiên chơi */}
            <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[12.5px] font-bold text-[#243746] block">
                      Số đơn TB mỗi phiên chơi
                    </span>
                    {sessionLinkageAvailable ? (
                      <div className="text-[28px] font-extrabold text-[#06B6D4] leading-tight tabular-nums">
                        {formatVnDecimal(data.ordersPerGamingSession, 2)}{' '}
                        <span className="text-[15px] font-bold text-[#243746]">đơn/phiên</span>
                      </div>
                    ) : (
                      <div className="text-[18px] font-extrabold text-[#64748B] mt-1">
                        Chưa đủ dữ liệu liên kết phiên
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSessionLinkageAvailable((v) => !v)}
                  className="px-2.5 py-1 rounded-full bg-white/80 border border-slate-200 text-[10.5px] font-bold text-[#64748B] hover:text-[#06B6D4] transition cursor-pointer"
                  title="Kiểm thử trạng thái dữ liệu liên kết phiên chơi"
                >
                  {sessionLinkageAvailable ? 'Đã đồng bộ phiên' : 'Mô phỏng thiếu liên kết'}
                </button>
              </div>

              {/* 12 Person Silhouette Icons Indicator */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  {Array.from({ length: 12 }).map((_, idx) => {
                    const isActive = sessionLinkageAvailable && idx < 7
                    return (
                      <svg
                        key={idx}
                        viewBox="0 0 24 36"
                        className={`w-6 h-9 transition ${
                          isActive ? 'text-[#06B6D4]' : 'text-[#CBD5E1]'
                        }`}
                        fill="currentColor"
                      >
                        <circle cx="12" cy="7" r="4.5" />
                        <path d="M6 14h12a2 2 0 012 2v8h-2.5v10h-3v-9h-1v9h-3V24H6v-8a2 2 0 012-2z" />
                      </svg>
                    )
                  })}
                </div>
                <p className="text-[11.5px] text-[#64748B]">
                  {sessionLinkageAvailable ? (
                    <>
                      Ghi nhận{' '}
                      <strong className="text-[#243746]">
                        {formatVnNumber(data.linkedFnbOrders)} đơn F&amp;B
                      </strong>{' '}
                      trên{' '}
                      <strong className="text-[#243746]">
                        {formatVnNumber(data.eligibleGamingSessions)} phiên chơi hợp lệ
                      </strong>
                    </>
                  ) : (
                    'Hệ thống hiển thị "Chưa đủ dữ liệu" khi tiệm chưa bật đồng bộ mã phiên máy trạm với POS F&B.'
                  )}
                </p>
              </div>
            </div>

            {/* Card B: Hiệu quả tăng so với kỳ trước */}
            <div className="lg:col-span-7 ref-glass-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex-1 w-full space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-extrabold text-[#243746]">
                    Hiệu quả tăng so với kỳ trước
                  </span>
                  {filterState.comparePrev && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold">
                      Đang bật so sánh kỳ trước
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Delta 1: Doanh thu F&B */}
                  <div className="p-3 rounded-2xl bg-white/65 border border-white flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V6m0 12v-2" strokeLinecap="round" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-[#64748B] block">
                        Chênh lệch Doanh thu F&amp;B
                      </span>
                      <div className="text-[15px] font-extrabold text-[#06B6D4] tabular-nums">
                        {data.prevComparison.revenueDeltaFormatted}{' '}
                        <span className="text-[11.5px] text-[#10B981]">
                          ({signedPct(data.prevComparison.revenueGrowthPercent)})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delta 2: Số đơn F&B */}
                  <div className="p-3 rounded-2xl bg-white/65 border border-white flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FFF4E5] text-[#FFAA24] flex items-center justify-center shrink-0">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2" strokeLinecap="round" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-[#64748B] block">
                        Chênh lệch Số đơn F&amp;B
                      </span>
                      <div className="text-[15px] font-extrabold text-[#10B981] tabular-nums">
                        {data.prevComparison.ordersDeltaFormatted}{' '}
                        <span className="text-[11.5px]">
                          ({signedPct(data.prevComparison.ordersGrowthPercent)})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delta 3: Giá trị đơn TB */}
                  <div className="p-3 rounded-2xl bg-white/65 border border-white flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] text-[#0891B2] flex items-center justify-center shrink-0">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-[#64748B] block">
                        Tăng trưởng Giá trị đơn TB
                      </span>
                      <div className="text-[15px] font-extrabold text-[#243746] tabular-nums">
                        {data.prevComparison.aovDeltaFormatted}{' '}
                        <span className="text-[11.5px] text-[#10B981]">
                          ({signedPct(data.prevComparison.aovGrowthPercent)})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Delta 4: Sản lượng bán */}
                  <div className="p-3 rounded-2xl bg-white/65 border border-white flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-[#64748B] block">
                        Chênh lệch Sản lượng bán
                      </span>
                      <div className="text-[15px] font-extrabold text-[#10B981] tabular-nums">
                        {data.prevComparison.itemsDeltaFormatted}{' '}
                        <span className="text-[11.5px]">
                          ({signedPct(data.prevComparison.itemsGrowthPercent)})
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Analytics Clipboard Graphic */}
              <div className="hidden xl:flex w-32 h-32 items-center justify-center shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full">
                  <rect x="16" y="34" width="16" height="62" rx="4" fill="#BAE6FD" />
                  <rect x="38" y="20" width="16" height="76" rx="4" fill="#67E8F9" />
                  <rect x="60" y="12" width="38" height="84" rx="8" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2" />
                  <rect x="70" y="8" width="18" height="8" rx="3" fill="#22D3EE" />
                  <line x1="68" y1="28" x2="90" y2="28" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="68" y1="40" x2="88" y2="40" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="68" y1="52" x2="84" y2="52" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="94" cy="86" r="14" fill="#06B6D4" />
                  <path d="M88 86l4 4 8-8" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          </section>

          {/* SECTION 04 — F&B ADVANCED CATEGORY ANALYSIS */}
          <section className="space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#22D3EE] to-[#06B6D4] text-white flex items-center justify-center shadow-sm">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path d="M4 6h16M4 12h16M4 18h10" strokeLinecap="round" />
                </svg>
              </div>
              <div>
                <h2 className="text-[19px] font-extrabold text-[#243746] leading-tight">
                  F&amp;B
                </h2>
                <p className="text-[12px] text-[#64748B] font-medium">Phân tích nâng cao</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left Card: Loại món đóng góp doanh thu F&B */}
              <div className="lg:col-span-6 ref-glass-card p-5 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13.5px] font-extrabold text-[#243746] uppercase tracking-wide">
                    Loại món đóng góp doanh thu F&amp;B
                  </h3>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    Tổng: {data.totalFnbRevenueFormatted} (100%)
                  </span>
                </div>

                <div className="space-y-3.5">
                  {data.categoryContributions.map((cat) => {
                    const maxRev = data.categoryContributions[0]?.revenueMillions || 1
                    const barWidth = Math.max(18, Math.round((cat.revenueMillions / maxRev) * 100))
                    const isTop = cat.rank === 1
                    return (
                      <div key={cat.id} className="flex items-center gap-3">
                        <span
                          className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                            isTop
                              ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white shadow-xs'
                              : 'bg-[#E0F7FA] text-[#06B6D4]'
                          }`}
                        >
                          {cat.rank}
                        </span>
                        <div className="w-40 sm:w-48 shrink-0">
                          <div className="text-[12.5px] font-bold text-[#243746] truncate">
                            {cat.name}
                          </div>
                          <div className="text-[10.5px] text-[#64748B]">
                            {formatVnDecimal(cat.sharePercent, 1)}% tỷ trọng
                          </div>
                        </div>
                        <div className="flex-1 h-2.5 rounded-full bg-[#E2F2F8] overflow-hidden">
                          <div
                            className={
                              isTop
                                ? 'h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                                : 'h-full rounded-full bg-gradient-to-r from-[#67E8F9] to-[#06B6D4]'
                            }
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <div
                          className={`w-24 text-right text-[12.5px] font-extrabold tabular-nums shrink-0 ${
                            isTop ? 'text-[#D97706]' : 'text-[#06B6D4]'
                          }`}
                        >
                          {formatServiceRevenue(cat.revenueMillions, isChain)}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Bottom Highlight Callout */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#E0F7FA]/90 to-[#FFF4E5]/80 border border-white flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M5 4a1 1 0 011-1h12a1 1 0 011 1v1h2a1 1 0 011 1v2a5 5 0 01-4.25 4.94A6.01 6.01 0 0113 16.91V19h3a1 1 0 110 2H8a1 1 0 110-2h3v-2.09a6.01 6.01 0 01-4.75-3.97A5 5 0 012 8V6a1 1 0 011-1h2V4z" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-[#64748B] block">
                      Sản phẩm doanh thu cao nhất
                    </span>
                    <div className="text-[15px] font-extrabold text-[#06B6D4]">
                      {data.topRevenueProductCallout.name} –{' '}
                      {formatServiceRevenue(data.topRevenueProductCallout.revenueMillions, isChain)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Card: Tăng trưởng danh mục món (so với kỳ trước) */}
              <div className="lg:col-span-6 ref-glass-card p-5 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13.5px] font-extrabold text-[#243746] uppercase tracking-wide">
                    Tăng trưởng danh mục món{' '}
                    <span className="text-[11px] font-medium text-[#64748B] normal-case">
                      (so với kỳ trước)
                    </span>
                  </h3>
                </div>

                {/* Group 1: Tăng mạnh */}
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#10B981] text-[11px] font-extrabold">
                    <span>↑ Tăng mạnh</span>
                  </div>
                  <div className="space-y-2.5">
                    {data.categoryGrowthItems
                      .filter((item) => item.direction === 'up')
                      .map((item) => (
                        <div key={item.id} className="flex items-center gap-3">
                          <div className="w-44 shrink-0">
                            <div className="text-[12.5px] font-bold text-[#243746]">
                              {item.name}
                            </div>
                            <div className="text-[10.5px] text-[#64748B]">
                              {formatVnDecimal(item.currentRevenueMillions, 1)} tr (kỳ trước{' '}
                              {formatVnDecimal(item.previousRevenueMillions, 1)} tr)
                            </div>
                          </div>
                          <div className="flex-1 h-2.5 rounded-full bg-[#ECFDF5] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#10B981]"
                              style={{ width: `${Math.min(100, item.growthPercent * 2.5)}%` }}
                            />
                          </div>
                          <div className="w-16 text-right text-[13px] font-extrabold text-[#10B981] tabular-nums">
                            {signedPct(item.growthPercent)}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Group 2: Giảm */}
                <div className="space-y-2.5 pt-2 border-t border-slate-200/60">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#EF4444] text-[11px] font-extrabold">
                    <span>↓ Giảm</span>
                  </div>
                  <div className="space-y-2.5">
                    {data.categoryGrowthItems
                      .filter((item) => item.direction === 'down')
                      .map((item) => (
                        <div key={item.id} className="flex items-center gap-3">
                          <div className="w-44 shrink-0">
                            <div className="text-[12.5px] font-bold text-[#243746]">
                              {item.name}
                            </div>
                            <div className="text-[10.5px] text-[#64748B]">
                              {formatVnDecimal(item.currentRevenueMillions, 1)} tr (kỳ trước{' '}
                              {formatVnDecimal(item.previousRevenueMillions, 1)} tr)
                            </div>
                          </div>
                          <div className="flex-1 h-2.5 rounded-full bg-[#FEF2F2] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#FCA5A5] to-[#EF4444]"
                              style={{
                                width: `${Math.min(100, Math.abs(item.growthPercent) * 2.8)}%`,
                              }}
                            />
                          </div>
                          <div className="w-16 text-right text-[13px] font-extrabold text-[#EF4444] tabular-nums">
                            {formatVnDecimal(item.growthPercent, 1)}%
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 05 — F&B BY TIME OF DAY */}
          <section className="ref-glass-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[14px] font-extrabold text-[#243746] uppercase tracking-wide">
                  F&amp;B theo khung giờ
                </h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Phân bổ doanh thu và đơn hàng theo từng khung giờ trong ngày
                </p>
              </div>

              <div className="ref-glass-pill p-1 rounded-full inline-flex items-center gap-1 text-[11.5px]">
                <button
                  type="button"
                  onClick={() => setHourlyMetric('revenue')}
                  className={
                    hourlyMetric === 'revenue'
                      ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer'
                      : 'px-3 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                  }
                >
                  Theo Doanh thu
                </button>
                <button
                  type="button"
                  onClick={() => setHourlyMetric('orders')}
                  className={
                    hourlyMetric === 'orders'
                      ? 'px-3 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold cursor-pointer'
                      : 'px-3 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                  }
                >
                  Theo Số đơn
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Left Peak Highlight Card */}
              <div className="lg:col-span-3 p-4 rounded-2xl bg-white/70 border border-white space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 2" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-[#64748B] block">
                      Khung giờ cao nhất
                    </span>
                    <span className="text-[15px] font-extrabold text-[#06B6D4]">
                      {hourlyPeak?.label ?? '—'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/60">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    {hourlyMetric === 'revenue'
                      ? 'Doanh thu khung giờ đỉnh'
                      : 'Số đơn khung giờ đỉnh'}
                  </span>
                  <div className="text-[22px] font-extrabold text-[#243746] tabular-nums">
                    {hourlyMetric === 'revenue'
                      ? formatServiceRevenue(hourlyPeak?.revenueMillions ?? Number.NaN, isChain)
                      : hourlyPeak
                        ? `${formatVnNumber(hourlyPeak.ordersCount)} đơn`
                        : '—'}
                  </div>
                  <span className="text-[11px] font-bold text-[#06B6D4]">
                    Chiếm{' '}
                    {hourlyPeak
                      ? formatVnDecimal(hourlySeries.values[hourlySeries.peakIndex], 1)
                      : '—'}
                    % toàn ngày
                  </span>
                </div>
              </div>

              {/* Center Smooth Area Chart */}
              <div className="lg:col-span-7">
                <svg viewBox="0 0 620 185" className="w-full h-[175px] overflow-visible">
                  <defs>
                    <linearGradient id="fnbHourlyArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.03" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal guide lines */}
                  {[35, 75, 115, 148].map((y, idx) => (
                    <line
                      key={idx}
                      x1="30"
                      y1={y}
                      x2="590"
                      y2={y}
                      stroke="rgba(148,163,184,0.2)"
                      strokeDasharray="3 3"
                    />
                  ))}

                  {(() => {
                    const count = hourlySeries.buckets.length
                    const xAt = (index: number) =>
                      count <= 1 ? 310 : 45 + (index * (575 - 45)) / (count - 1)
                    // 35% fills the plot, matching the original scale. A larger share
                    // scales up so the point stays inside the chart instead of overflowing.
                    const plotMax = Math.max(hourlySeries.max, 35)
                    const coords = hourlySeries.buckets.map((bucket, idx) => {
                      const y = 148 - (hourlySeries.values[idx] / plotMax) * 112
                      return { x: xAt(idx), y, bucket, value: hourlySeries.values[idx] }
                    })
                    if (count === 0) return null
                    const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ')
                    const areaPath = `M ${coords[0].x},148 L ${coords
                      .map((c) => `${c.x},${c.y}`)
                      .join(' L ')} L ${coords[coords.length - 1].x},148 Z`

                    return (
                      <>
                        <path d={areaPath} fill="url(#fnbHourlyArea)" />
                        <polyline
                          fill="none"
                          stroke="#06B6D4"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polylinePoints}
                        />
                        {coords.map((pt, idx) => {
                          const isHovered = hoveredHourIndex === idx
                          const isPeak = idx === hourlySeries.peakIndex
                          return (
                            <g
                              key={pt.bucket.id}
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredHourIndex(idx)}
                              onMouseLeave={() => setHoveredHourIndex(null)}
                            >
                              {isPeak && (
                                <line
                                  x1={pt.x}
                                  y1={pt.y}
                                  x2={pt.x}
                                  y2={148}
                                  stroke="#06B6D4"
                                  strokeWidth="1.5"
                                  strokeDasharray="3 3"
                                />
                              )}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isPeak || isHovered ? 5.5 : 4}
                                fill={isPeak ? '#FFAA24' : '#06B6D4'}
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                              <text
                                x={pt.x}
                                y={pt.y - 10}
                                textAnchor="middle"
                                className={`text-[11px] font-extrabold ${
                                  isPeak ? 'fill-[#06B6D4]' : 'fill-[#243746]'
                                }`}
                              >
                                {formatVnDecimal(pt.value, 1)}%
                              </text>
                              <text
                                x={pt.x}
                                y={168}
                                textAnchor="middle"
                                className={`text-[11px] ${
                                  isPeak
                                    ? 'fill-[#06B6D4] font-extrabold'
                                    : 'fill-[#64748B] font-semibold'
                                }`}
                              >
                                {pt.bucket.shortLabel}
                              </text>
                            </g>
                          )
                        })}
                      </>
                    )
                  })()}
                </svg>
              </div>

              {/* Right Circular Clock Ring Graphic */}
              <div className="lg:col-span-2 flex flex-col items-center justify-center">
                <div className="relative w-28 h-28 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#E0F7FA"
                      strokeWidth="12"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveClockSlice('other')}
                      onMouseLeave={() => setActiveClockSlice(null)}
                      onClick={() =>
                        setActiveClockSlice((prev) => (prev === 'other' ? null : 'other'))
                      }
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth={activeClockSlice === 'evening' ? '15' : '12'}
                      strokeDasharray="130 238.7"
                      strokeLinecap="round"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setActiveClockSlice('evening')}
                      onMouseLeave={() => setActiveClockSlice(null)}
                      onClick={() =>
                        setActiveClockSlice((prev) => (prev === 'evening' ? null : 'evening'))
                      }
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth={activeClockSlice === 'peak' ? '15' : '12'}
                      strokeDasharray="75 238.7"
                      strokeDashoffset="-130"
                      strokeLinecap="round"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setActiveClockSlice('peak')}
                      onMouseLeave={() => setActiveClockSlice(null)}
                      onClick={() =>
                        setActiveClockSlice((prev) => (prev === 'peak' ? null : 'peak'))
                      }
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#06B6D4] pointer-events-none px-2 text-center">
                    {activeClockSlice === 'peak' ? (
                      <>
                        <span className="text-[10px] font-bold text-[#243746]">
                          {hourlyPeak?.label ?? '—'}
                        </span>
                        <span className="text-[13px] font-extrabold text-[#06B6D4]">
                          {hourlyPeak
                            ? `${formatVnDecimal(hourlySeries.values[hourlySeries.peakIndex], 1)}%`
                            : '—'}
                        </span>
                        <span className="text-[9px] text-[#64748B]">
                          {hourlyPeak
                            ? hourlyMetric === 'orders'
                              ? `${formatVnNumber(hourlyPeak.ordersCount)} đơn`
                              : formatServiceRevenue(hourlyPeak.revenueMillions, isChain)
                            : 'Chưa có số'}
                        </span>
                      </>
                    ) : activeClockSlice === 'evening' ? (
                      <>
                        <span className="text-[10px] font-bold text-[#243746]">15h–24h</span>
                        <span className="text-[13px] font-extrabold text-[#06B6D4]">
                          {hourlySeries.max > 0
                            ? `${formatVnDecimal(hourlySeries.eveningShare, 1)}%`
                            : '—'}
                        </span>
                        <span className="text-[9px] text-[#64748B]">Cao điểm chiều tối</span>
                      </>
                    ) : activeClockSlice === 'other' ? (
                      <>
                        <span className="text-[10px] font-bold text-[#243746]">00h–15h</span>
                        <span className="text-[13px] font-extrabold text-[#64748B]">
                          {hourlySeries.max > 0
                            ? `${formatVnDecimal(Math.max(0, 100 - hourlySeries.eveningShare), 1)}%`
                            : '—'}
                        </span>
                        <span className="text-[9px] text-[#64748B]">Sáng &amp; trưa</span>
                      </>
                    ) : (
                      <svg
                        className="w-8 h-8"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth="2.2"
                      >
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" strokeLinecap="round" />
                      </svg>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#64748B] mt-1 text-center">
                  {hourlySeries.max > 0
                    ? `${formatVnDecimal(hourlySeries.eveningShare, 1)}% từ 15h–24h`
                    : 'Chưa có số theo khung giờ'}
                </span>
              </div>
            </div>
          </section>

          {/* SECTION 06 & SECTION 07 — SẢN PHẨM BÁN CHẠY & TOP ĐỒ UỐNG */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Section 06: Sản phẩm bán chạy (Left) */}
            <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path d="M13 10V3L4 14h7v7l9-11h-7z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <h3 className="text-[14px] font-extrabold text-[#243746] uppercase tracking-wide">
                    Sản phẩm bán chạy (Theo số lượng)
                  </h3>
                </div>
              </div>

              <div className="space-y-3 my-auto">
                {data.bestSellingProducts.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-white/65 border border-white flex items-center justify-between gap-3 hover:bg-white/90 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                            : idx === 1
                              ? 'bg-[#E0F7FA] text-[#06B6D4]'
                              : 'bg-slate-100 text-[#64748B]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      {renderProductIcon(item.iconType)}
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#243746] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {item.subCategory} • {formatServiceRevenue(item.revenueMillions, isChain)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[17px] font-extrabold text-[#06B6D4] tabular-nums">
                        {formatVnNumber(item.quantitySold)}
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#64748B]">đã bán</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 07: Top đồ uống (Right) */}
            <div className="lg:col-span-7 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0z" />
                    </svg>
                  </div>
                  <h3 className="text-[14px] font-extrabold text-[#243746] uppercase tracking-wide">
                    {isChain ? 'Top món (chưa phân loại)' : 'Top đồ uống'}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={drinkSearch}
                    onChange={(e) => setDrinkSearch(e.target.value)}
                    placeholder="Tìm đồ uống..."
                    className="px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 text-[11.5px] text-[#243746] focus:outline-none focus:border-[#06B6D4] w-36"
                  />
                  <div className="ref-glass-pill p-0.5 rounded-full inline-flex text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDrinkSortBy('revenue')}
                      className={
                        drinkSortBy === 'revenue'
                          ? 'px-2.5 py-1 rounded-full bg-[#06B6D4] text-white font-bold cursor-pointer'
                          : 'px-2.5 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                      }
                    >
                      Doanh thu
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrinkSortBy('quantity')}
                      className={
                        drinkSortBy === 'quantity'
                          ? 'px-2.5 py-1 rounded-full bg-[#06B6D4] text-white font-bold cursor-pointer'
                          : 'px-2.5 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                      }
                    >
                      Số lượng
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3 my-auto">
                <div className="grid grid-cols-12 text-[11px] font-bold text-[#64748B] pb-1 border-b border-slate-200/60">
                  <div className="col-span-6">Sản phẩm</div>
                  <div className="col-span-3 text-right">Số lượng</div>
                  <div className="col-span-3 text-right">Doanh thu</div>
                </div>

                {filteredDrinks.slice(0, 5).map((item, idx) => {
                  const maxRev = filteredDrinks[0]?.revenueMillions || 1
                  const barPct = Math.max(16, Math.round((item.revenueMillions / maxRev) * 100))
                  return (
                    <div key={item.id} className="grid grid-cols-12 items-center gap-2 py-1">
                      <div className="col-span-6 flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[10.5px] font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        {renderProductIcon(item.iconType)}
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-bold text-[#243746] truncate">
                            {item.name}
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#E2F2F8] overflow-hidden mt-1">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="col-span-3 text-right font-bold text-[12.5px] text-[#243746] tabular-nums">
                        {formatVnNumber(item.quantitySold)}
                      </div>
                      <div className="col-span-3 text-right font-extrabold text-[12.5px] text-[#06B6D4] tabular-nums">
                        {formatServiceRevenue(item.revenueMillions, isChain, 'tr')}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          {/* SECTION 08 & SECTION 09 — TOP ĐỒ ĂN & CÁC CHỈ SỐ KHÁC */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Section 08: Top đồ ăn (Left) */}
            <div className="lg:col-span-6 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#FFF4E5] text-[#FFAA24] flex items-center justify-center">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path d="M4 11h16a7 7 0 01-7 7h-2a7 7 0 01-7-7zM7 6v3M12 5v4M17 6v3" strokeLinecap="round" />
                    </svg>
                  </div>
                  <h3 className="text-[14px] font-extrabold text-[#243746] uppercase tracking-wide">
                    Top đồ ăn
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={foodSearch}
                    onChange={(e) => setFoodSearch(e.target.value)}
                    placeholder="Tìm đồ ăn..."
                    className="px-3 py-1 rounded-full bg-white/80 border border-slate-200/80 text-[11.5px] text-[#243746] focus:outline-none focus:border-[#06B6D4] w-32"
                  />
                  <div className="ref-glass-pill p-0.5 rounded-full inline-flex text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFoodSortBy('revenue')}
                      className={
                        foodSortBy === 'revenue'
                          ? 'px-2.5 py-1 rounded-full bg-[#FFAA24] text-white font-bold cursor-pointer'
                          : 'px-2.5 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                      }
                    >
                      Doanh thu
                    </button>
                    <button
                      type="button"
                      onClick={() => setFoodSortBy('quantity')}
                      className={
                        foodSortBy === 'quantity'
                          ? 'px-2.5 py-1 rounded-full bg-[#FFAA24] text-white font-bold cursor-pointer'
                          : 'px-2.5 py-1 rounded-full text-[#64748B] font-semibold cursor-pointer'
                      }
                    >
                      Số lượng
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-3 my-auto">
                <div className="grid grid-cols-12 text-[11px] font-bold text-[#64748B] pb-1 border-b border-slate-200/60">
                  <div className="col-span-6">Sản phẩm</div>
                  <div className="col-span-3 text-right">Số lượng</div>
                  <div className="col-span-3 text-right">Doanh thu</div>
                </div>

                {filteredFoods.slice(0, 5).map((item, idx) => {
                  const maxRev = filteredFoods[0]?.revenueMillions || 1
                  const barPct = Math.max(16, Math.round((item.revenueMillions / maxRev) * 100))
                  return (
                    <div key={item.id} className="grid grid-cols-12 items-center gap-2 py-1">
                      <div className="col-span-6 flex items-center gap-2.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-[#FFF4E5] text-[#D97706] text-[10.5px] font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        {renderProductIcon(item.iconType)}
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-bold text-[#243746] truncate">
                            {item.name}
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#FFF4E5] overflow-hidden mt-1">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="col-span-3 text-right font-bold text-[12.5px] text-[#243746] tabular-nums">
                        {formatVnNumber(item.quantitySold)}
                      </div>
                      <div className="col-span-3 text-right font-extrabold text-[12.5px] text-[#D97706] tabular-nums">
                        {formatServiceRevenue(item.revenueMillions, isChain, 'tr')}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Section 09: Các chỉ số khác (Right 6-KPI Grid) */}
            <div className="lg:col-span-6 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  </div>
                  <h3 className="text-[14px] font-extrabold text-[#243746] uppercase tracking-wide">
                    Các chỉ số khác
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setCostDataAvailable((v) => !v)}
                  className="px-2.5 py-1 rounded-full bg-white/80 border border-slate-200 text-[10.5px] font-bold text-[#64748B] hover:text-[#06B6D4] transition cursor-pointer"
                >
                  {costDataAvailable ? 'POS đã có Giá vốn' : 'Chưa có dữ liệu giá vốn'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-auto">
                {/* 1. Tổng sản phẩm F&B */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Tổng danh mục F&amp;B
                  </span>
                  <div className="text-[21px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                    {formatVnNumber(data.catalogStats.totalCatalogSkus)} món
                  </div>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    {signedPct(data.catalogStats.totalCatalogSkusGrowth)} SKU
                  </span>
                </div>

                {/* 2. Món mới */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Món mới trong kỳ
                  </span>
                  <div className="text-[21px] font-extrabold text-[#FFAA24] mt-1 tabular-nums">
                    {formatVnNumber(data.catalogStats.newItemsInPeriod)} món
                  </div>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    {signedPct(data.catalogStats.newItemsGrowth)}
                  </span>
                </div>

                {/* 3. Món đang bán */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Món đang bán
                  </span>
                  <div className="text-[21px] font-extrabold text-[#243746] mt-1 tabular-nums">
                    {data.catalogStats.activeSellingSkus} món
                  </div>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    {signedPct(data.catalogStats.activeSellingSkusGrowth)}
                  </span>
                </div>

                {/* 4. Giá vốn F&B */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Giá vốn F&amp;B
                  </span>
                  {costDataAvailable ? (
                    <>
                      <div className="text-[21px] font-extrabold text-[#243746] mt-1 tabular-nums">
                        {formatVnDecimal(data.catalogStats.estimatedCogsBillions, 2)} tỷ
                      </div>
                      <span className="text-[11px] font-bold text-[#10B981]">
                        {signedPct(data.catalogStats.estimatedCogsGrowth)}
                      </span>
                    </>
                  ) : (
                    <div className="text-[12px] font-bold text-[#64748B] mt-2">
                      Chưa có dữ liệu giá vốn
                    </div>
                  )}
                </div>

                {/* 5. Lợi nhuận gộp */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Lợi nhuận gộp
                  </span>
                  {costDataAvailable ? (
                    <>
                      <div className="text-[21px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                        {formatVnDecimal(data.catalogStats.grossProfitBillions, 2)} tỷ
                      </div>
                      <span className="text-[11px] font-bold text-[#10B981]">
                        {signedPct(data.catalogStats.grossProfitGrowth)}
                      </span>
                    </>
                  ) : (
                    <div className="text-[12px] font-bold text-[#64748B] mt-2">
                      Chưa có dữ liệu giá vốn
                    </div>
                  )}
                </div>

                {/* 6. Biên lợi nhuận gộp */}
                <div className="p-3.5 rounded-2xl bg-white/70 border border-white">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Biên lợi nhuận
                  </span>
                  {costDataAvailable ? (
                    <>
                      <div className="text-[21px] font-extrabold text-[#243746] mt-1 tabular-nums">
                        {formatVnDecimal(data.catalogStats.grossMarginPercent, 1)}%
                      </div>
                      <span className="text-[11px] font-bold text-[#10B981]">
                        {signedPct(data.catalogStats.grossMarginGrowth)}
                      </span>
                    </>
                  ) : (
                    <div className="text-[12px] font-bold text-[#64748B] mt-2">
                      Chưa có dữ liệu giá vốn
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 10 — F&B BY DAY OF WEEK */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Vertical Bar Chart (Thứ 2 -> Chủ nhật summing to 4.35 tỷ) */}
            <div className="lg:col-span-8 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#243746]">F&amp;B theo ngày</h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    Doanh thu F&amp;B cộng dồn theo các ngày trong tuần (Tổng:{' '}
                    {data.totalFnbRevenueFormatted})
                  </p>
                </div>
                <span className="text-[11.5px] font-semibold text-[#64748B]">
                  Đơn vị: {isChain ? 'VND' : 'tỷ VNĐ'}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-3 items-end h-44 pt-6 px-2">
                {data.weekdayPerformance.map((wd) => {
                  const maxMil = data.peakWeekday.revenueMillions || 1
                  const heightPct = Math.max(24, Math.round((wd.revenueMillions / maxMil) * 100))
                  return (
                    <div
                      key={wd.id}
                      className="flex flex-col items-center justify-end h-full group"
                    >
                      <span
                        className={`text-[11.5px] font-extrabold tabular-nums mb-1.5 ${
                          wd.isPeak ? 'text-[#D97706]' : 'text-[#243746]'
                        }`}
                      >
                        {isChain
                          ? formatVnNumber(wd.revenueBillions * 1_000_000_000)
                          : formatVnDecimal(wd.revenueBillions, 2)}
                      </span>
                      <div className="w-full max-w-[46px] bg-[#E2F2F8]/60 rounded-t-xl flex items-end justify-center h-full overflow-hidden">
                        <div
                          className={`w-full rounded-t-xl transition-all ${
                            wd.isPeak
                              ? 'bg-gradient-to-t from-[#FFAA24] to-[#FFD08A] shadow-[0_4px_12px_rgba(255,170,36,0.35)]'
                              : 'bg-gradient-to-t from-[#06B6D4] to-[#67E8F9]'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[11.5px] mt-2 ${
                          wd.isPeak
                            ? 'font-extrabold text-[#D97706]'
                            : 'font-semibold text-[#64748B]'
                        }`}
                      >
                        {wd.dayLabel}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Right 2 Summary Cards */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              {/* Top Card: Ngày doanh thu cao nhất */}
              <div className="ref-glass-card p-5 flex items-center gap-4 flex-1">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF4E5] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M5 4a1 1 0 011-1h12a1 1 0 011 1v1h2a1 1 0 011 1v2a5 5 0 01-4.25 4.94A6.01 6.01 0 0113 16.91V19h3a1 1 0 110 2H8a1 1 0 110-2h3v-2.09a6.01 6.01 0 01-4.75-3.97A5 5 0 012 8V6a1 1 0 011-1h2V4z" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-semibold text-[#64748B] block">
                    Ngày doanh thu cao nhất
                  </span>
                  <div className="text-[24px] font-extrabold text-[#D97706] leading-tight mt-0.5">
                    {data.peakWeekday.dayLabel}
                  </div>
                  <span className="text-[13px] font-extrabold text-[#243746] tabular-nums">
                    {formatServiceRevenue(data.peakWeekday.revenueBillions, isChain, 'tỷ')} (
                    {formatVnDecimal(data.peakWeekday.shareOfTotalPercent, 1)}%)
                  </span>
                </div>
              </div>

              {/* Bottom Card: Tỷ lệ đóng góp F&B */}
              <div className="ref-glass-card p-5 flex items-center gap-4 flex-1">
                <div className="w-12 h-12 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                    <path d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-semibold text-[#64748B] block">
                    Tỷ lệ đóng góp F&amp;B
                  </span>
                  <div className="text-[24px] font-extrabold text-[#06B6D4] leading-tight mt-0.5 tabular-nums">
                    {formatVnDecimal(data.fnbShareOfTotalStoreRevenuePercent, 1)}%
                  </div>
                  <span className="text-[11.5px] font-medium text-[#64748B]">
                    trong tổng doanh thu thực tế của tiệm ({data.fnbShareBreakdown ?? '4,35 / 16,80 tỷ'})
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 11 — TOP TIỆM F&B */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Ranked Store Table */}
            <div className="lg:col-span-8 ref-glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#243746]">Top tiệm F&amp;B</h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    Nhấn vào một tiệm để xem chi tiết cơ cấu F&amp;B và khung giờ cao điểm của tiệm
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={storeSearch}
                    onChange={(e) => {
                      setStoreSearch(e.target.value)
                      setStorePage(1)
                    }}
                    placeholder="Tìm tên tiệm..."
                    className="px-3 py-1.5 rounded-full bg-white/80 border border-slate-200 text-[11.5px] text-[#243746] focus:outline-none focus:border-[#06B6D4] w-36"
                  />
                  <select
                    value={storeRegionFilter}
                    onChange={(e) => {
                      setStoreRegionFilter(e.target.value)
                      setStorePage(1)
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/80 border border-slate-200 text-[11.5px] font-semibold text-[#243746] cursor-pointer"
                  >
                    <option value="ALL">Tất cả khu vực</option>
                    <option value="TP.HCM">TP.HCM</option>
                    <option value="Hà Nội">Hà Nội</option>
                    <option value="Đà Nẵng">Đà Nẵng</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportStoreCsv}
                    className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[11.5px] font-bold shadow-xs cursor-pointer"
                  >
                    Xuất CSV
                  </button>
                </div>
              </div>

              <ResponsiveTableContainer minWidthClass="min-w-[540px]">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11.5px] font-bold text-[#64748B] whitespace-nowrap">
                      <th className="py-2.5 pr-2">#</th>
                      <th className="py-2.5 px-2 vvp-sticky-col">Tên tiệm</th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (storeSortField === 'fnbRevenueMillions') {
                            setStoreSortAsc((v) => !v)
                          } else {
                            setStoreSortField('fnbRevenueMillions')
                            setStoreSortAsc(false)
                          }
                        }}
                      >
                        Doanh thu F&amp;B ↕
                      </th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (storeSortField === 'fnbOrders') {
                            setStoreSortAsc((v) => !v)
                          } else {
                            setStoreSortField('fnbOrders')
                            setStoreSortAsc(false)
                          }
                        }}
                      >
                        Số đơn ↕
                      </th>
                      <th
                        className="py-2.5 pl-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (storeSortField === 'avgOrderValueVnd') {
                            setStoreSortAsc((v) => !v)
                          } else {
                            setStoreSortField('avgOrderValueVnd')
                            setStoreSortAsc(false)
                          }
                        }}
                      >
                        Giá trị đơn TB ↕
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 text-[12.5px]">
                    {paginatedStores.map((st) => {
                      const maxStoreRev = data.storePerformances[0]?.fnbRevenueMillions || 1
                      const barPct = Math.max(
                        18,
                        Math.round((st.fnbRevenueMillions / maxStoreRev) * 100),
                      )
                      return (
                        <tr
                          key={st.storeId}
                          onClick={() => setSelectedStoreId(st.storeId)}
                          className="hover:bg-white/70 transition cursor-pointer"
                        >
                          <td className="py-3 pr-2 whitespace-nowrap">
                            <span
                              className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                                st.rank === 1
                                  ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                                  : 'bg-[#E0F7FA] text-[#06B6D4]'
                              }`}
                            >
                              {st.rank}
                            </span>
                          </td>
                          <td className="py-3 px-2 vvp-sticky-col whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <span className="font-bold text-[#243746] hover:text-[#06B6D4]">
                                {st.storeName}
                              </span>
                              <span className="text-[10.5px] text-[#64748B]">({st.region})</span>
                            </div>
                            <div className="w-40 sm:w-56 h-2 rounded-full bg-[#E2F2F8] overflow-hidden mt-1">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                            {formatServiceRevenue(st.fnbRevenueMillions, isChain)}
                          </td>
                          <td className="py-3 px-2 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVnNumber(st.fnbOrders)}
                          </td>
                          <td className="py-3 pl-2 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVnNumber(st.avgOrderValueVnd)}đ
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ResponsiveTableContainer>

              {totalStorePages > 1 && (
                <div className="flex items-center justify-between pt-2 text-[11.5px] text-[#64748B]">
                  <span>
                    Trang {storePage} / {totalStorePages} ({filteredStores.length} tiệm)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={storePage <= 1}
                      onClick={() => setStorePage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 disabled:opacity-40 cursor-pointer font-bold text-[#243746]"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={storePage >= totalStorePages}
                      onClick={() => setStorePage((p) => Math.min(totalStorePages, p + 1))}
                      className="px-3 py-1 rounded-full bg-white/80 border border-slate-200 disabled:opacity-40 cursor-pointer font-bold text-[#243746]"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Highlight Card: Tiệm F&B cao nhất */}
            <div className="lg:col-span-4 ref-glass-card p-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#E0F7FA] border-2 border-white shadow-md text-[#06B6D4] flex items-center justify-center">
                <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M3 18h18v2H3v-2zm0-2L5 7l5 4 2-6 2 6 5-4 2 9H3z" />
                </svg>
              </div>
              <div>
                <span className="text-[12px] font-semibold text-[#64748B] block">
                  Tiệm F&amp;B cao nhất
                </span>
                <div className="text-[22px] font-extrabold text-[#243746] mt-1">
                  {data.storePerformances[0]?.storeName ?? 'Titan Esports'}
                </div>
                <div className="text-[28px] font-extrabold text-[#06B6D4] mt-1 tabular-nums">
                  {formatServiceRevenue(data.storePerformances[0]?.fnbRevenueMillions ?? (isChain ? 0 : 778.6), isChain)}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSelectedStoreId(data.storePerformances[0]?.storeId ?? 'fnb-st-titan')
                }
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12px] font-bold shadow-xs cursor-pointer"
              >
                Xem chi tiết tiệm dẫn đầu →
              </button>
            </div>
          </section>

          {/* SECTION 07 — RECENT F&B ORDERS (DEEP LINK TO LỊCH SỬ / ĐƠN HÀNG F&B) */}
          <section className="ref-glass-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-extrabold text-[#243746]">
                  Danh sách đơn hàng F&amp;B gần đây
                </h2>
                <p className="text-[12px] text-[#64748B]">
                  Nhấn vào đơn hàng bất kỳ để mở Chi tiết đơn hàng trong Lịch sử / Đơn hàng F&amp;B
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigateToGlobalHistory({
                    sourceModule: 'fnb',
                    sourceSubTab: 'services',
                    sourceLabel: 'Dịch vụ F&B',
                    category: 'fnb_order',
                  })
                }
                className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0891B2] hover:text-[#06B6D4] transition cursor-pointer"
              >
                Xem toàn bộ Lịch sử đơn F&amp;B →
              </button>
            </div>

            <ResponsiveTableContainer minWidthClass="min-w-[820px]">
              <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                    <th className="py-2.5 px-3">Mã đơn</th>
                    <th className="py-2.5 px-3">Tiệm</th>
                    <th className="py-2.5 px-3">Khách hàng / Máy</th>
                    <th className="py-2.5 px-3">Sản phẩm F&amp;B</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3 text-right">Thành tiền</th>
                    <th className="py-2.5 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50">
                  {isChain && (
                    <tr>
                      <td colSpan={10} className="py-4 px-3 text-center text-[#64748B] font-semibold">
                        — Chưa có danh sách đơn F&amp;B trên chuỗi
                      </td>
                    </tr>
                  )}
                  {(isChain ? [] : STORE_REVENUE_RECORDS.slice(0, 3))
                    .flatMap((st) =>
                      generateStoreFnBOrders(st)
                        .slice(0, 2)
                        .map((ord) => ({ st, ord })),
                    )
                    .map(({ st, ord }) => (
                      <tr
                        key={ord.orderId}
                        onClick={() =>
                          navigateToGlobalHistory({
                            sourceModule: 'fnb',
                            sourceSubTab: 'services',
                            sourceLabel: 'Dịch vụ F&B',
                            category: 'fnb_order',
                            recordId: ord.orderId,
                            accountId: ord.accountCode,
                            deviceId: ord.deviceCode,
                          })
                        }
                        className="hover:bg-white/65 transition cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-mono font-extrabold text-[#06B6D4]">
                          {ord.orderId}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#243746]">{st.storeName}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-[#243746]">{ord.customerName}</span>{' '}
                          <span className="font-mono text-[#64748B]">({ord.deviceCode})</span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#243746]">
                          {ord.itemsSummary}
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
                              ? 'Hoàn tất'
                              : ord.orderStatus === 'cancelled'
                                ? 'Đã hủy'
                                : 'Hoàn tiền'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-[#FFAA24] tabular-nums">
                          {formatVnNumber(ord.netRevenueVND || ord.grossAmountVND)} đ
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                            Xem chi tiết →
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </ResponsiveTableContainer>
          </section>
        </div>
      ) : (
        /* ===================================================================== */
        /* TAB 2 — THƯƠNG HIỆU F&B (BRAND PERFORMANCE & MARKET SHARE)            */
        /* ===================================================================== */
        <div className="space-y-6">
          {/* SECTION 01 — BRAND OVERVIEW KPI ROW (4 CARDS) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Số thương hiệu */}
            <div className="ref-glass-card p-5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path d="M3 9l1.5-5h15L21 9M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-bold text-[#64748B] block">Số thương hiệu</span>
                  <div className="text-[28px] font-extrabold text-[#243746] leading-tight mt-0.5 tabular-nums">
                    {formatVnNumber(data.activeBrandsCount)}
                  </div>
                  <span className="text-[12px] font-bold text-[#10B981] block mt-1">
                    {growthArrow(data.activeBrandsGrowth)}
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 70 36" className="w-16 h-9 shrink-0">
                <polyline
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  points="4,30 20,24 34,26 50,14 66,6"
                />
              </svg>
            </div>

            {/* KPI 2: Doanh thu F&B */}
            <div className="ref-glass-card p-5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path d="M5 10h14l-1.5 9a2 2 0 01-2 1.7h-7a2 2 0 01-2-1.7L5 10zM8 10V6m8 4V6" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-bold text-[#64748B] block">Doanh thu F&amp;B</span>
                  <div className="text-[28px] font-extrabold text-[#06B6D4] leading-tight mt-0.5 tabular-nums">
                    {data.totalFnbRevenueFormatted}
                  </div>
                  <span className="text-[12px] font-bold text-[#10B981] block mt-1">
                    {growthArrow(data.totalFnbRevenueGrowth)}
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 70 36" className="w-16 h-9 shrink-0">
                <polyline
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  points="4,28 18,25 34,18 50,21 66,5"
                />
              </svg>
            </div>

            {/* KPI 3: Số đơn hàng (F&B hoàn tất) */}
            <div className="ref-glass-card p-5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#0891B2] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-bold text-[#64748B] block">
                    Số đơn hàng F&amp;B
                  </span>
                  <div className="text-[28px] font-extrabold text-[#243746] leading-tight mt-0.5 tabular-nums">
                    {data.completedOrdersFormatted}
                  </div>
                  <span className="text-[12px] font-bold text-[#10B981] block mt-1">
                    {growthArrow(data.completedOrdersGrowth)} ({data.totalItemsSoldFormatted} SP)
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 4: Giá trị đơn trung bình */}
            <div className="ref-glass-card p-5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#FFF4E5] border border-[#FFD08A]/70 text-[#FFAA24] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                    <circle cx="12" cy="12" r="8" />
                    <path d="M12 8v8m-2.5-5.5h5" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <span className="text-[12px] font-bold text-[#64748B] block">
                    Giá trị đơn trung bình
                  </span>
                  <div className="text-[28px] font-extrabold text-[#D97706] leading-tight mt-0.5 tabular-nums">
                    {data.avgOrderValueFormatted}
                  </div>
                  <span className="text-[12px] font-bold text-[#10B981] block mt-1">
                    {growthArrow(data.avgOrderValueGrowth)}
                  </span>
                </div>
              </div>
              <svg viewBox="0 0 70 36" className="w-16 h-9 shrink-0">
                <polyline
                  fill="none"
                  stroke="#FFAA24"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  points="4,29 20,23 36,25 52,14 66,8"
                />
              </svg>
            </div>
          </section>

          {/* SECTION 02 & SECTION 03 — BRAND SHARE DONUT & TOP 5 BRAND TREND */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Section 02: Thị phần doanh thu theo thương hiệu */}
            <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Thị phần doanh thu theo thương hiệu
                </h3>
                <p className="text-[11.5px] text-[#64748B]">
                  Phân bổ theo doanh thu thuần từng dòng món (Line-item attribution • Tổng 100%)
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center my-auto">
                {/* Donut Chart */}
                <div className="sm:col-span-6 flex items-center justify-center">
                  <div className="relative w-44 h-44 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="38" fill="none" stroke="#E2F2F8" strokeWidth="14" />
                      {(() => {
                        let cumulativePct = 0
                        const circumference = 2 * Math.PI * 38
                        return data.brandItems.map((b) => {
                          const dash = (b.sharePercent / 100) * circumference
                          const offset = -(cumulativePct / 100) * circumference
                          cumulativePct += b.sharePercent
                          return (
                            <circle
                              key={b.id}
                              cx="50"
                              cy="50"
                              r="38"
                              fill="none"
                              stroke={b.chartColor}
                              strokeWidth={activeBrandDonutId === b.id ? '17' : '14'}
                              strokeDasharray={`${Math.max(0, dash - 0.8)} ${circumference}`}
                              strokeDashoffset={offset}
                              className="cursor-pointer transition-all hover:opacity-90"
                              onMouseEnter={() => setActiveBrandDonutId(b.id)}
                              onMouseLeave={() => setActiveBrandDonutId(null)}
                              onClick={() => setSelectedBrandId(b.id)}
                            />
                          )
                        })
                      })()}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                      {(() => {
                        const hoveredBrand = data.brandItems.find(
                          (b) => b.id === activeBrandDonutId,
                        )
                        if (hoveredBrand) {
                          return (
                            <>
                              <span className="text-[11px] font-bold text-[#06B6D4] truncate max-w-[115px]">
                                {hoveredBrand.name}
                              </span>
                              <span className="text-[19px] font-extrabold text-[#243746] leading-tight tabular-nums">
                                {formatVnDecimal(hoveredBrand.sharePercent, 1)}%
                              </span>
                              <span className="text-[10px] font-bold text-[#64748B] tabular-nums">
                                {formatVnDecimal(hoveredBrand.revenueMillions, 1)} triệu
                              </span>
                            </>
                          )
                        }
                        return (
                          <>
                            <span className="text-[11px] font-semibold text-[#64748B]">
                              Tổng doanh thu
                            </span>
                            <span className="text-[22px] font-extrabold text-[#243746] leading-tight tabular-nums">
                              {data.totalFnbRevenueFormatted}
                            </span>
                          </>
                        )
                      })()}
                    </div>
                  </div>
                </div>

                {/* Legend */}
                <div className="sm:col-span-6 space-y-1.5">
                  {data.brandItems.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBrandId(b.id)}
                      className="w-full flex items-center justify-between text-[12px] py-0.5 px-1.5 rounded-lg hover:bg-white/60 transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: b.chartColor }}
                        />
                        <span className="font-semibold text-[#243746] truncate">{b.name}</span>
                      </span>
                      <span className="font-extrabold text-[#06B6D4] tabular-nums ml-2">
                        {formatVnDecimal(b.sharePercent, 1)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Section 03: Xu hướng doanh thu theo thương hiệu (Top 5) */}
            <div className="lg:col-span-7 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#243746]">
                    Xu hướng doanh thu theo thương hiệu (Top 5)
                  </h3>
                  <p className="text-[11.5px] text-[#64748B]">
                    {trendMetric === 'revenue'
                      ? 'Đơn vị: Triệu VNĐ'
                      : trendMetric === 'quantity'
                        ? 'Đơn vị: Sản phẩm bán'
                        : 'Đơn vị: Số đơn có sản phẩm thương hiệu'}
                  </p>
                </div>

                <select
                  value={trendMetric}
                  onChange={(e) =>
                    setTrendMetric(e.target.value as 'revenue' | 'quantity' | 'orders')
                  }
                  className="px-3.5 py-1.5 rounded-full bg-white/85 border border-slate-200 text-[12px] font-bold text-[#243746] cursor-pointer"
                >
                  <option value="revenue">Tổng doanh thu</option>
                  <option value="quantity">Số lượng bán</option>
                  <option value="orders">Số đơn có thương hiệu</option>
                </select>
              </div>

              {/* Multi-Series SVG Line Chart (Locked VVP Cyan & Orange Shades) */}
              <div className="relative">
                <svg viewBox="0 0 560 190" className="w-full h-[185px] overflow-visible">
                  {[20, 55, 90, 125, 155].map((y, idx) => (
                    <line
                      key={idx}
                      x1="40"
                      y1={y}
                      x2="535"
                      y2={y}
                      stroke="rgba(148,163,184,0.2)"
                      strokeWidth="1"
                    />
                  ))}

                  {(() => {
                    const top5 = data.brandItems.slice(0, 5)
                    const xCoords = [45, 126, 207, 288, 369, 450, 530]
                    const allVals = top5.flatMap((b) =>
                      trendMetric === 'revenue'
                        ? b.trendPointsRevenue
                        : trendMetric === 'quantity'
                          ? b.trendPointsQuantity
                          : b.trendPointsOrders,
                    )
                    const maxVal = Math.max(10, ...allVals) * 1.08

                    return (
                      <>
                        {/* Y-axis labels */}
                        {[1, 0.75, 0.5, 0.25, 0].map((ratio, i) => (
                          <text
                            key={i}
                            x="34"
                            y={24 + i * 33.5}
                            textAnchor="end"
                            className="fill-[#64748B] text-[10px] font-semibold"
                          >
                            {formatVnNumber(Math.round(maxVal * ratio))}
                          </text>
                        ))}

                        {/* X-axis date labels */}
                        {data.trendDateLabels.map((lbl, idx) => (
                          <text
                            key={lbl}
                            x={xCoords[idx]}
                            y={175}
                            textAnchor="middle"
                            className="fill-[#64748B] text-[10.5px] font-semibold"
                          >
                            {lbl}
                          </text>
                        ))}

                        {/* Lines & Points */}
                        {top5.map((brand) => {
                          if (hiddenBrandIds.includes(brand.id)) return null
                          const series =
                            trendMetric === 'revenue'
                              ? brand.trendPointsRevenue
                              : trendMetric === 'quantity'
                                ? brand.trendPointsQuantity
                                : brand.trendPointsOrders
                          const pts = series.map((val, idx) => ({
                            x: xCoords[idx],
                            y: 155 - (val / maxVal) * 132,
                            val,
                          }))
                          return (
                            <g key={brand.id}>
                              <polyline
                                fill="none"
                                stroke={brand.chartColor}
                                strokeWidth="2.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                              />
                              {pts.map((p, idx) => (
                                <circle
                                  key={idx}
                                  cx={p.x}
                                  cy={p.y}
                                  r={hoveredTrendIndex === idx ? 4.5 : 3.2}
                                  fill={brand.chartColor}
                                  stroke="#FFFFFF"
                                  strokeWidth="1.5"
                                  className="cursor-pointer"
                                  onMouseEnter={() => setHoveredTrendIndex(idx)}
                                  onMouseLeave={() => setHoveredTrendIndex(null)}
                                />
                              ))}
                            </g>
                          )
                        })}
                      </>
                    )
                  })()}
                </svg>
              </div>

              {/* Interactive Top 5 Brand Toggles */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {data.brandItems.slice(0, 5).map((b) => {
                  const isHidden = hiddenBrandIds.includes(b.id)
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        setHiddenBrandIds((prev) =>
                          prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id],
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition cursor-pointer ${
                        isHidden
                          ? 'opacity-40 bg-slate-100 text-[#64748B]'
                          : 'bg-white/75 text-[#243746] shadow-2xs'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: b.chartColor }}
                      />
                      <span>{b.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* SECTION 04, SECTION 05 & SECTION 06 — BRAND DIRECTORY TABLE & RIGHT STACK */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Section 04: Danh sách thương hiệu (Left 8 cols) */}
            <div className="lg:col-span-8 ref-glass-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#243746]">
                    Danh sách thương hiệu
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Nhấn vào bất kỳ thương hiệu nào để mở trang chi tiết thương hiệu
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={brandSearch}
                    onChange={(e) => {
                      setBrandSearch(e.target.value)
                      setBrandPage(1)
                    }}
                    placeholder="Tìm thương hiệu..."
                    className="px-3 py-1.5 rounded-full bg-white/85 border border-slate-200 text-[11.5px] text-[#243746] focus:outline-none focus:border-[#06B6D4] w-36"
                  />
                  <select
                    value={brandCategoryFilter}
                    onChange={(e) => {
                      setBrandCategoryFilter(e.target.value)
                      setBrandPage(1)
                    }}
                    className="px-3 py-1.5 rounded-full bg-white/85 border border-slate-200 text-[11.5px] font-semibold text-[#243746] cursor-pointer"
                  >
                    <option value="ALL">Tất cả chỉ số</option>
                    <option value="Cà phê & Trà">Cà phê &amp; Trà</option>
                    <option value="Đồ uống">Đồ uống</option>
                    <option value="Nước tăng lực">Nước tăng lực</option>
                    <option value="Đồ ăn & Đa ngành">Đồ ăn &amp; Đa ngành</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportBrandCsv}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[11.5px] font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <span>↓ Xuất dữ liệu</span>
                  </button>
                </div>
              </div>

              <ResponsiveTableContainer minWidthClass="min-w-[660px]">
                <table className="w-full text-left border-collapse min-w-[660px]">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] whitespace-nowrap">
                      <th className="py-2.5 pr-2">#</th>
                      <th className="py-2.5 px-2 vvp-sticky-col">Thương hiệu</th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (brandSortField === 'ordersWithBrand') {
                            setBrandSortAsc((v) => !v)
                          } else {
                            setBrandSortField('ordersWithBrand')
                            setBrandSortAsc(false)
                          }
                        }}
                      >
                        Số đơn có TH ↕
                      </th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (brandSortField === 'revenueMillions') {
                            setBrandSortAsc((v) => !v)
                          } else {
                            setBrandSortField('revenueMillions')
                            setBrandSortAsc(false)
                          }
                        }}
                      >
                        Doanh thu F&amp;B ↕
                      </th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (brandSortField === 'avgBrandSpendPerOrderVnd') {
                            setBrandSortAsc((v) => !v)
                          } else {
                            setBrandSortField('avgBrandSpendPerOrderVnd')
                            setBrandSortAsc(false)
                          }
                        }}
                      >
                        Chi tiêu TH/đơn ↕
                      </th>
                      <th
                        className="py-2.5 px-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (brandSortField === 'sharePercent') {
                            setBrandSortAsc((v) => !v)
                          } else {
                            setBrandSortField('sharePercent')
                            setBrandSortAsc(false)
                          }
                        }}
                      >
                        Tỷ trọng ↕
                      </th>
                      <th
                        className="py-2.5 pl-2 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => {
                          if (brandSortField === 'growthPercent') {
                            setBrandSortAsc((v) => !v)
                          } else {
                            setBrandSortField('growthPercent')
                            setBrandSortAsc(false)
                          }
                        }}
                      >
                        Tăng trưởng ↕
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 text-[12.5px]">
                    {paginatedBrands.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() => setSelectedBrandId(b.id)}
                        className="hover:bg-white/75 transition cursor-pointer"
                      >
                        <td className="py-2.5 pr-2 whitespace-nowrap">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                              b.rank === 1
                                ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                                : 'bg-[#E0F7FA] text-[#06B6D4]'
                            }`}
                          >
                            {b.rank}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 vvp-sticky-col whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0 shadow-2xs"
                              style={{ background: b.logoBg, color: b.logoColor }}
                            >
                              {b.logoText}
                            </span>
                            <span className="font-bold text-[#243746] hover:text-[#06B6D4]">
                              {b.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                          {formatVnNumber(b.ordersWithBrand)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                          {formatVnDecimal(b.revenueMillions, 1)} triệu
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                          {formatVnNumber(b.avgBrandSpendPerOrderVnd)}đ
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-[#0891B2] tabular-nums whitespace-nowrap">
                          {formatVnDecimal(b.sharePercent, 1)}%
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-bold tabular-nums whitespace-nowrap ${
                            b.growthPercent >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {b.growthPercent >= 0 ? '+' : ''}
                          {formatVnDecimal(b.growthPercent, 1)}%
                        </td>
                      </tr>
                    ))}

                    {/* Summary Footer Row */}
                    <tr className="bg-[#E0F7FA]/55 font-extrabold text-[#243746]">
                      <td className="py-3 pr-2" />
                      <td className="py-3 px-2 vvp-sticky-col whitespace-nowrap">
                        Tổng toàn hệ thống (Đơn duy nhất)
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap">
                        {data.completedOrdersFormatted} đơn
                      </td>
                      <td className="py-3 px-2 text-right text-[#06B6D4] tabular-nums whitespace-nowrap">
                        {data.totalFnbRevenueFormatted}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap">
                        {data.avgOrderValueFormatted}
                      </td>
                      <td className="py-3 px-2 text-right tabular-nums whitespace-nowrap">100%</td>
                      <td className="py-3 pl-2 text-right text-[#10B981] tabular-nums whitespace-nowrap">
                        {signedPct(data.totalFnbRevenueGrowth)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </ResponsiveTableContainer>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                <span>
                  * Lưu ý: Đơn hàng có nhiều thương hiệu được tính cho từng thương hiệu tham gia,
                  nên tổng dòng "Số đơn có TH" không cộng ngang thành tổng đơn duy nhất toàn hệ
                  thống ({data.completedOrdersFormatted} đơn).
                </span>
                {totalBrandPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={brandPage <= 1}
                      onClick={() => setBrandPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-full bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={brandPage >= totalBrandPages}
                      onClick={() => setBrandPage((p) => Math.min(totalBrandPages, p + 1))}
                      className="px-2.5 py-1 rounded-full bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      Sau
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right Stack: Section 05 (Top thương hiệu) & Section 06 (Độ phủ thương hiệu) */}
            <div className="lg:col-span-4 space-y-4">
              {/* Section 05: Top thương hiệu theo doanh thu F&B */}
              <div className="ref-glass-card p-5 space-y-3.5">
                <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                  Top thương hiệu theo doanh thu F&amp;B
                </h3>
                <div className="space-y-3">
                  {data.brandItems.slice(0, 5).map((b) => {
                    const maxBrandRev = data.brandItems[0]?.revenueMillions || 1
                    const barPct = Math.max(20, Math.round((b.revenueMillions / maxBrandRev) * 100))
                    return (
                      <div
                        key={b.id}
                        onClick={() => setSelectedBrandId(b.id)}
                        className="flex items-center justify-between gap-2.5 cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            className={`w-5 h-5 rounded-full text-[10.5px] font-extrabold flex items-center justify-center shrink-0 ${
                              b.rank === 1
                                ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                                : 'bg-[#E0F7FA] text-[#06B6D4]'
                            }`}
                          >
                            {b.rank}
                          </span>
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0"
                            style={{ background: b.logoBg, color: b.logoColor }}
                          >
                            {b.logoText}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] font-bold text-[#243746] group-hover:text-[#06B6D4] truncate">
                              {b.name}
                            </div>
                            <div className="w-full h-2 rounded-full bg-[#E2F2F8] overflow-hidden mt-1">
                              <div
                                className={
                                  b.rank === 2
                                    ? 'h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                                    : 'h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]'
                                }
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[12.5px] font-extrabold text-[#06B6D4] tabular-nums">
                            {formatVnDecimal(b.revenueMillions, 1)} triệu
                          </div>
                          <div className="text-[10.5px] text-[#64748B] tabular-nums">
                            {formatVnDecimal(b.sharePercent, 1)}%
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Section 06: Độ phủ thương hiệu */}
              <div className="ref-glass-card p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14.5px] font-extrabold text-[#243746]">
                    Độ phủ thương hiệu
                  </h3>
                  <select
                    value={coverageMode}
                    onChange={(e) => setCoverageMode(e.target.value as 'stores' | 'percent')}
                    className="px-2.5 py-1 rounded-full bg-white/85 border border-slate-200 text-[11px] font-bold text-[#243746] cursor-pointer"
                  >
                    <option value="stores">Số tiệm có bán</option>
                    <option value="percent">Tỷ lệ độ phủ</option>
                  </select>
                </div>

                <div className="space-y-3">
                  {[
                    data.brandItems[1], // Coca-Cola
                    data.brandItems[2], // Pepsi
                    data.brandItems[7], // Red Bull
                    data.brandItems[8], // Monster
                  ]
                    .filter(Boolean)
                    .map((b, idx) => (
                      <div
                        key={b.id}
                        onClick={() => setSelectedBrandId(b.id)}
                        className="flex items-center justify-between gap-2.5 cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="w-5 h-5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[10.5px] font-extrabold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0"
                            style={{ background: b.logoBg, color: b.logoColor }}
                          >
                            {b.logoText}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] font-bold text-[#243746] group-hover:text-[#06B6D4] truncate">
                              {b.name}
                            </div>
                            <div className="w-full h-2 rounded-full bg-[#E2F2F8] overflow-hidden mt-1">
                              <div
                                className={
                                  idx % 2 === 1
                                    ? 'h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                                    : 'h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]'
                                }
                                style={{ width: `${b.coveragePercent}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[13px] font-extrabold text-[#06B6D4] tabular-nums">
                            {coverageMode === 'percent'
                              ? `${formatVnDecimal(b.coveragePercent, 1)}%`
                              : `${b.activeStores} / ${b.totalStores} tiệm`}
                          </div>
                          <div className="text-[10.5px] text-[#64748B] tabular-nums">
                            {coverageMode === 'percent'
                              ? `${b.activeStores} / ${b.totalStores} tiệm`
                              : `${formatVnDecimal(b.coveragePercent, 1)}% độ phủ`}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 07, SECTION 08 & SECTION 09 — PRODUCT GROUP RATIO & TOP DRINK / FOOD GROUPS */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Section 07: Tỷ trọng theo nhóm sản phẩm */}
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <h3 className="text-[15px] font-extrabold text-[#243746]">
                Tỷ trọng theo nhóm sản phẩm
              </h3>

              {/* Segmented Horizontal Proportion Bar */}
              <div className="w-full h-5 rounded-full overflow-hidden flex shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                  style={{ width: `${data.drinkSharePercent}%` }}
                />
                <div
                  className="h-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                  style={{ width: `${data.foodSharePercent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 my-auto">
                {/* Left Summary Card: Đồ uống */}
                <div className="p-4 rounded-2xl bg-white/75 border border-white space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M14 2l-1 5M7 7h10l-1.2 12a2 2 0 01-2 1.8h-3.6a2 2 0 01-2-1.8L7 7z" />
                      </svg>
                    </span>
                    <span className="text-[13px] font-bold text-[#243746]">Đồ uống</span>
                  </div>
                  <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums pt-1">
                    {formatVnDecimal(data.drinkSharePercent, 1)}%
                  </div>
                  <div className="text-[14px] font-extrabold text-[#243746] tabular-nums">
                    {formatVnDecimal(data.drinkRevenueBillions, 2)} tỷ
                  </div>
                  <div className="text-[11.5px] font-bold text-[#10B981]">
                    {growthArrow(data.drinkGrowthPercent)}
                  </div>
                </div>

                {/* Right Summary Card: Đồ ăn */}
                <div className="p-4 rounded-2xl bg-white/75 border border-white space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-[#FFF4E5] text-[#FFAA24] flex items-center justify-center">
                      <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path d="M4 11h16a7 7 0 01-7 7h-2a7 7 0 01-7-7zM9 6v3M15 6v3" />
                      </svg>
                    </span>
                    <span className="text-[13px] font-bold text-[#243746]">Đồ ăn</span>
                  </div>
                  <div className="text-[24px] font-extrabold text-[#D97706] tabular-nums pt-1">
                    {formatVnDecimal(data.foodSharePercent, 1)}%
                  </div>
                  <div className="text-[14px] font-extrabold text-[#243746] tabular-nums">
                    {formatVnDecimal(data.foodRevenueBillions, 2)} tỷ
                  </div>
                  <div className="text-[11.5px] font-bold text-[#10B981]">
                    {growthArrow(data.foodGrowthPercent)}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 08: Top đồ uống bán chạy */}
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold text-[#243746]">
                  Top đồ uống bán chạy
                </h3>
                <button
                  type="button"
                  onClick={() => setCatalogModalGroup('drink')}
                  className="text-[12px] font-bold text-[#06B6D4] hover:underline cursor-pointer"
                >
                  Xem tất cả
                </button>
              </div>

              <div className="space-y-3 my-auto">
                {data.drinkGroupRanks.map((dg) => {
                  const maxQty = data.drinkGroupRanks[0]?.quantitySold || 1
                  const barPct = Math.max(18, Math.round((dg.quantitySold / maxQty) * 100))
                  return (
                    <div key={dg.id} className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-full text-[10.5px] font-extrabold flex items-center justify-center shrink-0 ${
                            dg.rank === 1
                              ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                              : 'bg-[#E0F7FA] text-[#06B6D4]'
                          }`}
                        >
                          {dg.rank}
                        </span>
                        <span className="text-[12.5px] font-bold text-[#243746] w-28 truncate">
                          {dg.name}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-[#E2F2F8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4]"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-[12.5px] font-extrabold text-[#06B6D4] tabular-nums shrink-0">
                        {formatVnNumber(dg.quantitySold)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Section 09: Top đồ ăn bán chạy */}
            <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold text-[#243746]">Top đồ ăn bán chạy</h3>
                <button
                  type="button"
                  onClick={() => setCatalogModalGroup('food')}
                  className="text-[12px] font-bold text-[#06B6D4] hover:underline cursor-pointer"
                >
                  Xem tất cả
                </button>
              </div>

              <div className="space-y-3 my-auto">
                {data.foodGroupRanks.map((fg) => {
                  const maxQty = data.foodGroupRanks[0]?.quantitySold || 1
                  const barPct = Math.max(18, Math.round((fg.quantitySold / maxQty) * 100))
                  return (
                    <div key={fg.id} className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-full text-[10.5px] font-extrabold flex items-center justify-center shrink-0 ${
                            fg.rank === 1
                              ? 'bg-gradient-to-br from-[#FFD08A] to-[#FFAA24] text-white'
                              : 'bg-[#FFF4E5] text-[#D97706]'
                          }`}
                        >
                          {fg.rank}
                        </span>
                        <span className="text-[12.5px] font-bold text-[#243746] w-28 truncate">
                          {fg.name}
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-[#FFF4E5] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-[12.5px] font-extrabold text-[#D97706] tabular-nums shrink-0">
                        {formatVnNumber(fg.quantitySold)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

