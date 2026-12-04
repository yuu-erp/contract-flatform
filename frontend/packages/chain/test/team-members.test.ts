import { describe, expect, it } from 'vitest'
import { deriveLoginKey, deriveOtpKey, formatOtp, generateOtp, normalizeOtp, OTP_ALPHABET, validatePassword, validateUsername } from '../src/auth'
import { recoverTypedDataAddress } from 'viem'
import { checksumAddress } from '../src/address'
import { createChainMemberDesk, createChainMemberLogin, createChainMemberSession, createMockMembers, MEMBER_TYPES, validateRegister } from '../src/members'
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
  it('username chưa có: accountOf trả 0 không 0x thì không gọi getUser', async () => {
    let getUserCalls = 0
    const users = {
      accountOf: async () => '0'.repeat(40),
      getUser: async () => {
        getUserCalls += 1
        throw new Error('getUser must not run')
      },
      getProfile: async () => {
        throw new Error('FullDB')
      },
      userCount: async () => 0,
      usersOf: async () => [],
    }
    const desk = { registerCustomer: async () => undefined, issueOtp: async () => undefined, resetCustomerLogin: async () => undefined }
    const d = createChainMemberDesk(1, { desk, users }, COST)
    expect(await d.find('newuser')).toBeNull()
    expect(getUserCalls).toBe(0)
  })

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
      resetCustomerLogin: async () => undefined,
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

const ZERO = '0x' + '0'.repeat(40)
const HIDDEN = '0x00000000000000000000000000000000000000c1'
const HIDDEN_CS = checksumAddress(HIDDEN)

describe('mật khẩu mặc định = số điện thoại', () => {
  it('bỏ trống mật khẩu thì cần SĐT; đăng nhập SĐT bị nhắc đổi; đổi xong không vào bằng SĐT nữa', async () => {
    expect(validateRegister({ username: 'bin', profile: { ...PROFILE, phone: '' } })).toMatch(/số điện thoại/)
    expect(validateRegister({ username: 'bin', profile: PROFILE })).toBeNull()
    const { desk, session } = await createMockMembers({ cost: COST, now: () => 1000 })
    await desk.register(3, { username: 'bin', profile: { ...PROFILE, phone: '090 123 4567' } })
    expect((await desk.recent(5))[0].phone).toBe('090 123 4567')
    const s = session(HIDDEN)
    expect((await s.loginWithPassword('bin', '0901234567')).mustChangePassword).toBe(true)
    await expect(s.changePassword('bin', '0901234567', '0901234567')).rejects.toThrow('khác số điện thoại')
    await s.changePassword('bin', '0901234567', 'Xanh-la-cay-9')
    await expect(s.loginWithPassword('bin', '0901234567')).rejects.toThrow('Sai')
    expect((await s.loginWithPassword('bin', 'Xanh-la-cay-9')).mustChangePassword).toBe(false)
    expect(await desk.resetPassword(3, 'bin')).toBe('0901234567')
    expect((await s.loginWithPassword('bin', '0901234567')).mustChangePassword).toBe(true)
  })
})

describe('phiên máy trạm trên chain (ví ẩn)', () => {
  it('ký OpenSession / OtpLogin / ChangePassword đúng domain, ví ẩn gửi giao dịch', async () => {
    const pass = '0901234567'
    const key = await deriveLoginKey(9, 'bin', pass, COST)
    const user: Record<string, unknown> = { account: key.address, loginAddress: key.address, nonce: 4, status: 1, username: 'bin', createdAt: 1, registeredBranch: 3 }
    const sent: Record<string, unknown[]> = {}
    const otps = new Map<string, unknown>()
    const users = {
      accountOf: async (_a: unknown, u: unknown) => (u === 'bin' ? key.address : ZERO),
      getUser: async () => user,
      getProfile: async () => ({ profile: { displayName: 'Bin', fullName: '', phone: '0901234567', birthday: '', note: '' } }),
      userCount: async () => 1,
      usersOf: async () => [user],
      changePasswordBySig: async (...a: unknown[]) => {
        sent.change = a
        user.loginAddress = a[2]
      },
    }
    const reg = {
      otpOf: async (_a: unknown, otp: unknown) => otps.get(String(otp)) ?? { account: ZERO, expiresAt: 0 },
      nonceOf: async () => 7,
      sessionOf: async () => ({ account: sent.open ? key.address : '0x' + 'e'.repeat(40), expiresAt: 5000, loginEpoch: 0 }),
      openSessionBySig: async (...a: unknown[]) => void (sent.open = a),
      openSessionByOtp: async (...a: unknown[]) => void (sent.otp = a),
      revokeSession: async (...a: unknown[]) => void (sent.revoke = a),
    }
    const addresses = { users: '0x00000000000000000000000000000000000000d1', delegate: '0x00000000000000000000000000000000000000d2' }
    const s = createChainMemberSession({ agentId: 9, chainId: 991, delegate: HIDDEN, users, delegateRegistry: reg, addresses, cost: COST, now: () => 1000 })
    const domain = (name: string, c: string) => ({ name, version: '1', chainId: 991, verifyingContract: checksumAddress(c) })

    const r = await s.loginWithPassword('bin', pass)
    expect(sent.revoke).toEqual(['9', HIDDEN_CS]) // dọn phiên cũ của khách khác
    delete sent.revoke
    expect(r).toMatchObject({ mustChangePassword: true, member: { displayName: 'Bin', phone: '0901234567' } })
    expect(sent.open.slice(0, 5)).toEqual(['9', key.address, HIDDEN_CS, String(12 * 3600), '1600'])
    const signer = await recoverTypedDataAddress({
      domain: domain('MetaNetDelegate', addresses.delegate),
      types: { OpenSession: MEMBER_TYPES.OpenSession },
      primaryType: 'OpenSession',
      message: { agentId: 9n, account: key.address, delegate: HIDDEN_CS, ttl: 43200n, nonce: 7n, deadline: 1600n },
      signature: sent.open[5] as `0x${string}`,
    })
    expect(signer).toBe(key.address)

    await s.changePassword('bin', pass, 'Xanh-la-cay-9')
    const next = await deriveLoginKey(9, 'bin', 'Xanh-la-cay-9', COST)
    expect(sent.change.slice(0, 4)).toEqual(['9', key.address, next.address, '1600'])
    const changer = await recoverTypedDataAddress({
      domain: domain('MetaNetUsers', addresses.users),
      types: { ChangePassword: MEMBER_TYPES.ChangePassword },
      primaryType: 'ChangePassword',
      message: { agentId: 9n, account: key.address, newLogin: next.address, nonce: 4n, deadline: 1600n },
      signature: sent.change[4] as `0x${string}`,
    })
    expect(changer).toBe(key.address)
    // mở lại phiên bằng khoá mới
    const reopened = await recoverTypedDataAddress({
      domain: domain('MetaNetDelegate', addresses.delegate),
      types: { OpenSession: MEMBER_TYPES.OpenSession },
      primaryType: 'OpenSession',
      message: { agentId: 9n, account: key.address, delegate: HIDDEN_CS, ttl: 43200n, nonce: 7n, deadline: 1600n },
      signature: sent.open[5] as `0x${string}`,
    })
    expect(reopened).toBe(next.address)

    const code = generateOtp()
    const otpKey = await deriveOtpKey(9, key.address, code, COST)
    otps.set(otpKey.address, { account: key.address, expiresAt: 2000 })
    expect((await s.loginWithOtp('bin', code)).mustChangePassword).toBe(false)
    expect(sent.otp.slice(0, 5)).toEqual(['9', otpKey.address, HIDDEN_CS, '43200', '1600'])
    const otpSigner = await recoverTypedDataAddress({
      domain: domain('MetaNetDelegate', addresses.delegate),
      types: { OtpLogin: MEMBER_TYPES.OtpLogin },
      primaryType: 'OtpLogin',
      message: { agentId: 9n, otp: otpKey.address, delegate: HIDDEN_CS, ttl: 43200n, deadline: 1600n },
      signature: sent.otp[5] as `0x${string}`,
    })
    expect(otpSigner).toBe(otpKey.address)

    await s.logout()
    expect(sent.revoke).toEqual(['9', HIDDEN_CS])
  })
})
