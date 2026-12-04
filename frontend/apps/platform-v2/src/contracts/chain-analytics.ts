import {
  decodeLedgerRecord,
  revenue,
  searchFullDB,
  termBranch,
  wallet,
} from '@meta-platform/chain'
import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import type { ChainStore } from '@/hooks/useChainBranches'
import {
  businessStartYearDay,
  dayKey,
  mapPool,
  periodWindow,
  safe,
  type PeriodWindow,
} from '@/contracts/chain-overview'
import { EMPTY_CHAIN_FIELDS, type BranchChainFields } from '@/contracts/chain-fields'
import { platformSource, rollupDays, SCOPE_BRANCH, sumRows } from '@/contracts/platform-source'

/**
 * Số liệu từng chi nhánh cho các trang chi tiết (Tăng trưởng, Doanh thu, Game, F&B).
 * Bản connect-wallet đọc BranchDashboard của meta-iqr; hệ mới chỉ có Ledger:
 *
 *   Ledger.rollup(BRANCH, id, ngày)  → doanh thu NET (giờ máy), IQR (F&B), nạp ví theo ngày
 *   FullDB `ledger` (lọc chi nhánh) → từng lần nạp ví (số tiền, phương thức, ví khách)
 *
 * Chưa có trên hệ mới (để 0 / rỗng): phiên máy, giờ dùng, thành viên, số đơn F&B, game,
 * món, trạng thái máy. Các trang giữ nguyên khung như connect-wallet.
 */

const DAY_SECONDS = 86_400
const BUCKETS = 7
const TOPUP_PAGE = 100
const TOPUP_CAP = 2_000

export type ChainStation = {
  pcId: string
  name: string
  groupId: string
  /** Name of `groups[groupId]` on NetCafeManagement. Empty when the machine has no group. */
  groupName: string
  online: boolean
  /** A user is logged in on the machine right now. */
  occupied: boolean
  maintenance: boolean
  currentUserName: string
  /** Unix seconds, 0 = never. */
  lastActiveAt: number
}

/** One handled top-up request (NetCafeTopUp.getHandledTopUpsPaged). */
export type ChainTopUp = {
  id: string
  day: number
  at: number
  amount: number
  /** 0 = cash at the counter, 1 = bank / QR. */
  method: number
  /** 1 = approved, other = rejected / cancelled. */
  status: number
  approved: boolean
  wallet: string
  userName: string
  refCode: string
}

export type ChainGame = { name: string; plays: number; seconds: number }
export type ChainDish = { name: string; orders: number; revenue: number }

export type ChainBucket = {
  fromDay: number
  toDay: number
  label: string
  dateFull: string
  machineRevenue: number
  fnbRevenue: number
  fnbOrders: number
  deposits: number
  sessions: number
  usageSeconds: number
}

export type BranchAnalytics = {
  store: ChainStore
  netEnabled: boolean
  machineRevenue: number
  prevMachineRevenue: number
  sessions: number
  prevSessions: number
  usageSeconds: number
  prevUsageSeconds: number
  avgSessionSeconds: number
  totalMembers: number
  newMembers: number
  activeMembers: number
  fnbRevenue: number
  prevFnbRevenue: number
  fnbOrders: number
  prevFnbOrders: number
  fnbCancelled: number
  fnbCustomers: number
  fnbAov: number
  deposits: number
  prevDeposits: number
  depositCount: number
  depositCash: number
  depositBank: number
  usageByHour: number[]
  peakHour: number | null
  /** One entry per day of the period. */
  daily: Array<{ day: number; usageSeconds: number; onlineStationPct: number }>
  games: ChainGame[]
  dishes: ChainDish[]
  buckets: ChainBucket[]
  /** Same ranges shifted back by one period (empty when comparison is off). */
  prevBuckets: ChainBucket[]
  /** Handled top-ups inside the period (all statuses), newest first. */
  topUps: ChainTopUp[]
  prevDepositCount: number
  /** Distinct wallets with an approved top-up in the period / previous period. */
  depositors: number
  prevDepositors: number
  /** NetCafeStation.getStationsPaged: live status of every machine. */
  stations: ChainStation[]
  /** Unix seconds of the latest session / top-up seen, 0 if none. */
  lastActiveAt: number
  /** New dashboard views (null parts = not deployed yet), see contracts/chain-fields.ts. */
  fields: BranchChainFields
}

export type ChainAnalytics = {
  window: PeriodWindow
  branches: BranchAnalytics[]
}

const num = (value: bigint) => Number(value)

function two(value: number) {
  return String(value).padStart(2, '0')
}

export function dayLabel(day: number) {
  const date = new Date(day * DAY_SECONDS * 1000)
  return {
    short: `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}`,
    full: `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`,
  }
}

/** A contract day-range view rejects toDay - fromDay > 366. */
const MAX_RANGE_SPAN = 365

/** Splits [fromDay, toDay] into about BUCKETS ranges, none longer than the contract allows. */
export function bucketRanges(fromDay: number, toDay: number, count = BUCKETS) {
  const days = Math.max(1, toDay - fromDay + 1)
  const size = Math.min(MAX_RANGE_SPAN + 1, Math.max(1, Math.ceil(days / count)))
  const ranges: Array<{ fromDay: number; toDay: number }> = []
  for (let start = fromDay; start <= toDay; start += size) {
    ranges.push({ fromDay: start, toDay: Math.min(toDay, start + size - 1) })
  }
  return ranges
}

function rangeLabel(range: { fromDay: number; toDay: number }) {
  const from = dayLabel(range.fromDay)
  const to = dayLabel(range.toDay)
  return range.fromDay === range.toDay
    ? { label: from.short, dateFull: from.full }
    : { label: to.short, dateFull: `${from.short} – ${to.full}` }
}

/** ILedger.EntryKind.Topup / TopupRefund */
const KIND_TOPUP = 1
const KIND_TOPUP_REFUND = 4

/**
 * Các lần nạp ví của chi nhánh từ ngày `oldestDay` (mới nhất trước), tối đa TOPUP_CAP.
 * method: 0 = tiền mặt tại quầy, 1 = chuyển khoản / thẻ. Hoàn nạp có status 2.
 */
export async function readTopUps(store: ChainStore, oldestDay: number): Promise<ChainTopUp[]> {
  const { history } = platformSource()
  const rows: ChainTopUp[] = []
  for (let offset = 0; offset < TOPUP_CAP; offset += TOPUP_PAGE) {
    const page = await searchFullDB(history, store.agentId, 'ledger', {
      offset,
      limit: TOPUP_PAGE,
      sortSlot: 0,
      ascending: false,
      filters: [termBranch(Number(store.branchId))],
      ranges: [],
    })
    let older = false
    for (const hit of page.items) {
      let row
      try {
        row = decodeLedgerRecord(hit.data)
      } catch {
        continue
      }
      const day = dayKey(row.timestamp)
      if (day < oldestDay) {
        older = true
        continue
      }
      if (row.kind !== KIND_TOPUP && row.kind !== KIND_TOPUP_REFUND) continue
      const approved = row.kind === KIND_TOPUP
      rows.push({
        id: String(hit.docId),
        day,
        at: row.timestamp,
        amount: Number(row.amount),
        method: row.method === 1 ? 0 : 1,
        status: approved ? 1 : 2,
        approved,
        wallet: row.customer,
        userName: '',
        refCode: row.refId,
      })
    }
    if (older || page.items.length < TOPUP_PAGE || offset + page.items.length >= page.total) break
  }
  return rows
}

type DayRow = { day: number; row: bigint[] }

function sliceDays(rows: DayRow[], range: { fromDay: number; toDay: number }) {
  return sumRows(rows.filter((item) => item.day >= range.fromDay && item.day <= range.toDay).map((item) => item.row))
}

async function readDays(branchId: number, fromDay: number, toDay: number): Promise<DayRow[]> {
  const rows = await rollupDays(SCOPE_BRANCH, branchId, fromDay, toDay)
  return rows.map((row, index) => ({ day: fromDay + index, row }))
}

const netOf = (row: bigint[]) => (row.length ? num(revenue(row, 'NET').net) : 0)
const fnbOf = (row: bigint[]) => (row.length ? num(revenue(row, 'IQR').net) : 0)
const topupOf = (row: bigint[]) => (row.length ? num(wallet(row).topup) : 0)

async function loadBranch(
  store: ChainStore,
  window: PeriodWindow,
  comparePrevious: boolean,
): Promise<BranchAnalytics> {
  const branchId = Number(store.branchId)
  const fromDay = window.allTime ? businessStartYearDay(store.createdAt) : window.fromDay
  const toDay = window.toDay
  const previousFromDay = window.allTime ? fromDay : window.previousFromDay
  const previousToDay = window.allTime ? fromDay - 1 : window.previousToDay
  const compare = comparePrevious && previousToDay >= previousFromDay
  const ranges = bucketRanges(fromDay, toDay)
  const length = toDay - fromDay + 1
  const prevRanges = compare
    ? ranges.map((range) => ({ fromDay: range.fromDay - length, toDay: range.toDay - length }))
    : []

  const [days, prevDays, topUps] = await Promise.all([
    safe(() => readDays(branchId, fromDay, toDay), [] as DayRow[]),
    compare ? safe(() => readDays(branchId, previousFromDay, previousToDay), [] as DayRow[]) : ([] as DayRow[]),
    safe(() => readTopUps(store, compare ? previousFromDay : fromDay), [] as ChainTopUp[]),
  ])
  const total = sliceDays(days, { fromDay, toDay })
  const prevTotal = sliceDays(prevDays, { fromDay: previousFromDay, toDay: previousToDay })
  const inWindow = topUps.filter((row) => row.approved && row.day >= fromDay && row.day <= toDay)
  const inPrevious = topUps.filter((row) => row.approved && row.day >= previousFromDay && row.day <= previousToDay)
  const sum = (rows: ChainTopUp[]) => rows.reduce((acc, row) => acc + row.amount, 0)

  const toBucket = (range: { fromDay: number; toDay: number }, source: DayRow[]): ChainBucket => {
    const row = sliceDays(source, range)
    return {
      ...range,
      ...rangeLabel(range),
      machineRevenue: netOf(row),
      fnbRevenue: fnbOf(row),
      fnbOrders: 0,
      deposits: topupOf(row),
      sessions: 0,
      usageSeconds: 0,
    }
  }

  const fields: BranchChainFields = EMPTY_CHAIN_FIELDS
  return {
    store,
    netEnabled: true,
    machineRevenue: netOf(total),
    prevMachineRevenue: netOf(prevTotal),
    sessions: 0,
    prevSessions: 0,
    usageSeconds: 0,
    prevUsageSeconds: 0,
    avgSessionSeconds: 0,
    totalMembers: 0,
    newMembers: 0,
    activeMembers: 0,
    fnbRevenue: fnbOf(total),
    prevFnbRevenue: fnbOf(prevTotal),
    fnbOrders: 0,
    prevFnbOrders: 0,
    fnbCancelled: 0,
    fnbCustomers: 0,
    fnbAov: 0,
    deposits: topupOf(total),
    prevDeposits: topupOf(prevTotal),
    depositCount: inWindow.length,
    depositCash: sum(inWindow.filter((row) => row.method === 0)),
    depositBank: sum(inWindow.filter((row) => row.method !== 0)),
    usageByHour: Array(24).fill(0) as number[],
    peakHour: null,
    daily: days.map((item) => ({ day: item.day, usageSeconds: 0, onlineStationPct: 0 })),
    games: [],
    dishes: [],
    buckets: ranges.map((range) => toBucket(range, days)),
    prevBuckets: prevRanges.map((range) => toBucket(range, prevDays)),
    topUps: topUps.filter((row) => row.day >= fromDay && row.day <= toDay),
    prevDepositCount: inPrevious.length,
    depositors: new Set(inWindow.map((row) => row.wallet.toLowerCase())).size,
    prevDepositors: new Set(inPrevious.map((row) => row.wallet.toLowerCase())).size,
    stations: [],
    lastActiveAt: Math.max(0, ...inWindow.map((row) => row.at)),
    fields,
  }
}

export async function loadChainAnalytics(
  stores: ChainStore[],
  timeframe: ChainTimeframe,
  comparePrevious = true,
): Promise<ChainAnalytics> {
  const window = periodWindow(timeframe)
  const branches = await mapPool(stores, 2, (store) => loadBranch(store, window, comparePrevious))
  return { window, branches }
}

/* ------------------------------------------------------------------ */
/* Aggregation helpers shared by the pages                             */
/* ------------------------------------------------------------------ */

export function sumBy<T>(rows: T[], pick: (row: T) => number) {
  return rows.reduce((total, row) => total + pick(row), 0)
}

/** Growth in %, or null when the previous value is 0 (no meaningful %). */
export function growthPct(current: number, previous: number) {
  if (previous === 0) return null
  return ((current - previous) / previous) * 100
}

/** Merges bucket series of several branches (same window → same ranges). */
export function mergeBuckets(
  branches: BranchAnalytics[],
  which: 'buckets' | 'prevBuckets' = 'buckets',
): ChainBucket[] {
  const first = branches[0]?.[which] ?? []
  return first.map((bucket, index) => {
    const merged = { ...bucket }
    for (const branch of branches.slice(1)) {
      const other = branch[which][index]
      if (!other) continue
      merged.machineRevenue += other.machineRevenue
      merged.fnbRevenue += other.fnbRevenue
      merged.fnbOrders += other.fnbOrders
      merged.deposits += other.deposits
      merged.sessions += other.sessions
      merged.usageSeconds += other.usageSeconds
    }
    return merged
  })
}

/**
 * Store names for tables: several branches can share a name (e.g. two "Cyber X"), so a
 * name used more than once gets its branch code, "Cyber X (CN-12)".
 */
/** Store name, with " (CN-x)" only when another branch has the same name. */
export function storeLabels(branches: Array<{ store: { id: string; name: string; branchId: string | number } }>) {
  const counts = new Map<string, number>()
  for (const branch of branches) {
    const key = branch.store.name.trim().toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Map(
    branches.map((branch) => {
      const duplicate = (counts.get(branch.store.name.trim().toLowerCase()) ?? 0) > 1
      return [branch.store.id, duplicate ? `${branch.store.name} (CN-${branch.store.branchId})` : branch.store.name]
    }),
  )
}

export function mergeUsageByHour(branches: BranchAnalytics[]) {
  const hours = Array(24).fill(0) as number[]
  for (const branch of branches) branch.usageByHour.forEach((value, hour) => (hours[hour] += value))
  return hours
}

export function mergeGames(branches: BranchAnalytics[]): ChainGame[] {
  const map = new Map<string, ChainGame>()
  for (const branch of branches) {
    for (const game of branch.games) {
      const key = game.name.toLowerCase()
      const entry = map.get(key) ?? { name: game.name, plays: 0, seconds: 0 }
      entry.plays += game.plays
      entry.seconds += game.seconds
      map.set(key, entry)
    }
  }
  return [...map.values()].sort((a, b) => b.plays - a.plays || b.seconds - a.seconds)
}

export function mergeDishes(branches: BranchAnalytics[]): ChainDish[] {
  const map = new Map<string, ChainDish>()
  for (const branch of branches) {
    for (const dish of branch.dishes) {
      const key = dish.name.toLowerCase()
      const entry = map.get(key) ?? { name: dish.name, orders: 0, revenue: 0 }
      entry.orders += dish.orders
      entry.revenue += dish.revenue
      map.set(key, entry)
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)
}

/** Daily usage summed across branches, keyed by day. */
export function mergeDaily(branches: BranchAnalytics[]) {
  const map = new Map<number, { usageSeconds: number; onlineWeighted: number; machines: number }>()
  for (const branch of branches) {
    const machines = branch.store.machines ?? 0
    for (const point of branch.daily) {
      const entry = map.get(point.day) ?? { usageSeconds: 0, onlineWeighted: 0, machines: 0 }
      entry.usageSeconds += point.usageSeconds
      entry.onlineWeighted += point.onlineStationPct * machines
      entry.machines += machines
      map.set(point.day, entry)
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([day, entry]) => ({
      day,
      usageSeconds: entry.usageSeconds,
      onlineStationPct: entry.machines > 0 ? entry.onlineWeighted / entry.machines : 0,
    }))
}

const vnNumber = new Intl.NumberFormat('vi-VN')
const vnDecimal = (value: number, digits: number) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits }).format(value)

/** "4,35 tỷ", "12,2 triệu", "38 nghìn", "950" (VND, no currency suffix). */
export function formatMoneyVN(value: number) {
  const abs = Math.abs(value)
  if (abs >= 1e9) return `${vnDecimal(value / 1e9, 2)} tỷ`
  if (abs >= 1e6) return `${vnDecimal(value / 1e6, 1)} triệu`
  if (abs >= 1e3) return `${vnDecimal(value / 1e3, 0)} nghìn`
  return vnNumber.format(value)
}

export function formatCountVN(value: number) {
  return vnNumber.format(Math.round(value))
}

/** "+12,6%" / "-3,1%"; "Mới" when the previous period was 0 and now > 0; "0%" when both are 0. */
export function formatGrowthVN(current: number, previous: number) {
  const pct = growthPct(current, previous)
  if (pct == null) return current > 0 ? 'Mới' : '0%'
  return `${pct >= 0 ? '+' : ''}${vnDecimal(pct, 1)}%`
}

export function formatShareVN(part: number, total: number) {
  if (total <= 0) return '0%'
  return `${vnDecimal((part / total) * 100, 1)}%`
}

export function formatHoursVN(seconds: number) {
  return `${vnDecimal(seconds / 3600, seconds >= 36_000 ? 0 : 1)} giờ`
}

/** Hệ mới chưa ghi giờ dùng máy theo giờ: bản đồ nhiệt ngày × giờ để trống (0). */
export async function loadUsageByDay(_stores: ChainStore[], timeframe: ChainTimeframe) {
  const window = periodWindow(timeframe)
  const fromDay = Math.max(window.fromDay, window.toDay - MAX_RANGE_SPAN)
  const days: number[] = []
  for (let day = fromDay; day <= window.toDay; day += 1) days.push(day)
  return days.map((day) => ({ day, usageByHour: Array(24).fill(0) as number[] }))
}
