import { revenue, wallet } from '@meta-platform/chain'
import type { ChainTimeframe, DashboardSnapshot } from '@/components/dashboard/mock-data'
import type { ChainBranch } from '@/contracts/chain-branches'
import {
  LEDGER_TZ_SECONDS,
  platformSource,
  rollupDays,
  SCOPE_BRANCH,
  sumRows,
} from '@/contracts/platform-source'

const PERIOD_DAY = 0
const PERIOD_DAY_RANGE = 3
const DAY_SECONDS = 86_400
/** Used when a branch has no createdAt. Year buckets before this are not scanned. */
const BUSINESS_FLOOR_YEAR = 2020

export type ChainOverview = {
  totalBranches: string
  totalMachines: string
  loyaltyPoints: string
  loyaltyUnit: string
  loyaltyGrowth: string
  compareLabel: string
  totalRevenue: string
  revenueUnit: string
  revenueGrowth: string
  issuedPoints: string
  redeemedPoints: string
  redemptionRate: string
  /** Sum of balanceB over members of the filtered branches. Null when no member list could be read. */
  walletPoints: string | null
  walletUnit: string
  /** Loyalty contracts in the filter whose member list reverted. */
  walletMissed: number
  machineAmount: string
  machinePercent: string
  fnbAmount: string
  fnbPercent: string
  topGames: string[]
  /** Share (%) of all plays in the period for each of `topGames`, 1 decimal. */
  topGameShares: number[]
  /** `time` when any game has play seconds; otherwise the share is of play counts. */
  gameShareBasis: 'time' | 'plays'
  skippedBranches: number
  /** Revenue (machine + F&B) of each branch, current and previous period, as decimal strings. */
  branchRevenue: Record<string, { current: string; previous: string }>
}

export type PeriodWindow = {
  fromDay: number
  toDay: number
  previousFromDay: number
  previousToDay: number
  monthKey: number
  previousMonthKey: number
  year: number
  previousYear: number
  rawPeriod: number
  previousRawPeriod: number
  service: 'day' | 'week' | 'month' | 'year'
  games: 'day' | 'week' | 'month' | 'year'
  /** "Tất cả": from the branch's createdAt through today, not the calendar year. */
  allTime: boolean
}


export async function safe<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task()
  } catch {
    return fallback
  }
}

/** Ngày kinh doanh của Ledger hệ mới: ngày lịch UTC+7. */
export function dayKey(unixSeconds: number) {
  return Math.floor((unixSeconds + LEDGER_TZ_SECONDS) / DAY_SECONDS)
}

function monthKeyOf(date: Date) {
  return date.getUTCFullYear() * 100 + (date.getUTCMonth() + 1)
}

function shiftMonth(monthKey: number, delta: number) {
  const year = Math.floor(monthKey / 100)
  const month = monthKey % 100
  const date = new Date(Date.UTC(year, month - 1 + delta, 1))
  return monthKeyOf(date)
}

/** UTC day the branch started. Missing createdAt falls back to 1/1/2020. */
export function businessStartDay(createdAt: number) {
  if (createdAt > 0) return dayKey(createdAt)
  return dayKey(Math.floor(Date.UTC(BUSINESS_FLOOR_YEAR, 0, 1) / 1000))
}

/** 1 January of the year the branch started. Year buckets cover that whole year. */
export function businessStartYearDay(createdAt: number) {
  const year = new Date(businessStartDay(createdAt) * DAY_SECONDS * 1000).getUTCFullYear()
  return dayKey(Math.floor(Date.UTC(year, 0, 1) / 1000))
}

export function calendarYears(fromDay: number, toDay: number) {
  const from = new Date(fromDay * DAY_SECONDS * 1000).getUTCFullYear()
  const to = new Date(toDay * DAY_SECONDS * 1000).getUTCFullYear()
  const years: number[] = []
  for (let year = from; year <= to; year += 1) years.push(year)
  return years
}


export function isoDayKey(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000
}

/** The longest picked range: one contract day-range view covers at most 367 days. */
export const MAX_CUSTOM_DAYS = 366

export function customTimeframe(fromDay: number, toDay: number): ChainTimeframe {
  return `custom:${fromDay}:${toDay}`
}

export function customRange(timeframe: ChainTimeframe): { fromDay: number; toDay: number } | null {
  const match = /^custom:(\d+):(\d+)$/.exec(timeframe)
  if (!match) return null
  const fromDay = Number(match[1])
  const toDay = Number(match[2])
  return toDay >= fromDay ? { fromDay, toDay } : null
}

/**
 * A picked date / range. One day reads like "Hôm nay" (day views); a range uses the
 * day-range views. The previous period is the same number of days right before it.
 */
function customWindow(fromDay: number, toDay: number): PeriodWindow {
  const end = new Date(toDay * 86_400_000)
  const monthKey = monthKeyOf(end)
  const year = end.getUTCFullYear()
  const length = toDay - fromDay + 1
  const single = length === 1
  return {
    fromDay,
    toDay,
    previousFromDay: fromDay - length,
    previousToDay: fromDay - 1,
    monthKey,
    previousMonthKey: shiftMonth(monthKey, -1),
    year,
    previousYear: year - 1,
    rawPeriod: single ? PERIOD_DAY : PERIOD_DAY_RANGE,
    previousRawPeriod: single ? PERIOD_DAY : PERIOD_DAY_RANGE,
    service: single ? 'day' : 'week',
    games: single ? 'day' : 'week',
    allTime: false,
  }
}

export function periodWindow(timeframe: ChainTimeframe, now = new Date()): PeriodWindow {
  const custom = customRange(timeframe)
  if (custom) return customWindow(custom.fromDay, custom.toDay)
  const today = dayKey(Math.floor(now.getTime() / 1000))
  const monthKey = monthKeyOf(now)
  const year = now.getUTCFullYear()
  if (timeframe === 'today') {
    return {
      fromDay: today,
      toDay: today,
      previousFromDay: today - 1,
      previousToDay: today - 1,
      monthKey,
      previousMonthKey: shiftMonth(monthKey, -1),
      year,
      previousYear: year - 1,
      rawPeriod: PERIOD_DAY,
      previousRawPeriod: PERIOD_DAY,
      service: 'day',
      games: 'day',
      allTime: false,
    }
  }
  if (timeframe === '7d') {
    return {
      fromDay: today - 6,
      toDay: today,
      previousFromDay: today - 13,
      previousToDay: today - 7,
      monthKey,
      previousMonthKey: shiftMonth(monthKey, -1),
      year,
      previousYear: year - 1,
      rawPeriod: PERIOD_DAY_RANGE,
      previousRawPeriod: PERIOD_DAY_RANGE,
      service: 'week',
      games: 'week',
      allTime: false,
    }
  }
  if (timeframe === 'all') {
    const start = businessStartDay(0)
    return {
      fromDay: start,
      toDay: today,
      previousFromDay: start,
      previousToDay: start - 1,
      monthKey,
      previousMonthKey: shiftMonth(monthKey, -1),
      year,
      previousYear: year - 1,
      rawPeriod: PERIOD_DAY_RANGE,
      previousRawPeriod: PERIOD_DAY_RANGE,
      service: 'week',
      games: 'year',
      allTime: true,
    }
  }
  // Last 30 days. F&B uses the day-range view (service 'week'), not the calendar month.
  return {
    fromDay: today - 29,
    toDay: today,
    previousFromDay: today - 59,
    previousToDay: today - 30,
    monthKey,
    previousMonthKey: shiftMonth(monthKey, -1),
    year,
    previousYear: year - 1,
    rawPeriod: PERIOD_DAY_RANGE,
    previousRawPeriod: PERIOD_DAY_RANGE,
    service: 'week',
    games: 'month',
    allTime: false,
  }
}

export function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (Array.isArray(record[''])) return record['']
    const nested = Object.values(record).find(Array.isArray)
    if (Array.isArray(nested)) return nested
  }
  return []
}

export function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return (value as Record<string, unknown>)[key]
}

export function asBigint(value: unknown): bigint {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number' && Number.isFinite(value)) return BigInt(Math.trunc(value))
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return BigInt(value.trim())
  return 0n
}

export function normalizeAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const body = value.trim().replace(/^0x/i, '')
  if (!/^[a-fA-F0-9]{40}$/.test(body) || /^0{40}$/i.test(body)) return null
  return `0x${body}`
}

export function agentAddress(item: unknown) {
  if (typeof item === 'string') return normalizeAddress(item)
  if (Array.isArray(item)) return normalizeAddress(String(item[0] ?? ''))
  return normalizeAddress(field(item, 'walletAddress'))
}


export function scaleOf(value: bigint) {
  const abs = value < 0n ? -value : value
  if (abs >= 1_000_000_000n) return 1_000_000_000n
  if (abs >= 1_000_000n) return 1_000_000n
  return 1n
}

export function unitOf(scale: bigint) {
  if (scale === 1_000_000_000n) return 'tỷ'
  if (scale === 1_000_000n) return 'tr'
  return ''
}

export function formatWithScale(value: bigint, scale: bigint) {
  if (scale === 1n) return new Intl.NumberFormat('vi-VN').format(value)
  const whole = value / scale
  const tenth = (value % scale) / (scale / 10n)
  return `${new Intl.NumberFormat('vi-VN').format(whole)},${tenth.toString()}`
}

export function formatGrowth(current: bigint, previous: bigint) {
  if (previous === 0n) return current === 0n ? '0%' : 'Mới'
  const delta = current - previous
  const negative = delta < 0n
  const abs = negative ? -delta : delta
  const tenths = (abs * 1000n) / previous
  return `${negative ? '-' : '+'}${tenths / 10n},${tenths % 10n}%`
}

function formatShare(part: bigint, total: bigint) {
  if (total <= 0n) return '0%'
  const tenths = (part * 1000n) / total
  return `${tenths / 10n},${tenths % 10n}%`
}

export async function mapPool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>) {
  const results: R[] = []
  for (let index = 0; index < items.length; index += limit) {
    const chunk = items.slice(index, index + limit)
    results.push(...(await Promise.all(chunk.map(task))))
  }
  return results
}


/** Doanh thu thuần NET (= "thuê máy") và IQR (= "F&B / dịch vụ") của một hàng tổng hợp. */
export function serviceRevenue(row: bigint[]) {
  return { machine: revenue(row, 'NET').net, fnb: revenue(row, 'IQR').net }
}

/**
 * Chỉ số kỳ (doanh thu, ví/điểm) của các chi nhánh đã lọc, đọc từ Ledger hệ mới:
 *   Ledger.rollup(SCOPE_BRANCH, branchId, fromDay, toDay)  (ngày UTC+7)
 * Thuê máy ↔ dịch vụ NET, F&B ↔ dịch vụ IQR. Điểm phát ↔ nạp + tặng ví; điểm dùng ↔ trừ ví.
 * Số dư ví ↔ Ledger.walletLiability(agentId). Game: hệ mới chưa ghi → để trống.
 */
export async function loadChainOverview(
  _viewer: string | undefined,
  timeframe: ChainTimeframe,
  branchList: ChainBranch[],
  comparePrevious = true,
): Promise<ChainOverview> {
  const window = periodWindow(timeframe)
  const hasPrevious = window.previousToDay >= window.previousFromDay
  const withPrevious = comparePrevious && hasPrevious

  let machineRevenue = 0n
  let previousMachineRevenue = 0n
  let fnbRevenue = 0n
  let previousFnbRevenue = 0n
  let issued = 0n
  let spent = 0n
  let previousIssued = 0n
  let skippedBranches = 0
  const branchRevenue: ChainOverview['branchRevenue'] = {}

  await mapPool(branchList, 4, async ({ id, branchId, createdAt }) => {
    const from = window.allTime ? businessStartDay(createdAt) : window.fromDay
    const [current, previous] = await Promise.all([
      safe(async () => sumRows(await rollupDays(SCOPE_BRANCH, Number(branchId), from, window.toDay)), null),
      withPrevious
        ? safe(
            async () =>
              sumRows(await rollupDays(SCOPE_BRANCH, Number(branchId), window.previousFromDay, window.previousToDay)),
            null,
          )
        : Promise.resolve(null),
    ])
    if (!current) {
      skippedBranches += 1
      return
    }
    const now = serviceRevenue(current)
    const before = previous ? serviceRevenue(previous) : { machine: 0n, fnb: 0n }
    machineRevenue += now.machine
    fnbRevenue += now.fnb
    previousMachineRevenue += before.machine
    previousFnbRevenue += before.fnb
    branchRevenue[id] = {
      current: (now.machine + now.fnb).toString(),
      previous: (before.machine + before.fnb).toString(),
    }
    const flow = wallet(current)
    issued += flow.topup + flow.credit
    spent += flow.spend
    if (previous) {
      const prevFlow = wallet(previous)
      previousIssued += prevFlow.topup + prevFlow.credit
    }
  })

  // Số dư ví khách: theo agent (ví nằm ở cấp agent), không cộng trùng.
  const agentIds = [...new Set(branchList.map((branch) => branch.agentId))]
  let walletBalance = 0n
  let walletRead = 0
  let walletMissed = 0
  await mapPool(agentIds, 4, async (agentId) => {
    const balance = await safe(() => platformSource().ledger.walletLiability(agentId), null)
    if (balance == null) walletMissed += 1
    else {
      walletBalance += balance
      walletRead += 1
    }
  })

  const totalRevenue = machineRevenue + fnbRevenue
  const previousRevenue = previousMachineRevenue + previousFnbRevenue
  const loyaltyScale = scaleOf(issued > spent ? issued : spent)
  const walletScale = scaleOf(walletBalance)
  const revenueScale = scaleOf(totalRevenue)

  return {
    totalBranches: new Intl.NumberFormat('vi-VN').format(branchList.length),
    totalMachines: '—',
    loyaltyPoints: formatWithScale(issued, loyaltyScale),
    loyaltyUnit: unitOf(loyaltyScale),
    loyaltyGrowth: withPrevious ? formatGrowth(issued, previousIssued) : '',
    compareLabel: withPrevious ? 'so với kỳ trước' : '',
    totalRevenue: formatWithScale(totalRevenue, revenueScale),
    revenueUnit: unitOf(revenueScale),
    revenueGrowth: withPrevious ? formatGrowth(totalRevenue, previousRevenue) : '',
    issuedPoints: formatWithScale(issued, loyaltyScale),
    redeemedPoints: formatWithScale(spent, loyaltyScale),
    redemptionRate: formatShare(spent, issued),
    walletPoints: walletRead > 0 ? formatWithScale(walletBalance, walletScale) : null,
    walletUnit: unitOf(walletScale),
    walletMissed,
    machineAmount: formatWithScale(machineRevenue, revenueScale),
    machinePercent: formatShare(machineRevenue, totalRevenue),
    fnbAmount: formatWithScale(fnbRevenue, revenueScale),
    fnbPercent: formatShare(fnbRevenue, totalRevenue),
    topGames: [],
    topGameShares: [],
    gameShareBasis: 'plays',
    skippedBranches,
    branchRevenue,
  }
}

const PENDING_CHAIN: ChainOverview = {
  totalBranches: '—',
  totalMachines: '—',
  loyaltyPoints: '—',
  loyaltyUnit: '',
  loyaltyGrowth: '',
  compareLabel: '',
  totalRevenue: '—',
  revenueUnit: '',
  revenueGrowth: '',
  issuedPoints: '—',
  redeemedPoints: '—',
  redemptionRate: '—',
  walletPoints: null,
  walletUnit: '',
  walletMissed: 0,
  machineAmount: '—',
  machinePercent: '—',
  fnbAmount: '—',
  fnbPercent: '—',
  topGames: [],
  topGameShares: [],
  gameShareBasis: 'plays',
  skippedBranches: 0,
  branchRevenue: {},
}

export function pendingChainOverview<T extends DashboardSnapshot>(snapshot: T): T {
  return applyChainOverview(snapshot, PENDING_CHAIN)
}

export function applyChainOverview<T extends DashboardSnapshot>(
  snapshot: T,
  chain: ChainOverview | undefined,
): T {
  if (!chain) return snapshot
  return {
    ...snapshot,
    overview: {
      ...snapshot.overview,
      totalBranches: chain.totalBranches,
      totalMachines: chain.totalMachines,
      loyaltyPoints: chain.loyaltyPoints,
      loyaltyUnit: chain.loyaltyUnit || (chain.loyaltyPoints === '—' ? '' : 'điểm'),
      loyaltyGrowth: chain.loyaltyGrowth,
      loyaltyCompareLabel: chain.compareLabel,
      totalRevenue: chain.totalRevenue,
      revenueUnit: chain.revenueUnit,
      revenueGrowth: chain.revenueGrowth,
      revenueCompareLabel: chain.compareLabel,
    },
    loyalty: {
      ...snapshot.loyalty,
      issuedPoints: chain.issuedPoints,
      redeemedPoints: chain.redeemedPoints,
      redemptionRate: chain.redemptionRate,
    },
    revenue: {
      ...snapshot.revenue,
      totalRevenue: chain.totalRevenue,
      machineRental: {
        ...snapshot.revenue.machineRental,
        amount: chain.machineAmount,
        percent: chain.machinePercent,
      },
      fnbService: {
        ...snapshot.revenue.fnbService,
        amount: chain.fnbAmount,
        percent: chain.fnbPercent,
      },
    },
    games: {
      ...snapshot.games,
      topGames: [0, 1, 2].map((index) => ({
        rank: index + 1,
        name: chain.topGames[index] ?? '—',
        share: chain.topGameShares[index] ?? 0,
      })),
    },
  }
}
