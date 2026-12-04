import {
  dayLabel,
  growthPct,
  mergeDaily,
  storeLabels,
  type BranchAnalytics,
  type ChainAnalytics,
} from '@/contracts/chain-analytics'
import { dayKey } from '@/contracts/chain-overview'
import type { ChartGranularity, DeviceRecord, StoreRecord, TrendPoint } from './growth-mock-data'

/**
 * Chain → Growth page (/growth) adapter. Produces the same shapes the page
 * already renders (StoreRecord, TrendPoint, DeviceRecord, metrics), so the
 * markup stays untouched. Fields with no source on chain are 0 and flagged
 * in `missing` (the page shows "—" / "Dữ liệu mẫu" for them).
 */

const DAY_SECONDS = 86_400

/**
 * Turned-off branches of the scope, as day keys. deactivatedDay 0 = turned off before the
 * contract tracked it. The whole value is null when the time is unknown (view not deployed)
 * or cannot be scoped (region filter), and churn then shows '—'.
 */
export type StoreChurn = Array<{ createdDay: number; deactivatedDay: number }> | null
const MAX_DAY_POINTS = 16

export type GrowthMetrics = {
  scaleRatio: number
  totalStores: number
  activeStores30d: number
  netNewStores: number
  churnRatePct: number
  /** Branches turned off inside the period; NaN when unknown. */
  churnedStores?: number
  totalMachines: number
  activeMachines30d: number
  netNewMachines: number
  utilizationPct: number
  onlineMachines: number
  onlinePct: number
  occupiedMachines: number
  occupiedPct: number
  onlineIdleMachines: number
  onlineIdlePct: number
  offlineMachines: number
  offlinePct: number
  totalUsageHours: number
  availableIdleHours: number
  totalSessions: number
  avgSessionMinutes: number
  peakConcurrent: number
  goodGrowthStores: number
  watchStores: number
  expansionZones: number
}

const pct = (part: number, total: number) => (total > 0 ? Number(((part / total) * 100).toFixed(1)) : 0)

function formatDateTime(unix: number) {
  if (!unix) return '—'
  const date = new Date(unix * 1000)
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`
}

function stationCounts(branch: BranchAnalytics, fromDay: number) {
  const stations = branch.stations
  const occupied = stations.filter((s) => s.online && s.occupied).length
  const onlineIdle = stations.filter((s) => s.online && !s.occupied).length
  const total = branch.store.machines ?? stations.length
  return {
    total,
    occupied,
    onlineIdle,
    offline: Math.max(0, total - occupied - onlineIdle),
    activeInPeriod: stations.filter((s) => s.lastActiveAt > 0 && dayKey(s.lastActiveAt) >= fromDay).length,
  }
}

/** Highest number of machines seen online on a single day (MachineTrend.onlineStationPercent). */
function peakOnline(branch: BranchAnalytics) {
  const machines = branch.store.machines ?? 0
  return Math.max(0, ...branch.daily.map((d) => Math.round((d.onlineStationPct / 100) * machines)))
}

/** Machines added − deactivated + reactivated in [fromDay, toDay]; null when the series view is missing. */
function netMachineChange(branch: BranchAnalytics, fromDay: number, toDay: number) {
  const rows = branch.fields.stationSeries
  if (rows == null) return null
  let net = 0
  for (const row of rows) {
    if (row.day < fromDay || row.day > toDay) continue
    net += row.added - row.deactivated + row.reactivated
  }
  return net
}

export function toStoreRecords(analytics: ChainAnalytics): StoreRecord[] {
  const { window } = analytics
  const days = window.toDay - window.fromDay + 1
  const labels = storeLabels(analytics.branches)
  const rows = analytics.branches.map((branch) => {
    const counts = stationCounts(branch, window.fromDay)
    const usageHours = branch.usageSeconds / 3600
    const capacityHours = counts.total * days * 24
    const growth = growthPct(branch.usageSeconds, branch.prevUsageSeconds)
    const created = branch.store.createdAt > 0 ? dayKey(branch.store.createdAt) : -Infinity
    return {
      id: branch.store.id,
      rank: 0,
      name: labels.get(branch.store.id) ?? branch.store.name,
      region: branch.store.resolved.region ?? (branch.store.resolved.province || 'Chưa rõ khu vực'),
      address: branch.store.resolved.address || branch.store.location || '—',
      manager: '—',
      totalMachines: counts.total,
      activeMachines30d: counts.activeInPeriod,
      occupiedMachines: counts.occupied,
      onlineIdleMachines: counts.onlineIdle,
      offlineMachines: counts.offline,
      utilizationPct: pct(usageHours, capacityHours),
      totalUsageHours: Math.round(usageHours),
      availableIdleHours: Math.max(0, Math.round(capacityHours - usageHours)),
      totalSessions: branch.sessions,
      avgSessionMinutes: branch.sessions > 0 ? Math.round(branch.usageSeconds / branch.sessions / 60) : 0,
      peakConcurrent: peakOnline(branch),
      // NaN (shown as '—') when getBranchStationCountSeries is not deployed.
      machineNetChange: netMachineChange(branch, window.fromDay, window.toDay) ?? Number.NaN,
      lastActiveAt: formatDateTime(branch.lastActiveAt),
      active30d: branch.sessions > 0,
      isNewStore: created >= window.fromDay && created <= window.toDay,
      growthPct: growth == null ? 0 : Number(growth.toFixed(1)),
    } satisfies StoreRecord
  })
  return rows
    .sort((a, b) => b.totalUsageHours - a.totalUsageHours || b.totalMachines - a.totalMachines)
    .map((row, index) => ({ ...row, rank: index + 1 }))
}

export function toGrowthMetrics(
  analytics: ChainAnalytics,
  records: StoreRecord[],
  churn: StoreChurn = null,
): GrowthMetrics {
  const { fromDay, toDay } = analytics.window
  const churned =
    churn == null ? Number.NaN : churn.filter((c) => c.deactivatedDay >= fromDay && c.deactivatedDay <= toDay).length
  const newStores = records.filter((r) => r.isNewStore).length
  const totalMachines = records.reduce((sum, r) => sum + r.totalMachines, 0)
  const occupied = records.reduce((sum, r) => sum + r.occupiedMachines, 0)
  const onlineIdle = records.reduce((sum, r) => sum + r.onlineIdleMachines, 0)
  const offline = Math.max(0, totalMachines - occupied - onlineIdle)
  const usageHours = records.reduce((sum, r) => sum + r.totalUsageHours, 0)
  const idleHours = records.reduce((sum, r) => sum + r.availableIdleHours, 0)
  const sessions = records.reduce((sum, r) => sum + r.totalSessions, 0)
  const usageSeconds = analytics.branches.reduce((sum, b) => sum + b.usageSeconds, 0)
  const daily = mergeDaily(analytics.branches)
  const peak = Math.max(0, ...daily.map((d) => Math.round((d.onlineStationPct / 100) * totalMachines)))
  const newRegions = new Set(records.filter((r) => r.isNewStore).map((r) => r.region))
  return {
    scaleRatio: 1,
    totalStores: records.length,
    activeStores30d: records.filter((r) => r.active30d).length,
    netNewStores: Number.isNaN(churned) ? newStores : newStores - churned,
    // Turned off in the period / (active now + turned off in the period).
    churnRatePct: Number.isNaN(churned) ? Number.NaN : pct(churned, records.length + churned),
    churnedStores: churned,
    totalMachines,
    activeMachines30d: records.reduce((sum, r) => sum + r.activeMachines30d, 0),
    netNewMachines: records.some((r) => Number.isNaN(r.machineNetChange))
      ? Number.NaN
      : records.reduce((sum, r) => sum + r.machineNetChange, 0),
    utilizationPct: pct(usageHours, usageHours + idleHours),
    onlineMachines: occupied + onlineIdle,
    onlinePct: pct(occupied + onlineIdle, totalMachines),
    occupiedMachines: occupied,
    occupiedPct: pct(occupied, totalMachines),
    onlineIdleMachines: onlineIdle,
    onlineIdlePct: pct(onlineIdle, totalMachines),
    offlineMachines: offline,
    offlinePct: pct(offline, totalMachines),
    totalUsageHours: usageHours,
    availableIdleHours: idleHours,
    totalSessions: sessions,
    avgSessionMinutes: sessions > 0 ? Math.round(usageSeconds / sessions / 60) : 0,
    peakConcurrent: peak,
    goodGrowthStores: records.filter((r) => r.growthPct > 10).length,
    watchStores: records.filter((r) => r.totalMachines > 0 && r.utilizationPct < 40).length,
    expansionZones: newRegions.size,
  }
}

function isWeekend(day: number) {
  const weekday = new Date(day * DAY_SECONDS * 1000).getUTCDay()
  return weekday === 0 || weekday === 6
}

/** Splits [from, to] into chunks for the chosen granularity. */
function chunks(fromDay: number, toDay: number, granularity: ChartGranularity) {
  const result: Array<{ fromDay: number; toDay: number; label: string; dateFull: string }> = []
  if (granularity === 'month') {
    let start = fromDay
    while (start <= toDay) {
      const date = new Date(start * DAY_SECONDS * 1000)
      const nextMonth = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 1000 / DAY_SECONDS
      const end = Math.min(toDay, nextMonth - 1)
      result.push({
        fromDay: start,
        toDay: end,
        label: `Tháng ${date.getUTCMonth() + 1}`,
        dateFull: `Tháng ${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`,
      })
      start = end + 1
    }
    return result
  }
  const days = toDay - fromDay + 1
  const size = granularity === 'week' ? 7 : Math.max(1, Math.ceil(days / MAX_DAY_POINTS))
  let index = 1
  for (let start = fromDay; start <= toDay; start += size, index += 1) {
    const end = Math.min(toDay, start + size - 1)
    const from = dayLabel(start)
    const to = dayLabel(end)
    result.push(
      granularity === 'week'
        ? { fromDay: start, toDay: end, label: `Tuần ${index}`, dateFull: `Tuần ${index} (${from.short} - ${to.short})` }
        : start === end
          ? { fromDay: start, toDay: end, label: from.short, dateFull: from.full }
          : { fromDay: start, toDay: end, label: to.short, dateFull: `${from.short} – ${to.full}` },
    )
  }
  return result
}

function machineMoves(analytics: ChainAnalytics, fromDay: number, toDay: number) {
  const series = analytics.branches.map((branch) => branch.fields.stationSeries)
  if (series.some((rows) => rows == null)) return { added: 0, removed: 0 }
  let added = 0
  let removed = 0
  for (const rows of series) {
    for (const row of rows ?? []) {
      if (row.day < fromDay || row.day > toDay) continue
      added += row.added
      removed += row.deactivated
    }
  }
  return { added, removed }
}

/**
 * Store counts come from BranchInfo.createdAt plus turned-off branches (branchDeactivatedAt).
 * Machine counts have no history on chain → the current count is repeated.
 * Usage hours are real (MachineTrend per day).
 */
export function toGrowthTrend(
  analytics: ChainAnalytics,
  granularity: ChartGranularity,
  churn: StoreChurn = null,
): TrendPoint[] {
  const { window, branches } = analytics
  const days = window.toDay - window.fromDay + 1
  const created = branches.map((b) => (b.store.createdAt > 0 ? dayKey(b.store.createdAt) : -Infinity))
  const gone = churn ?? []
  // Active branches created by that day + turned-off branches still running on that day.
  const countAt = (day: number) =>
    created.filter((c) => c <= day).length +
    gone.filter((g) => g.createdDay <= day && g.deactivatedDay > day).length
  const machines = branches.reduce((sum, b) => sum + (b.store.machines ?? 0), 0)
  const daily = new Map(mergeDaily(branches).map((d) => [d.day, d.usageSeconds]))
  return chunks(window.fromDay, window.toDay, granularity).map((chunk) => {
    let usage = 0
    let weekdayUsage = 0
    let weekendUsage = 0
    let weekdays = 0
    let weekends = 0
    for (let day = chunk.fromDay; day <= chunk.toDay; day += 1) {
      const seconds = daily.get(day) ?? 0
      usage += seconds
      if (isWeekend(day)) {
        weekendUsage += seconds
        weekends += 1
      } else {
        weekdayUsage += seconds
        weekdays += 1
      }
    }
    return {
      label: chunk.label,
      dateFull: chunk.dateFull,
      totalStores: countAt(chunk.toDay),
      prevTotalStores: countAt(chunk.toDay - days),
      newStores: created.filter((c) => c >= chunk.fromDay && c <= chunk.toDay).length,
      churnedStores: gone.filter((g) => g.deactivatedDay >= chunk.fromDay && g.deactivatedDay <= chunk.toDay).length,
      totalMachines: machines,
      prevTotalMachines: machines,
      newMachines: machineMoves(analytics, chunk.fromDay, chunk.toDay).added,
      removedMachines: machineMoves(analytics, chunk.fromDay, chunk.toDay).removed,
      dailyUsageHours: Math.round(usage / 3600),
      // Average hours per weekday / weekend day inside the chunk.
      weekdayHours: weekdays > 0 ? Math.round(weekdayUsage / weekdays / 3600) : 0,
      weekendHours: weekends > 0 ? Math.round(weekendUsage / weekends / 3600) : 0,
    }
  })
}

export function growthChainFlags(analytics: ChainAnalytics) {
  const usage = analytics.branches.map((branch) => branch.fields.stationUsage)
  const series = analytics.branches.map((branch) => branch.fields.stationSeries)
  return {
    stationDeployed: usage.every((map) => map != null),
    stationLive: usage.some(
      (map) => !!map && [...map.values()].some((row) => row.usageSeconds > 0 || row.sessions > 0),
    ),
    seriesDeployed: series.every((rows) => rows != null),
    seriesLive: series.some((rows) => rows?.some((row) => row.added + row.deactivated + row.reactivated > 0) ?? false),
  }
}

export function toDeviceRecords(branch: BranchAnalytics | undefined): DeviceRecord[] {
  if (!branch) return []
  return branch.stations.map((station, index) => {
    const usage = branch.fields.stationUsage?.get((station.pcId || '').toLowerCase())
    return {
    id: station.pcId || `pc-${index}`,
    code: station.name || `PC-${index + 1}`,
    zone: station.groupName || (station.groupId ? '—' : 'Chưa phân nhóm'),
    status: station.online ? (station.occupied ? 'occupied' : 'online_idle') : 'offline',
    cpuGpu: '—',
    utilizationPct: 0,
    usageHours30d: usage ? Math.round(usage.usageSeconds / 3600) : 0,
    sessions30d: usage?.sessions ?? 0,
    avgSessionMin: usage && usage.sessions > 0 ? Math.round(usage.usageSeconds / usage.sessions / 60) : 0,
    lastActive: formatDateTime(station.lastActiveAt),
  }
  })
}

/** Rounds up to 1/2/5 × 10^n so the chart's top grid line is a round number. */
export function niceCeil(value: number) {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const unit = value / power
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power
}

/**
 * The page's charts draw their y-axis as `baseMax × ratio` (400 stores, 12 000
 * machines, 30 000 hours). These ratios make that top line fit the chain data.
 */
export function chartRatios(trend: TrendPoint[]) {
  const stores = Math.max(1, ...trend.map((p) => Math.max(p.totalStores, p.prevTotalStores)))
  const machines = Math.max(1, ...trend.map((p) => p.totalMachines))
  const usage = Math.max(1, ...trend.map((p) => Math.max(p.dailyUsageHours, p.weekdayHours, p.weekendHours)))
  return {
    stores: niceCeil(stores * 1.1) / 400,
    machines: niceCeil(machines * 1.1) / 12_000,
    usage: niceCeil(usage * 1.1) / 30_000,
  }
}

/** Weekday × hour utilisation (%), rows Mon..Sun like HEATMAP_DAYS. */
export function toHeatmap(
  perDay: Array<{ day: number; usageByHour: number[] }>,
  machines: number,
): number[][] {
  const sums = Array.from({ length: 7 }, () => Array(24).fill(0) as number[])
  const counts = Array(7).fill(0) as number[]
  for (const { day, usageByHour } of perDay) {
    const weekday = new Date(day * DAY_SECONDS * 1000).getUTCDay() // 0 = Sun
    const row = weekday === 0 ? 6 : weekday - 1
    counts[row] += 1
    usageByHour.forEach((seconds, hour) => (sums[row][hour] += seconds))
  }
  return sums.map((row, index) =>
    row.map((seconds) =>
      counts[index] > 0 && machines > 0
        ? Math.min(100, Math.round((seconds / (counts[index] * machines * 3600)) * 100))
        : 0,
    ),
  )
}

/** "so với kỳ trước" texts for the KPI cards that have a previous value on chain. */
export function toGrowthCompare(analytics: ChainAnalytics, records: StoreRecord[]) {
  const ids = new Set(records.map((r) => r.id))
  const branches = analytics.branches.filter((b) => ids.has(b.store.id))
  const { window } = analytics
  const days = window.toDay - window.fromDay + 1
  const created = branches.map((b) => (b.store.createdAt > 0 ? dayKey(b.store.createdAt) : -Infinity))
  const storesNow = created.filter((c) => c <= window.toDay).length
  const storesBefore = created.filter((c) => c <= window.previousToDay).length
  const newNow = created.filter((c) => c >= window.fromDay && c <= window.toDay).length
  const newBefore = created.filter((c) => c >= window.previousFromDay && c <= window.previousToDay).length
  const activeNow = branches.filter((b) => b.sessions > 0).length
  const activeBefore = branches.filter((b) => b.prevSessions > 0).length
  const machines = branches.reduce((sum, b) => sum + (b.store.machines ?? 0), 0)
  const capacity = machines * days * DAY_SECONDS
  const utilNow = capacity > 0 ? branches.reduce((s, b) => s + b.usageSeconds, 0) / capacity : 0
  const utilBefore = capacity > 0 ? branches.reduce((s, b) => s + b.prevUsageSeconds, 0) / capacity : 0
  const text = (current: number, previous: number) => {
    const value = growthPct(current, previous)
    if (value == null) return current > 0 ? 'Mới' : '0%'
    return `${value >= 0 ? '+' : ''}${value.toFixed(1).replace('.', ',')}%`
  }
  return {
    totalStores: text(storesNow, storesBefore),
    activeStores: text(activeNow, activeBefore),
    netNewStores: text(newNow, newBefore),
    utilization: text(utilNow, utilBefore),
  }
}
