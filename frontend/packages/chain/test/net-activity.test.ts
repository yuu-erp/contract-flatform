import { describe, expect, it } from 'vitest'
import {
  countAppRuns,
  createMockNetActivity,
  createMockNetHistory,
  decodeClosedSession,
  encodeClosedSession,
  fetchAppCatalog,
  fetchAppRuns,
  fetchClosedSessions,
  fetchInstalledApps,
  fetchRunningApps,
  fetchStationPresence,
  fetchUptimes,
  localDay,
  peakConcurrentByDay,
  sessionIntervals,
  usageByApp,
  usageByDay,
  usageByHourOfDay,
  usageByStation,
  type AppRunRecord,
  type ClosedSessionRecord,
} from '../src/net'

const TEO = '0x00000000000000000000000000000000000a11ce'
const TZ = 7 * 60 // UTC+7
/** 2026-01-05 00:00 giờ địa phương (UTC+7). */
const D0 = Date.UTC(2026, 0, 5) / 1000 - 7 * 3600
const H = 3600

function session(id: number, deviceId: number, start: number, end: number, charged = 1000n): ClosedSessionRecord {
  return {
    version: 1,
    sessionId: id,
    agentId: 1,
    branchId: 7,
    deviceId,
    account: TEO,
    startedAt: start,
    endedAt: end,
    charged,
    reason: 'customer',
    chargedSeconds: end - start,
  }
}

function run(id: number, deviceId: number, appId: number, start: number, end: number): AppRunRecord {
  return {
    version: 1,
    runId: id,
    agentId: 1,
    branchId: 7,
    deviceId,
    appId,
    sessionId: 0,
    account: '0x0000000000000000000000000000000000000000',
    startedAt: start,
    endedAt: end,
    reason: 'closed',
  }
}

describe('NetActivity: trạng thái sống', () => {
  const reader = createMockNetActivity(
    7,
    [
      { id: 1, name: 'League of Legends', category: 'MOBA', publisher: 'Riot' },
      { id: 2, name: 'Chrome', kind: 'app', active: false },
    ],
    [
      { deviceId: 11, online: true, onlineSince: 100, lastSeen: 400, installed: [1, 2], runs: [{ runId: 5, appId: 1, startedAt: 200, sessionId: 3, account: TEO }] },
      { deviceId: 12, installed: [1] },
    ],
  )

  it('hiện diện theo lô', async () => {
    const p = await fetchStationPresence(reader, [11, 12, 13])
    expect(p.get(11)).toEqual({ online: true, onlineSince: 100, lastSeen: 400, runs: 1 })
    expect(p.get(12)?.online).toBe(false)
    expect(p.get(13)).toEqual({ online: false, onlineSince: 0, lastSeen: 0, runs: 0 })
  })

  it('danh mục, ứng dụng cài, đang chạy', async () => {
    const apps = await fetchAppCatalog(reader, 7)
    expect(apps.map((a) => [a.id, a.name, a.kind, a.installs, a.active])).toEqual([
      [1, 'League of Legends', 'game', 2, true],
      [2, 'Chrome', 'app', 1, false],
    ])
    expect(await fetchInstalledApps(reader, 11)).toEqual([1, 2])
    expect(await fetchRunningApps(reader, 11)).toEqual([
      { runId: 5, deviceId: 11, appId: 1, sessionId: 3, account: TEO, startedAt: 200 },
    ])
  })
})

describe('lịch sử FullDB NET', () => {
  it('giải mã net_sessions cả bản ghi cũ (không có chargedSeconds)', () => {
    const r = session(1, 11, 100, 700)
    expect(decodeClosedSession(encodeClosedSession(r))).toEqual(r)
    const old = { ...r, chargedSeconds: null }
    expect(decodeClosedSession(encodeClosedSession(old)).chargedSeconds).toBeNull()
  })

  it('đọc theo khoảng, lọc máy / ứng dụng, phân trang', async () => {
    const sessions = Array.from({ length: 250 }, (_, i) => session(i + 1, 11 + (i % 2), D0 + i * 60, D0 + i * 60 + 30))
    const search = createMockNetHistory({
      sessions,
      appRuns: [run(1, 11, 1, D0, D0 + H), run(2, 12, 2, D0, D0 + 2 * H), run(3, 11, 1, D0 + 3 * H, D0 + 4 * H)],
      uptimes: [{ version: 1, agentId: 1, branchId: 7, deviceId: 11, onlineSince: D0, offlineAt: D0 + 5 * H, reason: 'shutdown' }],
    })
    const all = await fetchClosedSessions(search, { branchId: 7, from: D0, to: D0 + 86_400 })
    expect(all).toHaveLength(250)
    const one = await fetchClosedSessions(search, { branchId: 7, deviceId: 12, from: D0, to: D0 + 86_400 })
    expect(one).toHaveLength(125)
    expect(await fetchAppRuns(search, { branchId: 7, appId: 1, from: D0, to: D0 + 86_400 })).toHaveLength(2)
    expect(await countAppRuns(search, 7, 1)).toBe(2)
    expect((await fetchUptimes(search, { branchId: 7, from: D0, to: D0 + 86_400 }))[0].reason).toBe('shutdown')
  })
})

describe('phép cộng dashboard', () => {
  // Máy 11: 09:30–11:15; máy 12: 10:00–10:30 và 10:30–12:00 (nối tiếp); máy 13: 23:00 → 01:00 hôm sau.
  const rows = [
    session(1, 11, D0 + 9.5 * H, D0 + 11.25 * H, 3000n),
    session(2, 12, D0 + 10 * H, D0 + 10.5 * H, 500n),
    session(3, 12, D0 + 10.5 * H, D0 + 12 * H, 1500n),
    session(4, 13, D0 + 23 * H, D0 + 25 * H, 2000n),
  ]
  const iv = sessionIntervals(rows)
  const day0 = localDay(D0, TZ)

  it('giờ dùng theo giờ trong ngày (giờ địa phương)', () => {
    const h = usageByHourOfDay(iv, TZ, D0, D0 + 86_400)
    expect(h.starts[9]).toBe(1)
    expect(h.starts[10]).toBe(2)
    expect(h.starts[23]).toBe(1)
    expect(h.usageSeconds[9]).toBe(0.5 * H)
    expect(h.usageSeconds[10]).toBe(2 * H) // máy 11 + máy 12
    expect(h.usageSeconds[11]).toBe(0.25 * H + H)
    expect(h.usageSeconds[23]).toBe(H)
    expect(h.usageSeconds[0]).toBe(0) // phần sau nửa đêm nằm ngoài khoảng
    expect(h.ends[12]).toBe(1)
  })

  it('theo ngày, qua nửa đêm', () => {
    const d = usageByDay(iv, TZ, day0, day0 + 1)
    expect(d[0]).toEqual({ day: day0, usageSeconds: 1.75 * H + 2 * H + H, starts: 4, devices: 3 })
    expect(d[1]).toEqual({ day: day0 + 1, usageSeconds: H, starts: 0, devices: 1 })
  })

  it('đỉnh đồng thời: phiên nối tiếp không tính hai lần', () => {
    expect(peakConcurrentByDay(iv, TZ, day0, day0 + 1)).toEqual([2, 1])
  })

  it('theo máy', () => {
    const m = usageByStation(rows, TZ, D0, D0 + 86_400)
    expect(m.get(12)).toEqual({ usageSeconds: 2 * H, revenue: 2000n, sessions: 2, activeDays: 1 })
    expect(m.get(13)).toEqual({ usageSeconds: H, revenue: 0n, sessions: 0, activeDays: 1 })
  })

  it('theo game', () => {
    const runs = [
      run(1, 11, 1, D0 + 9 * H, D0 + 10 * H),
      run(2, 12, 1, D0 + 9 * H, D0 + 9.5 * H),
      run(3, 11, 1, D0 + 86_400 + H, D0 + 86_400 + 2 * H),
      run(4, 11, 2, D0 + H, D0 + 1.1 * H),
    ]
    const g = usageByApp(runs, TZ, D0, D0 + 2 * 86_400)
    expect(g[0]).toMatchObject({ appId: 1, plays: 3, seconds: 2.5 * H, deviceDays: 3, peakDailyDevices: 2, activeDays: 2, devices: 2 })
    expect(g[1]).toMatchObject({ appId: 2, plays: 1, deviceDays: 1 })
  })
})
