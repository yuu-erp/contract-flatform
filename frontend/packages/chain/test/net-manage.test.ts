import { describe, expect, it } from 'vitest'
import {
  createChainNetManager,
  createMockNetManager,
  macToPcId,
  normalizeMac,
  pcIdToMac,
  stationDeviceKey,
  createStationSpecsStore,
  formatSpecs,
  planPriceAt,
  type NetCatalogWriter,
} from '../src/net'
import { normalizeDomain, resolveBranchGate } from '../src/branch-gate'
import { parseNetDeployments, missingNetKeys } from '../src/config/net-addresses'


describe('pcId', () => {
  it('MAC → bytes32 căn phải và ngược lại', () => {
    expect(macToPcId('00:11:22:AA:BB:CC')).toBe('0x' + '0'.repeat(52) + '001122aabbcc')
    expect(macToPcId('00-11-22-aa-bb-cc')).toBe(macToPcId('001122aabbcc'))
    expect(pcIdToMac(macToPcId('001122aabbcc'))).toBe('00:11:22:aa:bb:cc')
    expect(normalizeMac('00:00:00:00:00:00')).toBeNull()
    expect(normalizeMac('xyz')).toBeNull()
    expect(() => macToPcId('12:34')).toThrow()
    expect(pcIdToMac('0x' + '0'.repeat(64))).toBeNull()
  })
})

describe('stationDeviceKey', () => {
  it('cố định theo pcId, khác nhau giữa các máy, chặn pcId 0', () => {
    const a = stationDeviceKey(macToPcId('00:11:22:33:44:55'))
    expect(a).toMatch(/^0x[0-9a-fA-F]{40}$/)
    expect(stationDeviceKey(macToPcId('001122334455'))).toBe(a)
    expect(stationDeviceKey(macToPcId('001122334456'))).not.toBe(a)
    expect(() => stationDeviceKey('0x' + '0'.repeat(64))).toThrow()
  })
})

describe('createStationSpecsStore', () => {
  it('lưu theo pcId vào key-value, bỏ khi rỗng', () => {
    const map = new Map<string, string>()
    const kv = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
    const store = createStationSpecsStore(kv)
    const pc = macToPcId('001122334455')
    store.set(pc, { cpu: ' i7 ', gpu: 'RTX 4060', ram: '', monitor: '', note: '' })
    expect(createStationSpecsStore(kv).get(pc.toUpperCase().replace('0X', '0x'))).toMatchObject({ cpu: 'i7', gpu: 'RTX 4060' })
    store.set(pc, { cpu: '', gpu: '', ram: '', monitor: '', note: '' })
    expect(map.size).toBe(0)
  })
})

describe('planPriceAt', () => {
  it('khung qua đêm và giá gốc', () => {
    const plan = { pricePerHour: 9000, windows: [{ startMin: 22 * 60, endMin: 6 * 60, pricePerHour: 6000 }] }
    expect(planPriceAt(plan, 12 * 60)).toBe(9000)
    expect(planPriceAt(plan, 23 * 60)).toBe(6000)
    expect(planPriceAt(plan, 5 * 60 + 59)).toBe(6000)
    expect(planPriceAt(plan, 6 * 60)).toBe(9000)
  })
})

describe('createMockNetManager', () => {
  it('mức giá → khu → máy, chặn MAC trùng', async () => {
    const m = createMockNetManager(() => 1000)
    const plan = await m.createPlan(7, { name: 'Thuong', pricePerHour: 10_000, windows: [] })
    const zone = await m.createZone(7, 'Standard', plan)
    const dev = await m.addMachine({ branchId: 7, zoneId: zone, label: 'STD-01', mac: '00:11:22:33:44:55', specs: { cpu: 'i5-12400F', ram: '16 GB' } })
    const floor = await m.floor(7)
    expect(floor.zones).toEqual([{ id: zone, name: 'Standard', pricePerHour: 10_000, active: true, planId: plan }])
    expect(floor.stations[0]).toMatchObject({ deviceId: dev, zoneId: zone, label: 'STD-01', state: 'idle', addedAt: 1000 })
    expect(await m.stationByMac('001122334455')).toBe(dev)
    await expect(
      m.addMachine({ branchId: 7, zoneId: zone, label: 'STD-02', mac: '00:11:22:33:44:55', specs: { cpu: 'i5' } }),
    ).rejects.toThrow('MAC')
    expect(await m.stationSpecs(macToPcId('001122334455'))).toEqual({ cpu: 'i5-12400F', gpu: '', ram: '16 GB', monitor: '', note: '' })
    await m.setStationPc(dev, '00:11:22:33:44:66')
    expect(await m.stationSpecs(macToPcId('001122334455'))).toBeNull()
    expect(formatSpecs(await m.stationSpecs(macToPcId('001122334466')))).toBe('i5-12400F · 16 GB')
    await expect(m.setStationSpecs(macToPcId('001122334466'), { cpu: 'x'.repeat(65) })).rejects.toThrow('CPU')
    await expect(m.createZone(8, 'X', plan)).rejects.toThrow()
    await expect(m.createPlan(7, { name: '', pricePerHour: 1, windows: [] })).rejects.toThrow()
  })
})

describe('createChainNetManager', () => {
  it('gửi tham số dạng chuỗi, đọc lại id mới, kèm pcId', async () => {
    const calls: unknown[][] = []
    const plans: number[] = []
    const zones: number[] = []
    let device = 0
    const rec = (name: string) => async (...args: unknown[]) => {
      calls.push([name, ...args])
    }
    const catalog = {
      zonesOf: async () => zones,
      getZone: async () => [7, true, 9000, 'Z', 1],
      stationsOf: async () => [],
      getStation: async () => [],
      plansOf: async () => plans,
      getPlan: async () => ({ branchId: '7', pricePerHour: '9000', name: 'P' }),
      planWindowsOf: async () => [{ startMin: '0', endMin: '60', pricePerHour: '5000' }],
      stationOfPc: async () => 0,
      createPlan: async (...a: unknown[]) => {
        calls.push(['createPlan', ...a])
        plans.push(3)
      },
      updatePlan: rec('updatePlan'),
      createZone: async (...a: unknown[]) => {
        calls.push(['createZone', ...a])
        zones.push(4)
      },
      setZonePlan: rec('setZonePlan'),
      setZoneActive: rec('setZoneActive'),
      addStation: rec('addStation'),
      setStationPc: rec('setStationPc'),
      setStationState: rec('setStationState'),
    } satisfies NetCatalogWriter
    const resource = {
      deviceOfSigner: async () => device,
      registerDevice: async (...a: unknown[]) => {
        calls.push(['registerDevice', ...a])
        device = 9
      },
    }
    const m = createChainNetManager(catalog, resource, { sessionOfDevice: async () => 0, getSession: async () => [] })
    const window = { startMin: 0, endMin: 60, pricePerHour: 5000 }
    expect(await m.createPlan(7, { name: 'P', pricePerHour: 9000, windows: [window] })).toBe(3)
    expect(await m.listPlans(7)).toEqual([{ id: 3, name: 'P', pricePerHour: 9000, windows: [window] }])
    expect(await m.createZone(7, 'Z', 3)).toBe(4)
    expect(await m.addMachine({ branchId: 7, zoneId: 4, label: 'PC', mac: '001122334455', specs: { cpu: 'i5-12400F', ram: '16 GB' } })).toBe(9)
    expect(calls).toEqual([
      ['createPlan', '7', 'P', '9000', [{ startMin: '0', endMin: '60', pricePerHour: '5000' }]],
      ['createZone', '7', 'Z', '9000'],
      ['setZonePlan', '4', '3'],
      ['registerDevice', '7', '1', stationDeviceKey(macToPcId('001122334455')), 'PC'],
      ['addStation', '9', '4', 'PC', macToPcId('001122334455')],
    ])
  })
})

describe('resolveBranchGate', () => {
  const reader = {
    branchByDomain: async (d: string) => (d === 'net1.example.vn' ? 5 : 0),
    getBranch: async () => ({ agentId: 2 }),
    effectiveRoleOf: async (_b: number, a: string) => (a === 'm' ? 2 : a === 's' ? 1 : 0),
  }
  it('domain → chi nhánh → vai trò', async () => {
    expect(normalizeDomain('https://NET1.example.vn:5175/x')).toBe('net1.example.vn')
    expect(await resolveBranchGate(reader, 'net1.example.vn', 'm')).toEqual({
      ok: true,
      domain: 'net1.example.vn',
      branchId: 5,
      agentId: 2,
      role: 'manager',
    })
    expect(await resolveBranchGate(reader, 'net1.example.vn', 's')).toMatchObject({ ok: true, role: 'staff' })
    expect(await resolveBranchGate(reader, 'net1.example.vn', 'x')).toMatchObject({ ok: false, reason: 'no-role' })
    expect(await resolveBranchGate(reader, 'other.vn', 'm')).toMatchObject({ ok: false, reason: 'unknown-domain' })
    expect(await resolveBranchGate(reader, '', 'm')).toMatchObject({ ok: false, reason: 'no-domain' })
  })
})

describe('parseNetDeployments', () => {
  it('báo khoá thiếu, netActivity tuỳ chọn', () => {
    expect(missingNetKeys({})).toEqual(['resourceProxy', 'netCatalogProxy', 'netSessionsProxy'])
    expect(parseNetDeployments({ resourceProxy: '0x' + '1'.repeat(40) })).toBeNull()
    const a = parseNetDeployments({
      resourceProxy: '0x' + '1'.repeat(40),
      netCatalogProxy: '0x' + '2'.repeat(40),
      netSessionsProxy: '0x' + '3'.repeat(40),
    })
    expect(a?.netActivity).toBeNull()
  })
})
