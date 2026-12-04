import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import type { ChainStore } from '@/hooks/useChainBranches'
import { dayKey, formatGrowth, periodWindow } from '@/contracts/chain-overview'

/**
 * "Tăng trưởng" section of the overview, built from the branch directory only.
 *
 * What the chain has today:
 *   - BranchInfo.createdAt per active branch → branch count at any past day,
 *     new branches in a period, branch growth %, per-region growth.
 *   - Current machine count per branch (NetCafeManagement.getStationIds).
 * What it does not have (see docs/chain-dashboard-fields.md, P2):
 *   - When a machine was added / removed → no machine history, no machine growth.
 *   - When a branch was deactivated → removed branches are invisible, so past
 *     counts only include branches that are still active.
 */

const DAY_SECONDS = 86_400
const POINTS = 7
const vn = new Intl.NumberFormat('vi-VN')

export type ChainGrowthPoint = {
  day: number
  dateLabel: string
  axisLabel: string
  storeCount: number
  /** Only known for today (current station count). */
  machineCount: number | null
  growthText: string
}

export type ChainGrowthLocation = { name: string; summary: string; growth: string }

export type ChainGrowth = {
  branchGrowthRate: string
  newBranchesText: string
  newBranches: number
  totalBranches: number
  totalMachines: number
  branchesWithNetCafe: number
  points: ChainGrowthPoint[]
  topLocations: ChainGrowthLocation[]
}

const regionOf = (store: ChainStore) =>
  store.resolved.region ?? (store.resolved.province || 'Chưa rõ khu vực')

/** Branches with no createdAt are treated as existing since forever. */
const createdDay = (store: ChainStore) =>
  store.createdAt > 0 ? dayKey(store.createdAt) : Number.NEGATIVE_INFINITY

const countAt = (stores: ChainStore[], day: number) =>
  stores.filter((store) => createdDay(store) <= day).length

function shortDate(day: number) {
  const date = new Date(day * DAY_SECONDS * 1000)
  const two = (value: number) => String(value).padStart(2, '0')
  return {
    short: `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}`,
    full: `${two(date.getUTCDate())}/${two(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`,
  }
}

function growthVs(current: number, baseline: number) {
  if (baseline === 0) return current === 0 ? '0%' : 'Mới mở'
  return formatGrowth(BigInt(current), BigInt(baseline))
}

export function buildChainGrowth(
  stores: ChainStore[],
  timeframe: ChainTimeframe,
  now = new Date(),
): ChainGrowth {
  const window = periodWindow(timeframe, now)
  const baselineDay = window.fromDay - 1
  const total = stores.length
  const baseline = countAt(stores, baselineDay)
  const newBranches = stores.filter((store) => {
    const day = createdDay(store)
    return day >= window.fromDay && day <= window.toDay
  }).length
  const totalMachines = stores.reduce((sum, store) => sum + (store.machines ?? 0), 0)

  // 7 evenly spaced points ending on the last day of the period; at least a 7-day span so "Hôm nay" still has a line.
  const span = Math.max(window.toDay - window.fromDay, POINTS - 1)
  const start = window.toDay - span
  const points: ChainGrowthPoint[] = Array.from({ length: POINTS }, (_, index) => {
    const day = index === POINTS - 1 ? window.toDay : Math.round(start + (span * index) / (POINTS - 1))
    const count = countAt(stores, day)
    const label = shortDate(day)
    const isToday = index === POINTS - 1 && day === Math.floor(now.getTime() / 86_400_000)
    return {
      day,
      dateLabel: isToday ? 'Hôm nay' : label.full,
      axisLabel: isToday ? 'Hôm nay' : label.short,
      storeCount: count,
      machineCount: index === POINTS - 1 ? totalMachines : null,
      growthText: growthVs(count, countAt(stores, start - 1)),
    }
  })

  const regions = new Map<string, { total: number; baseline: number; added: number; machines: number; addedMachines: number }>()
  for (const store of stores) {
    const key = regionOf(store)
    const row = regions.get(key) ?? { total: 0, baseline: 0, added: 0, machines: 0, addedMachines: 0 }
    const day = createdDay(store)
    row.total += 1
    row.machines += store.machines ?? 0
    if (day <= baselineDay) row.baseline += 1
    if (day >= window.fromDay && day <= window.toDay) {
      row.added += 1
      row.addedMachines += store.machines ?? 0
    }
    regions.set(key, row)
  }
  const topLocations = [...regions.entries()]
    .sort(([, a], [, b]) => b.added - a.added || b.total - a.total || b.machines - a.machines)
    .slice(0, 3)
    .map(([name, row]) => ({
      name,
      summary:
        row.added > 0
          ? `+${vn.format(row.added)} tiệm mới (${vn.format(row.addedMachines)} máy) • ${vn.format(row.total)} tiệm`
          : `${vn.format(row.total)} tiệm • ${vn.format(row.machines)} máy hiện có`,
      growth: growthVs(row.total, row.baseline),
    }))

  return {
    branchGrowthRate: growthVs(total, baseline),
    newBranchesText:
      newBranches > 0
        ? `+${vn.format(newBranches)} tiệm mới${baseline === 0 ? ' • kỳ trước chưa có tiệm' : ''}`
        : 'Không có tiệm mới trong kỳ',
    newBranches,
    totalBranches: total,
    totalMachines,
    branchesWithNetCafe: stores.filter((store) => store.machines != null).length,
    points,
    topLocations,
  }
}
