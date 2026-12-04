import {
  growthPct,
  mergeBuckets,
  mergeUsageByHour,
  storeLabels,
  sumBy,
  type BranchAnalytics,
  type ChainAnalytics,
  type ChainBucket,
} from '@/contracts/chain-analytics'
import { dayKey } from '@/contracts/chain-overview'
import type { ChartGranularity } from './growth-mock-data'
import type {
  GamingSessionRecord,
  HourlyGamingRevenuePoint,
  RevenueTrendPoint,
  StoreDepositTransactionRecord,
  StoreDeviceRevenueDetail,
  StoreRevenueRecord,
} from './revenue-mock-data'
import { DEVICE_EFFICIENCY_CATEGORIES } from './revenue-mock-data'

/**
 * Chain → Revenue page (/revenue) adapter.
 *   Giờ chơi   = BranchDashboard.getBranchRawMetrics.totalRevenue
 *   Ăn uống    = F&B of completed orders (Report daily, via withCompletedFnb)
 *   Nạp ví     = approved NetCafeTopUp requests (getHandledTopUpsPaged)
 * Fields with no chain source (combo rate, revenue per machine tier, per-session
 * list, F&B order list) stay 0 and the page tags those blocks "Dữ liệu mẫu".
 */

const DAY_SECONDS = 86_400

export type RevenueMetrics = {
  scaleRatio: number
  totalActualRevenueVND: number
  depositVND: number
  gamingRevenueVND: number
  fnbRevenueVND: number
  storeDenominator: number
  avgRevenuePerStoreVND: number
  totalMachines: number
  revenueGeneratingMachines: number
  zeroRevenueMachines: number
  revenueGeneratingPct: number
  zeroRevenuePct: number
  avgGamingRevPerMachineVND: number
  dailyGamingRevPerMachineVND: number
  paidGamingHours: number
  avgGamingRevPerHourVND: number
  successfulDepositCount: number
  avgDepositValueVND: number
  depositingAccounts: number
  completedFnBOrders: number
  avgFnBOrderValueVND: number
  comboOrderRatePct: number
}

/** Machines used in the period (lastActiveAt inside it): closest proxy to "máy có doanh thu". */
function usedMachines(branch: BranchAnalytics, fromDay: number) {
  return branch.stations.filter((s) => s.lastActiveAt > 0 && dayKey(s.lastActiveAt) >= fromDay).length
}

export function toRevenueRecords(analytics: ChainAnalytics): StoreRevenueRecord[] {
  const { window } = analytics
  const labels = storeLabels(analytics.branches)
  return analytics.branches
    .map((branch) => {
      const gaming = branch.machineRevenue
      const fnb = branch.fnbRevenue
      const growth = growthPct(gaming + fnb, branch.prevMachineRevenue + branch.prevFnbRevenue)
      return {
        storeId: branch.store.id,
        rank: 0,
        storeCode: `CN-${branch.store.branchId}`,
        storeName: labels.get(branch.store.id) ?? branch.store.name,
        region: branch.store.resolved.region ?? (branch.store.resolved.province || 'Chưa rõ khu vực'),
        address: branch.store.resolved.address || branch.store.location || '—',
        manager: '—',
        depositVND: branch.deposits,
        gamingRevenueVND: gaming,
        fnbRevenueVND: fnb,
        totalActualRevenueVND: gaming + fnb,
        // Contracts without the active-member view report 0: fall back to the wallets
        // that topped up in the window (a lower bound of the active accounts).
        activeAccounts: branch.activeMembers || branch.depositors,
        totalMachines: branch.store.machines ?? 0,
        revenueGeneratingMachines: usedMachines(branch, window.fromDay),
        paidGamingHours: Math.round(branch.usageSeconds / 3600),
        completedFnBOrders: branch.fnbOrders,
        comboOrderRatePct: 0,
        successfulDepositCount: branch.depositCount,
        growthPct: growth == null ? 0 : Number(growth.toFixed(1)),
      } satisfies StoreRevenueRecord
    })
    .sort((a, b) => b.totalActualRevenueVND - a.totalActualRevenueVND)
    .map((row, index) => ({ ...row, rank: index + 1 }))
}

export function scopeAnalytics(analytics: ChainAnalytics, ids: Set<string>): ChainAnalytics {
  return { ...analytics, branches: analytics.branches.filter((b) => ids.has(b.store.id)) }
}

export function toRevenueMetrics(analytics: ChainAnalytics): RevenueMetrics {
  const { branches, window } = analytics
  const days = window.toDay - window.fromDay + 1
  const gaming = sumBy(branches, (b) => b.machineRevenue)
  const fnb = sumBy(branches, (b) => b.fnbRevenue)
  const deposits = sumBy(branches, (b) => b.deposits)
  const machines = sumBy(branches, (b) => b.store.machines ?? 0)
  const used = sumBy(branches, (b) => usedMachines(b, window.fromDay))
  const hours = sumBy(branches, (b) => b.usageSeconds) / 3600
  const depositCount = sumBy(branches, (b) => b.depositCount)
  const orders = sumBy(branches, (b) => b.fnbOrders)
  const stores = Math.max(1, branches.length)
  const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0)
  return {
    scaleRatio: 1,
    totalActualRevenueVND: gaming + fnb,
    depositVND: deposits,
    gamingRevenueVND: gaming,
    fnbRevenueVND: fnb,
    storeDenominator: branches.length,
    avgRevenuePerStoreVND: Math.round((gaming + fnb) / stores),
    totalMachines: machines,
    revenueGeneratingMachines: used,
    zeroRevenueMachines: Math.max(0, machines - used),
    revenueGeneratingPct: pct(used, machines),
    zeroRevenuePct: pct(Math.max(0, machines - used), machines),
    avgGamingRevPerMachineVND: Math.round(gaming / Math.max(1, machines)),
    dailyGamingRevPerMachineVND: Math.round(gaming / Math.max(1, machines) / days),
    paidGamingHours: Math.round(hours),
    avgGamingRevPerHourVND: Math.round(gaming / Math.max(1, hours)),
    successfulDepositCount: depositCount,
    avgDepositValueVND: Math.round(deposits / Math.max(1, depositCount)),
    depositingAccounts: sumBy(branches, (b) => b.depositors),
    completedFnBOrders: orders,
    avgFnBOrderValueVND: Math.round(fnb / Math.max(1, orders)),
    comboOrderRatePct: 0,
  }
}

/** "↑ +12,5%" texts keyed like RevenueMetrics; null = no previous value on chain. */
export function toRevenueCompare(analytics: ChainAnalytics): Partial<Record<keyof RevenueMetrics, string>> {
  const { branches, window } = analytics
  const days = window.toDay - window.fromDay + 1
  const text = (current: number, previous: number) => {
    const value = growthPct(current, previous)
    if (value == null) return current > 0 ? '↑ Mới' : '0%'
    return `${value >= 0 ? '↑ +' : '↓ '}${value.toFixed(1).replace('.', ',')}%`
  }
  const gaming = sumBy(branches, (b) => b.machineRevenue)
  const prevGaming = sumBy(branches, (b) => b.prevMachineRevenue)
  const fnb = sumBy(branches, (b) => b.fnbRevenue)
  const prevFnb = sumBy(branches, (b) => b.prevFnbRevenue)
  const deposits = sumBy(branches, (b) => b.deposits)
  const prevDeposits = sumBy(branches, (b) => b.prevDeposits)
  const count = sumBy(branches, (b) => b.depositCount)
  const prevCount = sumBy(branches, (b) => b.prevDepositCount)
  const hours = sumBy(branches, (b) => b.usageSeconds)
  const prevHours = sumBy(branches, (b) => b.prevUsageSeconds)
  const orders = sumBy(branches, (b) => b.fnbOrders)
  const prevOrders = sumBy(branches, (b) => b.prevFnbOrders)
  const machines = Math.max(1, sumBy(branches, (b) => b.store.machines ?? 0))
  return {
    totalActualRevenueVND: text(gaming + fnb, prevGaming + prevFnb),
    depositVND: text(deposits, prevDeposits),
    gamingRevenueVND: text(gaming, prevGaming),
    fnbRevenueVND: text(fnb, prevFnb),
    avgRevenuePerStoreVND: text(gaming + fnb, prevGaming + prevFnb),
    avgGamingRevPerMachineVND: text(gaming / machines, prevGaming / machines),
    dailyGamingRevPerMachineVND: text(gaming / machines / days, prevGaming / machines / days),
    successfulDepositCount: text(count, prevCount),
    avgDepositValueVND: text(deposits / Math.max(1, count), prevDeposits / Math.max(1, prevCount)),
    depositingAccounts: text(
      sumBy(branches, (b) => b.depositors),
      sumBy(branches, (b) => b.prevDepositors),
    ),
    paidGamingHours: text(hours, prevHours),
    avgGamingRevPerHourVND: text(gaming / Math.max(1, hours), prevGaming / Math.max(1, prevHours)),
    completedFnBOrders: text(orders, prevOrders),
    avgFnBOrderValueVND: text(fnb / Math.max(1, orders), prevFnb / Math.max(1, prevOrders)),
  }
}

function groupBuckets(buckets: ChainBucket[], granularity: ChartGranularity) {
  if (granularity === 'day') return buckets.map((bucket) => [bucket])
  const groups: ChainBucket[][] = []
  for (const bucket of buckets) {
    const last = groups[groups.length - 1]
    const key = (b: ChainBucket) => {
      const date = new Date(b.toDay * DAY_SECONDS * 1000)
      return granularity === 'month'
        ? `${date.getUTCFullYear()}-${date.getUTCMonth()}`
        : String(Math.floor((b.toDay - buckets[0].fromDay) / 7))
    }
    if (last && key(last[0]) === key(bucket)) last.push(bucket)
    else groups.push([bucket])
  }
  return groups
}

const million = (vnd: number) => Math.round((vnd / 1e6) * 100) / 100

/** Chart points (million VND) from the period's buckets; prev* = same buckets one period back. */
export function toRevenueTrend(analytics: ChainAnalytics, granularity: ChartGranularity): RevenueTrendPoint[] {
  const current = mergeBuckets(analytics.branches)
  const previous = mergeBuckets(analytics.branches, 'prevBuckets')
  const prevByIndex = new Map(current.map((bucket, index) => [bucket.fromDay, previous[index]]))
  return groupBuckets(current, granularity).map((group, index) => {
    const first = group[0]
    const last = group[group.length - 1]
    const total = (pick: (b: ChainBucket) => number, list: ChainBucket[]) => list.reduce((s, b) => s + pick(b), 0)
    const prevGroup = group.map((b) => prevByIndex.get(b.fromDay)).filter(Boolean) as ChainBucket[]
    const gaming = million(total((b) => b.machineRevenue, group))
    const fnb = million(total((b) => b.fnbRevenue, group))
    const prevGaming = million(total((b) => b.machineRevenue, prevGroup))
    const prevFnb = million(total((b) => b.fnbRevenue, prevGroup))
    const label =
      granularity === 'week'
        ? { label: `Tuần ${index + 1}`, dateFull: `Tuần ${index + 1} (${first.dateFull.split(' – ')[0]} - ${last.label})` }
        : granularity === 'month'
          ? (() => {
              const date = new Date(last.toDay * DAY_SECONDS * 1000)
              return {
                label: `Tháng ${date.getUTCMonth() + 1}`,
                dateFull: `Tháng ${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`,
              }
            })()
          : { label: first.label, dateFull: first.dateFull }
    return {
      ...label,
      depositMillionVND: million(total((b) => b.deposits, group)),
      prevDepositMillionVND: million(total((b) => b.deposits, prevGroup)),
      gamingMillionVND: gaming,
      prevGamingMillionVND: prevGaming,
      fnbMillionVND: fnb,
      prevFnbMillionVND: prevFnb,
      totalActualMillionVND: Math.round((gaming + fnb) * 100) / 100,
      prevTotalActualMillionVND: Math.round((prevGaming + prevFnb) * 100) / 100,
    }
  })
}

/**
 * Hourly net revenue = period net revenue split by each hour's share of usage
 * seconds (billing is per minute of use). activeDevices = average machines in
 * use in that hour. Sessions per hour are not on chain → 0.
 */
export function toHourlyRevenue(analytics: ChainAnalytics): HourlyGamingRevenuePoint[] {
  const { branches, window } = analytics
  const days = window.toDay - window.fromDay + 1
  const hours = mergeUsageByHour(branches)
  const usage = hours.reduce((s, v) => s + v, 0)
  const gaming = sumBy(branches, (b) => b.machineRevenue)
  const peak = Math.max(...hours)
  const two = (value: number) => String(value).padStart(2, '0')
  return hours.map((seconds, hour) => ({
    hourIndex: hour,
    hourLabel: `${hour}h`,
    timeRange: `${two(hour)}:00 - ${two((hour + 1) % 24)}:00`,
    gamingMillionVND: usage > 0 ? million((gaming * seconds) / usage) : 0,
    activeDevices: Math.round(seconds / 3600 / days),
    paidSessions: 0,
    isPeak: peak > 0 && seconds === peak,
  }))
}

function formatDateTime(unix: number) {
  if (!unix) return '—'
  const date = new Date(unix * 1000)
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`
}

export function toDepositTransactions(branch: BranchAnalytics | undefined): StoreDepositTransactionRecord[] {
  if (!branch) return []
  return branch.topUps.slice(0, 50).map((row) => ({
    txId: row.refCode || row.id.slice(0, 10),
    storeId: branch.store.id,
    storeName: branch.store.name,
    accountCode: row.wallet ? `0x${row.wallet.replace(/^0x/, '').slice(0, 6)}…` : '—',
    customerName: row.userName || '—',
    channel: row.method === 0 ? 'Quầy thu ngân POS' : 'QR Chuyển khoản ngân hàng',
    txType: row.approved ? 'real_money_deposit' : 'failed_deposit',
    grossAmountVND: row.amount,
    recognizedDepositVND: row.approved ? row.amount : 0,
    statusLabel: row.approved ? 'Thành công' : 'Từ chối / huỷ',
    countedInDepositKPI: row.approved,
    timestamp: formatDateTime(row.at),
  }))
}

/** 5 x-axis labels spread over the series (first, quarter points, last). */
export function axisLabels(series: Array<{ label: string }>) {
  if (series.length === 0) return ['', '', '', '', '']
  const last = series.length - 1
  return [0, 0.25, 0.5, 0.75, 1].map((t) => series[Math.round(last * t)]?.label ?? '')
}

export function revenueChainFlags(analytics: ChainAnalytics) {
  const usage = analytics.branches.map((branch) => branch.fields.stationUsage)
  const closed = analytics.branches.map((branch) => branch.fields.closedSessions)
  const members = analytics.branches.map((branch) => branch.fields.activeMembers)
  return {
    stationDeployed: usage.every((map) => map != null),
    stationLive: usage.some(
      (map) => !!map && [...map.values()].some((row) => row.revenue > 0 || row.usageSeconds > 0),
    ),
    sessionsDeployed: closed.every((rows) => rows != null),
    sessionsLive: closed.some((rows) => rows?.some(isRecordedSession) ?? false),
    membersApproximate: members.some((row) => row != null && !row.exact),
  }
}

/**
 * A closed session the view really recorded. Sessions opened before the upgrade
 * carry startedAt = 0 but still have their end time / charged amount.
 */
function isRecordedSession(row: { startedAt: number; endedAt: number; chargedAmount: number }) {
  return row.startedAt > 0 || row.endedAt > 0 || row.chargedAmount > 0
}

/**
 * How much of the branches' gaming revenue the per-machine view has recorded.
 * The view only counts sessions billed after the contract upgrade, so it can
 * be far below getBranchRawMetrics.totalRevenue for the same period.
 */
export function stationCoverage(branches: BranchAnalytics[]) {
  let tracked = 0
  let total = 0
  let missing = false
  for (const branch of branches) {
    total += branch.machineRevenue
    const usage = branch.fields.stationUsage
    if (!usage) {
      missing = true
      continue
    }
    for (const row of usage.values()) tracked += row.revenue
  }
  return { tracked, total, missing, complete: !missing && (total <= 0 || tracked >= total * 0.95) }
}

export function toDeviceCategories(analytics: ChainAnalytics, days: number) {
  const counts = { high: 0, medium: 0, low: 0, zero: 0 }
  for (const branch of analytics.branches) {
    const usage = branch.fields.stationUsage
    if (!usage) continue
    for (const row of usage.values()) {
      const perDay = days > 0 ? row.revenue / days : row.revenue
      if (row.revenue <= 0) counts.zero += 1
      else if (perDay >= 350_000) counts.high += 1
      else if (perDay >= 180_000) counts.medium += 1
      else counts.low += 1
    }
  }
  const total = counts.high + counts.medium + counts.low + counts.zero || 1
  return DEVICE_EFFICIENCY_CATEGORIES.map((category) => ({
    ...category,
    machineCount: counts[category.key],
    sharePct: (counts[category.key] / total) * 100,
  }))
}

export function toClosedSpendRows(analytics: ChainAnalytics) {
  const labels = storeLabels(analytics.branches)
  return analytics.branches
    .flatMap((branch) =>
      (branch.fields.closedSessions ?? [])
        .filter(isRecordedSession)
        .map((row) => ({
          id: `SES-${row.startedAt || row.endedAt}-${row.pcId.slice(0, 8)}`,
          storeName: labels.get(branch.store.id) ?? branch.store.name,
          user: row.user,
          pcId: row.pcId,
          minutes: Math.round(row.chargedSeconds / 60),
          amount: row.chargedAmount,
          at: formatDateTime(row.startedAt || row.endedAt),
        })),
    )
    .slice(0, 12)
}

const DEVICE_TIER_LABEL = {
  high: 'Hiệu quả cao',
  medium: 'Trung bình',
  low: 'Thấp',
  zero: 'Không phát sinh doanh thu',
} as const

const EMPTY_USAGE = { usageSeconds: 0, revenue: 0, sessions: 0, activeDays: 0 }

function deviceFromUsage(
  store: StoreRevenueRecord,
  pcId: string,
  code: string,
  zone: string,
  row: { usageSeconds: number; revenue: number; sessions: number },
  days: number,
  complete: boolean,
): StoreDeviceRevenueDetail {
  const hours = row.usageSeconds / 3600
  const perDay = days > 0 ? row.revenue / days : row.revenue
  const tier: StoreDeviceRevenueDetail['tier'] =
    row.revenue <= 0 ? 'zero' : perDay >= 350_000 ? 'high' : perDay >= 180_000 ? 'medium' : 'low'
  return {
    deviceId: `${store.storeId}-${pcId}`,
    deviceCode: code,
    storeId: store.storeId,
    storeName: store.storeName,
    zone,
    cpuGpu: '—',
    tier,
    // A 0 on a partly tracked branch only means "not recorded per machine".
    tierLabel: tier === 'zero' && !complete ? 'Chưa ghi nhận theo máy' : DEVICE_TIER_LABEL[tier],
    gamingRevenueVND: row.revenue,
    usageHours: Math.round(hours * 10) / 10,
    sessionsCount: row.sessions,
    avgSessionMinutes: row.sessions > 0 ? Math.round(row.usageSeconds / row.sessions / 60) : 0,
    revenuePerHourVND: hours > 0 ? Math.round(row.revenue / hours) : 0,
    dailyHistoryVND: [{ dateLabel: 'Cả kỳ', revenueVND: row.revenue, hours: Math.round(hours * 10) / 10 }],
  }
}

/**
 * One row per machine from getStationsPaged. Revenue, hours and sessions come from
 * getBranchStationUsage when that view answered; otherwise those columns stay 0.
 * Null only when the branch has neither a station list nor a usage map.
 */
export function toStoreDevices(
  branch: BranchAnalytics | undefined,
  store: StoreRevenueRecord,
  days: number,
): StoreDeviceRevenueDetail[] | null {
  const usage = branch?.fields.stationUsage
  const complete = branch ? stationCoverage([branch]).complete : false
  const stations = branch?.stations ?? []
  if (!usage && stations.length === 0) return null
  const names = new Map(
    stations.map((station) => [station.pcId.toLowerCase(), station.name || station.pcId]),
  )
  const zones = new Map(
    stations.map((station) => [
      station.pcId.toLowerCase(),
      station.groupName || (station.groupId ? '—' : 'Chưa phân nhóm'),
    ]),
  )
  const ids = new Set<string>()
  for (const station of stations) {
    if (station.pcId) ids.add(station.pcId.toLowerCase())
  }
  if (usage) {
    for (const key of usage.keys()) if (key) ids.add(key)
  }
  return [...ids]
    .map((pcId) =>
      deviceFromUsage(
        store,
        pcId,
        names.get(pcId) || pcId.slice(0, 10),
        zones.get(pcId) || 'Chưa phân nhóm',
        usage?.get(pcId) ?? EMPTY_USAGE,
        days,
        complete,
      ),
    )
    .sort(
      (left, right) =>
        right.gamingRevenueVND - left.gamingRevenueVND ||
        left.deviceCode.localeCompare(right.deviceCode, 'vi'),
    )
}

function shortAccount(value: string) {
  const body = value.trim()
  if (body.length <= 12) return body || '—'
  return `${body.slice(0, 6)}…${body.slice(-4)}`
}

/** Closed sessions of one branch. Null when the view was not read. */
export function toStoreSessions(
  branch: BranchAnalytics | undefined,
  store: StoreRevenueRecord,
): GamingSessionRecord[] | null {
  const rows = branch?.fields.closedSessions
  if (!rows) return null
  const names = new Map(
    (branch?.stations ?? []).map((station) => [station.pcId.toLowerCase(), station.name || station.pcId]),
  )
  return rows.map((row) => ({
    sessionId: `${row.startedAt || row.endedAt}-${row.pcId.slice(0, 8)}`,
    storeId: store.storeId,
    storeName: store.storeName,
    deviceCode: names.get(row.pcId) || (row.pcId ? row.pcId.slice(0, 10) : '—'),
    zone: '—',
    accountCode: shortAccount(row.user),
    customerName: shortAccount(row.user),
    // Pre-upgrade sessions have no start time: show when they ended instead.
    startTime:
      row.startedAt > 0
        ? formatDateTime(row.startedAt)
        : row.endedAt > 0
          ? `Kết thúc ${formatDateTime(row.endedAt)}`
          : '—',
    durationMinutes: Math.round(row.chargedSeconds / 60),
    hourlyRateVND: row.chargedSeconds > 0 ? Math.round(row.chargedAmount / (row.chargedSeconds / 3600)) : 0,
    billedAmountVND: row.chargedAmount,
    paymentMethod: 'Ví chính (VND)',
    billingStatus: row.chargedAmount > 0 ? 'valid_paid' : 'promo_free',
  }))
}
