import type { Hex } from 'viem'
import type { SearchQuery, SearchResult } from '../search'
import type { NetFloorReader } from './floor'
import type { NetActivityReader } from './activity'
import {
  NET_HISTORY_KINDS,
  encodeAppRun,
  encodeClosedSession,
  encodeUptime,
  type AppRunRecord,
  type ClosedSessionRecord,
  type HistorySearch,
  type UptimeRecord,
} from './history'

export type MockFloorZone = { id: number; name: string; pricePerHour: number; active?: boolean; planId?: number }
export type MockFloorStation = {
  deviceId: number
  zoneId: number
  label: string
  /** 1 Idle, 2 Reserved, 3 Maintenance, 4 Retired (INetCatalog.StationState). */
  state?: 1 | 2 | 3 | 4
  addedAt?: number
  stateAt?: number
  pcId?: string
  session?: { id: number; account: string; startedAt: number; chargedUntil: number; charged: bigint; lastBeat?: number }
}

/**
 * Bộ đọc NET giả cho preview / test: trả đúng hình dạng kết quả SDK (tuple dạng mảng) để đi qua cùng bộ chuẩn hoá
 * như contract thật.
 */
export function createMockNetFloor(
  branchId: number,
  zones: MockFloorZone[],
  stations: MockFloorStation[],
): NetFloorReader {
  const byDevice = new Map(stations.map((s) => [s.deviceId, s]))
  const bySession = new Map(stations.filter((s) => s.session).map((s) => [s.session!.id, s]))
  return {
    async zonesOf(b) {
      return Number(b) === branchId ? zones.map((z) => z.id) : []
    },
    async getZone(id) {
      const z = zones.find((x) => x.id === Number(id))
      return z ? [branchId, z.active ?? true, z.pricePerHour, z.name, z.planId ?? 0] : [0, false, 0, '', 0]
    },
    async stationsOf(b, offset, limit) {
      if (Number(b) !== branchId) return []
      return stations.slice(Number(offset), Number(offset) + Number(limit)).map((s) => s.deviceId)
    },
    async getStation(id) {
      const s = byDevice.get(Number(id))
      return s
        ? [s.zoneId, s.state ?? 1, Boolean(s.session), s.label, s.addedAt ?? 0, s.stateAt ?? 0, s.pcId ?? '0x']
        : [0, 0, false, '', 0, 0, '0x']
    },
    async sessionOfDevice(id) {
      return byDevice.get(Number(id))?.session?.id ?? 0
    },
    async getSession(id) {
      const s = bySession.get(Number(id))
      if (!s?.session) return [0, 0, 0, '0x0000000000000000000000000000000000000000', 0, 0, 0, 0, 0n, 0, 0]
      const x = s.session
      const minutes = Math.floor((x.chargedUntil - x.startedAt) / 60)
      return [s.deviceId, branchId, 1, x.account, x.startedAt, x.chargedUntil, x.lastBeat ?? x.chargedUntil, 1, x.charged, 0, minutes]
    },
  }
}

// ─── NetActivity + lịch sử FullDB (ADR 0037) ───────────────────────────

export type MockNetApp = {
  id: number
  name: string
  kind?: 'game' | 'app'
  category?: string
  publisher?: string
  createdAt?: number
  active?: boolean
}

export type MockStationActivity = {
  deviceId: number
  online?: boolean
  onlineSince?: number
  lastSeen?: number
  installed?: number[]
  /** Lần chạy đang mở. */
  runs?: Array<{ runId: number; appId: number; startedAt: number; sessionId?: number; account?: string }>
}

const ZERO = '0x0000000000000000000000000000000000000000'

/** Bộ đọc NetActivity giả: trả tuple dạng mảng như SDK để đi qua cùng bộ chuẩn hoá. */
export function createMockNetActivity(
  branchId: number,
  apps: MockNetApp[],
  stations: MockStationActivity[],
): NetActivityReader {
  const byDevice = new Map(stations.map((s) => [s.deviceId, s]))
  const runs = new Map(
    stations.flatMap((s) => (s.runs ?? []).map((r) => [r.runId, { ...r, deviceId: s.deviceId }] as const)),
  )
  const installs = (appId: number) => stations.filter((s) => s.installed?.includes(appId)).length
  return {
    async presenceBatch(ids) {
      return (ids as number[]).map((id) => {
        const s = byDevice.get(Number(id))
        return s ? [s.online ?? false, s.onlineSince ?? 0, s.lastSeen ?? 0, s.runs?.length ?? 0] : [false, 0, 0, 0]
      })
    },
    async appCountOf(b) {
      return Number(b) === branchId ? apps.length : 0
    },
    async appsOf(b, offset, limit) {
      if (Number(b) !== branchId) return []
      return apps.slice(Number(offset), Number(offset) + Number(limit)).map((a) => a.id)
    },
    async getApp(id) {
      const a = apps.find((x) => x.id === Number(id))
      if (!a) return [0, 0, 0, 0, false, '', '', '']
      const kind = a.kind === 'app' ? 2 : 1
      return [branchId, a.createdAt ?? 0, installs(a.id), kind, a.active ?? true, a.name, a.category ?? '', a.publisher ?? '']
    },
    async installedOf(id, offset, limit) {
      const list = byDevice.get(Number(id))?.installed ?? []
      return list.slice(Number(offset), Number(offset) + Number(limit))
    },
    async runsOf(id) {
      return (byDevice.get(Number(id))?.runs ?? []).map((r) => r.runId)
    },
    async getRun(id) {
      const r = runs.get(Number(id))
      if (!r) return [0, 0, 0, 0, ZERO]
      return [r.deviceId, r.appId, r.sessionId ?? 0, r.startedAt, r.account ?? ZERO]
    },
  }
}

type MockRow = { data: Hex; branchId: number; deviceId: number; appId?: number; key: number }

/**
 * FullDB giả cho `net_sessions`, `net_app_runs`, `net_uptime`: lọc nhãn B/D/G, khoảng trên slot 0, sắp tăng,
 * phân trang như `HistoryIndex.search`.
 */
export function createMockNetHistory(records: {
  sessions?: ClosedSessionRecord[]
  appRuns?: AppRunRecord[]
  uptimes?: UptimeRecord[]
}): HistorySearch {
  const db: Record<string, MockRow[]> = {
    [NET_HISTORY_KINDS.sessions]: (records.sessions ?? []).map((r) => ({
      data: encodeClosedSession(r),
      branchId: r.branchId,
      deviceId: r.deviceId,
      key: r.endedAt,
    })),
    [NET_HISTORY_KINDS.appRuns]: (records.appRuns ?? []).map((r) => ({
      data: encodeAppRun(r),
      branchId: r.branchId,
      deviceId: r.deviceId,
      appId: r.appId,
      key: r.endedAt,
    })),
    [NET_HISTORY_KINDS.uptime]: (records.uptimes ?? []).map((r) => ({
      data: encodeUptime(r),
      branchId: r.branchId,
      deviceId: r.deviceId,
      key: r.offlineAt,
    })),
  }
  return async (kind: string, q: SearchQuery): Promise<SearchResult> => {
    const term = (p: string) => q.filters?.find((f) => f.prefix === p)?.value
    const [b, d, g] = [term('B'), term('D'), term('G')]
    const range = q.ranges?.find((r) => r.slot === 0)
    const rows = (db[kind] ?? [])
      .filter((r) => (b == null || String(r.branchId) === b) && (d == null || String(r.deviceId) === d))
      .filter((r) => g == null || String(r.appId) === g)
      .filter((r) => !range || (BigInt(r.key) >= range.min && BigInt(r.key) <= range.max))
      .sort((x, y) => (q.ascending === false ? y.key - x.key : x.key - y.key))
    const offset = q.offset ?? 0
    const limit = q.limit ?? 100
    const page = rows.slice(offset, offset + limit)
    return { total: rows.length, items: page.map((r, i) => ({ docId: offset + i + 1, data: r.data })) }
  }
}
