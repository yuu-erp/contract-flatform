import { asBigInt, asBool, asNumber, asRecord, asString, unwrapValue } from '../normalize'

/*
 * Đọc "phòng máy" của một chi nhánh từ module NET (T3): khu, máy, phiên đang chạy.
 * Không thuộc PlatformContracts: module chết thì nền tảng vẫn dựng được (ADR 0031).
 * `NetCatalogContract` + `NetSessionsContract` sinh từ ABI thoả `NetFloorReader`; preview dùng `createMockNetFloor`.
 */

/** Phần đọc tối thiểu của NetCatalog + NetSessions (kết quả thô từ SDK, chưa chuẩn hoá). */
export type NetFloorReader = {
  zonesOf(branchId: unknown): Promise<unknown>
  getZone(zoneId: unknown): Promise<unknown>
  stationsOf(branchId: unknown, offset: unknown, limit: unknown): Promise<unknown>
  getStation(deviceId: unknown): Promise<unknown>
  sessionOfDevice(deviceId: unknown): Promise<unknown>
  getSession(sessionId: unknown): Promise<unknown>
}

export type StationState = 'idle' | 'reserved' | 'maintenance' | 'retired'

export type FloorZone = {
  id: number
  name: string
  pricePerHour: number
  active: boolean
  /** Mức giá gắn cho khu (0 = dùng giá riêng của khu). */
  planId: number
}

export type FloorSession = {
  id: number
  account: string
  startedAt: number
  chargedUntil: number
  lastBeat: number
  /** Tổng xu đã trừ của phiên. */
  charged: bigint
  /** Số phút đã tính tiền (ADR 0037). */
  chargedMinutes: number
}

export type FloorStation = {
  deviceId: number
  zoneId: number
  label: string
  state: StationState
  inUse: boolean
  /** Unix giây lúc thêm máy (0 = máy thêm trước bản ADR 0037). */
  addedAt: number
  /** Unix giây lần đổi trạng thái gần nhất (0 = chưa đổi từ khi thêm). */
  stateAt: number
  /** Định danh phần cứng (MAC → bytes32, xem `macToPcId`); `0x00…0` = chưa gắn. */
  pcId: string
  session?: FloorSession
}

export type BranchFloor = { zones: FloorZone[]; stations: FloorStation[] }

const ZONE_FIELDS = ['branchId', 'active', 'pricePerHour', 'name', 'planId'] as const
const STATION_FIELDS = ['zoneId', 'state', 'inUse', 'label', 'addedAt', 'stateAt', 'pcId'] as const
const SESSION_FIELDS = [
  'deviceId',
  'branchId',
  'agentId',
  'account',
  'startedAt',
  'chargedUntil',
  'lastBeat',
  'seq',
  'charged',
  'rem',
  'chargedMinutes',
] as const
/** `INetCatalog.StationState`: 0 None, 1 Idle, 2 Reserved, 3 Maintenance, 4 Retired (ADR 0037). */
const STATES: Record<number, StationState> = { 1: 'idle', 2: 'reserved', 3: 'maintenance', 4: 'retired' }
/** Trần máy / chi nhánh của NetCatalog (MAX_STATIONS). */
const PAGE = 64

function asIds(value: unknown): number[] {
  const raw = unwrapValue(value)
  return Array.isArray(raw) ? raw.map(asNumber) : []
}

export function toFloorZone(id: number, raw: unknown): FloorZone {
  const z = asRecord(raw, ZONE_FIELDS)
  return {
    id,
    name: asString(z.name),
    pricePerHour: asNumber(z.pricePerHour),
    active: asBool(z.active),
    planId: asNumber(z.planId),
  }
}

export function toFloorSession(id: number, raw: unknown): FloorSession {
  const s = asRecord(raw, SESSION_FIELDS)
  return {
    id,
    account: asString(s.account),
    startedAt: asNumber(s.startedAt),
    chargedUntil: asNumber(s.chargedUntil),
    lastBeat: asNumber(s.lastBeat),
    charged: asBigInt(s.charged),
    chargedMinutes: asNumber(s.chargedMinutes),
  }
}

export function toFloorStation(deviceId: number, raw: unknown): Omit<FloorStation, 'session'> {
  const s = asRecord(raw, STATION_FIELDS)
  return {
    deviceId,
    zoneId: asNumber(s.zoneId),
    label: asString(s.label),
    state: STATES[asNumber(s.state)] ?? 'idle',
    inUse: asBool(s.inUse),
    addedAt: asNumber(s.addedAt),
    stateAt: asNumber(s.stateAt),
    pcId: asPcId(s.pcId),
  }
}

/** bytes32 từ SDK (chuỗi hex hoặc rỗng) → `0x` + 64 hex chữ thường. */
function asPcId(value: unknown): string {
  const raw = asString(value).toLowerCase().replace(/^0x/, '')
  return '0x' + (/^[0-9a-f]*$/.test(raw) ? raw : '').padStart(64, '0').slice(-64)
}

/** Khu + máy (phân trang) + phiên của máy đang có khách. */
export async function fetchBranchFloor(reader: NetFloorReader, branchId: number): Promise<BranchFloor> {
  const zoneIds = asIds(await reader.zonesOf(branchId))
  const zones = await Promise.all(zoneIds.map(async (id) => toFloorZone(id, await reader.getZone(id))))

  const deviceIds: number[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = asIds(await reader.stationsOf(branchId, offset, PAGE))
    deviceIds.push(...page)
    if (page.length < PAGE) break
  }
  const stations = await Promise.all(
    deviceIds.map(async (deviceId): Promise<FloorStation> => {
      const station = toFloorStation(deviceId, await reader.getStation(deviceId))
      if (!station.inUse) return station
      const sessionId = asNumber(await reader.sessionOfDevice(deviceId))
      if (sessionId === 0) return station
      return { ...station, session: toFloorSession(sessionId, await reader.getSession(sessionId)) }
    }),
  )
  return { zones, stations }
}

/** Số giây còn chơi được với số dư `balance` ở giá `pricePerHour` (làm tròn xuống phút như NetSessions). */
export function playableSeconds(balance: bigint, pricePerHour: number): number {
  if (pricePerHour <= 0) return 0
  return Number((balance * 60n) / BigInt(pricePerHour)) * 60
}
