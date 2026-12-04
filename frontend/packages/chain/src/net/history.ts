import { decodeAbiParameters, encodeAbiParameters, parseAbiParameters, type Hex } from 'viem'
import { normalizeHexAddress } from '../address'
import type { SearchQuery, SearchResult, SearchTerm } from '../search'

/*
 * Lịch sử NET trong FullDB (ADR 0037) và các phép cộng cho dashboard. Hệ mới không giữ bộ đếm thống kê on-chain:
 * giờ dùng theo giờ / ngày, máy đồng thời cao nhất, tổng theo máy, theo game đều cộng từ bản ghi ở đây.
 *
 *   net_sessions   phiên đã đóng (NetSessions)       slot 0 = endedAt, 1 = charged
 *   net_app_runs   lần chạy ứng dụng đã đóng        slot 0 = endedAt, 1 = thời lượng, 2 = startedAt
 *   net_uptime     đợt máy bật đã kết thúc          slot 0 = offlineAt, 1 = thời lượng, 2 = onlineSince
 *
 * Nhãn: B<branch>, D<device>, W<account>, G<appId> (chỉ net_app_runs).
 */

export const NET_HISTORY_KINDS = {
  sessions: 'net_sessions',
  appRuns: 'net_app_runs',
  uptime: 'net_uptime',
} as const

export type NetHistoryKind = (typeof NET_HISTORY_KINDS)[keyof typeof NET_HISTORY_KINDS]

/** Tìm FullDB của một agent: `(kind, query) => searchFullDB(history, agentId, kind, query)`. */
export type HistorySearch = (kind: string, query: SearchQuery) => Promise<SearchResult>

// ─── Giải mã ───────────────────────────────────────────────────────────

const SESSION_V1 =
  'uint8 version, uint64 sessionId, uint64 agentId, uint64 branchId, uint64 deviceId, address account, uint64 startedAt, uint64 endedAt, uint128 charged, uint8 reason'
const sessionParamsV1 = parseAbiParameters(`(${SESSION_V1})`)
const sessionParams = parseAbiParameters(`(${SESSION_V1}, uint64 chargedSeconds)`)
const runParams = parseAbiParameters(
  '(uint8 version, uint64 runId, uint64 agentId, uint64 branchId, uint64 deviceId, uint64 appId, uint64 sessionId, address account, uint64 startedAt, uint64 endedAt, uint8 reason)',
)
const uptimeParams = parseAbiParameters(
  '(uint8 version, uint64 agentId, uint64 branchId, uint64 deviceId, uint64 onlineSince, uint64 offlineAt, uint8 reason)',
)

/** `INetSessions.CloseReason`. */
export type SessionCloseReason = 'customer' | 'staff' | 'outOfBalance' | 'stale' | 'unknown'
/** `INetActivity.RunEnd`. */
export type AppRunEnd = 'closed' | 'shutdown' | 'stale' | 'unknown'
/** `INetActivity.OfflineReason`. */
export type OfflineReason = 'shutdown' | 'stale' | 'unknown'

const CLOSE_REASONS: Record<number, SessionCloseReason> = { 1: 'customer', 2: 'staff', 3: 'outOfBalance', 4: 'stale' }
const RUN_ENDS: Record<number, AppRunEnd> = { 1: 'closed', 2: 'shutdown', 3: 'stale' }
const OFFLINE_REASONS: Record<number, OfflineReason> = { 1: 'shutdown', 2: 'stale' }

export type ClosedSessionRecord = {
  version: number
  sessionId: number
  agentId: number
  branchId: number
  deviceId: number
  account: string
  startedAt: number
  endedAt: number
  charged: bigint
  reason: SessionCloseReason
  /** Số giây đã tính tiền; `null` với bản ghi trước ADR 0037. */
  chargedSeconds: number | null
}

export type AppRunRecord = {
  version: number
  runId: number
  agentId: number
  branchId: number
  deviceId: number
  appId: number
  sessionId: number
  account: string
  startedAt: number
  endedAt: number
  reason: AppRunEnd
}

export type UptimeRecord = {
  version: number
  agentId: number
  branchId: number
  deviceId: number
  onlineSince: number
  offlineAt: number
  reason: OfflineReason
}

/** Byte của một bản ghi v1 `net_sessions` (10 trường tĩnh). */
const SESSION_V1_BYTES = 10 * 32

export function decodeClosedSession(data: Hex): ClosedSessionRecord {
  const legacy = (data.length - 2) / 2 <= SESSION_V1_BYTES
  const [t] = decodeAbiParameters(legacy ? sessionParamsV1 : sessionParams, data)
  return {
    version: Number(t.version),
    sessionId: Number(t.sessionId),
    agentId: Number(t.agentId),
    branchId: Number(t.branchId),
    deviceId: Number(t.deviceId),
    account: normalizeHexAddress(t.account),
    startedAt: Number(t.startedAt),
    endedAt: Number(t.endedAt),
    charged: t.charged,
    reason: CLOSE_REASONS[Number(t.reason)] ?? 'unknown',
    chargedSeconds: 'chargedSeconds' in t ? Number(t.chargedSeconds) : null,
  }
}

export function decodeAppRun(data: Hex): AppRunRecord {
  const [t] = decodeAbiParameters(runParams, data)
  return {
    version: Number(t.version),
    runId: Number(t.runId),
    agentId: Number(t.agentId),
    branchId: Number(t.branchId),
    deviceId: Number(t.deviceId),
    appId: Number(t.appId),
    sessionId: Number(t.sessionId),
    account: normalizeHexAddress(t.account),
    startedAt: Number(t.startedAt),
    endedAt: Number(t.endedAt),
    reason: RUN_ENDS[Number(t.reason)] ?? 'unknown',
  }
}

export function decodeUptime(data: Hex): UptimeRecord {
  const [t] = decodeAbiParameters(uptimeParams, data)
  return {
    version: Number(t.version),
    agentId: Number(t.agentId),
    branchId: Number(t.branchId),
    deviceId: Number(t.deviceId),
    onlineSince: Number(t.onlineSince),
    offlineAt: Number(t.offlineAt),
    reason: OFFLINE_REASONS[Number(t.reason)] ?? 'unknown',
  }
}

// ─── Mã hoá (mock, test) ───────────────────────────────────────────────

const reasonCode = <T extends string>(table: Record<number, T>, value: T) =>
  Number(Object.entries(table).find(([, v]) => v === value)?.[0] ?? 0)

export function encodeClosedSession(r: ClosedSessionRecord): Hex {
  const base = {
    version: r.version,
    sessionId: BigInt(r.sessionId),
    agentId: BigInt(r.agentId),
    branchId: BigInt(r.branchId),
    deviceId: BigInt(r.deviceId),
    account: r.account as Hex,
    startedAt: BigInt(r.startedAt),
    endedAt: BigInt(r.endedAt),
    charged: r.charged,
    reason: reasonCode(CLOSE_REASONS, r.reason),
  }
  if (r.chargedSeconds == null) return encodeAbiParameters(sessionParamsV1, [base])
  return encodeAbiParameters(sessionParams, [{ ...base, chargedSeconds: BigInt(r.chargedSeconds) }])
}

export function encodeAppRun(r: AppRunRecord): Hex {
  return encodeAbiParameters(runParams, [
    {
      version: r.version,
      runId: BigInt(r.runId),
      agentId: BigInt(r.agentId),
      branchId: BigInt(r.branchId),
      deviceId: BigInt(r.deviceId),
      appId: BigInt(r.appId),
      sessionId: BigInt(r.sessionId),
      account: r.account as Hex,
      startedAt: BigInt(r.startedAt),
      endedAt: BigInt(r.endedAt),
      reason: reasonCode(RUN_ENDS, r.reason),
    },
  ])
}

export function encodeUptime(r: UptimeRecord): Hex {
  return encodeAbiParameters(uptimeParams, [
    {
      version: r.version,
      agentId: BigInt(r.agentId),
      branchId: BigInt(r.branchId),
      deviceId: BigInt(r.deviceId),
      onlineSince: BigInt(r.onlineSince),
      offlineAt: BigInt(r.offlineAt),
      reason: reasonCode(OFFLINE_REASONS, r.reason),
    },
  ])
}

// ─── Đọc theo khoảng ───────────────────────────────────────────────────

export type NetHistoryFilter = {
  branchId: number
  /** Unix giây, đầu khoảng (gồm). */
  from: number
  /** Unix giây, cuối khoảng (gồm). */
  to: number
  deviceId?: number
  /** Chỉ `net_app_runs`. */
  appId?: number
  /**
   * Lấy thêm bản ghi kết thúc sau `to` tối đa bấy nhiêu giây, để phiên bắt đầu trong khoảng mà kết thúc muộn vẫn
   * được tính phần nằm trong khoảng. Mặc định 1 ngày.
   */
  overhang?: number
  /** Trần số bản ghi đọc (mặc định 5.000). */
  cap?: number
}

const PAGE = 100

function filtersOf(f: NetHistoryFilter): SearchTerm[] {
  const out: SearchTerm[] = [{ prefix: 'B', value: String(f.branchId) }]
  if (f.deviceId != null) out.push({ prefix: 'D', value: String(f.deviceId) })
  if (f.appId != null) out.push({ prefix: 'G', value: String(f.appId) })
  return out
}

async function fetchRaw(search: HistorySearch, kind: NetHistoryKind, f: NetHistoryFilter): Promise<Hex[]> {
  const cap = f.cap ?? 5_000
  const max = BigInt(f.to + (f.overhang ?? 86_400))
  const query: SearchQuery = {
    filters: filtersOf(f),
    ranges: [{ slot: 0, min: BigInt(f.from), max }],
    sortSlot: 0,
    ascending: true,
    limit: PAGE,
  }
  const out: Hex[] = []
  for (let offset = 0; out.length < cap; offset += PAGE) {
    const page = await search(kind, { ...query, offset })
    out.push(...page.items.map((x) => x.data))
    if (page.items.length < PAGE || offset + PAGE >= page.total) break
  }
  return out.slice(0, cap)
}

/** Phiên đã đóng có phần thời gian giao với `[from, to]` (đã giới hạn bởi `overhang`). */
export async function fetchClosedSessions(search: HistorySearch, f: NetHistoryFilter) {
  return (await fetchRaw(search, NET_HISTORY_KINDS.sessions, f))
    .map(decodeClosedSession)
    .filter((r) => r.startedAt <= f.to)
}

export async function fetchAppRuns(search: HistorySearch, f: NetHistoryFilter) {
  return (await fetchRaw(search, NET_HISTORY_KINDS.appRuns, f)).map(decodeAppRun).filter((r) => r.startedAt <= f.to)
}

export async function fetchUptimes(search: HistorySearch, f: NetHistoryFilter) {
  return (await fetchRaw(search, NET_HISTORY_KINDS.uptime, f)).map(decodeUptime).filter((r) => r.onlineSince <= f.to)
}

/** Số lượt chạy của một ứng dụng kết thúc trong `[from, to]`: một truy vấn, đọc `total`. */
export async function countAppRuns(search: HistorySearch, branchId: number, appId: number, from = 0, to = 2 ** 40) {
  const page = await search(NET_HISTORY_KINDS.appRuns, {
    filters: filtersOf({ branchId, appId, from, to }),
    ranges: [{ slot: 0, min: BigInt(from), max: BigInt(to) }],
    sortSlot: 0,
    limit: 1,
  })
  return page.total
}

// ─── Phép cộng (thuần, dùng chung cho dữ liệu thật và mock) ────────────

/** Khoảng thời gian dùng máy / chạy ứng dụng / máy bật. `end` = thời điểm hiện tại nếu còn đang mở. */
export type Interval = { start: number; end: number; deviceId: number }

const DAY = 86_400
const HOUR = 3_600

/** Ngày địa phương (số ngày từ 1970-01-01 theo múi giờ chi nhánh). */
export function localDay(ts: number, tzOffsetMinutes: number): number {
  return Math.floor((ts + tzOffsetMinutes * 60) / DAY)
}

function localHour(ts: number, tzOffsetMinutes: number): number {
  return Math.floor((((ts + tzOffsetMinutes * 60) % DAY) + DAY) % DAY / HOUR)
}

function clip(i: Interval, from: number, to: number): [number, number] | null {
  const s = Math.max(i.start, from)
  const e = Math.min(i.end, to)
  return e > s ? [s, e] : null
}

/** Mỗi lần ranh giới giờ / ngày địa phương bên trong `[s, e)`: gọi `fn(segStart, segEnd)`. */
function splitBy(s: number, e: number, unit: number, tzOffsetMinutes: number, fn: (a: number, b: number) => void) {
  const shift = tzOffsetMinutes * 60
  let a = s
  while (a < e) {
    const next = Math.floor((a + shift) / unit) * unit + unit - shift
    const b = Math.min(next, e)
    fn(a, b)
    a = b
  }
}

export type HourlyUsage = { starts: number[]; ends: number[]; usageSeconds: number[] }

/** Theo giờ trong ngày (0–23, giờ địa phương) trong `[from, to)`: số lần bắt đầu, kết thúc và số giây dùng. */
export function usageByHourOfDay(intervals: Interval[], tzOffsetMinutes: number, from: number, to: number): HourlyUsage {
  const out: HourlyUsage = {
    starts: Array<number>(24).fill(0),
    ends: Array<number>(24).fill(0),
    usageSeconds: Array<number>(24).fill(0),
  }
  for (const i of intervals) {
    if (i.start >= from && i.start < to) out.starts[localHour(i.start, tzOffsetMinutes)] += 1
    if (i.end >= from && i.end < to) out.ends[localHour(i.end, tzOffsetMinutes)] += 1
    const c = clip(i, from, to)
    if (!c) continue
    splitBy(c[0], c[1], HOUR, tzOffsetMinutes, (a, b) => {
      out.usageSeconds[localHour(a, tzOffsetMinutes)] += b - a
    })
  }
  return out
}

export type DailyUsage = { day: number; usageSeconds: number; starts: number; devices: number }

/** Theo ngày địa phương `[fromDay, toDay]`: giây dùng, số lần bắt đầu, số máy khác nhau có dùng. */
export function usageByDay(intervals: Interval[], tzOffsetMinutes: number, fromDay: number, toDay: number): DailyUsage[] {
  const shift = tzOffsetMinutes * 60
  const from = fromDay * DAY - shift
  const to = (toDay + 1) * DAY - shift
  const rows = new Map<number, { usage: number; starts: number; devices: Set<number> }>()
  for (let d = fromDay; d <= toDay; d++) rows.set(d, { usage: 0, starts: 0, devices: new Set() })
  for (const i of intervals) {
    if (i.start >= from && i.start < to) rows.get(localDay(i.start, tzOffsetMinutes))!.starts += 1
    const c = clip(i, from, to)
    if (!c) continue
    splitBy(c[0], c[1], DAY, tzOffsetMinutes, (a, b) => {
      const row = rows.get(localDay(a, tzOffsetMinutes))!
      row.usage += b - a
      row.devices.add(i.deviceId)
    })
  }
  return [...rows.entries()].map(([day, r]) => ({ day, usageSeconds: r.usage, starts: r.starts, devices: r.devices.size }))
}

/** Số khoảng chồng nhau lớn nhất trong từng ngày địa phương `[fromDay, toDay]` (quét theo thời điểm). */
export function peakConcurrentByDay(
  intervals: Interval[],
  tzOffsetMinutes: number,
  fromDay: number,
  toDay: number,
): number[] {
  const shift = tzOffsetMinutes * 60
  const from = fromDay * DAY - shift
  const to = (toDay + 1) * DAY - shift
  const peaks = Array<number>(toDay - fromDay + 1).fill(0)
  const events: Array<[number, number]> = []
  for (const i of intervals) {
    const c = clip(i, from, to)
    if (!c) continue
    events.push([c[0], 1], [c[1], -1])
  }
  // Kết thúc trước bắt đầu ở cùng thời điểm: phiên nối tiếp trên một máy không tính là hai.
  events.sort((x, y) => x[0] - y[0] || x[1] - y[1])
  let count = 0
  for (let k = 0; k < events.length; k++) {
    count += events[k][1]
    const nextT = k + 1 < events.length ? events[k + 1][0] : events[k][0]
    if (count <= 0 || nextT <= events[k][0]) continue
    splitBy(events[k][0], nextT, DAY, tzOffsetMinutes, (a) => {
      const idx = localDay(a, tzOffsetMinutes) - fromDay
      if (idx >= 0 && idx < peaks.length && count > peaks[idx]) peaks[idx] = count
    })
  }
  return peaks
}

export type StationUsage = { usageSeconds: number; revenue: bigint; sessions: number; activeDays: number }

/** Theo máy trong `[from, to)`: giây dùng (cắt theo khoảng), doanh thu và số phiên của phiên kết thúc trong khoảng,
 *  số ngày có dùng. */
export function usageByStation(
  sessions: ClosedSessionRecord[],
  tzOffsetMinutes: number,
  from: number,
  to: number,
): Map<number, StationUsage> {
  const out = new Map<number, StationUsage & { days: Set<number> }>()
  for (const s of sessions) {
    const row = out.get(s.deviceId) ?? { usageSeconds: 0, revenue: 0n, sessions: 0, activeDays: 0, days: new Set() }
    const c = clip({ start: s.startedAt, end: s.endedAt, deviceId: s.deviceId }, from, to)
    if (c) {
      row.usageSeconds += c[1] - c[0]
      splitBy(c[0], c[1], DAY, tzOffsetMinutes, (a) => row.days.add(localDay(a, tzOffsetMinutes)))
    }
    if (s.endedAt >= from && s.endedAt < to) {
      row.revenue += s.charged
      row.sessions += 1
    }
    out.set(s.deviceId, row)
  }
  return new Map([...out].map(([id, { days, ...r }]) => [id, { ...r, activeDays: days.size }]))
}

export type AppUsage = {
  appId: number
  /** Số lần mở trong khoảng. */
  plays: number
  /** Giây chạy (cắt theo khoảng). */
  seconds: number
  /** Tổng theo ngày của số máy khác nhau đã chạy. */
  deviceDays: number
  /** Số máy khác nhau cao nhất trong một ngày. */
  peakDailyDevices: number
  activeDays: number
  /** Số máy khác nhau trong cả khoảng. */
  devices: number
  lastPlayedAt: number
}

/** Theo ứng dụng trong `[from, to)`, sắp theo giây chạy giảm dần. `runs`: bản ghi đã đóng + lần chạy đang mở
 *  (end = bây giờ). */
export function usageByApp(
  runs: Array<{ appId: number; deviceId: number; startedAt: number; endedAt: number }>,
  tzOffsetMinutes: number,
  from: number,
  to: number,
): AppUsage[] {
  const acc = new Map<number, { plays: number; seconds: number; last: number; days: Map<number, Set<number>>; devices: Set<number> }>()
  for (const r of runs) {
    const row = acc.get(r.appId) ?? { plays: 0, seconds: 0, last: 0, days: new Map(), devices: new Set() }
    if (r.startedAt >= from && r.startedAt < to) row.plays += 1
    const c = clip({ start: r.startedAt, end: r.endedAt, deviceId: r.deviceId }, from, to)
    if (c) {
      row.seconds += c[1] - c[0]
      row.last = Math.max(row.last, c[1])
      row.devices.add(r.deviceId)
      splitBy(c[0], c[1], DAY, tzOffsetMinutes, (a) => {
        const d = localDay(a, tzOffsetMinutes)
        const set = row.days.get(d) ?? new Set<number>()
        set.add(r.deviceId)
        row.days.set(d, set)
      })
    }
    acc.set(r.appId, row)
  }
  return [...acc.entries()]
    .map(([appId, r]) => {
      const perDay = [...r.days.values()].map((s) => s.size)
      return {
        appId,
        plays: r.plays,
        seconds: r.seconds,
        deviceDays: perDay.reduce((x, y) => x + y, 0),
        peakDailyDevices: perDay.length ? Math.max(...perDay) : 0,
        activeDays: perDay.length,
        devices: r.devices.size,
        lastPlayedAt: r.last,
      }
    })
    .sort((x, y) => y.seconds - x.seconds)
}

export const sessionIntervals = (rows: ClosedSessionRecord[]): Interval[] =>
  rows.map((r) => ({ start: r.startedAt, end: r.endedAt, deviceId: r.deviceId }))

export const uptimeIntervals = (rows: UptimeRecord[]): Interval[] =>
  rows.map((r) => ({ start: r.onlineSince, end: r.offlineAt, deviceId: r.deviceId }))

/** Phiên đang mở trên sàn (`fetchBranchFloor`) thành khoảng kết thúc ở `now`. */
export function liveSessionIntervals(
  stations: Array<{ deviceId: number; session?: { startedAt: number } }>,
  now: number,
): Interval[] {
  return stations.flatMap((s) => (s.session ? [{ start: s.session.startedAt, end: now, deviceId: s.deviceId }] : []))
}
