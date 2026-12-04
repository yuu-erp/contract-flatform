import { describe, expect, it } from 'vitest'
import { deriveLoginKey, deriveOtpKey, formatOtp, generateOtp, normalizeOtp, OTP_ALPHABET, validatePassword, validateUsername } from '../src/auth'
import { createChainMemberDesk, createChainMemberLogin, createMockMembers } from '../src/members'
import { createChainTeam, createMockTeam, permLabels, toggleBit, validateMasks, type DutyWriter, type PermissionWriter } from '../src/team'

const COST = 2 ** 4
const ME = '0x00000000000000000000000000000000000000a1'
const BOSS = '0x00000000000000000000000000000000000000b1'

describe('khoá đăng nhập / OTP', () => {
  it('cố định theo agent + username, khác mật khẩu thì khác địa chỉ', async () => {
    const a = await deriveLoginKey(1, 'Teo', 'mk-bi-mat-1', COST)
    expect((await deriveLoginKey(1, ' teo ', 'mk-bi-mat-1', COST)).address).toBe(a.address)
    expect((await deriveLoginKey(2, 'teo', 'mk-bi-mat-1', COST)).address).not.toBe(a.address)
    expect((await deriveLoginKey(1, 'teo', 'mk-bi-mat-2', COST)).address).not.toBe(a.address)
  })

  it('OTP 8 ký tự trong bảng chữ, nhập có gạch / chữ thường vẫn nhận', async () => {
    const code = generateOtp()
    expect(code).toHaveLength(8)
    for (const c of code) expect(OTP_ALPHABET).toContain(c)
    expect(normalizeOtp(formatOtp(code).toLowerCase())).toBe(code)
    expect(normalizeOtp('ABC0O1IL')).toBeNull()
    const a = await deriveOtpKey(1, ME, code, COST)
    expect((await deriveOtpKey(1, ME.toUpperCase().replace('0X', '0x'), formatOtp(code), COST)).address).toBe(a.address)
  })

  it('luật username / mật khẩu', () => {
    expect(validateUsername('teo')).toBeNull()
    expect(validateUsername('_teo')).toBeTruthy()
    expect(validateUsername('te')).toBeTruthy()
    expect(validatePassword('12345678')).toMatch(/phổ biến/)
    expect(validatePassword('teo12345678', 'teo')).toMatch(/tên đăng nhập/)
    expect(validatePassword('Xanh-la-cay-9')).toBeNull()
  })
})

describe('danh mục quyền', () => {
  it('chặn bit chỉ Manager', () => {
    const m = toggleBit(toggleBit({}, 0, 0, true), 1, 0, true)
    expect(validateMasks(m)).toBeNull()
    expect(permLabels(m)).toEqual(['Đăng ký khách', 'Mở máy cho khách'])
    expect(validateMasks(toggleBit(m, 0, 8, true))).toMatch(/chỉ dành cho Manager/)
  })
})

describe('createMockTeam', () => {
  it('ca → vị trí → xếp nhân viên → vào ca thì có quyền', async () => {
    let me = ME
    const t = createMockTeam(() => me, [BOSS], () => 1000)
    const shift = await t.createShift(3, { name: 'Ca sáng', startMin: 360, endMin: 840, weekdays: 0x7f })
    const pos = await t.createPosition(3, 'Thu ngân', toggleBit({}, 0, 0, true))
    await expect(t.createPosition(3, 'Sai', toggleBit({}, 0, 9, true))).rejects.toThrow('Manager')
    await t.setAssignments(3, ME, [{ shiftId: shift, positionId: pos }])
    expect(await t.can(3, ME, 0, 0)).toBe(false)
    await t.checkIn(3, shift, pos)
    expect(await t.duty(3, ME)).toMatchObject({ shiftId: shift, positionId: pos })
    expect(await t.can(3, ME, 0, 0)).toBe(true)
    expect(await t.can(3, ME, 0, 2)).toBe(false)
    expect(await t.can(3, BOSS, 0, 9)).toBe(true)
    await t.checkOut(3)
    expect(await t.can(3, ME, 0, 0)).toBe(false)
    me = BOSS
    await expect(t.checkIn(3, shift, pos)).rejects.toThrow('Chưa được xếp')
  })
})

describe('createChainTeam', () => {
  it('gửi tham số dạng chuỗi, đọc lại id', async () => {
    const calls: unknown[][] = []
    const rec = (name: string, ret: unknown = null) => async (...a: unknown[]) => (calls.push([name, ...a]), ret)
    const duty = {
      shiftsOf: async () => [5],
      getShift: async () => ({ branchId: 3, startMin: 360, endMin: 840, weekdays: 127, active: true, name: 'Sáng' }),
      createShift: rec('createShift'),
      updateShift: rec('updateShift'),
      setShiftActive: rec('setShiftActive'),
      assignmentsOf: async () => [{ shiftId: 5, positionId: 7 }],
      setAssignments: rec('setAssignments'),
      activeSessionOf: async () => ({ active: true, s: { shiftId: 5, positionId: 7, startedAt: 1, scheduledEnd: 2, hardEnd: 9999 } }),
      checkIn: rec('checkIn'),
      checkOut: rec('checkOut'),
    } satisfies DutyWriter
    const permission = {
      positionsOf: async () => [7],
      getPosition: async () => ({ branchId: 3, active: true, name: 'Thu ngân' }),
      permsOf: async (_p: unknown, m: unknown) => (m === '0' ? '5' : '0'),
      createPosition: rec('createPosition'),
      setPositionPerms: rec('setPositionPerms'),
      setPositionActive: rec('setPositionActive'),
      can: async () => true,
    } satisfies PermissionWriter
    const t = createChainTeam(duty, permission, () => 100)
    expect(await t.createShift(3, { name: ' Sáng ', startMin: 360, endMin: 840, weekdays: 127 })).toBe(5)
    expect(await t.positions(3)).toEqual([{ id: 7, name: 'Thu ngân', active: true, perms: { 0: 5n } }])
    expect(await t.createPosition(3, 'Thu ngân', { 0: 5n, 1: 0n })).toBe(7)
    await t.setPositionPerms(7, { 0: 5n, 1: 1n })
    await t.setAssignments(3, ME, [{ shiftId: 5, positionId: 7 }])
    expect(await t.duty(3, ME)).toMatchObject({ shiftId: 5, positionId: 7 })
    await t.checkIn(3, 5, 7)
    expect(calls).toEqual([
      ['createShift', '3', 'Sáng', '360', '840', '127'],
      ['createPosition', '3', 'Thu ngân', ['0'], ['5']],
      ['setPositionPerms', '7', '1', '1'],
      ['setAssignments', '3', ME, [{ shiftId: '5', positionId: '7' }]],
      ['checkIn', '3', '5', '7', '0'],
    ])
  })
})

const PROFILE = { displayName: 'Tèo', fullName: '', phone: '0901234567', birthday: '', note: '' }

describe('createMockMembers', () => {
  it('quầy tạo hội viên → máy trạm đăng nhập mật khẩu / OTP một lần', async () => {
    let allowed = true
    const { desk, login } = await createMockMembers({ cost: COST, can: () => allowed, now: () => 1000 })
    const m = await desk.register(3, { username: 'Teo', password: 'Xanh-la-cay-9', profile: PROFILE })
    expect(m).toMatchObject({ username: 'teo', displayName: 'Tèo', status: 'active', registeredBranch: 3 })
    await expect(desk.register(3, { username: 'teo', password: 'Xanh-la-cay-9', profile: PROFILE })).rejects.toThrow('đã có')
    expect((await login.withPassword('TEO', 'Xanh-la-cay-9')).account).toBe(m.account)
    await expect(login.withPassword('teo', 'sai-mat-khau')).rejects.toThrow('Sai tên đăng nhập')
    const otp = await desk.issueOtp(3, 'teo')
    expect((await login.withOtp('teo', formatOtp(otp.code))).account).toBe(m.account)
    await expect(login.withOtp('teo', otp.code)).rejects.toThrow('OTP')
    allowed = false
    await expect(desk.issueOtp(3, 'teo')).rejects.toThrow('cấp OTP')
  })
})

describe('bản chain hội viên', () => {
  it('đăng ký gửi địa chỉ sinh từ mật khẩu; máy trạm kiểm bằng cách đọc', async () => {
    const store = new Map<string, Record<string, unknown>>()
    const otps = new Map<string, unknown>()
    const calls: unknown[][] = []
    const users = {
      accountOf: async (_a: unknown, u: unknown) => (store.get(String(u))?.account as string) ?? '0x' + '0'.repeat(40),
      getUser: async (_a: unknown, acc: unknown) => [...store.values()].find((r) => r.account === acc),
      getProfile: async () => {
        throw new Error('FullDB')
      },
      userCount: async () => store.size,
      usersOf: async () => [...store.values()],
    }
    const desk = {
      registerCustomer: async (b: unknown, account: unknown, username: unknown, profile: unknown) => {
        calls.push(['registerCustomer', b, username, profile])
        store.set(String(username), { account, loginAddress: account, createdAt: 1, status: 1, registeredBranch: 3, username })
      },
      issueOtp: async (b: unknown, account: unknown, otp: unknown, ttl: unknown) => {
        calls.push(['issueOtp', b, ttl])
        otps.set(String(otp), { account, expiresAt: 2000 })
      },
    }
    const delegate = { otpOf: async (_a: unknown, otp: unknown) => otps.get(String(otp)) ?? { account: '0x' + '0'.repeat(40), expiresAt: 0 } }
    const d = createChainMemberDesk(9, { desk, users }, COST, () => 1000)
    const l = createChainMemberLogin(9, { users, delegate }, COST, () => 1000)
    const m = await d.register(3, { username: 'tun', password: 'Xanh-la-cay-9', profile: PROFILE })
    expect(m.account).toBe((await deriveLoginKey(9, 'tun', 'Xanh-la-cay-9', COST)).address)
    expect(calls[0]).toEqual(['registerCustomer', '3', 'tun', PROFILE])
    expect((await l.withPassword('tun', 'Xanh-la-cay-9')).username).toBe('tun')
    await expect(l.withPassword('tun', 'Xanh-la-cay-0')).rejects.toThrow()
    const otp = await d.issueOtp(3, 'tun')
    expect(calls[1]).toEqual(['issueOtp', '3', '300'])
    expect((await l.withOtp('tun', otp.code)).account).toBe(m.account)
    expect((await d.recent(5)).map((x) => x.username)).toEqual(['tun'])
  })
})
