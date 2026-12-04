import { asNumber, asRecord, asString, unwrapValue } from '../normalize'
import { fetchBranchFloor, toFloorStation, type BranchFloor, type NetFloorReader, type StationState } from './floor'
import { macToPcId, normalizeMac, stationDeviceKey } from './pc-id'
import { createStationSpecsStore, normalizeSpecs, validateSpecs, type StationSpecs, type StationSpecsStore } from './station-specs'

/*
 * Luồng Manager dựng phòng máy NET (docs/modules/net.md mục 5):
 *   mức giá → khu (gắn mức giá) → đăng ký thiết bị ở Resource → thêm máy vào khu (kèm pcId từ MAC).
 * Máy trạm không có ví cố định: khoá thiết bị ở Resource suy từ pcId (`stationDeviceKey`).
 * Thông số cấu hình máy lưu ngoài chain theo pcId (`StationSpecsStore`).
 * `createChainNetManager` gọi contract thật qua SDK; `createMockNetManager` giữ trong bộ nhớ (preview / chain chưa có NET).
 * Hai bản cùng giao diện `NetManager` để UI không phân biệt.
 */

/** `[startMin, endMin)` phút trong ngày theo giờ địa phương chi nhánh; `endMin <= startMin` = qua đêm. */
export type PriceWindow = { startMin: number; endMin: number; pricePerHour: number }

export type PricePlan = { id: number; name: string; pricePerHour: number; windows: PriceWindow[] }

export type PricePlanInput = { name: string; pricePerHour: number; windows: PriceWindow[] }

export type AddMachineInput = {
  branchId: number
  zoneId: number
  /** Tên máy, ≤ 32 byte ("VIP-07"). */
  label: string
  /** MAC card mạng → pcId. */
  mac: string
  /** Thông số cấu hình (ngoài chain). */
  specs?: Partial<StationSpecs> | null
}

export interface NetManager {
  /** `true` = bản giả lập trong bộ nhớ. */
  readonly simulated: boolean
  floor(branchId: number): Promise<BranchFloor>
  listPlans(branchId: number): Promise<PricePlan[]>
  createPlan(branchId: number, input: PricePlanInput): Promise<number>
  updatePlan(planId: number, input: PricePlanInput): Promise<void>
  /** Tạo khu rồi gắn mức giá (giá riêng của khu = giá gốc của mức giá, dùng khi bỏ gắn). */
  createZone(branchId: number, name: string, planId: number): Promise<number>
  setZonePlan(zoneId: number, planId: number): Promise<void>
  setZoneActive(zoneId: number, active: boolean): Promise<void>
  /** Đăng ký thiết bị NET ở Resource rồi thêm máy vào khu. Trả deviceId. */
  addMachine(input: AddMachineInput): Promise<number>
  setStationPc(deviceId: number, mac: string): Promise<void>
  setStationState(deviceId: number, state: StationState): Promise<void>
  /** deviceId của máy có MAC này (0 = chưa có). */
  stationByMac(mac: string): Promise<number>
  /** Thông số cấu hình của máy theo pcId (`null` = chưa khai). */
  stationSpecs(pcId: string): Promise<StationSpecs | null>
  setStationSpecs(pcId: string, specs: Partial<StationSpecs> | null): Promise<void>
}

/** `INetCatalog.StationState`. */
export const STATION_STATE_CODE: Record<StationState, number> = { idle: 1, reserved: 2, maintenance: 3, retired: 4 }

/** NET là module 1 ở Registry. */
export const NET_MODULE_ID = 1

const PLAN_FIELDS = ['branchId', 'pricePerHour', 'name'] as const
const WINDOW_FIELDS = ['startMin', 'endMin', 'pricePerHour'] as const

export function validatePlanInput(input: PricePlanInput): string | null {
  const name = input.name.trim()
  if (!name || new TextEncoder().encode(name).length > 32) return 'Tên mức giá 1–32 byte'
  if (!(input.pricePerHour > 0)) return 'Giá / giờ phải > 0'
  if (input.windows.length > 4) return 'Tối đa 4 khung giờ'
  for (const w of input.windows) {
    if (w.startMin < 0 || w.startMin >= 1440 || w.endMin < 0 || w.endMin >= 1440 || w.startMin === w.endMin) {
      return 'Khung giờ không hợp lệ'
    }
    if (!(w.pricePerHour > 0)) return 'Giá khung giờ phải > 0'
  }
  return null
}

export function validateMachineInput(input: AddMachineInput): string | null {
  const label = input.label.trim()
  if (!label || new TextEncoder().encode(label).length > 32) return 'Tên máy 1–32 byte'
  if (!normalizeMac(input.mac)) return 'MAC không hợp lệ (12 hex, vd 00:11:22:aa:bb:cc)'
  if (!input.zoneId) return 'Chọn khu'
  return validateSpecs(input.specs)
}

function asIds(value: unknown): number[] {
  const raw = unwrapValue(value)
  return Array.isArray(raw) ? raw.map(asNumber) : []
}

function toWindows(value: unknown): PriceWindow[] {
  const raw = unwrapValue(value)
  if (!Array.isArray(raw)) return []
  return raw.map((item) => {
    const w = asRecord(item, WINDOW_FIELDS)
    return { startMin: asNumber(w.startMin), endMin: asNumber(w.endMin), pricePerHour: asNumber(w.pricePerHour) }
  })
}

function windowsArg(ws: PriceWindow[]) {
  return ws.map((w) => ({
    startMin: String(w.startMin),
    endMin: String(w.endMin),
    pricePerHour: String(w.pricePerHour),
  }))
}

/** Đổi MAC thì chuyển thông số cấu hình sang pcId mới. */
function moveSpecs(store: StationSpecsStore, from: string, to: string) {
  if (!from || from.toLowerCase() === to.toLowerCase()) return
  const v = store.get(from)
  if (!v) return
  store.set(to, v)
  store.set(from, null)
}

function assertOk(error: string | null) {
  if (error) throw new Error(error)
}

// ─── Bản chạy trên chain ────────────────────────────────────────────────

/** Phần NetCatalog cần cho Manager (lớp `NetCatalogContract` sinh từ ABI thoả kiểu này). */
export type NetCatalogWriter = {
  zonesOf(branchId: unknown): Promise<unknown>
  getZone(zoneId: unknown): Promise<unknown>
  stationsOf(branchId: unknown, offset: unknown, limit: unknown): Promise<unknown>
  getStation(deviceId: unknown): Promise<unknown>
  plansOf(branchId: unknown): Promise<unknown>
  getPlan(planId: unknown): Promise<unknown>
  planWindowsOf(planId: unknown): Promise<unknown>
  stationOfPc(pcId: unknown): Promise<unknown>
  createPlan(branchId: unknown, name: unknown, pricePerHour: unknown, ws: unknown): Promise<unknown>
  updatePlan(planId: unknown, name: unknown, pricePerHour: unknown, ws: unknown): Promise<unknown>
  createZone(branchId: unknown, name: unknown, pricePerHour: unknown): Promise<unknown>
  setZonePlan(zoneId: unknown, planId: unknown): Promise<unknown>
  setZoneActive(zoneId: unknown, active: unknown): Promise<unknown>
  addStation(deviceId: unknown, zoneId: unknown, label: unknown, pcId: unknown): Promise<unknown>
  setStationPc(deviceId: unknown, pcId: unknown): Promise<unknown>
  setStationState(deviceId: unknown, state: unknown): Promise<unknown>
}

export type ResourceWriter = {
  registerDevice(branchId: unknown, moduleId: unknown, signer: unknown, label: unknown): Promise<unknown>
  deviceOfSigner(signer: unknown): Promise<unknown>
}

export type NetSessionsReader = Pick<NetFloorReader, 'sessionOfDevice' | 'getSession'>

export function createChainNetManager(
  catalog: NetCatalogWriter,
  resource: ResourceWriter,
  sessions: NetSessionsReader,
  specs: StationSpecsStore = createStationSpecsStore(),
): NetManager {
  const reader: NetFloorReader = {
    zonesOf: (b) => catalog.zonesOf(b),
    getZone: (z) => catalog.getZone(z),
    stationsOf: (b, o, l) => catalog.stationsOf(b, o, l),
    getStation: (d) => catalog.getStation(d),
    sessionOfDevice: (d) => sessions.sessionOfDevice(d),
    getSession: (s) => sessions.getSession(s),
  }
  const lastId = async (list: Promise<unknown>) => {
    const ids = asIds(await list)
    return ids[ids.length - 1] ?? 0
  }

  return {
    simulated: false,
    floor: (branchId) => fetchBranchFloor(reader, branchId),

    async listPlans(branchId) {
      const ids = asIds(await catalog.plansOf(String(branchId)))
      return Promise.all(
        ids.map(async (id) => {
          const p = asRecord(await catalog.getPlan(String(id)), PLAN_FIELDS)
          const windows = toWindows(await catalog.planWindowsOf(String(id)))
          return { id, name: asString(p.name), pricePerHour: asNumber(p.pricePerHour), windows }
        }),
      )
    },

    async createPlan(branchId, input) {
      assertOk(validatePlanInput(input))
      await catalog.createPlan(String(branchId), input.name.trim(), String(input.pricePerHour), windowsArg(input.windows))
      // Kết quả giao dịch không chắc mang giá trị trả về: đọc lại danh sách (id mới luôn ở cuối).
      return lastId(catalog.plansOf(String(branchId)))
    },

    async updatePlan(planId, input) {
      assertOk(validatePlanInput(input))
      await catalog.updatePlan(String(planId), input.name.trim(), String(input.pricePerHour), windowsArg(input.windows))
    },

    async createZone(branchId, name, planId) {
      const plan = asRecord(await catalog.getPlan(String(planId)), PLAN_FIELDS)
      const price = asNumber(plan.pricePerHour)
      if (asNumber(plan.branchId) !== branchId || price <= 0) throw new Error('Mức giá không thuộc chi nhánh')
      await catalog.createZone(String(branchId), name.trim(), String(price))
      const zoneId = await lastId(catalog.zonesOf(String(branchId)))
      await catalog.setZonePlan(String(zoneId), String(planId))
      return zoneId
    },

    async setZonePlan(zoneId, planId) {
      await catalog.setZonePlan(String(zoneId), String(planId))
    },

    async setZoneActive(zoneId, active) {
      await catalog.setZoneActive(String(zoneId), active)
    },

    async addMachine(input) {
      assertOk(validateMachineInput(input))
      const pcId = macToPcId(input.mac)
      if (asNumber(await catalog.stationOfPc(pcId)) !== 0) throw new Error('MAC này đã gắn cho máy khác')
      const signer = stationDeviceKey(pcId)
      let deviceId = asNumber(await resource.deviceOfSigner(signer))
      if (deviceId === 0) {
        await resource.registerDevice(String(input.branchId), String(NET_MODULE_ID), signer, input.label.trim())
        deviceId = asNumber(await resource.deviceOfSigner(signer))
        if (deviceId === 0) throw new Error('Không đọc được deviceId sau khi đăng ký thiết bị')
      }
      await catalog.addStation(String(deviceId), String(input.zoneId), input.label.trim(), pcId)
      specs.set(pcId, normalizeSpecs(input.specs))
      return deviceId
    },

    async setStationPc(deviceId, mac) {
      const pcId = macToPcId(mac)
      const old = toFloorStation(deviceId, await catalog.getStation(String(deviceId))).pcId
      await catalog.setStationPc(String(deviceId), pcId)
      moveSpecs(specs, old, pcId)
    },

    async setStationState(deviceId, state) {
      await catalog.setStationState(String(deviceId), String(STATION_STATE_CODE[state]))
    },

    async stationByMac(mac) {
      return asNumber(await catalog.stationOfPc(macToPcId(mac)))
    },

    async stationSpecs(pcId) {
      return specs.get(pcId)
    },

    async setStationSpecs(pcId, value) {
      assertOk(validateSpecs(value))
      specs.set(pcId, normalizeSpecs(value))
    },
  }
}

// ─── Bản giả lập ────────────────────────────────────────────────────────

type MockZone = { id: number; branchId: number; name: string; pricePerHour: number; active: boolean; planId: number }
type MockStation = {
  deviceId: number
  branchId: number
  zoneId: number
  label: string
  state: StationState
  pcId: string
  addedAt: number
  stateAt: number
}

const MAX_PLANS = 16
const MAX_ZONES = 16

/** Manager NET trong bộ nhớ, cùng luật kiểm như contract (trần, trùng MAC, đúng chi nhánh). */
export function createMockNetManager(
  now: () => number = () => Math.floor(Date.now() / 1000),
  specs: StationSpecsStore = createStationSpecsStore(),
): NetManager {
  const plans = new Map<number, PricePlan & { branchId: number }>()
  const zones = new Map<number, MockZone>()
  const stations = new Map<number, MockStation>()
  let nextPlan = 1
  let nextZone = 1
  let nextDevice = 1

  const zoneOf = (id: number) => {
    const z = zones.get(id)
    if (!z) throw new Error(`Không có khu #${id}`)
    return z
  }
  const stationOf = (id: number) => {
    const s = stations.get(id)
    if (!s) throw new Error(`Không có máy #${id}`)
    return s
  }
  const pcOwner = (pcId: string) => [...stations.values()].find((s) => s.pcId === pcId)?.deviceId ?? 0

  return {
    simulated: true,

    async floor(branchId) {
      return {
        zones: [...zones.values()]
          .filter((z) => z.branchId === branchId)
          .map(({ id, name, pricePerHour, active, planId }) => ({ id, name, pricePerHour, active, planId })),
        stations: [...stations.values()]
          .filter((s) => s.branchId === branchId)
          .map((s) => ({
            deviceId: s.deviceId,
            zoneId: s.zoneId,
            label: s.label,
            state: s.state,
            inUse: false,
            addedAt: s.addedAt,
            stateAt: s.stateAt,
            pcId: s.pcId,
          })),
      }
    },

    async listPlans(branchId) {
      return [...plans.values()]
        .filter((p) => p.branchId === branchId)
        .map(({ id, name, pricePerHour, windows }) => ({ id, name, pricePerHour, windows: [...windows] }))
    },

    async createPlan(branchId, input) {
      assertOk(validatePlanInput(input))
      if ([...plans.values()].filter((p) => p.branchId === branchId).length >= MAX_PLANS) {
        throw new Error('Tối đa 16 mức giá / chi nhánh')
      }
      const id = nextPlan++
      plans.set(id, { id, branchId, name: input.name.trim(), pricePerHour: input.pricePerHour, windows: [...input.windows] })
      return id
    },

    async updatePlan(planId, input) {
      assertOk(validatePlanInput(input))
      const p = plans.get(planId)
      if (!p) throw new Error(`Không có mức giá #${planId}`)
      plans.set(planId, { ...p, name: input.name.trim(), pricePerHour: input.pricePerHour, windows: [...input.windows] })
    },

    async createZone(branchId, name, planId) {
      const plan = plans.get(planId)
      if (!plan || plan.branchId !== branchId) throw new Error('Mức giá không thuộc chi nhánh')
      const n = name.trim()
      if (!n || new TextEncoder().encode(n).length > 32) throw new Error('Tên khu 1–32 byte')
      if ([...zones.values()].filter((z) => z.branchId === branchId).length >= MAX_ZONES) {
        throw new Error('Tối đa 16 khu / chi nhánh')
      }
      const id = nextZone++
      zones.set(id, { id, branchId, name: n, pricePerHour: plan.pricePerHour, active: true, planId })
      return id
    },

    async setZonePlan(zoneId, planId) {
      const z = zoneOf(zoneId)
      if (planId !== 0 && plans.get(planId)?.branchId !== z.branchId) throw new Error('Mức giá không thuộc chi nhánh')
      z.planId = planId
    },

    async setZoneActive(zoneId, active) {
      zoneOf(zoneId).active = active
    },

    async addMachine(input) {
      assertOk(validateMachineInput(input))
      const z = zoneOf(input.zoneId)
      if (z.branchId !== input.branchId) throw new Error('Khu không thuộc chi nhánh')
      if (!z.active) throw new Error('Khu đang tắt')
      const pcId = macToPcId(input.mac)
      if (pcOwner(pcId)) throw new Error('MAC này đã gắn cho máy khác')
      const deviceId = nextDevice++
      stations.set(deviceId, {
        deviceId,
        branchId: input.branchId,
        zoneId: input.zoneId,
        label: input.label.trim(),
        state: 'idle',
        pcId,
        addedAt: now(),
        stateAt: 0,
      })
      specs.set(pcId, normalizeSpecs(input.specs))
      return deviceId
    },

    async setStationPc(deviceId, mac) {
      const s = stationOf(deviceId)
      const pcId = macToPcId(mac)
      const owner = pcOwner(pcId)
      if (owner && owner !== deviceId) throw new Error('MAC này đã gắn cho máy khác')
      moveSpecs(specs, s.pcId, pcId)
      s.pcId = pcId
    },

    async setStationState(deviceId, state) {
      const s = stationOf(deviceId)
      s.state = state
      s.stateAt = now()
    },

    async stationByMac(mac) {
      return pcOwner(macToPcId(mac))
    },

    async stationSpecs(pcId) {
      return specs.get(pcId)
    },

    async setStationSpecs(pcId, value) {
      assertOk(validateSpecs(value))
      specs.set(pcId, normalizeSpecs(value))
    },
  }
}

/** Giá / giờ tại phút `minute` trong ngày theo mức giá (khung trước khớp trước, không khớp thì giá gốc). */
export function planPriceAt(plan: Pick<PricePlan, 'pricePerHour' | 'windows'>, minute: number): number {
  for (const w of plan.windows) {
    const inside =
      w.startMin < w.endMin ? minute >= w.startMin && minute < w.endMin : minute >= w.startMin || minute < w.endMin
    if (inside) return w.pricePerHour
  }
  return plan.pricePerHour
}
