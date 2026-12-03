import type { NetFloorReader } from './floor'

export type MockFloorZone = { id: number; name: string; pricePerHour: number; active?: boolean }
export type MockFloorStation = {
  deviceId: number
  zoneId: number
  label: string
  /** 1 Idle, 2 Reserved, 3 Maintenance (INetCatalog.StationState). */
  state?: 1 | 2 | 3
  session?: { id: number; account: string; startedAt: number; chargedUntil: number; charged: bigint }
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
      return z ? [branchId, z.active ?? true, z.pricePerHour, z.name] : [0, false, 0, '']
    },
    async stationsOf(b, offset, limit) {
      if (Number(b) !== branchId) return []
      return stations.slice(Number(offset), Number(offset) + Number(limit)).map((s) => s.deviceId)
    },
    async getStation(id) {
      const s = byDevice.get(Number(id))
      return s ? [s.zoneId, s.state ?? 1, Boolean(s.session), s.label] : [0, 0, false, '']
    },
    async sessionOfDevice(id) {
      return byDevice.get(Number(id))?.session?.id ?? 0
    },
    async getSession(id) {
      const s = bySession.get(Number(id))
      if (!s?.session) return [0, 0, 0, '0x0000000000000000000000000000000000000000', 0, 0, 0, 0, 0n, 0]
      const x = s.session
      return [s.deviceId, branchId, 1, x.account, x.startedAt, x.chargedUntil, x.chargedUntil, 1, x.charged, 0]
    },
  }
}
