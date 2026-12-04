import React, { useEffect, useMemo, useState } from 'react'
import { appPathname, pushAppRoute } from '@/lib/app-url'
import { MiniSparkline } from './crystal-graphics'
import {
  ELIGIBLE_ACTIVE_DEVICES_30D,
  GAME_CATALOG,
  GAME_CATEGORY_DISTRIBUTION,
  GAME_TRANSITION_FLOWS,
  GAMES_PER_SESSION_DISTRIBUTION,
  type GameAnalyticsTabKey,
  type GameCatalogItem,
  generateGameDailySeries,
  generateGameStoreBreakdown,
  getGameFilterMultiplier,
  HOURLY_SESSION_START_SERIES,
  RUNNING_GAMES_COUNT,
  STORES_WITH_GAME_APP,
  TIME_BUCKET_COMPARISONS,
  TODAY_LAUNCHES_COUNT,
  TOTAL_CATALOG_TITLES,
  TOTAL_GAMING_HOURS_30D,
  TOTAL_INSTALLED_DEVICES,
  TOTAL_PLAY_EVENTS_30D,
  TOTAL_SYSTEM_STORES,
  TOTAL_VALID_LAUNCHES_30D,
  TOTAL_VALID_SESSIONS_30D,
} from './game-mock-data'
import {
  DEFAULT_GLOBAL_FILTER_STATE,
  GlobalAnalyticsFilter,
  type GlobalAnalyticsFilterState,
  TopDateFilterBar,
} from './global-analytics-filter'
import { ChainLoadingCard, ResponsiveTableContainer } from './glass-primitives'
import { toChainGameCatalog, toChainGameLive, toChainGameTotals } from './game-chain'
import type { ChainTimeframe } from './mock-data'
import type { ChainStore } from '@/hooks/useChainBranches'
import { useChainAnalytics } from '@/hooks/useChainAnalytics'
import { STORE_RECORDS } from './growth-mock-data'
import { navigateToGlobalHistory } from './history-mock-data'

interface GameAnalyticsPageProps {
  initialTab?: GameAnalyticsTabKey
  onBackToOverview: (sectionId?: string) => void
  filterState?: GlobalAnalyticsFilterState
  onFilterChange?: React.Dispatch<React.SetStateAction<GlobalAnalyticsFilterState>>
  /** On-chain branches in scope; with chainTimeframe set the page reads the chain. */
  chainStores?: ChainStore[]
  chainTimeframe?: ChainTimeframe
}

type TableSortField =
  | 'rank'
  | 'devices1d'
  | 'devices7d'
  | 'devices30d'
  | 'peakConcurrent'
  | 'storesInstalled'
  | 'storesPlaying'
  | 'growth30d'

type CategoryBasisKey = 'hours' | 'launches' | 'devices'

function formatVNNumber(n: number): string {
  return Math.round(n).toLocaleString('vi-VN')
}

function formatDecimalVN(n: number, decimals = 1): string {
  return n.toFixed(decimals).replace('.', ',')
}

export const GameAnalyticsPage: React.FC<GameAnalyticsPageProps> = ({
  initialTab,
  onBackToOverview,
  filterState: externalFilterState,
  onFilterChange: externalOnFilterChange,
  chainStores,
  chainTimeframe,
}) => {
  const [internalFilter, setInternalFilter] = useState<GlobalAnalyticsFilterState>(
    DEFAULT_GLOBAL_FILTER_STATE,
  )
  const filter = externalFilterState ?? internalFilter
  const setFilter = externalOnFilterChange ?? setInternalFilter

  // On-chain data (see game-chain.ts). Chain mode never shows sample totals while loading.
  const chainMode = chainTimeframe !== undefined
  const chainAnalytics = useChainAnalytics(chainStores, chainTimeframe ?? '30d', filter.comparePrev)
  // No sample data: until the chain answers (or when it fails) the page shows a status card.
  const chainPending = chainMode && !chainAnalytics.data
  const chainCatalog = useMemo(
    () => (chainAnalytics.data ? toChainGameCatalog(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const chainTotals = useMemo(
    () => (chainAnalytics.data ? toChainGameTotals(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const gameLive = useMemo(
    () => (chainAnalytics.data ? toChainGameLive(chainAnalytics.data) : null),
    [chainAnalytics.data],
  )
  const isChain = chainCatalog != null
  // Not on chain yet (categories, games per session, game-to-game flows): empty instead of sample.
  const categoryDistribution = isChain ? ([] as typeof GAME_CATEGORY_DISTRIBUTION) : GAME_CATEGORY_DISTRIBUTION
  const gamesPerSession = isChain ? ([] as typeof GAMES_PER_SESSION_DISTRIBUTION) : GAMES_PER_SESSION_DISTRIBUTION
  const transitionFlows = isChain ? ([] as typeof GAME_TRANSITION_FLOWS) : GAME_TRANSITION_FLOWS
  const startSeries = gameLive?.starts ?? HOURLY_SESSION_START_SERIES
  const timeBuckets = gameLive?.compares ?? TIME_BUCKET_COMPARISONS
  const startPath = (() => {
    const pts = startSeries.map((pt, idx) => {
      const x = 42 + idx * 69
      const y = 168 - (Math.min(pt.sharePercent, 40) / 40) * 144
      return `${x},${y.toFixed(1)}`
    })
    return { area: `M${pts[0]} L${pts.slice(1).join(' L')} L456,168 L42,168 Z`, line: `M${pts.join(' L')}` }
  })()
  const catalogTitles = chainTotals?.titles ?? TOTAL_CATALOG_TITLES
  const runningGamesCount = chainTotals?.running ?? RUNNING_GAMES_COUNT

  const [activeTab, setActiveTab] = useState<GameAnalyticsTabKey>(() => {
    if (initialTab) return initialTab
    if (typeof window !== 'undefined') {
      const path = appPathname()
      if (path.includes('/market-share')) return 'market-share'
      if (path.includes('/behavior')) return 'behavior'
    }
    return 'apps'
  })

  // Sync activeTab if initialTab changes externally
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  // Browser back/forward handling for sub-tabs
  useEffect(() => {
    const handlePopState = () => {
      const path = appPathname()
      if (path.includes('/market-share')) {
        setActiveTab('market-share')
      } else if (path.includes('/behavior')) {
        setActiveTab('behavior')
      } else if (path.includes('/games')) {
        setActiveTab('apps')
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleSelectTab = (tab: GameAnalyticsTabKey) => {
    setActiveTab(tab)
    setSelectedGameId(null)
    if (typeof window !== 'undefined') {
      const targetPath =
        tab === 'market-share'
          ? '/games/market-share'
          : tab === 'behavior'
            ? '/games/behavior'
            : '/games/apps'
      if (appPathname() !== targetPath) {
        pushAppRoute(targetPath)
      }
    }
  }

  // Selected Game for Game Detail View
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null)
  // Tab 1 Table controls
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')
  const [sortField, setSortField] = useState<TableSortField>(chainMode ? 'rank' : 'devices30d')
  const [sortAsc, setSortAsc] = useState(chainMode)
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Tab 2 Category measurement basis
  const [categoryBasis, setCategoryBasis] = useState<CategoryBasisKey>('hours')

  // Tab 1, Tab 2 & Tab 3 interactive chart states
  const [activeRingWindow, setActiveRingWindow] = useState<'1d' | '7d' | '30d' | null>(null)
  const [activeTop5HourIdx, setActiveTop5HourIdx] = useState<number | null>(null)
  const [activeLaunchDonutIdx, setActiveLaunchDonutIdx] = useState<number | null>(null)
  const [activeGamesPerSessionIdx, setActiveGamesPerSessionIdx] = useState<number | null>(null)
  const [hoveredStartHourIdx, setHoveredStartHourIdx] = useState<number | null>(4)
  const [selectedTransitionGameId, setSelectedTransitionGameId] = useState<string | null>(null)

  const { scale, storeScale } = useMemo(
    () => getGameFilterMultiplier(filter),
    [filter],
  )

  const mockScaledGames = useMemo(() => {
    return GAME_CATALOG.map((g) => {
      const d1d = Math.max(1, Math.round(g.devices1d * storeScale))
      const d7d = Math.max(d1d, Math.round(g.devices7d * storeScale))
      const d30d = Math.max(d7d, Math.round(g.devices30d * storeScale))
      const dInstalled = Math.max(d30d, Math.round(g.devicesInstalled * storeScale))
      const sInstalled =
        filter.scope === 'store' && filter.selectedStoreId !== 'all'
          ? 1
          : Math.max(1, Math.round(g.storesInstalled * storeScale))
      const sPlaying =
        filter.scope === 'store' && filter.selectedStoreId !== 'all'
          ? 1
          : Math.min(sInstalled, Math.max(1, Math.round(g.storesPlaying * storeScale)))
      const hours = Math.max(10, Math.round(g.totalHours30d * scale))
      const launches = Math.max(15, Math.round(g.launches30d * scale))
      const peak = Math.max(1, Math.round(g.peakConcurrent * storeScale))

      return {
        ...g,
        devices1d: d1d,
        devices7d: d7d,
        devices30d: d30d,
        devicesInstalled: dInstalled,
        storesInstalled: sInstalled,
        storesPlaying: sPlaying,
        totalHours30d: hours,
        launches30d: launches,
        peakConcurrent: peak,
      }
    })
  }, [filter.scope, filter.selectedStoreId, scale, storeScale])
  const scaledGames = chainCatalog ?? mockScaledGames
  // "Game nổi bật" cards: from the chain catalog when it is loaded (no per-game previous
  // period on chain, so the "biggest drop" card stays empty), else the sample games.
  const featured = useMemo(() => {
    if (!chainCatalog) {
      return [
        { id: 'game-lol', code: 'L', label: 'Game có nhiều máy chơi nhất', name: 'League of Legends', value: `${formatVNNumber(scaledGames[0]?.devices30d ?? 0)} máy (89,0%)`, foot: '↑ +8,6% so với kỳ trước' },
        { id: 'game-lol', code: 'L', label: 'Game có tổng giờ chơi cao nhất', name: 'League of Legends', value: `~ ${formatVNNumber(scaledGames[0]?.totalHours30d ?? 0)} giờ`, foot: '↑ Chiếm 18,6% tổng giờ chơi' },
        { id: 'game-dota2', code: 'D2', label: 'Game giảm mạnh nhất', name: 'Dota 2', value: '↓ -14,8%', foot: `${formatVNNumber(scaledGames[7]?.devices30d ?? 0)} máy chơi trong 30d` },
      ]
    }
    const byDevices = [...chainCatalog].sort((a, b) => b.devices30d - a.devices30d || b.launches30d - a.launches30d)[0]
    const byHours = [...chainCatalog].sort((a, b) => b.totalHours30d - a.totalHours30d)[0]
    const totalHours = chainCatalog.reduce((sum, game) => sum + game.totalHours30d, 0)
    const hasDevices = (byDevices?.devices30d ?? 0) > 0
    const hasHours = (byHours?.totalHours30d ?? 0) > 0
    return [
      byDevices
        ? {
            id: byDevices.id,
            code: byDevices.shortCode,
            label: hasDevices ? 'Game có nhiều máy chơi nhất' : 'Game có nhiều lượt chơi nhất',
            name: byDevices.name,
            value: hasDevices ? `${formatVNNumber(byDevices.devices30d)} máy` : `${formatVNNumber(byDevices.launches30d)} lượt`,
            foot: `${formatVNNumber(byDevices.launches30d)} lượt chơi trong kỳ`,
          }
        : { id: null, code: '—', label: 'Game có nhiều máy chơi nhất', name: '—', value: '—', foot: 'Chưa có lượt chơi trong kỳ' },
      hasHours && byHours
        ? {
            id: byHours.id,
            code: byHours.shortCode,
            label: 'Game có tổng giờ chơi cao nhất',
            name: byHours.name,
            value: `~ ${formatVNNumber(byHours.totalHours30d)} giờ`,
            foot: `Chiếm ${((byHours.totalHours30d / totalHours) * 100).toFixed(1).replace('.', ',')}% tổng giờ chơi`,
          }
        : { id: null, code: '—', label: 'Game có tổng giờ chơi cao nhất', name: '—', value: '—', foot: 'Contract chưa ghi giờ chơi theo game' },
      { id: null, code: '—', label: 'Game giảm mạnh nhất', name: '—', value: '—', foot: 'Chưa có số liệu kỳ trước theo game' },
    ]
  }, [chainCatalog, scaledGames])

  const mockEligibleActiveDevices30d = useMemo(
    () => Math.max(10, Math.round(ELIGIBLE_ACTIVE_DEVICES_30D * storeScale)),
    [storeScale],
  )

  const mockActiveDevices1d = useMemo(
    () => Math.max(6, Math.round(6418 * storeScale)),
    [storeScale],
  )

  const mockActiveDevices7d = useMemo(
    () => Math.max(mockActiveDevices1d, Math.round(8374 * storeScale)),
    [mockActiveDevices1d, storeScale],
  )

  const mockInstalledDevicesTotal = useMemo(
    () => Math.max(10, Math.round(TOTAL_INSTALLED_DEVICES * storeScale)),
    [storeScale],
  )

  const mockTotalStoresCount = useMemo(() => {
    if (filter.scope === 'store' && filter.selectedStoreId !== 'all') return 1
    return Math.max(1, Math.round(TOTAL_SYSTEM_STORES * storeScale))
  }, [filter.scope, filter.selectedStoreId, storeScale])

  const mockStoresWithGameCount = useMemo(() => {
    if (filter.scope === 'store' && filter.selectedStoreId !== 'all') return 1
    return Math.min(mockTotalStoresCount, Math.max(1, Math.round(STORES_WITH_GAME_APP * storeScale)))
  }, [filter.scope, filter.selectedStoreId, storeScale, mockTotalStoresCount])

  const mockTotalHoursScaled = useMemo(
    () => Math.max(100, Math.round(TOTAL_GAMING_HOURS_30D * scale)),
    [scale],
  )

  const mockTotalLaunchesScaled = useMemo(
    () => Math.max(150, Math.round(TOTAL_VALID_LAUNCHES_30D * scale)),
    [scale],
  )

  const mockTotalSessionsScaled = useMemo(
    () => Math.max(50, Math.round(TOTAL_VALID_SESSIONS_30D * scale)),
    [scale],
  )

  const mockTotalPlayEventsScaled = useMemo(
    () => Math.max(80, Math.round(TOTAL_PLAY_EVENTS_30D * scale)),
    [scale],
  )

  const mockTodayLaunchesScaled = useMemo(
    () => Math.max(20, Math.round(TODAY_LAUNCHES_COUNT * storeScale)),
    [storeScale],
  )

  const eligibleActiveDevices30d = chainTotals?.active30d ?? mockEligibleActiveDevices30d
  const activeDevices1d = chainTotals?.active1d ?? mockActiveDevices1d
  const activeDevices7d = chainTotals?.active7d ?? mockActiveDevices7d
  const installedDevicesTotal = chainTotals?.installedDevices ?? mockInstalledDevicesTotal
  const totalStoresCount = chainTotals?.totalStores ?? mockTotalStoresCount
  const storesWithGameCount = chainTotals?.storesWithGame ?? mockStoresWithGameCount
  const totalHoursScaled = chainTotals?.totalHours ?? mockTotalHoursScaled
  const totalLaunchesScaled = chainTotals?.totalLaunches ?? mockTotalLaunchesScaled
  const totalSessionsScaled = chainTotals?.totalSessions ?? mockTotalSessionsScaled
  const totalPlayEventsScaled = chainTotals?.totalLaunches ?? mockTotalPlayEventsScaled
  // Launches "today" need a day-level read per game: not loaded, sample until then.
  const todayLaunchesScaled = mockTodayLaunchesScaled

  // Filtered & sorted games for Tab 1 table
  const filteredTableGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = scaledGames.filter((g) => {
      if (categoryFilter !== 'ALL' && g.categoryKey !== categoryFilter) return false
      if (
        q &&
        !g.name.toLowerCase().includes(q) &&
        !g.publisher.toLowerCase().includes(q) &&
        !g.categoryLabel.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const valA = a[sortField]
      const valB = b[sortField]
      return sortAsc ? valA - valB : valB - valA
    })
  }, [scaledGames, searchQuery, categoryFilter, sortField, sortAsc])

  const totalTablePages = Math.max(1, Math.ceil(filteredTableGames.length / pageSize))
  const paginatedTableGames = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredTableGames.slice(start, start + pageSize)
  }, [filteredTableGames, currentPage])

  const handleSort = (field: TableSortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const handleExportCSV = () => {
    const headers = [
      'Hang',
      'Ten Game/App',
      'The loai',
      'Nha phat hanh',
      'May/ngay',
      'May/7 ngay',
      'May/30 ngay',
      'Peak dong thoi',
      'Tiem cai',
      'Tiem co choi',
      'Tang truong 30 ngay (%)',
      'Tong gio choi',
      'Luot mo',
    ]
    const rows = filteredTableGames.map((g) => [
      g.rank,
      `"${g.name}"`,
      `"${g.categoryLabel}"`,
      `"${g.publisher}"`,
      g.devices1d,
      g.devices7d,
      g.devices30d,
      g.peakConcurrent,
      g.storesInstalled,
      g.storesPlaying,
      g.growth30d,
      g.totalHours30d,
      g.launches30d,
    ])
    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `vvp-game-analytics-${activeTab}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const selectedGame = useMemo(
    () => scaledGames.find((g) => g.id === selectedGameId) ?? null,
    [scaledGames, selectedGameId],
  )

  const top10Games = useMemo(() => scaledGames.slice(0, 10), [scaledGames])



  const activeFilteredStore = useMemo(
    () =>
      filter.selectedStoreId !== 'all'
        ? STORE_RECORDS.find((s) => s.id === filter.selectedStoreId) ?? null
        : null,
    [filter.selectedStoreId],
  )

  const tabMeta = {
    apps: {
      breadcrumb: 'Game/App',
      title: 'Game/App',
      subtitle: 'Phân tích hoạt động game và ứng dụng trên hệ thống',
    },
    'market-share': {
      breadcrumb: 'Thị phần game',
      title: 'Thị phần game',
      subtitle: 'Phân tích thị phần và mức độ phổ biến của các game trong hệ thống',
    },
    behavior: {
      breadcrumb: 'Hành vi chơi',
      title: 'Hành vi chơi',
      subtitle: 'Phân tích thời điểm bắt đầu, kết thúc phiên chơi, thời lượng và tần suất',
    },
  }[activeTab]

  return (
    <div className="w-full relative z-10 pb-16">
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 pt-4 space-y-5">
        {/* ============================================================ */}
        {/* BREADCRUMB, PAGE TITLE & QUICK DATE CONTROLS                 */}
        {/* ============================================================ */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#64748B]">
              <button
                type="button"
                onClick={() => onBackToOverview('sec-gameapp')}
                className="w-6 h-6 rounded-full ref-glass-pill flex items-center justify-center text-[#243746] hover:text-[#06B6D4] transition cursor-pointer"
                title="Quay lại Tổng quan"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M15 19l-7-7 7-7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedGameId(null)
                }}
                className="hover:text-[#06B6D4] transition cursor-pointer"
              >
                Game &amp; Ứng dụng
              </button>
              <span>›</span>
              {selectedGame ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedGameId(null)}
                    className="hover:text-[#06B6D4] transition cursor-pointer"
                  >
                    {tabMeta.breadcrumb}
                  </button>
                  <span>/</span>
                  <span className="text-[#06B6D4] font-bold">{selectedGame.name}</span>
                </>
              ) : (
                <span className="text-[#243746] font-bold">{tabMeta.breadcrumb}</span>
              )}
              {activeFilteredStore && (
                <>
                  <span>/</span>
                  <span className="text-[#FFAA24] font-extrabold">{activeFilteredStore.name}</span>
                </>
              )}
            </div>

            <h1 className="text-[24px] sm:text-[34px] font-extrabold text-[#243746] tracking-tight mt-1 leading-tight">
              {selectedGame ? selectedGame.name : tabMeta.title}
            </h1>
            <p className="text-[13px] text-[#64748B] font-medium mt-0.5">
              {selectedGame
                ? `${selectedGame.categoryLabel} • Nhà phát hành: ${selectedGame.publisher} • Dữ liệu phiên chơi & Hiển thị Desktop thực tế`
                : activeFilteredStore
                  ? `${tabMeta.subtitle} — Đang lọc tiệm: ${activeFilteredStore.name} (${activeFilteredStore.region})`
                  : tabMeta.subtitle}
            </p>
          </div>

          {/* Right: Interactive Calendar Selector + Quick Date Preset Pills (Hôm nay first) */}
          <TopDateFilterBar
            value={filter}
            onChange={(next) => {
              setFilter(next)
              setCurrentPage(1)
            }}
          />
        </div>

        {/* ============================================================ */}
        {/* SHARED GLOBAL ANALYTICS FILTER BAR                           */}
        {/* ============================================================ */}
        <GlobalAnalyticsFilter
          value={filter}
          onChange={(next) => {
            setFilter(next)
            setCurrentPage(1)
          }}
        />

        {/* ============================================================ */}
        {/* THREE-TAB HORIZONTAL SUB-NAVIGATION BAR                      */}
        {/* ============================================================ */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="ref-glass-pill p-1.5 rounded-full inline-flex items-center gap-1 border border-white/85 overflow-x-auto max-w-full"
            role="tablist"
            aria-label="Phân hệ Game & Ứng dụng"
          >
            {(
              [
                {
                  key: 'apps',
                  label: 'Game/App',
                  badge: `${catalogTitles} tựa`,
                },
                {
                  key: 'market-share',
                  label: 'Thị phần game',
                  badge: isChain ? `Top ${Math.min(5, scaledGames.length)}` : 'Top 5 • 62,6%',
                },
                {
                  key: 'behavior',
                  label: 'Hành vi chơi',
                  badge: isChain ? 'Mẫu' : '2,3 game/phiên',
                },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.key && !selectedGame
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.key)}
                  className={
                    isActive
                      ? 'px-5 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[13px] font-extrabold shadow-[0_4px_14px_rgba(6,182,212,0.35)] transition flex items-center gap-2 cursor-pointer whitespace-nowrap'
                      : 'px-5 py-2 rounded-full text-[#64748B] hover:text-[#243746] hover:bg-white/60 text-[13px] font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap'
                  }
                >
                  <span>{tab.label}</span>
                  <span
                    className={
                      isActive
                        ? 'text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-white/25 text-white'
                        : 'text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E0F7FA]/80 text-[#06B6D4]'
                    }
                  >
                    {tab.badge}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold text-[#64748B]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ref-glass-pill text-[#243746]">
              <span className="w-2 h-2 rounded-full bg-[#06B6D4]" />
              <span>Nguồn: BootROM &amp; VVP Hiển thị Desktop Telemetry</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF7ED] border border-[#FFEDD5] text-[#FFAA24] font-bold">
              {isChain ? 'Số liệu trên chuỗi' : 'Dữ liệu minh họa'}
            </span>
          </div>
        </div>

        {/* ============================================================ */}
        {/* IF INDIVIDUAL GAME IS SELECTED -> RENDER GAME DETAIL VIEW    */}
        {/* ============================================================ */}
        {chainPending ? (
          <ChainLoadingCard error={chainAnalytics.isError} />
        ) : selectedGame ? (
          <GameDetailView
            game={selectedGame}
            filter={filter}
            previousTabLabel={tabMeta.breadcrumb}
            eligibleActiveDevices30d={eligibleActiveDevices30d}
            totalSystemStores={totalStoresCount}
            totalHoursScaled={totalHoursScaled}
            totalLaunchesScaled={totalLaunchesScaled}
            chainMode={isChain}
            onBack={() => setSelectedGameId(null)}
            onSelectStore={(storeId) => {
              const found = STORE_RECORDS.find((s) => s.id === storeId)
              if (found) {
                setFilter((prev) => ({
                  ...prev,
                  scope: 'store',
                  selectedRegion: found.region,
                  selectedStoreId: found.id,
                }))
              }
            }}
          />
        ) : activeTab === 'apps' ? (
          /* ============================================================ */
          /* TAB 01 — GAME/APP                                            */
          /* ============================================================ */
          <div className="space-y-5">
            {/* SECTION 01 — OVERVIEW KPIs (4 CARDS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Tổng game/app */}
              <div className="ref-glass-card p-5 flex flex-col justify-between relative overflow-hidden">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <rect x="2.5" y="6" width="19" height="12" rx="5" strokeWidth="2" />
                      <path d="M8 10v4M6 12h4" strokeLinecap="round" strokeWidth="2" />
                      <circle cx="15.5" cy="11" r="1" fill="currentColor" />
                      <circle cx="17.5" cy="13" r="1" fill="currentColor" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Danh mục hệ thống</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Tổng game/app</div>
                  <div className="text-[30px] font-extrabold text-[#243746] tracking-tight leading-tight tabular-nums mt-0.5">
                    {catalogTitles}
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">{isChain ? 'Chưa có lịch sử kỳ trước' : '↑ +8,6% so với kỳ trước'}</span>
                  ) : (
                    <span
                      className="text-[11.5px] text-[#64748B]"
                      title={isChain ? 'Game và ứng dụng có trên launcher của ít nhất một máy (máy gửi danh sách khi có phiên) hoặc đã có lượt chơi trong kỳ' : undefined}
                    >
                      {isChain ? 'Có trên launcher hoặc đã chơi' : <>Tựa game &amp; ứng dụng</>}
                    </span>
                  )}
                  <div className="w-20 h-7">
                    <MiniSparkline color="#06B6D4" points={[22, 19, 17, 14, 11, 8]} />
                  </div>
                </div>
              </div>

              {/* Card 2: Game đang chạy */}
              <div className="ref-glass-card p-5 flex flex-col justify-between relative overflow-hidden">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M13 10V3L4 14h7v7l9-11h-7z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#06B6D4]">Phiên xác thực</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Game đang chạy</div>
                  <div className="text-[30px] font-extrabold text-[#06B6D4] tracking-tight leading-tight tabular-nums mt-0.5">
                    {runningGamesCount}
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">{isChain ? 'Chưa có lịch sử kỳ trước' : '↑ +12,4% so với kỳ trước'}</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Có phiên đang hoạt động</span>
                  )}
                  <div className="w-20 h-7">
                    <MiniSparkline color="#22D3EE" points={[24, 20, 18, 13, 10, 6]} />
                  </div>
                </div>
              </div>

              {/* Card 3: Tiệm có game/app */}
              <div className="ref-glass-card p-5 flex flex-col justify-between relative overflow-hidden">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF7ED] border border-[#FFD08A]/70 text-[#FFAA24] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M3 9l1.5-5h15L21 9M3 9c0 1.657 1.343 3 3 3s3-1.343 3-3m-6 0v10a1 1 0 001 1h16a1 1 0 001-1V9m-12 0c0 1.657 1.343 3 3 3s3-1.343 3-3m0 0c0 1.657 1.343 3 3 3s3-1.343 3-3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#FFAA24]">{isChain ? `${formatDecimalVN((storesWithGameCount / Math.max(1, totalStoresCount)) * 100)}% độ phủ` : '76,2% độ phủ'}</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Tiệm có game/app</div>
                  <div className="text-[30px] font-extrabold text-[#243746] tracking-tight leading-tight tabular-nums mt-0.5">
                    {formatVNNumber(storesWithGameCount)}{' '}
                    <span className="text-[20px] font-bold text-[#64748B]">
                      / {formatVNNumber(totalStoresCount)}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">{isChain ? 'Chưa có lịch sử kỳ trước' : '↑ +5,2% so với kỳ trước'}</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Tiệm đã đồng bộ</span>
                  )}
                  <div className="w-20 h-7">
                    <MiniSparkline color="#FFAA24" points={[21, 19, 16, 15, 11, 9]} />
                  </div>
                </div>
              </div>

              {/* Card 4: Máy được cài đặt */}
              <div className="ref-glass-card p-5 flex flex-col justify-between relative overflow-hidden">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <rect x="3" y="4" width="18" height="12" rx="2" strokeWidth="2" />
                      <path d="M8 20h8M12 16v4" strokeLinecap="round" strokeWidth="2" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Thiết bị quản lý</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Máy được cài đặt</div>
                  <div className="text-[30px] font-extrabold text-[#243746] tracking-tight leading-tight tabular-nums mt-0.5">
                    {formatVNNumber(installedDevicesTotal)}
                  </div>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">{isChain ? 'Chưa có lịch sử kỳ trước' : '↑ +10,3% so với kỳ trước'}</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Máy có cài đặt game</span>
                  )}
                  <div className="w-20 h-7">
                    <MiniSparkline color="#06B6D4" points={[23, 20, 17, 13, 10, 7]} />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 02 (MỨC ĐỘ HOẠT ĐỘNG GAME/APP) & SECTION 03 (TÓM TẮT GAME/APP) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 8 Cols: Mức độ hoạt động game/app */}
              <div className="lg:col-span-8 ref-glass-card p-6 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#243746]">
                      Mức độ hoạt động game/app
                    </h2>
                    <p className="text-[12px] text-[#64748B] mt-0.5">
                      Số máy duy nhất có phiên chơi xác thực theo cửa sổ thời gian trượt (Không cộng gộp các khung 1 ngày, 7 ngày, 30 ngày)
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#06B6D4] bg-[#E0F7FA]/80 px-3 py-1 rounded-full">
                    Rolling Activity Windows
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center my-auto">
                  {/* Concentric Radial Chart */}
                  <div className="md:col-span-5 flex flex-col items-center justify-center">
                    <div className="relative w-[220px] h-[220px] flex items-center justify-center">
                      <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90">
                        <defs>
                          <linearGradient id="ring30dGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#67E8F9" />
                            <stop offset="100%" stopColor="#06B6D4" />
                          </linearGradient>
                          <linearGradient id="ring7dGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#22D3EE" />
                            <stop offset="100%" stopColor="#0891B2" />
                          </linearGradient>
                          <linearGradient id="ring1dGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#FFD08A" />
                            <stop offset="100%" stopColor="#FFAA24" />
                          </linearGradient>
                        </defs>
                        {/* Outer Track: 30d (r=88, C=552.9) */}
                        <circle
                          cx="110"
                          cy="110"
                          r="88"
                          fill="none"
                          stroke="#E2EEF8"
                          strokeWidth="15"
                        />
                        <circle
                          cx="110"
                          cy="110"
                          r="88"
                          fill="none"
                          stroke="url(#ring30dGrad)"
                          strokeWidth={activeRingWindow === '30d' ? '18' : '15'}
                          strokeLinecap="round"
                          strokeDasharray="498 553"
                          className="cursor-pointer transition-all"
                          onMouseEnter={() => setActiveRingWindow('30d')}
                          onMouseLeave={() => setActiveRingWindow(null)}
                          onClick={() =>
                            setActiveRingWindow((prev) => (prev === '30d' ? null : '30d'))
                          }
                        />
                        {/* Middle Track: 7d (r=66, C=414.7) */}
                        <circle
                          cx="110"
                          cy="110"
                          r="66"
                          fill="none"
                          stroke="#E2EEF8"
                          strokeWidth="15"
                        />
                        <circle
                          cx="110"
                          cy="110"
                          r="66"
                          fill="none"
                          stroke="url(#ring7dGrad)"
                          strokeWidth={activeRingWindow === '7d' ? '18' : '15'}
                          strokeLinecap="round"
                          strokeDasharray="348 415"
                          className="cursor-pointer transition-all"
                          onMouseEnter={() => setActiveRingWindow('7d')}
                          onMouseLeave={() => setActiveRingWindow(null)}
                          onClick={() =>
                            setActiveRingWindow((prev) => (prev === '7d' ? null : '7d'))
                          }
                        />
                        {/* Inner Track: 1d (r=44, C=276.5) */}
                        <circle
                          cx="110"
                          cy="110"
                          r="44"
                          fill="none"
                          stroke="#E2EEF8"
                          strokeWidth="15"
                        />
                        <circle
                          cx="110"
                          cy="110"
                          r="44"
                          fill="none"
                          stroke="url(#ring1dGrad)"
                          strokeWidth={activeRingWindow === '1d' ? '18' : '15'}
                          strokeLinecap="round"
                          strokeDasharray="195 277"
                          className="cursor-pointer transition-all"
                          onMouseEnter={() => setActiveRingWindow('1d')}
                          onMouseLeave={() => setActiveRingWindow(null)}
                          onClick={() =>
                            setActiveRingWindow((prev) => (prev === '1d' ? null : '1d'))
                          }
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                        {activeRingWindow === '1d' ? (
                          <>
                            <span className="text-[11px] font-bold text-[#FFAA24]">Hôm nay</span>
                            <span className="text-[19px] font-extrabold text-[#243746] tabular-nums">
                              {formatVNNumber(activeDevices1d)} máy
                            </span>
                            <span className="text-[10.5px] font-semibold text-[#FFAA24]">
                              {formatDecimalVN(
                                (activeDevices1d / Math.max(1, installedDevicesTotal)) * 100,
                              )}
                              % máy cài đặt
                            </span>
                          </>
                        ) : activeRingWindow === '7d' ? (
                          <>
                            <span className="text-[11px] font-bold text-[#0891B2]">7 ngày</span>
                            <span className="text-[19px] font-extrabold text-[#243746] tabular-nums">
                              {formatVNNumber(activeDevices7d)} máy
                            </span>
                            <span className="text-[10.5px] font-semibold text-[#06B6D4]">
                              {formatDecimalVN(
                                (activeDevices7d / Math.max(1, installedDevicesTotal)) * 100,
                              )}
                              % máy cài đặt
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] font-bold text-[#64748B]">30 ngày</span>
                            <span className="text-[20px] font-extrabold text-[#243746] tabular-nums">
                              {formatVNNumber(eligibleActiveDevices30d)}
                            </span>
                            <span className="text-[10.5px] font-semibold text-[#06B6D4]">
                              máy active
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right 3 Rolling Activity Callouts */}
                  <div className="md:col-span-7 space-y-3.5">
                    {/* Callout 1: Hôm nay */}
                    <div className="p-3.5 rounded-2xl bg-white/65 border border-white flex items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] border border-[#FFD08A] text-[#FFAA24] flex items-center justify-center shrink-0">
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
                          <div className="text-[12.5px] font-bold text-[#64748B]">
                            Máy có chơi game hôm nay
                          </div>
                          <div className="text-[22px] font-extrabold text-[#243746] tabular-nums leading-tight">
                            {formatVNNumber(activeDevices1d)}{' '}
                            <span className="text-[13px] font-bold text-[#64748B]">máy</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11.5px] font-bold text-[#FFAA24] bg-[#FFF7ED] px-2.5 py-1 rounded-full tabular-nums">
                        {isChain ? `${formatDecimalVN((activeDevices1d / Math.max(1, eligibleActiveDevices30d)) * 100)}% máy 30d` : '70,3% máy 30d'}
                      </span>
                    </div>

                    {/* Callout 2: 7 ngày */}
                    <div className="p-3.5 rounded-2xl bg-white/65 border border-white flex items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] border border-[#67E8F9] text-[#06B6D4] flex items-center justify-center shrink-0">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <rect x="3" y="4" width="18" height="17" rx="2.5" strokeWidth="2" />
                            <path d="M8 2.5v3M16 2.5v3M3 9.5h18" strokeLinecap="round" strokeWidth="2" />
                          </svg>
                        </div>
                        <div>
                          <div className="text-[12.5px] font-bold text-[#64748B]">
                            Máy có chơi game trong 7 ngày
                          </div>
                          <div className="text-[22px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                            {formatVNNumber(activeDevices7d)}{' '}
                            <span className="text-[13px] font-bold text-[#64748B]">máy</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11.5px] font-bold text-[#06B6D4] bg-[#E0F7FA] px-2.5 py-1 rounded-full tabular-nums">
                        {isChain ? `${formatDecimalVN((activeDevices7d / Math.max(1, eligibleActiveDevices30d)) * 100)}% máy 30d` : '91,8% máy 30d'}
                      </span>
                    </div>

                    {/* Callout 3: 30 ngày */}
                    <div className="p-3.5 rounded-2xl bg-white/65 border border-white flex items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] border border-[#22D3EE] text-[#06B6D4] flex items-center justify-center shrink-0">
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
                          <div className="text-[12.5px] font-bold text-[#64748B]">
                            Máy có chơi game trong 30 ngày
                          </div>
                          <div className="text-[22px] font-extrabold text-[#243746] tabular-nums leading-tight">
                            {formatVNNumber(eligibleActiveDevices30d)}{' '}
                            <span className="text-[13px] font-bold text-[#64748B]">máy</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11.5px] font-bold text-[#243746] bg-slate-100 px-2.5 py-1 rounded-full tabular-nums">
                        Mẫu số chuẩn 30d
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 4 Cols: SECTION 03 — TÓM TẮT GAME/APP */}
              <div className="lg:col-span-4 ref-glass-card p-6 flex flex-col justify-between">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Tóm tắt game/app</h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Dữ liệu phiên chơi và sự kiện khởi chạy hôm nay
                  </p>
                </div>

                <div className="space-y-3.5 my-auto pt-3">
                  {/* Compact Card 1 */}
                  <div className="p-4 rounded-2xl bg-white/70 border border-white flex items-center gap-3.5 shadow-xs">
                    <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <rect x="2.5" y="6" width="19" height="12" rx="5" strokeWidth="2" />
                        <path d="M8 10v4M6 12h4" strokeLinecap="round" strokeWidth="2" />
                        <circle cx="15.5" cy="11" r="1" fill="currentColor" />
                        <circle cx="17.5" cy="13" r="1" fill="currentColor" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#64748B]">
                        Tổng số game/app trên hệ thống
                      </div>
                      <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                        {catalogTitles}
                      </div>
                    </div>
                  </div>

                  {/* Compact Card 2 */}
                  <div className="p-4 rounded-2xl bg-white/70 border border-white flex items-center gap-3.5 shadow-xs">
                    <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.9"
                        />
                      </svg>
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#64748B]">
                        Game có phát sinh chơi hôm nay
                      </div>
                      <div className="text-[24px] font-extrabold text-[#243746] tabular-nums leading-tight">
                        {runningGamesCount} <span className="text-[15px] font-bold text-[#06B6D4]">game</span>
                      </div>
                    </div>
                  </div>

                  {/* Compact Card 3 */}
                  <div className="p-4 rounded-2xl bg-white/70 border border-white flex items-center gap-3.5 shadow-xs">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF7ED] text-[#FFAA24] flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#64748B]">
                        Lượt mở game hôm nay
                      </div>
                      <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums leading-tight">
                        {isChain ? '—' : formatVNNumber(todayLaunchesScaled)}{' '}
                        <span className="text-[15px] font-bold">lượt</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 04 (GAME NỔI BẬT) & SECTION 05 (INSIGHT CHÍNH) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 8 Cols: Game nổi bật (3 Featured Cards) */}
              <div className="lg:col-span-8 ref-glass-card p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Game nổi bật</h2>
                  <span className="text-[11.5px] font-semibold text-[#64748B]">
                    Nhấn vào thẻ để xem chi tiết game
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-auto">
                  {/* Featured 1: Game có nhiều người chơi nhất */}
                  <button
                    type="button"
                    onClick={() => featured[0].id && setSelectedGameId(featured[0].id)}
                    className="p-4 rounded-2xl bg-gradient-to-b from-[#FFF7ED]/90 to-white/80 border border-[#FFD08A]/70 text-left flex flex-col items-center justify-between hover:scale-[1.01] transition cursor-pointer relative shadow-xs"
                  >
                    <span className="absolute top-3 left-3 w-6 h-6 rounded-full bg-gradient-to-b from-[#FFAA24] to-[#F59E0B] text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs">
                      1
                    </span>
                    <div className="w-14 h-14 rounded-2xl bg-[#0F2942] border-2 border-[#FFAA24] flex items-center justify-center text-[#FFAA24] font-serif font-black text-[26px] shadow-md mt-2">
                      {featured[0].code}
                    </div>
                    <div className="text-center mt-3">
                      <div className="text-[11.5px] font-semibold text-[#64748B]">
                        {featured[0].label}
                      </div>
                      <div className="text-[15px] font-extrabold text-[#243746] mt-0.5">
                        {featured[0].name}
                      </div>
                      <div className="text-[14px] font-extrabold text-[#FFAA24] tabular-nums mt-1">
                        {featured[0].value}
                      </div>
                    </div>
                    <div className="mt-2 text-[11px] font-bold text-[#06B6D4]">
                      {featured[0].foot}
                    </div>
                  </button>

                  {/* Featured 2: Game có tổng giờ chơi cao nhất */}
                  <button
                    type="button"
                    onClick={() => featured[1].id && setSelectedGameId(featured[1].id)}
                    className="p-4 rounded-2xl bg-gradient-to-b from-[#E0F7FA]/75 to-white/80 border border-[#67E8F9]/70 text-left flex flex-col items-center justify-between hover:scale-[1.01] transition cursor-pointer relative shadow-xs"
                  >
                    <span className="absolute top-3 left-3 w-6 h-6 rounded-full bg-gradient-to-b from-[#22D3EE] to-[#06B6D4] text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs">
                      2
                    </span>
                    <div className="w-14 h-14 rounded-2xl bg-[#0F2942] border-2 border-[#22D3EE] flex items-center justify-center text-[#22D3EE] font-serif font-black text-[26px] shadow-md mt-2">
                      {featured[1].code}
                    </div>
                    <div className="text-center mt-3">
                      <div className="text-[11.5px] font-semibold text-[#64748B]">
                        {featured[1].label}
                      </div>
                      <div className="text-[15px] font-extrabold text-[#243746] mt-0.5">
                        {featured[1].name}
                      </div>
                      <div className="text-[14px] font-extrabold text-[#06B6D4] tabular-nums mt-1">
                        {featured[1].value}
                      </div>
                    </div>
                    <div className="mt-2 text-[11px] font-bold text-[#06B6D4]">
                      {featured[1].foot}
                    </div>
                  </button>

                  {/* Featured 3: Game giảm mạnh nhất */}
                  <button
                    type="button"
                    onClick={() => featured[2].id && setSelectedGameId(featured[2].id)}
                    className="p-4 rounded-2xl bg-gradient-to-b from-[#FFF7ED]/70 to-white/80 border border-[#FFD08A]/70 text-left flex flex-col items-center justify-between hover:scale-[1.01] transition cursor-pointer relative shadow-xs"
                  >
                    <span className="absolute top-3 left-3 w-6 h-6 rounded-full bg-[#FFAA24] text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs">
                      3
                    </span>
                    <div className="w-14 h-14 rounded-2xl bg-[#2D1B18] border-2 border-[#FFAA24] flex items-center justify-center text-[#FFAA24] font-extrabold text-[20px] shadow-md mt-2">
                      {featured[2].code}
                    </div>
                    <div className="text-center mt-3">
                      <div className="text-[11.5px] font-semibold text-[#64748B]">
                        {featured[2].label}
                      </div>
                      <div className="text-[15px] font-extrabold text-[#243746] mt-0.5">
                        {featured[2].name}
                      </div>
                      <div className="text-[16px] font-extrabold text-[#FFAA24] tabular-nums mt-1">
                        {featured[2].value}
                      </div>
                    </div>
                    <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
                      {featured[2].foot}
                    </div>
                  </button>
                </div>
              </div>

              {/* Right 4 Cols: SECTION 05 — INSIGHT CHÍNH */}
              <div className="lg:col-span-4 ref-glass-card p-6 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Insight chính</h2>
                </div>

                <div className="space-y-3 my-auto pt-3 text-[12.5px] text-[#64748B] font-medium">
                  — Chưa có nhận định tính sẵn trên chuỗi
                </div>
              </div>
            </div>

            {/* SECTION 06 — CHI TIẾT THEO TỪNG GAME (DATA TABLE) */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Chi tiết theo từng game
                  </h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Nhấn vào từng dòng game để mở trang phân tích chi tiết theo tiệm và máy
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Search input */}
                  <div className="ref-glass-pill px-3.5 py-1.5 rounded-full flex items-center gap-2 border border-white/80 min-w-[210px]">
                    <svg
                      className="w-4 h-4 text-[#64748B]"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <circle cx="11" cy="11" r="7" strokeWidth="2" />
                      <path d="M20 20l-3.5-3.5" strokeLinecap="round" strokeWidth="2" />
                    </svg>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value)
                        setCurrentPage(1)
                      }}
                      placeholder="Tìm tên game, nhà phát hành..."
                      className="bg-transparent text-[12px] text-[#243746] placeholder-[#64748B] focus:outline-none w-full"
                    />
                  </div>

                  {/* Category filter */}
                  <select
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value)
                      setCurrentPage(1)
                    }}
                    aria-label="Lọc theo thể loại"
                    className="ref-glass-pill px-3.5 py-1.5 rounded-full text-[12px] font-semibold text-[#243746] border border-white/80 focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">Tất cả thể loại</option>
                    <option value="fps">FPS / Shooter</option>
                    <option value="moba">MOBA</option>
                    <option value="sports">Bóng đá / Thể thao</option>
                    <option value="rpg">MMORPG / RPG</option>
                    <option value="survival">Sinh tồn</option>
                    <option value="strategy">Chiến thuật</option>
                    <option value="sandbox">Sandbox / Mô phỏng</option>
                    <option value="app">Ứng dụng ngoài game</option>
                  </select>

                  {/* Export CSV button */}
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="ref-glass-pill px-3.5 py-1.5 rounded-full text-[12px] font-bold text-[#243746] hover:text-[#06B6D4] border border-white/80 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                    <span>Xuất Excel / CSV</span>
                  </button>
                </div>
              </div>

              <ResponsiveTableContainer minWidthClass="min-w-[880px]">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11.5px] font-bold text-[#64748B] whitespace-nowrap">
                      <th className="py-3 px-2.5 w-10">#</th>
                      <th className="py-3 px-2.5 vvp-sticky-col">Game</th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('devices1d')}
                      >
                        Máy/ngày {sortField === 'devices1d' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('devices7d')}
                      >
                        Máy/7 ngày {sortField === 'devices7d' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('devices30d')}
                      >
                        Máy/30 ngày {sortField === 'devices30d' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('peakConcurrent')}
                      >
                        Peak đồng thời {sortField === 'peakConcurrent' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('storesInstalled')}
                      >
                        Tiệm cài {sortField === 'storesInstalled' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('storesPlaying')}
                      >
                        Tiệm có chơi {sortField === 'storesPlaying' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                      <th
                        className="py-3 px-2.5 text-right cursor-pointer hover:text-[#06B6D4]"
                        onClick={() => handleSort('growth30d')}
                      >
                        Tăng trưởng 30 ngày {sortField === 'growth30d' ? (sortAsc ? '↑' : '↓') : ''}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50 text-[12.5px]">
                    {paginatedTableGames.map((game, idx) => {
                      const isTop3 = game.rank <= 3
                      return (
                        <tr
                          key={game.id}
                          onClick={() => setSelectedGameId(game.id)}
                          className="hover:bg-[#E0F7FA]/45 transition cursor-pointer group"
                        >
                          <td className="py-3 px-2.5 whitespace-nowrap">
                            <span
                              className={
                                game.rank === 1
                                  ? 'w-6 h-6 rounded-full bg-gradient-to-b from-[#FFAA24] to-[#F59E0B] text-white text-[11px] font-extrabold inline-flex items-center justify-center'
                                  : isTop3
                                    ? 'w-6 h-6 rounded-full bg-gradient-to-b from-[#22D3EE] to-[#06B6D4] text-white text-[11px] font-extrabold inline-flex items-center justify-center'
                                    : 'w-6 h-6 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold inline-flex items-center justify-center'
                              }
                            >
                              {(currentPage - 1) * pageSize + idx + 1}
                            </span>
                          </td>
                          <td className="py-3 px-2.5 vvp-sticky-col whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-extrabold shrink-0"
                                style={{
                                  backgroundColor: game.badgeBg,
                                  color: game.badgeText,
                                }}
                              >
                                {game.shortCode}
                              </span>
                              <div>
                                <div className="font-bold text-[#243746] group-hover:text-[#06B6D4] transition">
                                  {game.name}
                                </div>
                                <div className="text-[11px] text-[#64748B]">
                                  {game.categoryLabel} • {game.publisher}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2.5 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.devices1d)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.devices7d)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-extrabold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.devices30d)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.peakConcurrent)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-bold text-[#06B6D4] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.storesInstalled)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-bold text-[#FFAA24] tabular-nums whitespace-nowrap">
                            {formatVNNumber(game.storesPlaying)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-extrabold tabular-nums whitespace-nowrap">
                            <span
                              className={
                                game.growth30d >= 0 ? 'text-[#06B6D4]' : 'text-[#FFAA24]'
                              }
                            >
                              {isChain
                                ? '—'
                                : game.growth30d >= 0
                                  ? `+${formatDecimalVN(game.growth30d)}%`
                                  : `${formatDecimalVN(game.growth30d)}%`}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ResponsiveTableContainer>

              {/* Pagination Footer */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#64748B]">
                <div>
                  Hiển thị{' '}
                  <strong className="text-[#243746]">
                    {(currentPage - 1) * pageSize + 1} -{' '}
                    {Math.min(currentPage * pageSize, filteredTableGames.length)}
                  </strong>{' '}
                  trên tổng <strong className="text-[#243746]">{filteredTableGames.length}</strong> game/app được theo dõi (Danh mục toàn hệ thống: {catalogTitles} tựa)
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-full ref-glass-pill text-[#243746] disabled:opacity-40 cursor-pointer"
                  >
                    ‹ Trước
                  </button>
                  {Array.from({ length: totalTablePages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={
                        page === currentPage
                          ? 'w-7 h-7 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white font-bold text-[12px] cursor-pointer'
                          : 'w-7 h-7 rounded-full ref-glass-pill text-[#64748B] hover:text-[#243746] font-semibold text-[12px] cursor-pointer'
                      }
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={currentPage >= totalTablePages}
                    onClick={() => setCurrentPage((p) => Math.min(totalTablePages, p + 1))}
                    className="px-3 py-1 rounded-full ref-glass-pill text-[#243746] disabled:opacity-40 cursor-pointer"
                  >
                    Sau ›
                  </button>
                </div>
              </div>
            </div>

            {/* SECTION 07 — ĐỘ PHỦ CÀI ĐẶT VS CÓ CHƠI */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Độ phủ cài đặt vs có chơi
                  </h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    So sánh số tiệm đã cài đặt game với số tiệm thực tế phát sinh phiên chơi hợp lệ
                  </p>
                </div>

                <div className="flex items-center gap-4 text-[12px] font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#06B6D4]" />
                    <span>Tiệm cài</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#243746]">
                    <span className="w-3 h-3 rounded-full bg-[#FFAA24]" />
                    <span>Tiệm có chơi</span>
                  </span>
                </div>
              </div>

              <div className="pt-2 overflow-x-auto">
                <div className="min-w-[780px] grid grid-cols-10 gap-3 items-end pt-6 pb-2 px-2 border-b border-slate-200/70">
                  {top10Games.map((g) => {
                    const maxStores = Math.max(1, totalStoresCount)
                    const installHeightPct = Math.min(100, Math.round((g.storesInstalled / maxStores) * 100))
                    const playHeightPct = Math.min(100, Math.round((g.storesPlaying / maxStores) * 100))
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGameId(g.id)}
                        className="flex flex-col items-center group cursor-pointer"
                      >
                        <div className="flex items-end justify-center gap-2 h-[150px] w-full">
                          {/* Cyan bar: Tiệm cài */}
                          <div className="flex flex-col items-center justify-end h-full">
                            <span className="text-[10.5px] font-extrabold text-[#06B6D4] tabular-nums mb-1">
                              {g.storesInstalled}
                            </span>
                            <div
                              className="w-3.5 rounded-t-full bg-gradient-to-t from-[#67E8F9]/60 to-[#06B6D4] relative transition-all group-hover:brightness-105"
                              style={{ height: `${Math.max(18, installHeightPct)}%` }}
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-[#06B6D4] border-2 border-white shadow-xs block -mt-1" />
                            </div>
                          </div>

                          {/* Orange bar: Tiệm có chơi */}
                          <div className="flex flex-col items-center justify-end h-full">
                            <span className="text-[10.5px] font-extrabold text-[#FFAA24] tabular-nums mb-1">
                              {g.storesPlaying}
                            </span>
                            <div
                              className="w-3.5 rounded-t-full bg-gradient-to-t from-[#FFD08A]/60 to-[#FFAA24] relative transition-all group-hover:brightness-105"
                              style={{ height: `${Math.max(15, playHeightPct)}%` }}
                            >
                              <span className="w-3.5 h-3.5 rounded-full bg-[#FFAA24] border-2 border-white shadow-xs block -mt-1" />
                            </div>
                          </div>
                        </div>
                        <span className="mt-2.5 text-[11px] font-bold text-[#243746] group-hover:text-[#06B6D4] text-center line-clamp-1">
                          {g.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'market-share' ? (
          /* ============================================================ */
          /* TAB 02 — THỊ PHẦN GAME                                       */
          /* ============================================================ */
          <div className="space-y-5">
            {/* SECTION 01 — TỔNG QUAN THỊ PHẦN (3-COLUMN TOP ROW) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 5 Cols: Tổng quan thị phần */}
              <div className="lg:col-span-5 ref-glass-card p-5 flex flex-col justify-between">
                <h2 className="text-[16px] font-extrabold text-[#243746] mb-3">
                  Tổng quan thị phần
                </h2>
                <div className="space-y-2.5 text-[12px] my-auto">
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/60">
                    <span className="w-6 h-6 rounded-lg bg-[#E0F7FA] text-[#06B6D4] font-bold flex items-center justify-center shrink-0">
                      ★
                    </span>
                    <span className="text-[#243746] font-medium">
                      Game được chơi nhiều nhất:{' '}
                      <strong className="font-extrabold text-[#06B6D4]">
                        {gameLive?.hoursLive && scaledGames[0]
                          ? `${scaledGames[0].name} – ${formatVNNumber(scaledGames[0].devices30d)} máy trong kỳ`
                          : 'League of Legends – 89,0% máy'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/60">
                    <span className="w-6 h-6 rounded-lg bg-[#E0F7FA] text-[#06B6D4] font-bold flex items-center justify-center shrink-0">
                      ⏱
                    </span>
                    <span className="text-[#243746] font-medium">
                      Game có tổng giờ chơi cao nhất:{' '}
                      <strong className="font-extrabold">
                        {gameLive?.hoursLive && scaledGames[0]
                          ? `${scaledGames[0].name} – ${formatVNNumber(scaledGames[0].totalHours30d)} giờ`
                          : 'League of Legends – 18,6%'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/60">
                    <span className="w-6 h-6 rounded-lg bg-[#FFF7ED] text-[#FFAA24] font-bold flex items-center justify-center shrink-0">
                      ▶
                    </span>
                    <span className="text-[#243746] font-medium">
                      Game có lượt mở nhiều nhất:{' '}
                      <strong className="font-extrabold">
                        {gameLive?.hoursLive && scaledGames[0]
                          ? `${[...scaledGames].sort((a, b) => b.launches30d - a.launches30d)[0]?.name} – ${formatVNNumber(scaledGames.reduce((sum, game) => sum + game.launches30d, 0))} lượt`
                          : 'League of Legends – 18,8%'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/60">
                    <span className="w-6 h-6 rounded-lg bg-[#E0F7FA] text-[#06B6D4] font-bold flex items-center justify-center shrink-0">
                      ⊕
                    </span>
                    <span className="text-[#243746] font-medium">
                      Thể loại phổ biến nhất:{' '}
                      <strong className="font-extrabold text-[#06B6D4]">
                        {gameLive?.categoryLive
                          ? `${scaledGames[0]?.categoryLabel} – đã có thể loại`
                          : 'FPS / Shooter – 34,2% giờ chơi'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white/60">
                    <span className="w-6 h-6 rounded-lg bg-[#FFF7ED] text-[#FFAA24] font-bold flex items-center justify-center shrink-0">
                      ⌂
                    </span>
                    <span className="text-[#243746] font-medium">
                      Độ phủ cài đặt cao nhất:{' '}
                      <strong className="font-extrabold text-[#FFAA24]">
                        —
                      </strong>
                      
                    </span>
                  </div>
                </div>
              </div>

              {/* Center 3 Cols: Top 5 game theo giờ chơi Donut */}
              <div className="lg:col-span-3 ref-glass-card p-5 flex flex-col items-center justify-center">
                <div className="relative w-[178px] h-[178px] flex items-center justify-center">
                  <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                    <circle cx="60" cy="60" r="46" fill="none" stroke="#E2EEF8" strokeWidth="12" />
                    {/* Top 5 combined segments = 62.6% (181 out of 289 circumference) */}
                    {[
                      { idx: 0, color: '#06B6D4', dash: '54 289', offset: '0' },
                      { idx: 1, color: '#22D3EE', dash: '49 289', offset: '-54' },
                      { idx: 2, color: '#FFAA24', dash: '26 289', offset: '-103' },
                      { idx: 3, color: '#67E8F9', dash: '26 289', offset: '-129' },
                      { idx: 4, color: '#FFD08A', dash: '26 289', offset: '-155' },
                    ].map((seg) => (
                      <circle
                        key={seg.idx}
                        cx="60"
                        cy="60"
                        r="46"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={activeTop5HourIdx === seg.idx ? '15' : '12'}
                        strokeDasharray={seg.dash}
                        strokeDashoffset={seg.offset}
                        className="cursor-pointer transition-all"
                        onMouseEnter={() => setActiveTop5HourIdx(seg.idx)}
                        onMouseLeave={() => setActiveTop5HourIdx(null)}
                        onClick={() =>
                          setActiveTop5HourIdx((prev) => (prev === seg.idx ? null : seg.idx))
                        }
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                    {activeTop5HourIdx !== null && top10Games[activeTop5HourIdx] ? (
                      <>
                        <span className="text-[11px] font-bold text-[#06B6D4] truncate max-w-[115px]">
                          {top10Games[activeTop5HourIdx].name}
                        </span>
                        <span className="text-[20px] font-extrabold text-[#243746] leading-tight tabular-nums mt-0.5">
                          {formatDecimalVN(
                            (top10Games[activeTop5HourIdx].totalHours30d / totalHoursScaled) * 100,
                          )}
                          %
                        </span>
                        <span className="text-[10px] font-semibold text-[#64748B] tabular-nums">
                          {formatVNNumber(top10Games[activeTop5HourIdx].totalHours30d)} giờ
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[28px] font-extrabold text-[#243746] leading-none tabular-nums">
                          {isChain ? '—' : '62,6%'}
                        </span>
                        <span className="text-[11.5px] font-bold text-[#06B6D4] mt-1">
                          Top 5 game
                        </span>
                        <span className="text-[11px] font-medium text-[#64748B]">
                          theo tổng giờ chơi
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-[#64748B] font-medium text-center mt-2">
                  Mẫu số: {formatVNNumber(totalHoursScaled)} giờ chơi thực tế (Chạm để xem chi tiết)
                </div>
              </div>

              {/* Right 4 Cols: Game dẫn đầu */}
              <div className="lg:col-span-4 ref-glass-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Game dẫn đầu</h2>
                  <button
                    type="button"
                    onClick={() => setSelectedGameId('game-lol')}
                    className="text-[11.5px] font-bold text-[#06B6D4] hover:underline cursor-pointer"
                  >
                    Chi tiết →
                  </button>
                </div>

                <div className="my-auto space-y-3 pt-2">
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-[#FFF7ED] to-white/80 border border-[#FFD08A]/70">
                    <div className="w-11 h-11 rounded-xl bg-[#0F2942] text-[#FFAA24] font-serif font-black text-[20px] flex items-center justify-center shrink-0">
                      {gameLive?.hoursLive ? scaledGames[0]?.shortCode ?? '?' : 'L'}
                    </div>
                    <div>
                      <div className="text-[15px] font-extrabold text-[#243746]">
                        {gameLive?.hoursLive ? scaledGames[0]?.name ?? '—' : 'League of Legends'}
                      </div>
                      <div className="text-[11.5px] text-[#64748B] font-medium">
                        {gameLive?.hoursLive
                          ? `${scaledGames[0]?.categoryLabel ?? 'Chưa phân loại'} • ${scaledGames[0]?.publisher ?? '—'}`
                          : 'MOBA • Riot Games'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-white/70 border border-white">
                      <div className="text-[11px] font-semibold text-[#64748B]">
                        Tỷ trọng giờ chơi
                      </div>
                      <div className="text-[20px] font-extrabold text-[#06B6D4] tabular-nums">
                        {gameLive?.hoursLive
                          ? `${formatDecimalVN(
                              (scaledGames[0]?.totalHours30d ?? 0) /
                                Math.max(1, scaledGames.reduce((sum, game) => sum + game.totalHours30d, 0)) *
                                100,
                            )}%`
                          : '18,6%'}
                      </div>
                      <div className="text-[10.5px] text-[#64748B]">
                        {formatVNNumber((scaledGames[0]?.totalHours30d ?? 0))} giờ
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-white/70 border border-white">
                      <div className="text-[11px] font-semibold text-[#64748B]">
                        Tỷ trọng lượt mở
                      </div>
                      <div className="text-[20px] font-extrabold text-[#FFAA24] tabular-nums">
                        {gameLive?.hoursLive
                          ? `${formatDecimalVN(
                              (scaledGames[0]?.launches30d ?? 0) /
                                Math.max(1, scaledGames.reduce((sum, game) => sum + game.launches30d, 0)) *
                                100,
                            )}%`
                          : '18,8%'}
                      </div>
                      <div className="text-[10.5px] text-[#64748B]">
                        {formatVNNumber((scaledGames[0]?.launches30d ?? 0))} lượt
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 02 — GAME DẪN ĐẦU (4 FEATURED CARDS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {scaledGames.slice(0, 4).map((g, idx) => {
                const shareOfActiveDevices = (g.devices30d / eligibleActiveDevices30d) * 100
                const isCyanCard = idx % 2 === 0
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGameId(g.id)}
                    className={
                      isCyanCard
                        ? 'p-4 rounded-2xl bg-gradient-to-br from-[#22D3EE] to-[#06B6D4] text-white text-left shadow-[0_8px_22px_rgba(6,182,212,0.28)] hover:scale-[1.01] transition cursor-pointer flex flex-col justify-between'
                        : 'p-4 rounded-2xl bg-gradient-to-br from-[#FFAA24] to-[#F59E0B] text-white text-left shadow-[0_8px_22px_rgba(245,158,11,0.26)] hover:scale-[1.01] transition cursor-pointer flex flex-col justify-between'
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-10 h-10 rounded-xl bg-white/95 text-[#243746] font-extrabold text-[15px] flex items-center justify-center shadow-xs shrink-0">
                          {g.shortCode}
                        </span>
                        <div>
                          <div className="font-extrabold text-[15px] leading-tight">{g.name}</div>
                          <div className="text-[11px] text-white/85 font-medium">
                            {g.categoryLabel}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold bg-white/20 px-2 py-0.5 rounded-full">
                        #{g.rank}
                      </span>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-[19px] font-extrabold tabular-nums">
                          {formatVNNumber(g.devices30d)} máy
                        </div>
                        <div className="text-[11px] text-white/90 font-medium">
                          {isChain ? `${formatVNNumber(g.launches30d)} lượt chơi` : `↑ +${formatDecimalVN(g.growth30d)}% kỳ này`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[20px] font-extrabold tabular-nums leading-tight">
                          {formatDecimalVN(shareOfActiveDevices)}%
                        </div>
                        <div className="text-[10.5px] text-white/90 font-semibold">
                          tỷ trọng máy chơi
                        </div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* SECTION 03 — TỶ TRỌNG MÁY CHƠI TỪNG GAME */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Tỷ trọng máy chơi từng game
                  </h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Công thức: Số máy có chơi game trong 30 ngày /{' '}
                    <strong className="text-[#243746]">
                      {formatVNNumber(eligibleActiveDevices30d)} máy có chơi game hợp lệ
                    </strong>{' '}
                    × 100 (Một máy có thể chơi nhiều game nên tổng các tỷ trọng không cộng gộp thành 100%)
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-12 gap-3 px-2 pb-1 text-[11.5px] font-bold text-[#64748B] border-b border-slate-200/70">
                  <div className="col-span-1">#</div>
                  <div className="col-span-3">Game</div>
                  <div className="col-span-2 text-right">Máy chơi trong 30 ngày</div>
                  <div className="col-span-4">Độ phủ trên máy hoạt động</div>
                  <div className="col-span-2 text-right">Tỷ trọng máy</div>
                </div>

                {top10Games.map((g, idx) => {
                  const pct = (g.devices30d / eligibleActiveDevices30d) * 100
                  const isCyanBar = idx % 2 === 0
                  return (
                    <div
                      key={g.id}
                      onClick={() => setSelectedGameId(g.id)}
                      className="grid grid-cols-12 gap-3 items-center px-2 py-2 rounded-xl hover:bg-[#E0F7FA]/45 transition cursor-pointer"
                    >
                      <div className="col-span-1">
                        <span
                          className={
                            idx === 0
                              ? 'w-6 h-6 rounded-full bg-[#FFAA24] text-white text-[11px] font-extrabold inline-flex items-center justify-center'
                              : 'w-6 h-6 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-bold inline-flex items-center justify-center'
                          }
                        >
                          {g.rank}
                        </span>
                      </div>
                      <div className="col-span-3 font-bold text-[#243746] text-[13px] truncate">
                        {g.name}
                      </div>
                      <div className="col-span-2 text-right font-extrabold text-[#243746] text-[13px] tabular-nums">
                        {formatVNNumber(g.devices30d)}
                      </div>
                      <div className="col-span-4">
                        <div className="w-full h-3 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className={
                              isCyanBar
                                ? 'h-full rounded-full bg-gradient-to-r from-[#67E8F9] to-[#06B6D4]'
                                : 'h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                            }
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                      <div className="col-span-2 text-right font-extrabold text-[#243746] text-[13px] tabular-nums">
                        {formatDecimalVN(pct)}%
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* SECTION 04 (THỊ PHẦN THEO TỔNG GIỜ CHƠI) & SECTION 05 (THỊ PHẦN THEO LƯỢT MỞ) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 6 Cols: SECTION 04 — Thị phần theo tổng giờ chơi */}
              <div className="lg:col-span-6 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-b from-[#22D3EE] to-[#06B6D4] text-white font-extrabold text-[13px] flex items-center justify-center">
                      2
                    </span>
                    <h2 className="text-[15.5px] font-extrabold text-[#243746]">
                      Thị phần theo tổng giờ chơi
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11.5px] font-extrabold tabular-nums">
                    Tổng: {formatVNNumber(totalHoursScaled)} giờ
                  </span>
                </div>

                <ResponsiveTableContainer minWidthClass="min-w-[360px]">
                  <table className="w-full text-left border-collapse text-[12px] min-w-[360px]">
                    <thead>
                      <tr className="border-b border-slate-200/70 text-[#64748B] font-bold whitespace-nowrap">
                        <th className="py-2 px-1.5">#</th>
                        <th className="py-2 px-1.5 vvp-sticky-col">Game</th>
                        <th className="py-2 px-1.5 text-right">Giờ chơi</th>
                        <th className="py-2 px-1.5 text-right">Tỷ trọng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50">
                      {top10Games.map((g) => {
                        const share = (g.totalHours30d / totalHoursScaled) * 100
                        return (
                          <tr
                            key={g.id}
                            onClick={() => setSelectedGameId(g.id)}
                            className="hover:bg-[#E0F7FA]/40 cursor-pointer"
                          >
                            <td className="py-2 px-1.5 font-bold text-[#06B6D4] whitespace-nowrap">{g.rank}</td>
                            <td className="py-2 px-1.5 font-bold text-[#243746] vvp-sticky-col whitespace-nowrap">{g.name}</td>
                            <td className="py-2 px-1.5 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                              {formatVNNumber(g.totalHours30d)}
                            </td>
                            <td className="py-2 px-1.5 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                              {formatDecimalVN(share)}%
                            </td>
                          </tr>
                        )
                      })}
                      {/* Other games row */}
                      <tr className="bg-white/40">
                        <td className="py-2 px-1.5 font-bold text-[#64748B] whitespace-nowrap">11+</td>
                        <td className="py-2 px-1.5 font-semibold text-[#64748B] vvp-sticky-col whitespace-nowrap">
                          Game/App khác (66 tựa)
                        </td>
                        <td className="py-2 px-1.5 text-right font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatVNNumber(Math.round(405000 * scale))}
                        </td>
                        <td className="py-2 px-1.5 text-right font-bold text-[#64748B] tabular-nums whitespace-nowrap">
                          17,5%
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 font-extrabold text-[#243746] bg-[#E0F7FA]/40">
                        <td className="py-2.5 px-1.5" colSpan={2}>
                          Tổng toàn hệ thống
                        </td>
                        <td className="py-2.5 px-1.5 text-right tabular-nums whitespace-nowrap">
                          {formatVNNumber(totalHoursScaled)}
                        </td>
                        <td className="py-2.5 px-1.5 text-right text-[#06B6D4] tabular-nums whitespace-nowrap">
                          100%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </ResponsiveTableContainer>
              </div>

              {/* Right 6 Cols: SECTION 05 — Thị phần theo lượt mở */}
              <div className="lg:col-span-6 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-b from-[#FFAA24] to-[#F59E0B] text-white font-extrabold text-[13px] flex items-center justify-center">
                      3
                    </span>
                    <h2 className="text-[15.5px] font-extrabold text-[#243746]">
                      Thị phần theo lượt mở
                    </h2>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#FFF7ED] text-[#FFAA24] text-[11.5px] font-extrabold tabular-nums">
                    Tổng: {formatVNNumber(totalLaunchesScaled)} lượt mở
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center my-auto">
                  {/* Donut Chart */}
                  <div className="sm:col-span-5 flex flex-col items-center justify-center">
                    <div className="relative w-[156px] h-[156px] flex items-center justify-center">
                      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                        <circle
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke="#E2EEF8"
                          strokeWidth="14"
                        />
                        {[
                          { idx: 0, color: '#06B6D4', dash: '52 276', offset: '0' },
                          { idx: 1, color: '#22D3EE', dash: '43 276', offset: '-52' },
                          { idx: 2, color: '#FFAA24', dash: '30 276', offset: '-95' },
                          { idx: 3, color: '#67E8F9', dash: '24 276', offset: '-125' },
                          { idx: 4, color: '#FFD08A', dash: '127 276', offset: '-149' },
                        ].map((seg) => (
                          <circle
                            key={seg.idx}
                            cx="60"
                            cy="60"
                            r="44"
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={activeLaunchDonutIdx === seg.idx ? '17' : '14'}
                            strokeDasharray={seg.dash}
                            strokeDashoffset={seg.offset}
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setActiveLaunchDonutIdx(seg.idx)}
                            onMouseLeave={() => setActiveLaunchDonutIdx(null)}
                            onClick={() =>
                              setActiveLaunchDonutIdx((prev) =>
                                prev === seg.idx ? null : seg.idx,
                              )
                            }
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
                        {activeLaunchDonutIdx !== null ? (
                          activeLaunchDonutIdx < 4 && top10Games[activeLaunchDonutIdx] ? (
                            <>
                              <span className="text-[10.5px] font-bold text-[#06B6D4] truncate max-w-[100px]">
                                {top10Games[activeLaunchDonutIdx].name}
                              </span>
                              <span className="text-[16px] font-extrabold text-[#243746] tabular-nums">
                                {formatDecimalVN(
                                  (top10Games[activeLaunchDonutIdx].launches30d /
                                    totalLaunchesScaled) *
                                    100,
                                )}
                                %
                              </span>
                              <span className="text-[9.5px] text-[#64748B] font-semibold tabular-nums">
                                {formatVNNumber(top10Games[activeLaunchDonutIdx].launches30d)} lượt
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-[10.5px] font-bold text-[#FFAA24]">
                                Nhóm game khác
                              </span>
                              <span className="text-[16px] font-extrabold text-[#243746] tabular-nums">
                                46,0%
                              </span>
                              <span className="text-[9.5px] text-[#64748B] font-semibold">
                                72 tựa còn lại
                              </span>
                            </>
                          )
                        ) : (
                          <>
                            <span className="text-[11px] font-bold text-[#64748B]">Lượt mở</span>
                            <span className="text-[15px] font-extrabold text-[#243746] tabular-nums">
                              {isChain ? formatVNNumber(totalLaunchesScaled) : '3,84M'}
                            </span>
                            <span className="text-[10px] text-[#06B6D4] font-semibold">
                              Đã khử trùng lặp
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Table */}
                  <div className="sm:col-span-7">
                    <ResponsiveTableContainer minWidthClass="min-w-[290px]">
                      <table className="w-full text-left border-collapse text-[11.5px] min-w-[290px]">
                        <thead>
                          <tr className="border-b border-slate-200/70 text-[#64748B] font-bold whitespace-nowrap">
                            <th className="py-1.5 px-1 vvp-sticky-col">Game</th>
                            <th className="py-1.5 px-1 text-right">Lượt mở</th>
                            <th className="py-1.5 px-1 text-right">Tỷ trọng</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/50">
                          {top10Games.map((g, i) => {
                            const share = (g.launches30d / totalLaunchesScaled) * 100
                            return (
                              <tr
                                key={g.id}
                                onClick={() => setSelectedGameId(g.id)}
                                className="hover:bg-[#E0F7FA]/40 cursor-pointer"
                              >
                                <td className="py-1.5 px-1 font-bold text-[#243746] vvp-sticky-col whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: i % 2 === 0 ? '#06B6D4' : '#FFAA24',
                                      }}
                                    />
                                    <span className="truncate">{g.name}</span>
                                  </div>
                                </td>
                                <td className="py-1.5 px-1 text-right font-semibold text-[#243746] tabular-nums whitespace-nowrap">
                                  {formatVNNumber(g.launches30d)}
                                </td>
                                <td className="py-1.5 px-1 text-right font-extrabold text-[#243746] tabular-nums whitespace-nowrap">
                                  {formatDecimalVN(share)}%
                                </td>
                              </tr>
                            )
                          })}
                          <tr>
                            <td className="py-1.5 px-1 font-semibold text-[#64748B] vvp-sticky-col whitespace-nowrap">
                              Khác
                            </td>
                            <td className="py-1.5 px-1 text-right font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                              {isChain
                                ? formatVNNumber(totalLaunchesScaled - top10Games.reduce((sum, g) => sum + g.launches30d, 0))
                                : formatVNNumber(Math.round(705000 * scale))}
                            </td>
                            <td className="py-1.5 px-1 text-right font-bold text-[#64748B] tabular-nums whitespace-nowrap">
                              {isChain
                                ? `${formatDecimalVN(((totalLaunchesScaled - top10Games.reduce((sum, g) => sum + g.launches30d, 0)) / Math.max(1, totalLaunchesScaled)) * 100)}%`
                                : '18,4%'}
                            </td>
                          </tr>
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 font-extrabold text-[#243746]">
                            <td className="py-2 px-1">Tổng</td>
                            <td className="py-2 px-1 text-right tabular-nums whitespace-nowrap">
                              {formatVNNumber(totalLaunchesScaled)}
                            </td>
                            <td className="py-2 px-1 text-right text-[#FFAA24] tabular-nums whitespace-nowrap">
                              100%
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </ResponsiveTableContainer>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 06 — THỊ PHẦN THEO THỂ LOẠI */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-gradient-to-b from-[#FFAA24] to-[#F59E0B] text-white font-extrabold text-[13px] flex items-center justify-center">
                    4
                  </span>
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#243746]">
                      Thị phần theo thể loại{' '}
                      <span className="text-[12.5px] font-semibold text-[#64748B]">
                        (
                        {categoryBasis === 'hours'
                          ? 'Tính theo tổng giờ chơi'
                          : categoryBasis === 'launches'
                            ? 'Tính theo tổng lượt mở'
                            : 'Tính theo số máy chơi – không độc lập'}
                        )
                      </span>
                    </h2>
                  </div>
                </div>

                {/* Basis Switcher */}
                <div className="ref-glass-pill p-1 rounded-full inline-flex items-center gap-1 border border-white/80">
                  {(
                    [
                      { key: 'hours', label: 'Theo tổng giờ chơi' },
                      { key: 'launches', label: 'Theo lượt mở' },
                      { key: 'devices', label: 'Theo số máy chơi' },
                    ] as const
                  ).map((item) => {
                    const active = categoryBasis === item.key
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setCategoryBasis(item.key)}
                        className={
                          active
                            ? 'px-3.5 py-1 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[11.5px] font-bold cursor-pointer'
                            : 'px-3 py-1 rounded-full text-[#64748B] hover:text-[#243746] text-[11.5px] font-semibold cursor-pointer'
                        }
                      >
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Category Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {categoryDistribution.map((cat, idx) => {
                  const displayPct =
                    categoryBasis === 'hours'
                      ? cat.hoursSharePercent
                      : categoryBasis === 'launches'
                        ? cat.launchesSharePercent
                        : cat.deviceParticipationPercent
                  const isCyan = idx % 2 === 0
                  return (
                    <div
                      key={cat.key}
                      className="p-3 rounded-2xl bg-white/70 border border-white flex flex-col justify-between shadow-xs"
                    >
                      <div className="text-[11px] font-bold text-[#64748B] line-clamp-1">
                        {cat.label}
                      </div>
                      <div
                        className={
                          isCyan
                            ? 'text-[19px] font-extrabold text-[#06B6D4] tabular-nums mt-1'
                            : 'text-[19px] font-extrabold text-[#FFAA24] tabular-nums mt-1'
                        }
                      >
                        {formatDecimalVN(displayPct)}%
                      </div>
                      <div className="text-[10.5px] text-[#64748B] tabular-nums mt-0.5">
                        {categoryBasis === 'hours'
                          ? `${formatVNNumber(Math.round(cat.hours30d * scale))} giờ`
                          : categoryBasis === 'launches'
                            ? `${formatVNNumber(Math.round(cat.launches30d * scale))} lượt`
                            : `${formatVNNumber(Math.round(cat.activeDevices30d * storeScale))} máy`}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Segmented Horizontal Distribution Bar */}
              {categoryBasis !== 'devices' ? (
                <div className="space-y-2">
                  <div className="w-full h-7 rounded-2xl overflow-hidden flex p-0.5 bg-white/80 border border-white gap-0.5">
                    {categoryDistribution.map((cat, idx) => {
                      const pct =
                        categoryBasis === 'hours'
                          ? cat.hoursSharePercent
                          : cat.launchesSharePercent
                      const bgColors = [
                        '#06B6D4',
                        '#22D3EE',
                        '#FFAA24',
                        '#FFD08A',
                        '#67E8F9',
                        '#0891B2',
                        '#F59E0B',
                        '#A5F3FC',
                      ]
                      return (
                        <div
                          key={cat.key}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: bgColors[idx % bgColors.length],
                          }}
                          title={`${cat.label}: ${formatDecimalVN(pct)}%`}
                          className="h-full first:rounded-l-xl last:rounded-r-xl transition-all"
                        />
                      )
                    })}
                  </div>
                  <div className="flex justify-center">
                    <span className="px-4 py-1 rounded-full bg-[#FFF7ED] border border-[#FFD08A] text-[#243746] text-[12px] font-extrabold">
                      Tổng tỷ trọng phân bổ: 100%
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#E0F7FA]/60 border border-[#67E8F9] text-[12px] text-[#243746] font-medium flex items-center justify-between">
                  <span>
                    Lưu ý: Một máy tính có thể chơi nhiều thể loại game trong kỳ, vì vậy tỷ lệ tham gia theo máy được tính độc lập trên{' '}
                    <strong>{formatVNNumber(eligibleActiveDevices30d)} máy active</strong> (không cộng gộp thành 100%).
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ============================================================ */
          /* TAB 03 — HÀNH VI CHƠI                                        */
          /* ============================================================ */
          <div className="space-y-5">
            {/* SECTION 01 — OVERVIEW KPIs (4 CARDS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Tổng lượt chơi */}
              <div className="ref-glass-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                      <path
                        d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Sự kiện chơi game</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Tổng lượt chơi</div>
                  <div className="text-[28px] font-extrabold text-[#243746] tracking-tight tabular-nums mt-0.5">
                    {scale === 1 ? '2,31 triệu lượt' : `${formatVNNumber(totalPlayEventsScaled)} lượt`}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">↑ +12,5%</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Lượt vào game hợp lệ</span>
                  )}
                  <div className="w-16 h-6">
                    <MiniSparkline color="#06B6D4" points={[22, 19, 17, 13, 10, 7]} />
                  </div>
                </div>
              </div>

              {/* Card 2: Tổng giờ chơi */}
              <div className="ref-glass-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9" strokeWidth="2" />
                      <path d="M12 7v5l3 2" strokeLinecap="round" strokeWidth="2" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Thời lượng xác thực</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Tổng giờ chơi</div>
                  <div className="text-[28px] font-extrabold text-[#243746] tracking-tight tabular-nums mt-0.5">
                    {formatVNNumber(totalHoursScaled)} giờ
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">↑ +8,5%</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Đã loại trùng lặp</span>
                  )}
                  <div className="w-16 h-6">
                    <MiniSparkline color="#22D3EE" points={[21, 18, 16, 14, 11, 8]} />
                  </div>
                </div>
              </div>

              {/* Card 3: Thời lượng TB/phiên */}
              <div className="ref-glass-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#E0F7FA] border border-[#67E8F9]/60 text-[#06B6D4] flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Mỗi lượt game</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Thời lượng TB/phiên</div>
                  <div className="text-[28px] font-extrabold text-[#243746] tracking-tight tabular-nums mt-0.5">
                    36 phút
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">↑ +6,2%</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Tổng giờ / Lượt chơi</span>
                  )}
                  <div className="w-16 h-6">
                    <MiniSparkline color="#06B6D4" points={[20, 19, 16, 15, 12, 9]} />
                  </div>
                </div>
              </div>

              {/* Card 4: Số phiên chơi */}
              <div className="ref-glass-card p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF7ED] border border-[#FFD08A]/70 text-[#FFAA24] flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-[#FFAA24]">Phiên máy thực tế</span>
                </div>
                <div className="mt-3">
                  <div className="text-[12.5px] font-semibold text-[#64748B]">Số phiên chơi</div>
                  <div className="text-[28px] font-extrabold text-[#243746] tracking-tight tabular-nums mt-0.5">
                    {formatVNNumber(totalSessionsScaled)} phiên
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  {filter.comparePrev ? (
                    <span className="text-[12px] font-bold text-[#06B6D4]">↑ +9,3%</span>
                  ) : (
                    <span className="text-[11.5px] text-[#64748B]">Phiên khách ngồi máy</span>
                  )}
                  <div className="w-16 h-6">
                    <MiniSparkline color="#FFAA24" points={[23, 20, 17, 14, 11, 8]} />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 02 — TIME-BASED INSIGHTS (4 COMPACT CARDS) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="ref-glass-card p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" strokeWidth="2" />
                    <path d="M12 7v5l3 2" strokeLinecap="round" strokeWidth="2" />
                  </svg>
                </div>
                <div>
                  <div className="text-[11.5px] font-bold text-[#64748B]">Bắt đầu cao nhất</div>
                  <div className="text-[12.5px] font-extrabold text-[#243746]">18:00 – 21:00</div>
                  <div className="text-[20px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                    31,7%
                  </div>
                </div>
              </div>

              <div className="ref-glass-card p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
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
                  <div className="text-[11.5px] font-bold text-[#64748B]">Peak bắt đầu</div>
                  <div className="text-[12.5px] font-extrabold text-[#243746]">19:00 – 20:00</div>
                  <div className="text-[20px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                    11,2%
                  </div>
                </div>
              </div>

              <div className="ref-glass-card p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#FFAA24] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div>
                  <div className="text-[11.5px] font-bold text-[#64748B]">Kết thúc cao nhất</div>
                  <div className="text-[12.5px] font-extrabold text-[#243746]">21:00 – 24:00</div>
                  <div className="text-[20px] font-extrabold text-[#FFAA24] tabular-nums leading-tight">
                    32,8%
                  </div>
                </div>
              </div>

              <div className="ref-glass-card p-4 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div>
                  <div className="text-[11.5px] font-bold text-[#64748B]">Bắt đầu thấp nhất</div>
                  <div className="text-[12.5px] font-extrabold text-[#243746]">00:00 – 06:00</div>
                  <div className="text-[20px] font-extrabold text-[#06B6D4] tabular-nums leading-tight">
                    1,8%
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 03 (GIỜ BẮT ĐẦU PHIÊN CHƠI) & SECTION 04 (GIỜ KẾT THÚC PHIÊN CHƠI) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 6 Cols: Giờ bắt đầu phiên chơi (Line/Area Chart) */}
              <div className="lg:col-span-6 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Giờ bắt đầu phiên chơi
                  </h2>
                    <p className="text-[12px] text-[#64748B] mt-0.5">
                      {gameLive?.sessionsLive
                        ? 'Giờ Việt Nam. Tỷ trọng phiên bắt đầu theo khung giờ.'
                        : 'Tỷ trọng phiên chơi bắt đầu theo khung giờ trong ngày'}
                    </p>
                </div>

                <div className="relative w-full">
                  <svg viewBox="0 0 480 205" className="w-full h-[200px] overflow-visible">
                    <defs>
                      <linearGradient id="startHourCyanArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>

                    {/* Y Axis Grid */}
                    {[
                      { label: '40%', y: 24 },
                      { label: '30%', y: 60 },
                      { label: '20%', y: 96 },
                      { label: '10%', y: 132 },
                      { label: '0%', y: 168 },
                    ].map((row) => (
                      <g key={row.label}>
                        <text
                          x="32"
                          y={row.y + 4}
                          textAnchor="end"
                          className="fill-[#64748B] text-[10.5px] font-semibold"
                        >
                          {row.label}
                        </text>
                        <line
                          x1="42"
                          y1={row.y}
                          x2="456"
                          y2={row.y}
                          stroke="rgba(148,163,184,0.2)"
                          strokeWidth="1"
                        />
                      </g>
                    ))}

                    {/* Area & Curve */}
                    <path
                      d={gameLive?.sessionsLive ? startPath.area : 'M42,150.7 L111,129.8 L180,103.5 L249,83.8 L318,53.9 L387,132.7 L456,161.5 L456,168 L42,168 Z'}
                      fill="url(#startHourCyanArea)"
                    />
                    <path
                      d={gameLive?.sessionsLive ? startPath.line : 'M42,150.7 C76,142 90,136 111,129.8 C145,118 160,110 180,103.5 C214,94 230,90 249,83.8 C283,70 298,53.9 318,53.9 C345,53.9 368,110 387,132.7 C412,150 435,158 456,161.5'}
                      fill="none"
                      stroke="#06B6D4"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />

                    {/* Interactive Points */}
                    {startSeries.map((pt, idx) => {
                      const x = 42 + idx * 69
                      const y = 168 - (pt.sharePercent / 40) * 144
                      const isHovered = hoveredStartHourIdx === idx
                      return (
                        <g
                          key={pt.hourLabel}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredStartHourIdx(idx)}
                        >
                          <circle
                            cx={x}
                            cy={y}
                            r={isHovered ? 6 : 4}
                            fill={idx === 4 ? '#FFAA24' : '#06B6D4'}
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          <text
                            x={x}
                            y={y - 10}
                            textAnchor="middle"
                            className="fill-[#243746] text-[10.5px] font-extrabold"
                          >
                            {formatDecimalVN(pt.sharePercent)}%
                          </text>
                          <text
                            x={x}
                            y="188"
                            textAnchor="middle"
                            className="fill-[#64748B] text-[10.5px] font-semibold"
                          >
                            {pt.hourLabel}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-[#E0F7FA]/80 border border-[#67E8F9] flex items-center gap-2 text-[12px] text-[#243746] font-semibold">
                  <span className="w-5 h-5 rounded-full bg-[#06B6D4] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    i
                  </span>
                  <span>
                    Peak: <strong>19:00–20:00</strong>, chiếm khoảng <strong>11,2%</strong> toàn bộ phiên bắt đầu trong ngày.
                  </span>
                </div>
              </div>

              {/* Right 6 Cols: SECTION 04 — Giờ kết thúc phiên chơi */}
              <div className="lg:col-span-6 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Giờ kết thúc phiên chơi
                  </h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Phân bổ đầy đủ 8 khung giờ 3 tiếng không chồng lấp trong ngày (Tổng = 100%)
                  </p>
                </div>

                <div className="space-y-2.5 my-auto">
                  {timeBuckets.map((b) => {
                    const isPeak = b.isPeakEnd
                    return (
                      <div key={b.bucket} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                        <div className="col-span-3 font-semibold text-[#64748B] tabular-nums">
                          {b.bucket}
                        </div>
                        <div className="col-span-7">
                          <div className="w-full h-3 rounded-full bg-slate-200/70 overflow-hidden">
                            <div
                              className={
                                isPeak
                                  ? 'h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]'
                                  : 'h-full rounded-full bg-gradient-to-r from-[#67E8F9] to-[#06B6D4]'
                              }
                              style={{ width: `${Math.min(100, (b.endPercent / 35) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div
                          className={
                            isPeak
                              ? 'col-span-2 text-right font-extrabold text-[#FFAA24] tabular-nums'
                              : 'col-span-2 text-right font-bold text-[#243746] tabular-nums'
                          }
                        >
                          {formatDecimalVN(b.endPercent)}%
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* SECTION 05 — SO SÁNH KHUNG GIỜ (BẮT ĐẦU VS KẾT THÚC) */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E0F7FA] text-[#06B6D4] flex items-center justify-center font-bold">
                    ⇄
                  </div>
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#243746]">
                      So sánh khung giờ
                    </h2>
                    <p className="text-[12px] text-[#64748B]">
                      Đối chiếu trực tiếp tỷ trọng phiên Bắt đầu và Kết thúc theo cùng khung giờ chuẩn 24h
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
                {/* Left: Bắt đầu */}
                <div className="lg:col-span-5 p-4 rounded-2xl bg-white/60 border border-white space-y-2.5">
                  <div className="text-center font-extrabold text-[14px] text-[#06B6D4] pb-1">
                    Bắt đầu
                  </div>
                  {timeBuckets.map((b) => (
                    <div key={b.bucket} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                      <div className="col-span-4 font-semibold text-[#64748B] tabular-nums">
                        {b.bucket}
                      </div>
                      <div className="col-span-6">
                        <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#67E8F9] to-[#06B6D4]"
                            style={{ width: `${Math.min(100, (b.startPercent / 35) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="col-span-2 text-right font-bold text-[#06B6D4] tabular-nums">
                        {formatDecimalVN(b.startPercent)}%
                      </div>
                    </div>
                  ))}
                </div>

                {/* Center VS Badge */}
                <div className="lg:col-span-1 flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full ref-glass-pill border border-white flex items-center justify-center font-extrabold text-[13px] text-[#06B6D4] shadow-sm">
                    VS
                  </div>
                </div>

                {/* Right: Kết thúc */}
                <div className="lg:col-span-5 p-4 rounded-2xl bg-white/60 border border-white space-y-2.5">
                  <div className="text-center font-extrabold text-[14px] text-[#FFAA24] pb-1">
                    Kết thúc
                  </div>
                  {timeBuckets.map((b) => (
                    <div key={b.bucket} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                      <div className="col-span-4 font-semibold text-[#64748B] tabular-nums">
                        {b.bucket}
                      </div>
                      <div className="col-span-6">
                        <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FFD08A] to-[#FFAA24]"
                            style={{ width: `${Math.min(100, (b.endPercent / 35) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div className="col-span-2 text-right font-bold text-[#FFAA24] tabular-nums">
                        {formatDecimalVN(b.endPercent)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* SECTION 06 (SỐ GAME TRONG MỘT PHIÊN) & SECTION 07 (NGƯỜI CHƠI CHUYỂN SANG GAME NÀO TIẾP THEO) */}
            {isChain ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-5 ref-glass-card p-6 space-y-2">
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Số game trong một phiên</h2>
                  <p className="text-[12.5px] text-[#64748B] font-medium">— Phiên đã đóng trên chuỗi chưa ghi danh sách game</p>
                </div>
                <div className="lg:col-span-7 ref-glass-card p-6 space-y-2">
                  <h2 className="text-[16px] font-extrabold text-[#243746]">Người chơi chuyển sang game nào tiếp theo</h2>
                  <p className="text-[12.5px] text-[#64748B] font-medium">— Chưa có chuỗi game trong một phiên trên chuỗi</p>
                </div>
              </div>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Left 5 Cols: Số game trong một phiên */}
              <div className="lg:col-span-5 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#243746]">
                    Số game trong một phiên
                  </h2>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    Số tựa game khác nhau khách chơi trong cùng 1 phiên máy
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center my-auto">
                  {/* Donut */}
                  <div className="sm:col-span-6 flex items-center justify-center">
                    <div className="relative w-[170px] h-[170px] flex items-center justify-center">
                      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                        <circle
                          cx="60"
                          cy="60"
                          r="44"
                          fill="none"
                          stroke="#E2EEF8"
                          strokeWidth="14"
                        />
                        {[
                          { idx: 0, color: '#06B6D4', dash: '90.7 276.5', offset: '0' },
                          { idx: 1, color: '#22D3EE', dash: '104.5 276.5', offset: '-90.7' },
                          { idx: 2, color: '#FFAA24', dash: '50.3 276.5', offset: '-195.2' },
                          { idx: 3, color: '#FFD08A', dash: '31.0 276.5', offset: '-245.5' },
                        ].map((seg) => (
                          <circle
                            key={seg.idx}
                            cx="60"
                            cy="60"
                            r="44"
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={activeGamesPerSessionIdx === seg.idx ? '17' : '14'}
                            strokeDasharray={seg.dash}
                            strokeDashoffset={seg.offset}
                            className="cursor-pointer transition-all"
                            onMouseEnter={() => setActiveGamesPerSessionIdx(seg.idx)}
                            onMouseLeave={() => setActiveGamesPerSessionIdx(null)}
                            onClick={() =>
                              setActiveGamesPerSessionIdx((prev) =>
                                prev === seg.idx ? null : seg.idx,
                              )
                            }
                          />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
                        {activeGamesPerSessionIdx !== null &&
                        gamesPerSession[activeGamesPerSessionIdx] ? (
                          <>
                            <span className="text-[11px] font-bold text-[#06B6D4]">
                              {gamesPerSession[activeGamesPerSessionIdx].label}
                            </span>
                            <span className="text-[20px] font-extrabold text-[#243746] leading-tight tabular-nums">
                              {formatDecimalVN(
                                gamesPerSession[activeGamesPerSessionIdx]
                                  .sharePercent,
                              )}
                              %
                            </span>
                            <span className="text-[9.5px] font-semibold text-[#64748B]">
                              {formatVNNumber(
                                Math.round(
                                  (gamesPerSession[activeGamesPerSessionIdx]
                                    .sharePercent /
                                    100) *
                                    totalSessionsScaled,
                                ),
                              )}{' '}
                              phiên
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-[28px] font-extrabold text-[#243746] leading-none tabular-nums">
                              2,3
                            </span>
                            <span className="text-[11.5px] font-bold text-[#64748B] mt-1">
                              game/phiên
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="sm:col-span-6 space-y-2.5">
                    {gamesPerSession.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/60"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span className="text-[12.5px] font-semibold text-[#243746]">
                            {item.label}
                          </span>
                        </div>
                        <span className="text-[13px] font-extrabold text-[#243746] tabular-nums">
                          {formatDecimalVN(item.sharePercent)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-[#E0F7FA]/80 border border-[#67E8F9] text-[12px] text-[#243746] font-medium flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#06B6D4] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    i
                  </span>
                  <span>
                    Khách chơi tại tiệm trung bình trải nghiệm <strong>2,3 tựa game khác nhau</strong> trong suốt một phiên.
                  </span>
                </div>
              </div>

              {/* Right 7 Cols: SECTION 07 — Người chơi chuyển sang game nào tiếp theo */}
              <div className="lg:col-span-7 ref-glass-card p-6 flex flex-col justify-between space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-[#243746]">
                      Người chơi chuyển sang game nào tiếp theo
                    </h2>
                    <p className="text-[12px] text-[#64748B] mt-0.5">
                      Chuỗi chuyển tiếp giữa 2 tựa game kế tiếp nhau trong cùng phiên chơi (Nhấn vào game để lọc luồng)
                    </p>
                  </div>
                  {selectedTransitionGameId && (
                    <button
                      type="button"
                      onClick={() => setSelectedTransitionGameId(null)}
                      className="text-[11.5px] font-bold text-[#06B6D4] hover:underline cursor-pointer"
                    >
                      Bỏ lọc luồng ✕
                    </button>
                  )}
                </div>

                {/* Flow Diagram Visualization (Cyan & Orange Sankey-style paths) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center my-auto">
                  {/* Left Source Games Column */}
                  <div className="md:col-span-5 space-y-2">
                    {transitionFlows.map((flow) => {
                      const isHighlighted =
                        !selectedTransitionGameId ||
                        selectedTransitionGameId === flow.sourceGameId ||
                        selectedTransitionGameId === flow.targetGameId
                      return (
                        <button
                          key={flow.id}
                          type="button"
                          onClick={() =>
                            setSelectedTransitionGameId((prev) =>
                              prev === flow.sourceGameId ? null : flow.sourceGameId,
                            )
                          }
                          className={`w-full p-2 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                            isHighlighted
                              ? 'bg-white/85 border-white shadow-xs'
                              : 'bg-white/35 border-white/40 opacity-45'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-6 h-6 rounded-lg text-[10.5px] font-extrabold flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: flow.sourceBadgeBg,
                                color: flow.sourceBadgeText,
                              }}
                            >
                              {flow.sourceShortCode}
                            </span>
                            <span className="text-[12px] font-bold text-[#243746] truncate">
                              {flow.sourceGameName}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                              flow.tone === 'cyan' ? 'text-[#06B6D4]' : 'text-[#FFAA24]'
                            }`}
                          >
                            {formatDecimalVN(flow.sharePercent)}%
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Center SVG Flow Connectors */}
                  <div className="hidden md:flex md:col-span-3 items-center justify-center">
                    <svg viewBox="0 0 140 260" className="w-full h-[250px] overflow-visible">
                      {transitionFlows.map((flow, idx) => {
                        const startY = 18 + idx * 36
                        const endY = flow.targetGameId === 'game-valorant' ? 75 : 190
                        const isHighlighted =
                          !selectedTransitionGameId ||
                          selectedTransitionGameId === flow.sourceGameId ||
                          selectedTransitionGameId === flow.targetGameId
                        const strokeColor = flow.tone === 'cyan' ? '#22D3EE' : '#FFAA24'
                        return (
                          <path
                            key={flow.id}
                            d={`M 0,${startY} C 65,${startY} 75,${endY} 140,${endY}`}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={Math.max(3, flow.sharePercent / 2.2)}
                            strokeOpacity={isHighlighted ? 0.65 : 0.15}
                            strokeLinecap="round"
                          />
                        )
                      })}
                    </svg>
                  </div>

                  {/* Right Destination Game Hubs */}
                  <div className="md:col-span-4 flex flex-col justify-around gap-4">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTransitionGameId((prev) =>
                          prev === 'game-valorant' ? null : 'game-valorant',
                        )
                      }
                      className="p-4 rounded-2xl bg-gradient-to-b from-[#FFF7ED] to-white border border-[#FFD08A] text-center shadow-sm hover:scale-[1.02] transition cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#1E293B] text-[#FFAA24] font-extrabold text-[18px] flex items-center justify-center mx-auto">
                        V
                      </div>
                      <div className="text-[14px] font-extrabold text-[#243746] mt-2">
                        Valorant
                      </div>
                      <div className="text-[11.5px] font-bold text-[#FFAA24] mt-0.5 tabular-nums">
                        Đích chuyển: 49,7% luồng
                      </div>
                      <div className="text-[10.5px] text-[#64748B] mt-0.5">
                        {formatVNNumber(Math.round(86600 * scale))} lượt chuyển đến
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTransitionGameId((prev) =>
                          prev === 'game-lol' ? null : 'game-lol',
                        )
                      }
                      className="p-4 rounded-2xl bg-gradient-to-b from-[#E0F7FA] to-white border border-[#67E8F9] text-center shadow-sm hover:scale-[1.02] transition cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#0F2942] text-[#22D3EE] font-serif font-black text-[20px] flex items-center justify-center mx-auto">
                        L
                      </div>
                      <div className="text-[14px] font-extrabold text-[#243746] mt-2">
                        League of Legends
                      </div>
                      <div className="text-[11.5px] font-bold text-[#06B6D4] mt-0.5 tabular-nums">
                        Đích chuyển: 50,3% luồng
                      </div>
                      <div className="text-[10.5px] text-[#64748B] mt-0.5">
                        {formatVNNumber(Math.round(87400 * scale))} lượt chuyển đến
                      </div>
                    </button>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-[#E0F7FA]/80 border border-[#67E8F9] text-[12px] text-[#243746] font-medium flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#06B6D4] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      i
                    </span>
                    <span>
                      Dữ liệu chuyển tiếp giữa các game trong cùng phiên rất phù hợp cho chiến dịch cross-promotion tại tiệm.
                    </span>
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Clickable Play Sessions Table in Behavior Tab */}
            <div className="ref-glass-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#243746]">
                    Phiên chơi thực tế gần đây
                  </h3>
                  <p className="text-[12px] text-[#64748B]">
                    Nhấn vào một phiên chơi để mở Chi tiết phiên trong Lịch sử / Máy &amp; phiên chơi
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigateToGlobalHistory({
                      sourceModule: 'games',
                      sourceSubTab: 'behavior',
                      sourceLabel: 'Game & Ứng dụng • Hành vi chơi',
                      category: 'machine_session',
                    })
                  }
                  className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0891B2] hover:text-[#06B6D4] transition cursor-pointer"
                >
                  Xem toàn bộ Lịch sử phiên chơi →
                </button>
              </div>

              <ResponsiveTableContainer minWidthClass="min-w-[800px]">
                <table className="w-full text-left border-collapse text-xs min-w-[800px]">
                  <thead>
                    <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                      <th className="py-2.5 px-3">Mã phiên</th>
                      <th className="py-2.5 px-3">Tựa game / Ứng dụng</th>
                      <th className="py-2.5 px-3">Tiệm &amp; Máy trạm</th>
                      <th className="py-2.5 px-3">Người chơi</th>
                      <th className="py-2.5 px-3 text-right">Thời lượng</th>
                      <th className="py-2.5 px-3 text-right">Chi tiết phiên</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/50">
                    {gameLive?.closedLive
                      ? gameLive.recent.map((row) => (
                          <tr key={row.id} className="hover:bg-white/65 transition">
                            <td className="py-2.5 px-3 font-mono font-extrabold text-[#06B6D4]">{row.id}</td>
                            <td className="py-2.5 px-3 font-bold text-[#243746]">—</td>
                            <td className="py-2.5 px-3">
                              <span className="font-semibold text-[#243746]">{row.storeName || '—'}</span>{' '}
                              <span className="font-mono text-[#06B6D4] font-bold">({row.pcId.slice(0, 10)})</span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#64748B]">{row.user}</td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-[#06B6D4] tabular-nums">
                              {row.minutes} phút
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#64748B]">—</td>
                          </tr>
                        ))
                      : null}
                    {!gameLive?.closedLive && isChain && (
                      <tr>
                        <td colSpan={6} className="py-4 px-3 text-center text-[#64748B] font-semibold">
                          — Chưa có phiên chơi nào trên chuỗi
                        </td>
                      </tr>
                    )}
                    {!gameLive?.closedLive && !isChain && GAME_CATALOG.slice(0, 6).map((gm, idx) => {
                      const sesId = `GSES-${gm.id}-1`
                      const st = STORE_RECORDS[idx % STORE_RECORDS.length]
                      const pcCode = `PC-${String(12 + idx * 7).padStart(2, '0')}`
                      const accCode = `VVP-${2010 + idx * 17}`
                      return (
                        <tr
                          key={sesId}
                          onClick={() =>
                            navigateToGlobalHistory({
                              sourceModule: 'games',
                              sourceSubTab: 'behavior',
                              sourceLabel: 'Game & Ứng dụng • Hành vi chơi',
                              category: 'machine_session',
                              recordId: sesId,
                              accountId: accCode,
                              deviceId: pcCode,
                            })
                          }
                          className="hover:bg-white/65 transition cursor-pointer"
                        >
                          <td className="py-2.5 px-3 font-mono font-extrabold text-[#06B6D4]">
                            {sesId}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#243746]">
                            {gm.name}{' '}
                            <span className="text-[10.5px] text-[#64748B] font-normal">
                              ({gm.categoryLabel})
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-[#243746]">{st.name}</span>{' '}
                            <span className="font-mono text-[#06B6D4] font-bold">({pcCode})</span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#64748B]">{accCode}</td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-[#06B6D4] tabular-nums">
                            {gm.avgSessionMinutes} phút
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                              Xem chi tiết →
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ResponsiveTableContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ============================================================================ */
/* GAME DETAIL VIEW COMPONENT (BREADCRUMB: Game & Ứng dụng / Tên game)          */
/* ============================================================================ */

interface GameDetailViewProps {
  game: GameCatalogItem
  filter: GlobalAnalyticsFilterState
  previousTabLabel: string
  eligibleActiveDevices30d: number
  totalSystemStores: number
  totalHoursScaled: number
  totalLaunchesScaled: number
  /** Chain mode: no per-day / per-store / per-session sample rows. */
  chainMode?: boolean
  onBack: () => void
  onSelectStore: (storeId: string) => void
}

const GameDetailView: React.FC<GameDetailViewProps> = ({
  game,
  filter,
  previousTabLabel,
  eligibleActiveDevices30d,
  totalSystemStores,
  totalHoursScaled,
  totalLaunchesScaled,
  chainMode = false,
  onBack,
  onSelectStore,
}) => {
  const dailySeries = useMemo(
    () => (chainMode ? [] : generateGameDailySeries(game, filter)),
    [chainMode, game, filter],
  )
  const storeRows = useMemo(
    () => (chainMode ? [] : generateGameStoreBreakdown(game, filter)),
    [chainMode, game, filter],
  )

  const installCoveragePct = (game.storesInstalled / Math.max(1, totalSystemStores)) * 100
  const activeDeviceSharePct = (game.devices30d / Math.max(1, eligibleActiveDevices30d)) * 100
  const hoursSharePct = (game.totalHours30d / Math.max(1, totalHoursScaled)) * 100
  const launchesSharePct = (game.launches30d / Math.max(1, totalLaunchesScaled)) * 100

  return (
    <div className="space-y-5">
      {/* Top Action Bar & Game Summary Header Card */}
      <div className="ref-glass-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center font-extrabold text-[26px] shadow-md shrink-0 border-2 border-white"
            style={{ backgroundColor: game.badgeBg, color: game.badgeText }}
          >
            {game.shortCode}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E0F7FA] text-[#06B6D4] text-[11px] font-extrabold">
                Hạng #{game.rank} toàn hệ thống
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7ED] text-[#FFAA24] text-[11px] font-bold">
                {game.categoryLabel}
              </span>
              <span className="text-[12px] font-semibold text-[#64748B]">
                Nhà phát hành: <strong className="text-[#243746]">{game.publisher}</strong>
              </span>
            </div>
            <h2 className="text-[22px] font-extrabold text-[#243746] mt-1">{game.name}</h2>
            <p className="text-[12px] text-[#64748B]">
              Độ phủ cài đặt: <strong>{formatDecimalVN(installCoveragePct)}% tiệm</strong> • Tỷ trọng máy chơi 30 ngày:{' '}
              <strong className="text-[#06B6D4]">{formatDecimalVN(activeDeviceSharePct)}%</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] text-white text-[12.5px] font-bold shadow-[0_4px_12px_rgba(6,182,212,0.3)] hover:brightness-105 transition cursor-pointer flex items-center gap-2"
          >
            <span>← Quay lại {previousTabLabel}</span>
          </button>
        </div>
      </div>

      {/* 8 Detail KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ref-glass-card p-4">
          <div className="text-[11.5px] font-semibold text-[#64748B]">Tiệm cài đặt</div>
          <div className="text-[24px] font-extrabold text-[#243746] tabular-nums mt-1">
            {formatVNNumber(game.storesInstalled)}{' '}
            <span className="text-[13px] font-bold text-[#64748B]">
              / {formatVNNumber(totalSystemStores)} tiệm
            </span>
          </div>
          <div className="text-[11.5px] font-bold text-[#06B6D4] mt-1">
            Tiệm có chơi: {formatVNNumber(game.storesPlaying)} tiệm
          </div>
        </div>

        <div className="ref-glass-card p-4">
          <div className="text-[11.5px] font-semibold text-[#64748B]">Máy được cài đặt</div>
          <div className="text-[24px] font-extrabold text-[#243746] tabular-nums mt-1">
            {formatVNNumber(game.devicesInstalled)}{' '}
            <span className="text-[13px] font-bold text-[#64748B]">máy</span>
          </div>
          <div className="text-[11.5px] font-bold text-[#06B6D4] mt-1">
            Máy có chơi 30d: {formatVNNumber(game.devices30d)} máy
          </div>
        </div>

        <div className="ref-glass-card p-4">
          <div className="text-[11.5px] font-semibold text-[#64748B]">Tổng giờ chơi xác thực</div>
          <div className="text-[24px] font-extrabold text-[#06B6D4] tabular-nums mt-1">
            {formatVNNumber(game.totalHours30d)}{' '}
            <span className="text-[13px] font-bold">giờ</span>
          </div>
          <div className="text-[11.5px] font-semibold text-[#64748B] mt-1">
            Chiếm {formatDecimalVN(hoursSharePct)}% tổng giờ toàn hệ thống
          </div>
        </div>

        <div className="ref-glass-card p-4">
          <div className="text-[11.5px] font-semibold text-[#64748B]">Tổng lượt mở hợp lệ</div>
          <div className="text-[24px] font-extrabold text-[#FFAA24] tabular-nums mt-1">
            {formatVNNumber(game.launches30d)}{' '}
            <span className="text-[13px] font-bold">lượt</span>
          </div>
          <div className="text-[11.5px] font-semibold text-[#64748B] mt-1">
            Chiếm {formatDecimalVN(launchesSharePct)}% lượt mở • TB {game.avgSessionMinutes} phút/phiên
          </div>
        </div>
      </div>

      {/* Usage Trend & Device Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 7 Cols: Daily Usage Trend */}
        <div className="lg:col-span-7 ref-glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[15.5px] font-extrabold text-[#243746]">
                Xu hướng hoạt động theo ngày ({game.name})
              </h3>
              <p className="text-[12px] text-[#64748B]">
                Số máy có chơi và tổng giờ chơi thực tế trong kỳ
              </p>
            </div>
            <span className="text-[12px] font-extrabold text-[#06B6D4]">
              Peak đồng thời: {formatVNNumber(game.peakConcurrent)} máy
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-[160px] pt-4 px-2 border-b border-slate-200/70">
            {dailySeries.map((pt) => {
              const maxD = Math.max(...dailySeries.map((d) => d.activeDevices), 1)
              const hPct = Math.round((pt.activeDevices / maxD) * 100)
              return (
                <div key={pt.dateLabel} className="flex flex-col items-center h-full justify-end">
                  <span className="text-[10.5px] font-bold text-[#06B6D4] tabular-nums mb-1">
                    {formatVNNumber(pt.activeDevices)}
                  </span>
                  <div
                    className="w-7 rounded-t-xl bg-gradient-to-t from-[#67E8F9] to-[#06B6D4]"
                    style={{ height: `${Math.max(20, hPct)}%` }}
                  />
                  <span className="text-[11px] font-semibold text-[#64748B] mt-2">
                    {pt.dateLabel}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right 5 Cols: Device Distribution */}
        <div className="lg:col-span-5 ref-glass-card p-6 flex flex-col justify-between space-y-3">
          <div>
            <h3 className="text-[15.5px] font-extrabold text-[#243746]">
              Phân bổ thiết bị ({game.name})
            </h3>
            <p className="text-[12px] text-[#64748B]">
              Tỷ lệ chuyển đổi từ cài đặt sang phát sinh phiên chơi thực tế
            </p>
          </div>

          <div className="space-y-3 my-auto">
            <div className="p-3 rounded-xl bg-white/65 border border-white flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#64748B]">Máy cài đặt game</span>
              <span className="text-[15px] font-extrabold text-[#243746] tabular-nums">
                {formatVNNumber(game.devicesInstalled)} máy
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/65 border border-white flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#64748B]">Máy có chơi 30 ngày</span>
              <span className="text-[15px] font-extrabold text-[#06B6D4] tabular-nums">
                {formatVNNumber(game.devices30d)} máy
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/65 border border-white flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#64748B]">Máy có chơi 7 ngày</span>
              <span className="text-[15px] font-extrabold text-[#06B6D4] tabular-nums">
                {formatVNNumber(game.devices7d)} máy
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/65 border border-white flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#64748B]">Máy có chơi hôm nay</span>
              <span className="text-[15px] font-extrabold text-[#FFAA24] tabular-nums">
                {formatVNNumber(game.devices1d)} máy
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Store Distribution Table */}
      <div className="ref-glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15.5px] font-extrabold text-[#243746]">
              Phân bổ hoạt động theo tiệm ({game.name})
            </h3>
            <p className="text-[12px] text-[#64748B]">
              Nhấn &ldquo;Lọc theo tiệm&rdquo; để xem toàn bộ số liệu của tiệm đó
            </p>
          </div>
        </div>

        <ResponsiveTableContainer minWidthClass="min-w-[720px]">
          <table className="w-full text-left border-collapse text-[12.5px] min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200/70 text-[#64748B] font-bold whitespace-nowrap">
                <th className="py-2.5 px-2 vvp-sticky-col">Tiệm</th>
                <th className="py-2.5 px-2">Khu vực</th>
                <th className="py-2.5 px-2 text-right">Máy cài</th>
                <th className="py-2.5 px-2 text-right">Máy có chơi 30d</th>
                <th className="py-2.5 px-2 text-right">Peak đồng thời</th>
                <th className="py-2.5 px-2 text-right">Tổng giờ chơi</th>
                <th className="py-2.5 px-2 text-right">Lượt mở</th>
                <th className="py-2.5 px-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {storeRows.map((row) => (
                <tr key={row.storeId} className="hover:bg-[#E0F7FA]/40">
                  <td className="py-2.5 px-2 font-bold text-[#243746] vvp-sticky-col whitespace-nowrap">
                    {row.storeName}
                  </td>
                  <td className="py-2.5 px-2 text-[#64748B] whitespace-nowrap">{row.region}</td>
                  <td className="py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap">
                    {row.installedMachines} / {row.totalMachines}
                  </td>
                  <td className="py-2.5 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums whitespace-nowrap">
                    {row.activeMachines30d}
                  </td>
                  <td className="py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap">
                    {row.peakConcurrent}
                  </td>
                  <td className="py-2.5 px-2 text-right font-bold text-[#243746] tabular-nums whitespace-nowrap">
                    {formatVNNumber(row.totalHours)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-semibold text-[#FFAA24] tabular-nums whitespace-nowrap">
                    {formatVNNumber(row.launches)}
                  </td>
                  <td className="py-2.5 px-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectStore(row.storeId)}
                      className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11.5px] hover:bg-[#06B6D4] hover:text-white transition cursor-pointer"
                    >
                      Lọc theo tiệm →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ResponsiveTableContainer>
      </div>

      {/* Clickable Play Sessions for this Game (Deep Link to Lịch sử / Máy & phiên chơi) */}
      <div className="ref-glass-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15.5px] font-extrabold text-[#243746]">
              Phiên chơi gần đây ({game.name})
            </h3>
            <p className="text-[12px] text-[#64748B]">
              Nhấn vào phiên chơi bất kỳ để xem Chi tiết phiên trong Lịch sử / Máy &amp; phiên chơi
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              navigateToGlobalHistory({
                sourceModule: 'games',
                sourceLabel: `Game & Ứng dụng • ${game.name}`,
                category: 'machine_session',
                searchQuery: game.name,
              })
            }
            className="ref-glass-pill px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0891B2] cursor-pointer"
          >
            Xem toàn bộ phiên {game.name} →
          </button>
        </div>

        <ResponsiveTableContainer minWidthClass="min-w-[720px]">
          <table className="w-full text-left border-collapse text-xs min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] font-bold text-[#64748B] uppercase">
                <th className="py-2.5 px-2">Mã phiên</th>
                <th className="py-2.5 px-2">Tiệm</th>
                <th className="py-2.5 px-2">Máy trạm</th>
                <th className="py-2.5 px-2">Tài khoản</th>
                <th className="py-2.5 px-2 text-right">Thời lượng</th>
                <th className="py-2.5 px-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50">
              {chainMode && (
                <tr>
                  <td colSpan={6} className="py-4 px-2 text-center text-[#64748B] font-semibold">
                    — Chưa có phiên theo từng game trên chuỗi
                  </td>
                </tr>
              )}
              {(chainMode ? [] : [1, 2, 3]).map((slot) => {
                const sesId = `GSES-${game.id}-${slot}`
                const rowStore = storeRows[(slot - 1) % Math.max(1, storeRows.length)]
                const pcCode = `PC-${String(10 + slot * 8).padStart(2, '0')}`
                const accCode = `VVP-${2010 + slot * 29}`
                const dur = Math.max(25, Math.round(game.avgSessionMinutes * (0.85 + slot * 0.12)))
                return (
                  <tr
                    key={sesId}
                    onClick={() =>
                      navigateToGlobalHistory({
                        sourceModule: 'games',
                        sourceLabel: `Game & Ứng dụng • ${game.name}`,
                        category: 'machine_session',
                        recordId: sesId,
                        accountId: accCode,
                        deviceId: pcCode,
                      })
                    }
                    className="hover:bg-[#E0F7FA]/40 transition cursor-pointer"
                  >
                    <td className="py-2.5 px-2 font-mono font-extrabold text-[#06B6D4]">
                      {sesId}
                    </td>
                    <td className="py-2.5 px-2 font-bold text-[#243746]">
                      {rowStore?.storeName ?? 'Cyber Hub Quận 1'}
                    </td>
                    <td className="py-2.5 px-2 font-mono font-bold text-[#243746]">{pcCode}</td>
                    <td className="py-2.5 px-2 font-mono text-[#64748B]">{accCode}</td>
                    <td className="py-2.5 px-2 text-right font-extrabold text-[#06B6D4] tabular-nums">
                      {dur} phút
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <span className="px-3 py-1 rounded-full bg-[#E0F7FA] text-[#06B6D4] font-bold text-[11px]">
                        Xem chi tiết phiên →
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ResponsiveTableContainer>
      </div>
    </div>
  )
}
