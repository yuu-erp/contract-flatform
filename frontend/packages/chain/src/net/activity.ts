import { asBool, asNumber, asRecord, asString, unwrapValue } from '../normalize'

/*
 * Đọc trạng thái sống của NetActivity (ADR 0037): hiện diện máy, danh mục ứng dụng, ứng dụng cài, lần chạy đang mở.
 * Lịch sử (lần chạy đã đóng, đợt bật máy, phiên đã đóng) nằm ở FullDB: xem `./history`.
 * `NetActivityContract` sinh từ ABI thoả `NetActivityReader`; preview / test dùng `createMockNetActivity`.
 */

/** Phần đọc tối thiểu của NetActivity (kết quả thô từ SDK). */
export type NetActivityReader = {
  presenceBatch(deviceIds: unknown): Promise<unknown>
  appCountOf(branchId: unknown): Promise<unknown>
  appsOf(branchId: unknown, offset: unknown, limit: unknown): Promise<unknown>
  getApp(appId: unknown): Promise<unknown>
  installedOf(deviceId: unknown, offset: unknown, limit: unknown): Promise<unknown>
  runsOf(deviceId: unknown): Promise<unknown>
  getRun(runId: unknown): Promise<unknown>
}

export type AppKind = 'game' | 'app'

export type NetApp = {
  id: number
  name: string
  kind: AppKind
  category: string
  publisher: string
  /** Số máy đang cài. */
  installs: number
  createdAt: number
  active: boolean
}

export type StationPresence = {
  online: boolean
  /** Unix giây, 0 = đang tắt. */
  onlineSince: number
  /** Unix giây lần cuối máy gửi tín hiệu (gồm heartbeat phiên NET), 0 = chưa bao giờ. */
  lastSeen: number
  /** Số ứng dụng đang chạy. */
  runs: number
}

export type RunningApp = {
  runId: number
  deviceId: number
  appId: number
  sessionId: number
  account: string
  startedAt: number
}

const PRESENCE_FIELDS = ['online', 'onlineSince', 'lastSeen', 'runs'] as const
const APP_FIELDS = ['branchId', 'createdAt', 'installs', 'kind', 'active', 'name', 'category', 'publisher'] as const
const RUN_FIELDS = ['deviceId', 'appId', 'sessionId', 'startedAt', 'account'] as const
/** `INetActivity.AppKind`: 1 Game, 2 App. */
const KINDS: Record<number, AppKind> = { 1: 'game', 2: 'app' }
/** MAX_PAGE của NetActivity. */
const PAGE = 100

function asIds(value: unknown): number[] {
  const raw = unwrapValue(value)
  return Array.isArray(raw) ? raw.map(asNumber) : []
}

function asList(value: unknown): unknown[] {
  const raw = unwrapValue(value)
  return Array.isArray(raw) ? raw : []
}

export function toStationPresence(raw: unknown): StationPresence {
  const p = asRecord(raw, PRESENCE_FIELDS)
  return {
    online: asBool(p.online),
    onlineSince: asNumber(p.onlineSince),
    lastSeen: asNumber(p.lastSeen),
    runs: asNumber(p.runs),
  }
}

export function toNetApp(id: number, raw: unknown): NetApp {
  const a = asRecord(raw, APP_FIELDS)
  return {
    id,
    name: asString(a.name),
    kind: KINDS[asNumber(a.kind)] ?? 'app',
    category: asString(a.category),
    publisher: asString(a.publisher),
    installs: asNumber(a.installs),
    createdAt: asNumber(a.createdAt),
    active: asBool(a.active),
  }
}

export function toRunningApp(runId: number, raw: unknown): RunningApp {
  const r = asRecord(raw, RUN_FIELDS)
  return {
    runId,
    deviceId: asNumber(r.deviceId),
    appId: asNumber(r.appId),
    sessionId: asNumber(r.sessionId),
    account: asString(r.account),
    startedAt: asNumber(r.startedAt),
  }
}

/** Hiện diện của nhiều máy (gọi `presenceBatch` theo lô 100). */
export async function fetchStationPresence(
  reader: NetActivityReader,
  deviceIds: number[],
): Promise<Map<number, StationPresence>> {
  const out = new Map<number, StationPresence>()
  for (let i = 0; i < deviceIds.length; i += PAGE) {
    const chunk = deviceIds.slice(i, i + PAGE)
    const rows = asList(await reader.presenceBatch(chunk))
    chunk.forEach((id, k) => out.set(id, toStationPresence(rows[k])))
  }
  return out
}

/** Danh mục ứng dụng của chi nhánh (phân trang). */
export async function fetchAppCatalog(reader: NetActivityReader, branchId: number): Promise<NetApp[]> {
  const total = asNumber(await reader.appCountOf(branchId))
  const ids: number[] = []
  for (let offset = 0; offset < total; offset += PAGE) {
    ids.push(...asIds(await reader.appsOf(branchId, offset, PAGE)))
  }
  return Promise.all(ids.map(async (id) => toNetApp(id, await reader.getApp(id))))
}

/** Id ứng dụng cài trên máy (phân trang). */
export async function fetchInstalledApps(reader: NetActivityReader, deviceId: number): Promise<number[]> {
  const ids: number[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = asIds(await reader.installedOf(deviceId, offset, PAGE))
    ids.push(...page)
    if (page.length < PAGE) break
  }
  return ids
}

/** Ứng dụng đang chạy trên máy (≤ MAX_RUNS = 8). */
export async function fetchRunningApps(reader: NetActivityReader, deviceId: number): Promise<RunningApp[]> {
  const ids = asIds(await reader.runsOf(deviceId))
  return Promise.all(ids.map(async (id) => toRunningApp(id, await reader.getRun(id))))
}
