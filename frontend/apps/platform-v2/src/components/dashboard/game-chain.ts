import { type ChainAnalytics, mergeGames, sumBy } from '@/contracts/chain-analytics'
import { chainReady, toVietnamHours } from '@/contracts/chain-hours'
import type { ChainClosedSession, ChainGameRange } from '@/contracts/chain-fields'
import type { GameCatalogItem, GameCategoryKey } from './game-mock-data'

/**
 * Game page from the chain (BranchDashboard.getBranchPopularGamesBy* + NetCafeStation).
 *
 * On chain today: per branch, per game → play count in the period.
 * Not on chain (stays 0 / tagged "Dữ liệu mẫu", see docs/chain-smc-plan.md):
 *   game category & publisher, real play duration per game, devices per game,
 *   peak concurrent, installed devices per game, session starts per hour,
 *   games per session, game transitions.
 */

const PALETTE = [
  { bg: '#0F2942', text: '#F59E0B', accent: '#22D3EE' },
  { bg: '#1E1B4B', text: '#F472B6', accent: '#A78BFA' },
  { bg: '#052E2B', text: '#34D399', accent: '#2DD4BF' },
  { bg: '#3B0764', text: '#FBBF24', accent: '#F472B6' },
  { bg: '#172554', text: '#60A5FA', accent: '#38BDF8' },
]

const DAY = 86_400

export type ChainGameTotals = {
  titles: number
  running: number
  totalStores: number
  storesWithGame: number
  installedDevices: number
  active1d: number
  active7d: number
  active30d: number
  totalHours: number
  totalLaunches: number
  totalSessions: number
}

function categoryKeyOf(label: string): GameCategoryKey {
  const text = label.toLowerCase()
  if (/fps|shoot|bắn/.test(text)) return 'fps'
  if (text.includes('moba')) return 'moba'
  if (/sport|bóng|fifa/.test(text)) return 'sports'
  if (/rpg|mmorpg/.test(text)) return 'rpg'
  if (text.includes('strategy') || text.includes('chiến thuật')) return 'strategy'
  if (text.includes('survival') || text.includes('sinh tồn')) return 'survival'
  if (text.includes('sandbox') || text.includes('mô phỏng')) return 'sandbox'
  return 'app'
}

/** Null when any branch still runs the old dashboard (the range view reverted). */
function rangeGames(analytics: ChainAnalytics): ChainGameRange[] | null {
  const lists = analytics.branches.map((branch) => branch.fields.games)
  if (lists.some((list) => list == null)) return null
  const merged = new Map<string, ChainGameRange>()
  for (const game of lists.flatMap((list) => list ?? [])) {
    const key = game.name.toLowerCase()
    const current = merged.get(key)
    if (!current) {
      merged.set(key, { ...game })
      continue
    }
    current.plays += game.plays
    current.seconds += game.seconds
    current.deviceDays += game.deviceDays
    current.peakDailyDevices = Math.max(current.peakDailyDevices, game.peakDailyDevices)
    current.activeDays += game.activeDays
    current.totalDevices += game.totalDevices
    if (!current.category && game.category) current.category = game.category
    if (!current.publisher && game.publisher) current.publisher = game.publisher
  }
  return [...merged.values()]
}

function catalogFrom(game: { name: string; plays: number; seconds: number; devices: number; peak: number; category: string; publisher: string }, index: number, stores: number): GameCatalogItem {
  const color = PALETTE[index % PALETTE.length]
  const key = game.name.toLowerCase()
  return {
    id: `chain-game-${index}-${key.replace(/[^a-z0-9]+/g, '-')}`,
    rank: index + 1,
    name: game.name,
    shortCode: game.name.trim().charAt(0).toUpperCase() || '?',
    categoryKey: game.category ? categoryKeyOf(game.category) : 'app',
    categoryLabel: game.category || 'Chưa phân loại',
    publisher: game.publisher || '—',
    badgeBg: color.bg,
    badgeText: color.text,
    badgeAccent: color.accent,
    devices1d: game.devices,
    devices7d: game.devices,
    devices30d: game.devices,
    devicesInstalled: 0,
    peakConcurrent: game.peak,
    storesInstalled: stores,
    storesPlaying: stores,
    growth30d: 0,
    totalHours30d: Math.round(game.seconds / 3600),
    launches30d: game.plays,
    avgSessionMinutes: 0,
    isActiveToday: game.plays > 0,
  }
}

type InstalledGame = { name: string; devices: number; stores: number }

/**
 * Games installed on the machines (NetCafeDashboardV3 catalog, sent by the stations), merged
 * by name over the branches. Null while no branch has the catalog view (not upgraded yet).
 */
function installedGames(analytics: ChainAnalytics): Map<string, InstalledGame> | null {
  const lists = analytics.branches.map((branch) => branch.fields.catalog)
  if (lists.every((list) => list == null)) return null
  const merged = new Map<string, InstalledGame>()
  for (const game of lists.flatMap((list) => list ?? [])) {
    if (game.stations <= 0) continue
    const key = game.name.toLowerCase()
    const entry = merged.get(key) ?? { name: game.name, devices: 0, stores: 0 }
    entry.devices += game.stations
    entry.stores += 1
    merged.set(key, entry)
  }
  return merged
}

/** Played games get their installed machines / stores; installed games not played are added last. */
function withInstalled(items: GameCatalogItem[], analytics: ChainAnalytics): GameCatalogItem[] {
  const installed = installedGames(analytics)
  if (!installed) return items
  const seen = new Set<string>()
  const rows = items.map((item) => {
    const key = item.name.toLowerCase()
    seen.add(key)
    const game = installed.get(key)
    if (!game) return item
    return { ...item, devicesInstalled: game.devices, storesInstalled: Math.max(game.stores, item.storesPlaying) }
  })
  const idle = [...installed.entries()]
    .filter(([key]) => !seen.has(key))
    .map(([, game]) => game)
    .sort((a, b) => b.devices - a.devices || a.name.localeCompare(b.name))
  for (const game of idle) {
    const item = catalogFrom(
      { name: game.name, plays: 0, seconds: 0, devices: 0, peak: 0, category: '', publisher: '' },
      rows.length,
      0,
    )
    rows.push({ ...item, devicesInstalled: game.devices, storesInstalled: game.stores, storesPlaying: 0 })
  }
  return rows
}

export function toChainGameCatalog(analytics: ChainAnalytics): GameCatalogItem[] {
  return withInstalled(playedGameCatalog(analytics), analytics)
}

function playedGameCatalog(analytics: ChainAnalytics): GameCatalogItem[] {
  const ranged = rangeGames(analytics)
  if (ranged) {
    return ranged
      .filter((game) => game.plays > 0)
      .sort((a, b) => b.seconds - a.seconds || b.plays - a.plays)
      .map((game, index) => {
        const key = game.name.toLowerCase()
        const stores = analytics.branches.filter((branch) =>
          (branch.fields.games ?? []).some((row) => row.name.toLowerCase() === key && row.plays > 0),
        ).length
        return catalogFrom(
          {
            name: game.name,
            plays: game.plays,
            seconds: game.seconds,
            devices: game.peakDailyDevices,
            peak: game.peakDailyDevices,
            category: game.category,
            publisher: game.publisher,
          },
          index,
          stores,
        )
      })
  }
  const games = mergeGames(analytics.branches)
  return games.map((game, index) => {
    const key = game.name.toLowerCase()
    const stores = analytics.branches.filter((branch) =>
      branch.games.some((g) => g.name.toLowerCase() === key && g.plays > 0),
    ).length
    const color = PALETTE[index % PALETTE.length]
    return {
      id: `chain-game-${index}-${key.replace(/[^a-z0-9]+/g, '-')}`,
      rank: index + 1,
      name: game.name,
      shortCode: game.name.trim().charAt(0).toUpperCase() || '?',
      categoryKey: 'app',
      categoryLabel: 'Chưa phân loại',
      publisher: '—',
      badgeBg: color.bg,
      badgeText: color.text,
      badgeAccent: color.accent,
      devices1d: 0,
      devices7d: 0,
      devices30d: 0,
      devicesInstalled: 0,
      peakConcurrent: 0,
      storesInstalled: stores,
      storesPlaying: stores,
      growth30d: 0,
      totalHours30d: 0,
      launches30d: game.plays,
      avgSessionMinutes: 0,
      isActiveToday: game.plays > 0,
    }
  })
}

export function toChainGameTotals(analytics: ChainAnalytics, now = Date.now() / 1000): ChainGameTotals {
  const { branches } = analytics
  const stations = branches.flatMap((branch) => branch.stations)
  const activeSince = (days: number) =>
    stations.filter((s) => s.lastActiveAt > 0 && s.lastActiveAt >= now - days * DAY).length
  const games = mergeGames(branches)
  // Installed on a machine (catalog) or played in the period: a title of the system.
  const titles = new Set(games.map((g) => g.name.toLowerCase()))
  for (const key of installedGames(analytics)?.keys() ?? []) titles.add(key)
  return {
    titles: titles.size,
    running: games.filter((g) => g.plays > 0).length,
    totalStores: branches.length,
    storesWithGame: branches.filter((b) => b.games.some((g) => g.plays > 0)).length,
    installedDevices: stations.length,
    active1d: activeSince(1),
    active7d: activeSince(7),
    active30d: activeSince(30),
    totalHours: Math.round(sumBy(branches, (b) => b.usageSeconds) / 3600),
    totalLaunches: games.reduce((sum, g) => sum + g.plays, 0),
    totalSessions: sumBy(branches, (b) => b.sessions),
  }
}

export type ChainHourPoint = {
  hourLabel: string
  hourRange: string
  sharePercent: number
  sessionsCount: number
}

export type ChainTimeCompare = {
  bucket: string
  startPercent: number
  endPercent: number
  startSessions: number
  endSessions: number
  isPeakEnd: boolean
}

export type ChainRecentPlay = {
  id: string
  user: string
  pcId: string
  storeName: string
  minutes: number
}

export type ChainGameLive = {
  gamesDeployed: boolean
  hoursLive: boolean
  devicesLive: boolean
  categoryLive: boolean
  sessionsDeployed: boolean
  sessionsLive: boolean
  closedDeployed: boolean
  closedLive: boolean
  starts: ChainHourPoint[] | null
  compares: ChainTimeCompare[] | null
  recent: ChainRecentPlay[]
}

const START_RANGES: Array<[number, number, string, string]> = [
  [0, 4, '00h', '00:00 – 04:00'],
  [4, 8, '04h', '04:00 – 08:00'],
  [8, 12, '08h', '08:00 – 12:00'],
  [12, 16, '12h', '12:00 – 16:00'],
  [16, 20, '16h', '16:00 – 20:00'],
  [20, 23, '20h', '20:00 – 23:00'],
  [23, 24, '23h', '23:00 – 24:00'],
]

function shareSeries(counts: number[], labels: Array<{ hourLabel: string; hourRange: string }>): ChainHourPoint[] {
  const total = counts.reduce((sum, value) => sum + value, 0) || 1
  return counts.map((count, index) => ({
    hourLabel: labels[index].hourLabel,
    hourRange: labels[index].hourRange,
    sharePercent: (count / total) * 100,
    sessionsCount: count,
  }))
}

function closedRows(analytics: ChainAnalytics): ChainClosedSession[] | null {
  const lists = analytics.branches.map((branch) => branch.fields.closedSessions)
  if (lists.some((list) => list == null)) return null
  return lists.flatMap((list, index) =>
    (list ?? []).map((row) => ({ ...row, storeName: analytics.branches[index]?.store.name ?? '' }) as ChainClosedSession & { storeName?: string }),
  )
}

export function toChainGameLive(analytics: ChainAnalytics): ChainGameLive {
  const games = rangeGames(analytics)
  const hourlyRows = analytics.branches.map((branch) => branch.fields.sessionHourly)
  const sessionsDeployed = hourlyRows.every((row) => row != null)
  const startsUtc = Array(24).fill(0)
  const endsUtc = Array(24).fill(0)
  if (sessionsDeployed) {
    for (const row of hourlyRows) {
      row?.starts.forEach((value, hour) => {
        startsUtc[hour] += value
      })
      row?.ends.forEach((value, hour) => {
        endsUtc[hour] += value
      })
    }
  }
  const starts = toVietnamHours(startsUtc)
  const ends = toVietnamHours(endsUtc)
  const sessionsLive = sessionsDeployed && (chainReady(starts) || chainReady(ends))
  const startCounts = START_RANGES.map(([from, to]) => starts.slice(from, to).reduce((sum, value) => sum + value, 0))
  const startPoints = shareSeries(startCounts, START_RANGES.map(([, , hourLabel, hourRange]) => ({ hourLabel, hourRange })))
  const compareCounts = Array.from({ length: 8 }, (_, index) => ({
    bucket: `${String(index * 3).padStart(2, '0')}:00 – ${String(index * 3 + 3).padStart(2, '0')}:00`,
    start: starts.slice(index * 3, index * 3 + 3).reduce((sum, value) => sum + value, 0),
    end: ends.slice(index * 3, index * 3 + 3).reduce((sum, value) => sum + value, 0),
  }))
  const startTotal = compareCounts.reduce((sum, row) => sum + row.start, 0) || 1
  const endTotal = compareCounts.reduce((sum, row) => sum + row.end, 0) || 1
  const peakEnd = Math.max(...compareCounts.map((row) => row.end))
  const closed = closedRows(analytics)
  const recent = (closed ?? [])
    .filter((row) => row.startedAt > 0)
    .slice(0, 12)
    .map((row, index) => ({
      id: `SES-${row.startedAt}-${index}`,
      user: row.user,
      pcId: row.pcId,
      storeName: (row as ChainClosedSession & { storeName?: string }).storeName ?? '',
      minutes: Math.round(row.chargedSeconds / 60),
    }))
  return {
    gamesDeployed: games != null,
    hoursLive: !!games?.some((game) => game.seconds > 0),
    devicesLive: !!games?.some((game) => game.deviceDays > 0 || game.peakDailyDevices > 0),
    categoryLive: !!games?.some((game) => game.category.length > 0),
    sessionsDeployed,
    sessionsLive,
    closedDeployed: closed != null,
    closedLive: recent.length > 0,
    starts: sessionsLive ? startPoints : null,
    compares: sessionsLive
      ? compareCounts.map((row) => ({
          bucket: row.bucket,
          startPercent: (row.start / startTotal) * 100,
          endPercent: (row.end / endTotal) * 100,
          startSessions: row.start,
          endSessions: row.end,
          isPeakEnd: row.end > 0 && row.end === peakEnd,
        }))
      : null,
    recent,
  }
}

/** Play seconds grouped into the three donut buckets. Null until a game has both a category and time played. */
export function chainCategoryBuckets(analytics: ChainAnalytics) {
  const games = rangeGames(analytics)
  if (!games?.some((game) => game.category.length > 0 && game.seconds > 0)) return null
  const buckets = { fps: 0, moba: 0, other: 0 }
  for (const game of games) {
    if (game.seconds <= 0) continue
    const key = categoryKeyOf(game.category)
    if (key === 'fps') buckets.fps += game.seconds
    else if (key === 'moba') buckets.moba += game.seconds
    else buckets.other += game.seconds
  }
  return buckets
}
