import { describe, expect, it } from 'vitest'
import { createMockNetFloor, fetchBranchFloor, playableSeconds, toFloorSession, toFloorStation } from '../src/net'

const TEO = '0x00000000000000000000000000000000000a11ce'

describe('fetchBranchFloor', () => {
  it('đọc khu, máy, phiên đang chạy (bỏ qua máy rảnh)', async () => {
    const reader = createMockNetFloor(
      7,
      [
        { id: 1, name: 'Standard', pricePerHour: 10_000 },
        { id: 2, name: 'VIP', pricePerHour: 15_000, active: false, planId: 0 },
      ],
      [
        { deviceId: 11, zoneId: 1, label: 'STD-01', session: { id: 5, account: TEO, startedAt: 100, chargedUntil: 700, charged: 1666n } },
        { deviceId: 12, zoneId: 1, label: 'STD-02' },
        { deviceId: 21, zoneId: 2, label: 'VIP-01', state: 3 },
      ],
    )
    const floor = await fetchBranchFloor(reader, 7)
    expect(floor.zones).toEqual([
      { id: 1, name: 'Standard', pricePerHour: 10_000, active: true, planId: 0 },
      { id: 2, name: 'VIP', pricePerHour: 15_000, active: false, planId: 0 },
    ])
    expect(floor.stations.map((s) => [s.label, s.state, s.inUse])).toEqual([
      ['STD-01', 'idle', true],
      ['STD-02', 'idle', false],
      ['VIP-01', 'maintenance', false],
    ])
    expect(floor.stations[0].session).toMatchObject({ id: 5, account: TEO, charged: 1666n, chargedUntil: 700 })
    expect(floor.stations[1].session).toBeUndefined()
  })

  it('phân trang danh sách máy', async () => {
    const stations = Array.from({ length: 130 }, (_, i) => ({ deviceId: i + 1, zoneId: 1, label: `PC-${i + 1}` }))
    const floor = await fetchBranchFloor(createMockNetFloor(1, [{ id: 1, name: 'A', pricePerHour: 6000 }], stations), 1)
    expect(floor.stations).toHaveLength(130)
    expect(floor.stations[129].label).toBe('PC-130')
  })

  it('chi nhánh khác: rỗng', async () => {
    const floor = await fetchBranchFloor(createMockNetFloor(1, [{ id: 1, name: 'A', pricePerHour: 1 }], []), 2)
    expect(floor).toEqual({ zones: [], stations: [] })
  })
})

describe('chuẩn hoá kết quả SDK dạng object có tên', () => {
  it('station + session', () => {
    expect(toFloorStation(3, { zoneId: '2', state: '2', inUse: true, label: 'R-1' })).toEqual({
      deviceId: 3,
      zoneId: 2,
      label: 'R-1',
      state: 'reserved',
      inUse: true,
      addedAt: 0,
      stateAt: 0,
      pcId: '0x' + '0'.repeat(64),
    })
    expect(toFloorStation(4, { zoneId: '2', state: '4', inUse: false, label: 'R-2', addedAt: '100', stateAt: '200' })).toMatchObject({
      state: 'retired',
      addedAt: 100,
      stateAt: 200,
    })
    expect(toFloorSession(9, { account: TEO, startedAt: 1, chargedUntil: 61, lastBeat: 61, charged: '166' })).toMatchObject({
      id: 9,
      charged: 166n,
    })
  })
})

describe('playableSeconds', () => {
  it('làm tròn xuống phút', () => {
    expect(playableSeconds(1000n, 10_000)).toBe(6 * 60)
    expect(playableSeconds(165n, 10_000)).toBe(0)
    expect(playableSeconds(1n, 0)).toBe(0)
  })
})
