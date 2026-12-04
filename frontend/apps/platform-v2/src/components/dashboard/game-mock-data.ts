import type { GlobalAnalyticsFilterState } from './global-analytics-filter'
import { STORE_RECORDS } from './growth-mock-data'

export type GameAnalyticsTabKey = 'apps' | 'market-share' | 'behavior'

export type GameCategoryKey =
  | 'fps'
  | 'moba'
  | 'sports'
  | 'rpg'
  | 'strategy'
  | 'survival'
  | 'sandbox'
  | 'app'

export interface GameCatalogItem {
  id: string
  rank: number
  name: string
  shortCode: string
  categoryKey: GameCategoryKey
  categoryLabel: string
  publisher: string
  badgeBg: string
  badgeText: string
  badgeAccent: string
  /** Daily active gaming devices (rolling 1-day) */
  devices1d: number
  /** Weekly active gaming devices (rolling 7-day) */
  devices7d: number
  /** Monthly active gaming devices (rolling 30-day) */
  devices30d: number
  /** Devices with the game installed */
  devicesInstalled: number
  /** Peak concurrent active sessions */
  peakConcurrent: number
  /** Unique stores with game installed (out of 286) */
  storesInstalled: number
  /** Unique stores with verified gameplay in period */
  storesPlaying: number
  /** 30-day growth rate (%) */
  growth30d: number
  /** Verified gameplay hours in 30d base period */
  totalHours30d: number
  /** Verified launch count in 30d base period */
  launches30d: number
  /** Average session duration in minutes */
  avgSessionMinutes: number
  /** Whether currently active today */
  isActiveToday: boolean
}

export interface GameCategoryDistributionItem {
  key: GameCategoryKey
  label: string
  hours30d: number
  hoursSharePercent: number
  launches30d: number
  launchesSharePercent: number
  activeDevices30d: number
  /** Non-exclusive share of 9,126 active gaming devices */
  deviceParticipationPercent: number
  tone: 'cyan' | 'deep-cyan' | 'light-cyan' | 'orange' | 'light-orange'
}

export interface HourlyStartPoint {
  hourLabel: string
  hourRange: string
  sharePercent: number
  sessionsCount: number
}

export interface TimeBucketComparisonItem {
  bucket: string
  startPercent: number
  endPercent: number
  startSessions: number
  endSessions: number
  isPeakStart?: boolean
  isPeakEnd?: boolean
}

export interface GamesPerSessionItem {
  id: string
  label: string
  sharePercent: number
  sessionsCount: number
  colorHex: string
}

export interface GameTransitionFlowItem {
  id: string
  sourceGameId: string
  sourceGameName: string
  sourceShortCode: string
  sourceBadgeBg: string
  sourceBadgeText: string
  targetGameId: string
  targetGameName: string
  transitionsCount: number
  sharePercent: number
  avgSwitchMinute: number
  tone: 'cyan' | 'orange'
}

export interface GameStorePerformanceRow {
  storeId: string
  storeName: string
  region: string
  totalMachines: number
  installedMachines: number
  activeMachines30d: number
  totalHours: number
  launches: number
  peakConcurrent: number
}

export const ELIGIBLE_ACTIVE_DEVICES_30D = 9126
export const TOTAL_INSTALLED_DEVICES = 8740
export const TOTAL_SYSTEM_STORES = 286
export const STORES_WITH_GAME_APP = 218
export const TOTAL_CATALOG_TITLES = 76
export const RUNNING_GAMES_COUNT = 49
export const TODAY_LAUNCHES_COUNT = 32760
export const TOTAL_GAMING_HOURS_30D = 2310000
export const TOTAL_VALID_LAUNCHES_30D = 3840000
export const TOTAL_VALID_SESSIONS_30D = 221200
export const TOTAL_PLAY_EVENTS_30D = 2310000

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'game-lol',
    rank: 1,
    name: 'League of Legends',
    shortCode: 'L',
    categoryKey: 'moba',
    categoryLabel: 'MOBA',
    publisher: 'Riot Games',
    badgeBg: '#0F2942',
    badgeText: '#F59E0B',
    badgeAccent: '#22D3EE',
    devices1d: 3620,
    devices7d: 6740,
    devices30d: 8120,
    devicesInstalled: 8680,
    peakConcurrent: 2940,
    storesInstalled: 281,
    storesPlaying: 274,
    growth30d: 8.6,
    totalHours30d: 430000,
    launches30d: 720000,
    avgSessionMinutes: 44,
    isActiveToday: true,
  },
  {
    id: 'game-valorant',
    rank: 2,
    name: 'Valorant',
    shortCode: 'V',
    categoryKey: 'fps',
    categoryLabel: 'FPS / Shooter',
    publisher: 'Riot Games',
    badgeBg: '#1E293B',
    badgeText: '#FFAA24',
    badgeAccent: '#06B6D4',
    devices1d: 3280,
    devices7d: 6110,
    devices30d: 7740,
    devicesInstalled: 8540,
    peakConcurrent: 2610,
    storesInstalled: 278,
    storesPlaying: 269,
    growth30d: 12.4,
    totalHours30d: 390000,
    launches30d: 590000,
    avgSessionMinutes: 40,
    isActiveToday: true,
  },
  {
    id: 'game-fconline',
    rank: 3,
    name: 'FC Online',
    shortCode: 'FC',
    categoryKey: 'sports',
    categoryLabel: 'Bóng đá / Thể thao',
    publisher: 'EA Sports / Garena',
    badgeBg: '#0E3A2F',
    badgeText: '#34D399',
    badgeAccent: '#22D3EE',
    devices1d: 2960,
    devices7d: 5540,
    devices30d: 7120,
    devicesInstalled: 8320,
    peakConcurrent: 2140,
    storesInstalled: 276,
    storesPlaying: 266,
    growth30d: 5.8,
    totalHours30d: 210000,
    launches30d: 420000,
    avgSessionMinutes: 34,
    isActiveToday: true,
  },
  {
    id: 'game-cs2',
    rank: 4,
    name: 'CS2',
    shortCode: 'CS',
    categoryKey: 'fps',
    categoryLabel: 'FPS / Shooter',
    publisher: 'Valve',
    badgeBg: '#1E293B',
    badgeText: '#F59E0B',
    badgeAccent: '#FFAA24',
    devices1d: 2420,
    devices7d: 4760,
    devices30d: 6380,
    devicesInstalled: 8110,
    peakConcurrent: 1820,
    storesInstalled: 268,
    storesPlaying: 251,
    growth30d: 9.1,
    totalHours30d: 210000,
    launches30d: 330000,
    avgSessionMinutes: 38,
    isActiveToday: true,
  },
  {
    id: 'game-pubg',
    rank: 5,
    name: 'PUBG',
    shortCode: 'PB',
    categoryKey: 'survival',
    categoryLabel: 'Sinh tồn',
    publisher: 'Krafton',
    badgeBg: '#27272A',
    badgeText: '#FBBF24',
    badgeAccent: '#FFAA24',
    devices1d: 2110,
    devices7d: 4220,
    devices30d: 5960,
    devicesInstalled: 7890,
    peakConcurrent: 1570,
    storesInstalled: 264,
    storesPlaying: 245,
    growth30d: -3.8,
    totalHours30d: 205000,
    launches30d: 280000,
    avgSessionMinutes: 42,
    isActiveToday: true,
  },
  {
    id: 'game-tft',
    rank: 6,
    name: 'TFT',
    shortCode: 'TF',
    categoryKey: 'strategy',
    categoryLabel: 'Chiến thuật',
    publisher: 'Riot Games',
    badgeBg: '#0F3D56',
    badgeText: '#38BDF8',
    badgeAccent: '#22D3EE',
    devices1d: 1890,
    devices7d: 3920,
    devices30d: 5420,
    devicesInstalled: 8240,
    peakConcurrent: 1260,
    storesInstalled: 275,
    storesPlaying: 258,
    growth30d: 4.4,
    totalHours30d: 105000,
    launches30d: 230000,
    avgSessionMinutes: 35,
    isActiveToday: true,
  },
  {
    id: 'game-deltaforce',
    rank: 7,
    name: 'Delta Force',
    shortCode: 'DF',
    categoryKey: 'fps',
    categoryLabel: 'FPS / Shooter',
    publisher: 'TiMi Studio Group',
    badgeBg: '#092E28',
    badgeText: '#22D3EE',
    badgeAccent: '#06B6D4',
    devices1d: 1630,
    devices7d: 3540,
    devices30d: 4880,
    devicesInstalled: 7120,
    peakConcurrent: 1190,
    storesInstalled: 247,
    storesPlaying: 228,
    growth30d: 27.6,
    totalHours30d: 115000,
    launches30d: 165000,
    avgSessionMinutes: 39,
    isActiveToday: true,
  },
  {
    id: 'game-dota2',
    rank: 8,
    name: 'Dota 2',
    shortCode: 'D2',
    categoryKey: 'moba',
    categoryLabel: 'MOBA',
    publisher: 'Valve',
    badgeBg: '#2D1B18',
    badgeText: '#FB923C',
    badgeAccent: '#FFAA24',
    devices1d: 1080,
    devices7d: 2420,
    devices30d: 3610,
    devicesInstalled: 6280,
    peakConcurrent: 720,
    storesInstalled: 212,
    storesPlaying: 187,
    growth30d: -14.8,
    totalHours30d: 100000,
    launches30d: 165000,
    avgSessionMinutes: 46,
    isActiveToday: true,
  },
  {
    id: 'game-roblox',
    rank: 9,
    name: 'Roblox',
    shortCode: 'RB',
    categoryKey: 'sandbox',
    categoryLabel: 'Sandbox / Mô phỏng',
    publisher: 'Roblox Corporation',
    badgeBg: '#1E293B',
    badgeText: '#38BDF8',
    badgeAccent: '#22D3EE',
    devices1d: 940,
    devices7d: 2160,
    devices30d: 3320,
    devicesInstalled: 5840,
    peakConcurrent: 590,
    storesInstalled: 198,
    storesPlaying: 176,
    growth30d: 18.2,
    totalHours30d: 60000,
    launches30d: 130000,
    avgSessionMinutes: 31,
    isActiveToday: true,
  },
  {
    id: 'game-genshin',
    rank: 10,
    name: 'Genshin Impact',
    shortCode: 'GI',
    categoryKey: 'rpg',
    categoryLabel: 'MMORPG / RPG',
    publisher: 'HoYoverse',
    badgeBg: '#16324F',
    badgeText: '#67E8F9',
    badgeAccent: '#06B6D4',
    devices1d: 720,
    devices7d: 1680,
    devices30d: 2840,
    devicesInstalled: 5420,
    peakConcurrent: 420,
    storesInstalled: 186,
    storesPlaying: 161,
    growth30d: -6.7,
    totalHours30d: 80000,
    launches30d: 105000,
    avgSessionMinutes: 36,
    isActiveToday: true,
  },
  {
    id: 'game-naraka',
    rank: 11,
    name: 'Naraka: Bladepoint',
    shortCode: 'NK',
    categoryKey: 'survival',
    categoryLabel: 'Sinh tồn',
    publisher: 'NetEase Games',
    badgeBg: '#27272A',
    badgeText: '#FFAA24',
    badgeAccent: '#FFAA24',
    devices1d: 610,
    devices7d: 1440,
    devices30d: 2380,
    devicesInstalled: 4920,
    peakConcurrent: 360,
    storesInstalled: 172,
    storesPlaying: 149,
    growth30d: 7.4,
    totalHours30d: 72000,
    launches30d: 118000,
    avgSessionMinutes: 34,
    isActiveToday: true,
  },
  {
    id: 'game-wukong',
    rank: 12,
    name: 'Black Myth: Wukong',
    shortCode: 'WK',
    categoryKey: 'rpg',
    categoryLabel: 'MMORPG / RPG',
    publisher: 'Game Science',
    badgeBg: '#1F2937',
    badgeText: '#FFD08A',
    badgeAccent: '#FFAA24',
    devices1d: 540,
    devices7d: 1290,
    devices30d: 2140,
    devicesInstalled: 4510,
    peakConcurrent: 310,
    storesInstalled: 164,
    storesPlaying: 138,
    growth30d: 14.9,
    totalHours30d: 68000,
    launches30d: 96000,
    avgSessionMinutes: 48,
    isActiveToday: true,
  },
  {
    id: 'game-audition',
    rank: 13,
    name: 'Audition PC',
    shortCode: 'AU',
    categoryKey: 'sandbox',
    categoryLabel: 'Sandbox / Mô phỏng',
    publisher: 'VTC Game',
    badgeBg: '#163A50',
    badgeText: '#67E8F9',
    badgeAccent: '#22D3EE',
    devices1d: 480,
    devices7d: 1120,
    devices30d: 1920,
    devicesInstalled: 4380,
    peakConcurrent: 280,
    storesInstalled: 158,
    storesPlaying: 132,
    growth30d: 3.2,
    totalHours30d: 54000,
    launches30d: 92000,
    avgSessionMinutes: 29,
    isActiveToday: true,
  },
  {
    id: 'game-discord',
    rank: 14,
    name: 'Discord & Gaming Voice App',
    shortCode: 'DC',
    categoryKey: 'app',
    categoryLabel: 'Ứng dụng ngoài game',
    publisher: 'Discord Inc.',
    badgeBg: '#0E3347',
    badgeText: '#22D3EE',
    badgeAccent: '#06B6D4',
    devices1d: 2840,
    devices7d: 5120,
    devices30d: 6420,
    devicesInstalled: 8420,
    peakConcurrent: 1980,
    storesInstalled: 274,
    storesPlaying: 262,
    growth30d: 11.2,
    totalHours30d: 76000,
    launches30d: 195000,
    avgSessionMinutes: 24,
    isActiveToday: true,
  },
]

export const GAME_CATEGORY_DISTRIBUTION: GameCategoryDistributionItem[] = [
  {
    key: 'fps',
    label: 'FPS / Shooter',
    hours30d: 790000,
    hoursSharePercent: 34.2,
    launches30d: 1260000,
    launchesSharePercent: 32.8,
    activeDevices30d: 8240,
    deviceParticipationPercent: 90.3,
    tone: 'cyan',
  },
  {
    key: 'moba',
    label: 'MOBA',
    hours30d: 642000,
    hoursSharePercent: 27.8,
    launches30d: 1045000,
    launchesSharePercent: 27.2,
    activeDevices30d: 8380,
    deviceParticipationPercent: 91.8,
    tone: 'deep-cyan',
  },
  {
    key: 'sports',
    label: 'Bóng đá / Thể thao',
    hours30d: 335000,
    hoursSharePercent: 14.5,
    launches30d: 545000,
    launchesSharePercent: 14.2,
    activeDevices30d: 7120,
    deviceParticipationPercent: 78.0,
    tone: 'orange',
  },
  {
    key: 'rpg',
    label: 'MMORPG / RPG',
    hours30d: 222000,
    hoursSharePercent: 9.6,
    launches30d: 338000,
    launchesSharePercent: 8.8,
    activeDevices30d: 4680,
    deviceParticipationPercent: 51.3,
    tone: 'light-orange',
  },
  {
    key: 'survival',
    label: 'Sinh tồn',
    hours30d: 97000,
    hoursSharePercent: 4.2,
    launches30d: 188000,
    launchesSharePercent: 4.9,
    activeDevices30d: 5960,
    deviceParticipationPercent: 65.3,
    tone: 'light-cyan',
  },
  {
    key: 'strategy',
    label: 'Chiến thuật',
    hours30d: 83000,
    hoursSharePercent: 3.6,
    launches30d: 169000,
    launchesSharePercent: 4.4,
    activeDevices30d: 5420,
    deviceParticipationPercent: 59.4,
    tone: 'cyan',
  },
  {
    key: 'app',
    label: 'Ứng dụng ngoài game',
    hours30d: 76000,
    hoursSharePercent: 3.3,
    launches30d: 165000,
    launchesSharePercent: 4.3,
    activeDevices30d: 6420,
    deviceParticipationPercent: 70.3,
    tone: 'deep-cyan',
  },
  {
    key: 'sandbox',
    label: 'Sandbox / Mô phỏng',
    hours30d: 65000,
    hoursSharePercent: 2.8,
    launches30d: 130000,
    launchesSharePercent: 3.4,
    activeDevices30d: 3680,
    deviceParticipationPercent: 40.3,
    tone: 'orange',
  },
]

export const HOURLY_SESSION_START_SERIES: HourlyStartPoint[] = [
  {
    hourLabel: '00h',
    hourRange: '00:00 – 04:00',
    sharePercent: 4.8,
    sessionsCount: 10618,
  },
  {
    hourLabel: '04h',
    hourRange: '04:00 – 08:00',
    sharePercent: 10.6,
    sessionsCount: 23447,
  },
  {
    hourLabel: '08h',
    hourRange: '08:00 – 12:00',
    sharePercent: 17.9,
    sessionsCount: 39595,
  },
  {
    hourLabel: '12h',
    hourRange: '12:00 – 16:00',
    sharePercent: 23.4,
    sessionsCount: 51761,
  },
  {
    hourLabel: '16h',
    hourRange: '18:00 – 21:00 (Đỉnh ngày)',
    sharePercent: 31.7,
    sessionsCount: 70120,
  },
  {
    hourLabel: '20h',
    hourRange: '21:00 – 23:00',
    sharePercent: 9.8,
    sessionsCount: 21678,
  },
  {
    hourLabel: '24h',
    hourRange: '23:00 – 24:00',
    sharePercent: 1.8,
    sessionsCount: 3981,
  },
]

export const TIME_BUCKET_COMPARISONS: TimeBucketComparisonItem[] = [
  {
    bucket: '00:00 – 03:00',
    startPercent: 1.2,
    endPercent: 6.1,
    startSessions: 2654,
    endSessions: 13493,
  },
  {
    bucket: '03:00 – 06:00',
    startPercent: 0.6,
    endPercent: 0.6,
    startSessions: 1327,
    endSessions: 1327,
  },
  {
    bucket: '06:00 – 09:00',
    startPercent: 5.4,
    endPercent: 0.4,
    startSessions: 11945,
    endSessions: 885,
  },
  {
    bucket: '09:00 – 12:00',
    startPercent: 12.5,
    endPercent: 6.8,
    startSessions: 27650,
    endSessions: 15042,
  },
  {
    bucket: '12:00 – 15:00',
    startPercent: 18.2,
    endPercent: 11.5,
    startSessions: 40258,
    endSessions: 25438,
  },
  {
    bucket: '15:00 – 18:00',
    startPercent: 24.6,
    endPercent: 17.2,
    startSessions: 54415,
    endSessions: 38046,
  },
  {
    bucket: '18:00 – 21:00',
    startPercent: 31.7,
    endPercent: 24.6,
    startSessions: 70120,
    endSessions: 54415,
    isPeakStart: true,
  },
  {
    bucket: '21:00 – 24:00',
    startPercent: 5.8,
    endPercent: 32.8,
    startSessions: 12831,
    endSessions: 72554,
    isPeakEnd: true,
  },
]

export const GAMES_PER_SESSION_DISTRIBUTION: GamesPerSessionItem[] = [
  {
    id: '1-game',
    label: 'Chỉ 1 game',
    sharePercent: 32.8,
    sessionsCount: 72554,
    colorHex: '#06B6D4',
  },
  {
    id: '2-games',
    label: '2 game',
    sharePercent: 37.8,
    sessionsCount: 83614,
    colorHex: '#22D3EE',
  },
  {
    id: '3-games',
    label: '3 game',
    sharePercent: 18.2,
    sessionsCount: 40258,
    colorHex: '#FFAA24',
  },
  {
    id: '4plus-games',
    label: '4+ game',
    sharePercent: 11.2,
    sessionsCount: 24774,
    colorHex: '#FFD08A',
  },
]

export const GAME_TRANSITION_FLOWS: GameTransitionFlowItem[] = [
  {
    id: 'flow-lol-val',
    sourceGameId: 'game-lol',
    sourceGameName: 'League of Legends',
    sourceShortCode: 'L',
    sourceBadgeBg: '#0F2942',
    sourceBadgeText: '#F59E0B',
    targetGameId: 'game-valorant',
    targetGameName: 'Valorant',
    transitionsCount: 42800,
    sharePercent: 24.6,
    avgSwitchMinute: 52,
    tone: 'cyan',
  },
  {
    id: 'flow-val-lol',
    sourceGameId: 'game-valorant',
    sourceGameName: 'Valorant',
    sourceShortCode: 'V',
    sourceBadgeBg: '#1E293B',
    sourceBadgeText: '#FFAA24',
    targetGameId: 'game-lol',
    targetGameName: 'League of Legends',
    transitionsCount: 36400,
    sharePercent: 20.9,
    avgSwitchMinute: 48,
    tone: 'orange',
  },
  {
    id: 'flow-fco-val',
    sourceGameId: 'game-fconline',
    sourceGameName: 'FC Online',
    sourceShortCode: 'FC',
    sourceBadgeBg: '#0E3A2F',
    sourceBadgeText: '#34D399',
    targetGameId: 'game-valorant',
    targetGameName: 'Valorant',
    transitionsCount: 24600,
    sharePercent: 14.1,
    avgSwitchMinute: 39,
    tone: 'cyan',
  },
  {
    id: 'flow-cs2-val',
    sourceGameId: 'game-cs2',
    sourceGameName: 'CS2',
    sourceShortCode: 'CS',
    sourceBadgeBg: '#1E293B',
    sourceBadgeText: '#F59E0B',
    targetGameId: 'game-valorant',
    targetGameName: 'Valorant',
    transitionsCount: 19200,
    sharePercent: 11.0,
    avgSwitchMinute: 44,
    tone: 'orange',
  },
  {
    id: 'flow-pubg-lol',
    sourceGameId: 'game-pubg',
    sourceGameName: 'PUBG',
    sourceShortCode: 'PB',
    sourceBadgeBg: '#27272A',
    sourceBadgeText: '#FBBF24',
    targetGameId: 'game-lol',
    targetGameName: 'League of Legends',
    transitionsCount: 15800,
    sharePercent: 9.1,
    avgSwitchMinute: 46,
    tone: 'cyan',
  },
  {
    id: 'flow-tft-lol',
    sourceGameId: 'game-tft',
    sourceGameName: 'TFT',
    sourceShortCode: 'TF',
    sourceBadgeBg: '#0F3D56',
    sourceBadgeText: '#38BDF8',
    targetGameId: 'game-lol',
    targetGameName: 'League of Legends',
    transitionsCount: 19600,
    sharePercent: 11.3,
    avgSwitchMinute: 37,
    tone: 'cyan',
  },
  {
    id: 'flow-df-lol',
    sourceGameId: 'game-deltaforce',
    sourceGameName: 'Delta Force',
    sourceShortCode: 'DF',
    sourceBadgeBg: '#092E28',
    sourceBadgeText: '#22D3EE',
    targetGameId: 'game-lol',
    targetGameName: 'League of Legends',
    transitionsCount: 15600,
    sharePercent: 9.0,
    avgSwitchMinute: 41,
    tone: 'orange',
  },
]

export function getGameFilterMultiplier(filter: GlobalAnalyticsFilterState): {
  scale: number
  timeScale: number
  storeScale: number
} {
  let storeScale = 1
  if (filter.selectedStoreId !== 'all') {
    const matchedStore = STORE_RECORDS.find((s) => s.id === filter.selectedStoreId)
    storeScale = matchedStore ? matchedStore.totalMachines / 3540 : 1 / 42
  } else if (filter.selectedRegion !== 'Tất cả khu vực') {
    const regionWeights: Record<string, number> = {
      'TP. Hồ Chí Minh': 0.34,
      'Hà Nội': 0.28,
      'TP. Thủ Đức': 0.14,
      'Đà Nẵng': 0.1,
      'Hải Phòng': 0.08,
      'Cần Thơ': 0.06,
    }
    storeScale = regionWeights[filter.selectedRegion] ?? 0.2
  }

  let timeScale = 1
  if (filter.timeframe === 'today') {
    timeScale = 1
  } else if (filter.timeframe === '7d') {
    timeScale = 0.28
  } else if (filter.timeframe === '30d') {
    timeScale = 1
  } else if (filter.timeframe === 'all') {
    timeScale = 3.2
  } else if (filter.timeframe === 'custom') {
    if (filter.customDate.mode === 'single') {
      timeScale = 0.045
    } else {
      const start = new Date(filter.customDate.startDate)
      const end = new Date(filter.customDate.endDate)
      const diffDays = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1,
      )
      timeScale = Math.min(3.6, Math.max(0.04, diffDays / 30))
    }
  }

  return {
    scale: storeScale * timeScale,
    timeScale,
    storeScale,
  }
}

export function generateGameDailySeries(
  game: GameCatalogItem,
  filter: GlobalAnalyticsFilterState,
): Array<{
  dateLabel: string
  activeDevices: number
  hoursPlayed: number
  launches: number
}> {
  const { storeScale } = getGameFilterMultiplier(filter)
  const dates = [
    '01/10',
    '05/10',
    '10/10',
    '15/10',
    '20/10',
    '25/10',
    '30/10',
  ]
  const factors = [0.84, 0.89, 0.93, 0.96, 1.02, 1.06, 1.1]

  return dates.map((dateLabel, idx) => {
    const f = factors[idx] ?? 1
    return {
      dateLabel,
      activeDevices: Math.max(
        1,
        Math.round(game.devices1d * storeScale * f),
      ),
      hoursPlayed: Math.max(
        10,
        Math.round((game.totalHours30d / 30) * storeScale * f),
      ),
      launches: Math.max(
        15,
        Math.round((game.launches30d / 30) * storeScale * f),
      ),
    }
  })
}

export function generateGameStoreBreakdown(
  game: GameCatalogItem,
  filter: GlobalAnalyticsFilterState,
): GameStorePerformanceRow[] {
  const filteredStores = STORE_RECORDS.filter((s) => {
    if (filter.selectedStoreId !== 'all') {
      return s.id === filter.selectedStoreId
    }
    if (filter.selectedRegion !== 'Tất cả khu vực') {
      return s.region === filter.selectedRegion
    }
    return true
  })

  const gameRatio = game.devices30d / ELIGIBLE_ACTIVE_DEVICES_30D

  return filteredStores.map((store, idx) => {
    const installedMachines = Math.min(
      store.totalMachines,
      Math.max(8, Math.round(store.totalMachines * Math.min(0.98, gameRatio + 0.08))),
    )
    const activeMachines30d = Math.min(
      installedMachines,
      Math.max(4, Math.round(store.activeMachines30d * gameRatio * (0.94 + (idx % 3) * 0.03))),
    )
    const storeShare = activeMachines30d / Math.max(1, game.devices30d)
    return {
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      totalMachines: store.totalMachines,
      installedMachines,
      activeMachines30d,
      totalHours: Math.max(120, Math.round(game.totalHours30d * storeShare * 3.8)),
      launches: Math.max(200, Math.round(game.launches30d * storeShare * 3.8)),
      peakConcurrent: Math.max(3, Math.round(activeMachines30d * 0.42)),
    }
  })
}
