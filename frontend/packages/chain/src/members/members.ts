import { privateKeyToAccount } from 'viem/accounts'
import { checksumAddress, isAddress, normalizeHexAddress, toAddress } from '../address'
import {
  deriveLoginKey,
  deriveOtpKey,
  generateOtp,
  LOGIN_COST,
  normalizeOtp,
  normalizeUsername,
  OTP_TTL,
  validatePassword,
  validateUsername,
  type DerivedKey,
} from '../auth/login-key'
import { asNumber, asRecord, asString, unwrapValue } from '../normalize'

/*
 * Hội viên (tài khoản khách theo agent, docs/modules/core-user.md + tenant-delegate.md):
 *   - Quầy (`MemberDesk`): nhân viên đang trực, vị trí có quyền → `CustomerDesk.registerCustomer` / `issueOtp` /
 *     `resetCustomerLogin`. Mật khẩu chỉ dùng để sinh địa chỉ đăng nhập (scrypt), không lên chain.
 *     Mật khẩu mặc định = số điện thoại của khách (chỉ chữ số); khách đổi lại ở máy trạm.
 *   - Máy trạm (`MemberSession`): ví ẩn của máy (system-core `getHiddenWallet`) là ví phiên. Đăng nhập = khoá sinh từ
 *     mật khẩu / OTP ký EIP-712, ví ẩn gửi `DelegateRegistry.openSessionBySig` / `openSessionByOtp`. Đổi mật khẩu =
 *     khoá cũ ký `ChangePassword`, ví ẩn gửi `AgentUserRegistry.changePasswordBySig`. Đăng xuất = `revokeSession`.
 *   - `MemberLogin`: chỉ đọc chain để kiểm (không gửi giao dịch).
 */

export type MemberProfile = { displayName: string; fullName: string; phone: string; birthday: string; note: string }

export type Member = {
  account: string
  username: string
  displayName: string
  /** Từ hồ sơ FullDB; '' nếu không đọc được. */
  phone: string
  status: 'active' | 'blocked'
  createdAt: number
  registeredBranch: number
}

/** `password` rỗng = dùng mật khẩu mặc định (số điện thoại). */
export type RegisterInput = { username: string; password?: string; profile: MemberProfile }

export type IssuedOtp = { code: string; expiresAt: number; member: Member }

export interface MemberDesk {
  readonly simulated: boolean
  register(branchId: number, input: RegisterInput): Promise<Member>
  find(username: string): Promise<Member | null>
  /** Hội viên mới nhất trước (≤ 100). */
  recent(limit: number): Promise<Member[]>
  issueOtp(branchId: number, username: string, ttl?: number): Promise<IssuedOtp>
  /** Khách quên mật khẩu: đặt lại về mật khẩu mặc định (số điện thoại). Trả mật khẩu mới. */
  resetPassword(branchId: number, username: string): Promise<string>
}

export interface MemberLogin {
  readonly simulated: boolean
  withPassword(username: string, password: string): Promise<Member>
  withOtp(username: string, code: string): Promise<Member>
}

export type SessionLogin = {
  member: Member
  /** Đăng nhập bằng mật khẩu mặc định (số điện thoại): nhắc đổi. */
  mustChangePassword: boolean
}

export interface MemberSession {
  readonly simulated: boolean
  /** Ví phiên (ví ẩn của máy trạm). */
  readonly delegate: string
  loginWithPassword(username: string, password: string): Promise<SessionLogin>
  loginWithOtp(username: string, code: string): Promise<SessionLogin>
  changePassword(username: string, oldPassword: string, newPassword: string): Promise<void>
  logout(): Promise<void>
}

export const EMPTY_PROFILE: MemberProfile = { displayName: '', fullName: '', phone: '', birthday: '', note: '' }

const bytes = (s: string) => new TextEncoder().encode(s).length

/** Mật khẩu mặc định của khách: chữ số của số điện thoại. */
export function defaultPassword(phone: string): string {
  return phone.replace(/\D/g, '')
}

export function maskPhone(phone: string): string {
  const d = defaultPassword(phone)
  return d.length >= 7 ? `${d.slice(0, 3)}****${d.slice(-3)}` : d
}

/** Luật `AgentUserRegistry._checkProfile`. */
export function validateProfile(p: MemberProfile): string | null {
  const name = p.displayName.trim()
  if (!name || bytes(name) > 50) return 'Tên hiển thị 1–50 byte'
  if (bytes(p.fullName.trim()) > 100) return 'Họ tên tối đa 100 byte'
  if (p.phone.trim().length > 20 || !/^[0-9+\-. ()]*$/.test(p.phone.trim())) return 'Số điện thoại không hợp lệ'
  const b = p.birthday.trim()
  if (b && !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(b)) return 'Ngày sinh dạng YYYY-MM-DD'
  if (bytes(p.note.trim()) > 200) return 'Ghi chú tối đa 200 byte'
  return null
}

const NEED_PHONE = 'Cần số điện thoại (8–15 chữ số) làm mật khẩu mặc định'

export function validateRegister(input: RegisterInput, confirm?: string): string | null {
  const userErr = validateUsername(input.username)
  if (userErr) return userErr
  if (input.password) {
    const passErr = validatePassword(input.password, input.username, input.profile.phone)
    if (passErr) return passErr
    if (confirm !== undefined && confirm !== input.password) return 'Mật khẩu nhập lại không khớp'
  } else {
    const d = defaultPassword(input.profile.phone)
    if (d.length < 8 || d.length > 15) return NEED_PHONE
  }
  return validateProfile(input.profile)
}

/** Mật khẩu mới khi khách tự đổi: luật thường + không được giữ mật khẩu mặc định. */
export function validateNewPassword(password: string, username: string, phone: string, confirm?: string): string | null {
  if (phone && password === defaultPassword(phone)) return 'Mật khẩu mới phải khác số điện thoại'
  const err = validatePassword(password, username, phone)
  if (err) return err
  if (confirm !== undefined && confirm !== password) return 'Mật khẩu nhập lại không khớp'
  return null
}

const passwordOf = (input: RegisterInput) => input.password || defaultPassword(input.profile.phone)

const trimProfile = (p: MemberProfile): MemberProfile => ({
  displayName: p.displayName.trim(),
  fullName: p.fullName.trim(),
  phone: p.phone.trim(),
  birthday: p.birthday.trim(),
  note: p.note.trim(),
})

const BAD_LOGIN = 'Sai tên đăng nhập hoặc mật khẩu'
const BAD_OTP = 'OTP sai hoặc đã hết hạn'
const BLOCKED = 'Tài khoản đang bị khoá, liên hệ quầy'
const NO_PHONE = 'Hội viên chưa có số điện thoại để đặt mật khẩu mặc định'

function assertOk(error: string | null) {
  if (error) throw new Error(error)
}

const ZERO_ADDR = '0x0000000000000000000000000000000000000000'
/** SDK đôi khi trả địa chỉ 0 không có tiền tố `0x` — vẫn phải coi là rỗng, tránh `getUser(0)` revert on-chain. */
const isZero = (a: string) => {
  const raw = asString(a).trim()
  if (!raw) return true
  if (!/^0x[a-fA-F0-9]{40}$/.test(toAddress(raw))) return false
  return normalizeHexAddress(raw) === ZERO_ADDR
}
const same = (a: string, b: string) => normalizeHexAddress(a) === normalizeHexAddress(b)
const isDefault = (password: string, phone: string) => !!phone && password === defaultPassword(phone)

// ─── EIP-712 ────────────────────────────────────────────────────────────

/** Chữ ký EIP-712 (OpenSession, OtpLogin, ChangePassword) khớp `DelegateRegistry` / `AgentUserRegistry`. */
export const MEMBER_TYPES = {
  OpenSession: [
    { name: 'agentId', type: 'uint64' },
    { name: 'account', type: 'address' },
    { name: 'delegate', type: 'address' },
    { name: 'ttl', type: 'uint64' },
    { name: 'nonce', type: 'uint64' },
    { name: 'deadline', type: 'uint256' },
  ],
  OtpLogin: [
    { name: 'agentId', type: 'uint64' },
    { name: 'otp', type: 'address' },
    { name: 'delegate', type: 'address' },
    { name: 'ttl', type: 'uint64' },
    { name: 'deadline', type: 'uint256' },
  ],
  ChangePassword: [
    { name: 'agentId', type: 'uint64' },
    { name: 'account', type: 'address' },
    { name: 'newLogin', type: 'address' },
    { name: 'nonce', type: 'uint64' },
    { name: 'deadline', type: 'uint256' },
  ],
} as const

type Domain = { name: 'MetaNetDelegate' | 'MetaNetUsers'; version: '1'; chainId: number; verifyingContract: `0x${string}` }

function sign<P extends keyof typeof MEMBER_TYPES>(key: DerivedKey, domain: Domain, primaryType: P, message: Record<string, unknown>) {
  const account = privateKeyToAccount(key.privateKey)
  return (account.signTypedData as (args: unknown) => Promise<`0x${string}`>)({
    domain,
    types: { [primaryType]: MEMBER_TYPES[primaryType] },
    primaryType,
    message,
  })
}

// ─── Bản chạy trên chain ────────────────────────────────────────────────

export type UsersReader = {
  accountOf(agentId: unknown, username: unknown): Promise<unknown>
  getUser(agentId: unknown, account: unknown): Promise<unknown>
  getProfile(agentId: unknown, account: unknown): Promise<unknown>
  userCount(agentId: unknown): Promise<unknown>
  usersOf(agentId: unknown, offset: unknown, limit: unknown): Promise<unknown>
}

export type DelegateReader = { otpOf(agentId: unknown, otp: unknown): Promise<unknown> }

export type CustomerDeskWriter = {
  registerCustomer(branchId: unknown, account: unknown, username: unknown, profile: unknown): Promise<unknown>
  issueOtp(branchId: unknown, account: unknown, otp: unknown, ttl: unknown): Promise<unknown>
  resetCustomerLogin(branchId: unknown, account: unknown, newLogin: unknown): Promise<unknown>
}

export type UsersWriter = UsersReader & {
  changePasswordBySig(agentId: unknown, account: unknown, newLogin: unknown, deadline: unknown, signature: unknown): Promise<unknown>
}

export type DelegateWriter = DelegateReader & {
  nonceOf(agentId: unknown, account: unknown): Promise<unknown>
  sessionOf(agentId: unknown, delegate: unknown): Promise<unknown>
  openSessionBySig(agentId: unknown, account: unknown, delegate: unknown, ttl: unknown, deadline: unknown, signature: unknown): Promise<unknown>
  openSessionByOtp(agentId: unknown, otp: unknown, delegate: unknown, ttl: unknown, deadline: unknown, signature: unknown): Promise<unknown>
  revokeSession(agentId: unknown, delegate: unknown): Promise<unknown>
}

const USER_FIELDS = [
  'account',
  'loginAddress',
  'createdAt',
  'loginEpoch',
  'registeredBy',
  'registeredBranch',
  'status',
  'nonce',
  'profileDocId',
  'username',
] as const
const PROFILE_FIELDS = ['displayName', 'fullName', 'phone', 'birthday', 'note'] as const

type UserRow = Member & { loginAddress: string; nonce: number }

function chainAddressField(value: unknown): string {
  const raw = asString(value).trim()
  if (!raw || isZero(raw)) return raw
  return isAddress(raw) ? checksumAddress(raw) : raw
}

function toUserRow(raw: unknown): UserRow {
  const u = asRecord(raw, USER_FIELDS)
  const username = asString(u.username)
  return {
    account: chainAddressField(u.account),
    loginAddress: chainAddressField(u.loginAddress),
    nonce: asNumber(u.nonce),
    username,
    displayName: username,
    phone: '',
    status: asNumber(u.status) === 2 ? 'blocked' : 'active',
    createdAt: asNumber(u.createdAt),
    registeredBranch: asNumber(u.registeredBranch),
  }
}

const strip = ({ loginAddress: _l, nonce: _n, ...m }: UserRow): Member => m

async function withProfile(users: UsersReader, agentId: number, row: UserRow): Promise<UserRow> {
  try {
    const rec = asRecord(await users.getProfile(String(agentId), row.account), ['version', 'agentId', 'account', 'profile', 'updatedAt'])
    const p = asRecord(rec.profile, PROFILE_FIELDS)
    const name = asString(p.displayName)
    return { ...row, displayName: name || row.displayName, phone: asString(p.phone) }
  } catch {
    return row // hồ sơ ở FullDB không đọc được: dùng username
  }
}

async function readUser(users: UsersReader, agentId: number, username: string): Promise<UserRow | null> {
  const account = asString(await users.accountOf(String(agentId), normalizeUsername(username)))
  if (isZero(account)) return null
  return withProfile(users, agentId, toUserRow(await users.getUser(String(agentId), toAddress(account.trim()))))
}

export function createChainMemberDesk(
  agentId: number,
  apis: { desk: CustomerDeskWriter; users: UsersReader },
  cost = LOGIN_COST,
  now: () => number = () => Math.floor(Date.now() / 1000),
): MemberDesk {
  const need = async (username: string) => {
    const row = await readUser(apis.users, agentId, username)
    if (!row) throw new Error(`Không có hội viên "${normalizeUsername(username)}"`)
    return row
  }
  return {
    simulated: false,

    async register(branchId, input) {
      assertOk(validateRegister(input))
      const username = normalizeUsername(input.username)
      if (await readUser(apis.users, agentId, username)) throw new Error(`Tên đăng nhập "${username}" đã có`)
      const { address } = await deriveLoginKey(agentId, username, passwordOf(input), cost)
      await apis.desk.registerCustomer(String(branchId), address, username, trimProfile(input.profile))
      const row = await readUser(apis.users, agentId, username)
      if (!row) throw new Error('Không đọc lại được tài khoản sau khi đăng ký')
      return strip(row)
    },

    async find(username) {
      if (validateUsername(username)) return null
      const row = await readUser(apis.users, agentId, username)
      return row ? strip(row) : null
    },

    async recent(limit) {
      const total = asNumber(await apis.users.userCount(String(agentId)))
      const n = Math.min(limit, total, 100)
      if (n <= 0) return []
      const raw = unwrapValue(await apis.users.usersOf(String(agentId), String(total - n), String(n)))
      const rows = (Array.isArray(raw) ? raw : []).map(toUserRow)
      return (await Promise.all(rows.map((r) => withProfile(apis.users, agentId, r)))).map(strip).reverse()
    },

    async issueOtp(branchId, username, ttl = OTP_TTL) {
      const row = await need(username)
      if (row.status !== 'active') throw new Error(BLOCKED)
      const code = generateOtp()
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      await apis.desk.issueOtp(String(branchId), row.account, address, String(ttl))
      return { code, expiresAt: now() + ttl, member: strip(row) }
    },

    async resetPassword(branchId, username) {
      const row = await need(username)
      const password = defaultPassword(row.phone)
      if (password.length < 8) throw new Error(NO_PHONE)
      const { address } = await deriveLoginKey(agentId, row.username, password, cost)
      await apis.desk.resetCustomerLogin(String(branchId), row.account, address)
      return password
    },
  }
}

async function checkPassword(users: UsersReader, agentId: number, username: string, password: string, cost: number) {
  if (validateUsername(username) || !password) throw new Error(BAD_LOGIN)
  const row = await readUser(users, agentId, username)
  if (!row) throw new Error(BAD_LOGIN)
  const key = await deriveLoginKey(agentId, row.username, password, cost)
  if (!same(key.address, row.loginAddress)) throw new Error(BAD_LOGIN)
  if (row.status !== 'active') throw new Error(BLOCKED)
  return { row, key }
}

async function checkOtp(
  users: UsersReader,
  delegate: DelegateReader,
  agentId: number,
  username: string,
  code: string,
  cost: number,
  now: number,
) {
  if (validateUsername(username) || !normalizeOtp(code)) throw new Error(BAD_OTP)
  const row = await readUser(users, agentId, username)
  if (!row) throw new Error(BAD_OTP)
  const key = await deriveOtpKey(agentId, row.account, code, cost)
  const otp = asRecord(await delegate.otpOf(String(agentId), key.address), ['account', 'expiresAt'])
  const owner = asString(otp.account)
  if (isZero(owner) || !same(owner, row.account) || asNumber(otp.expiresAt) <= now) throw new Error(BAD_OTP)
  if (row.status !== 'active') throw new Error(BLOCKED)
  return { row, key }
}

export function createChainMemberLogin(
  agentId: number,
  apis: { users: UsersReader; delegate: DelegateReader },
  cost = LOGIN_COST,
  now: () => number = () => Math.floor(Date.now() / 1000),
): MemberLogin {
  return {
    simulated: false,
    withPassword: async (u, p) => strip((await checkPassword(apis.users, agentId, u, p, cost)).row),
    withOtp: async (u, c) => strip((await checkOtp(apis.users, apis.delegate, agentId, u, c, cost, now())).row),
  }
}

/** Ví phiên tối đa 24 giờ (DelegateRegistry.MAX_SESSION_TTL); máy trạm mở 12 giờ. */
export const STATION_SESSION_TTL = 12 * 3600
const SIG_WINDOW = 10 * 60

export function createChainMemberSession(opts: {
  agentId: number
  chainId: number
  /** Ví ẩn của máy trạm: người gửi giao dịch và là ví phiên. */
  delegate: string
  users: UsersWriter
  delegateRegistry: DelegateWriter
  addresses: { users: string; delegate: string }
  ttl?: number
  cost?: number
  now?: () => number
}): MemberSession {
  const { agentId, users, delegateRegistry: reg } = opts
  const cost = opts.cost ?? LOGIN_COST
  const ttl = opts.ttl ?? STATION_SESSION_TTL
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000))
  const delegate = checksumAddress(opts.delegate)
  const dDomain: Domain = {
    name: 'MetaNetDelegate',
    version: '1',
    chainId: opts.chainId,
    verifyingContract: checksumAddress(opts.addresses.delegate),
  }
  const uDomain: Domain = {
    name: 'MetaNetUsers',
    version: '1',
    chainId: opts.chainId,
    verifyingContract: checksumAddress(opts.addresses.users),
  }

  /** Máy tắt đột ngột: ví ẩn còn phiên của khách trước → `DelegateInUse`. Ví ẩn tự thu hồi trước khi mở. */
  const clearStale = async (account: string) => {
    const cur = asRecord(await reg.sessionOf(String(agentId), delegate), ['account', 'expiresAt', 'loginEpoch'])
    const owner = asString(cur.account)
    if (!isZero(owner) && !same(owner, account)) await reg.revokeSession(String(agentId), delegate)
  }

  const open = async (row: UserRow, key: DerivedKey) => {
    await clearStale(row.account)
    const nonce = asNumber(await reg.nonceOf(String(agentId), row.account))
    const deadline = now() + SIG_WINDOW
    const signature = await sign(key, dDomain, 'OpenSession', {
      agentId: BigInt(agentId),
      account: checksumAddress(row.account),
      delegate,
      ttl: BigInt(ttl),
      nonce: BigInt(nonce),
      deadline: BigInt(deadline),
    })
    await reg.openSessionBySig(String(agentId), row.account, delegate, String(ttl), String(deadline), signature)
  }

  return {
    simulated: false,
    delegate,

    async loginWithPassword(username, password) {
      const { row, key } = await checkPassword(users, agentId, username, password, cost)
      await open(row, key)
      return { member: strip(row), mustChangePassword: isDefault(password, row.phone) }
    },

    async loginWithOtp(username, code) {
      const { row, key } = await checkOtp(users, reg, agentId, username, code, cost, now())
      await clearStale(row.account)
      const deadline = now() + SIG_WINDOW
      const signature = await sign(key, dDomain, 'OtpLogin', {
        agentId: BigInt(agentId),
        otp: checksumAddress(key.address),
        delegate,
        ttl: BigInt(ttl),
        deadline: BigInt(deadline),
      })
      await reg.openSessionByOtp(String(agentId), key.address, delegate, String(ttl), String(deadline), signature)
      return { member: strip(row), mustChangePassword: false }
    },

    async changePassword(username, oldPassword, newPassword) {
      const { row, key } = await checkPassword(users, agentId, username, oldPassword, cost)
      assertOk(validateNewPassword(newPassword, row.username, row.phone))
      const next = await deriveLoginKey(agentId, row.username, newPassword, cost)
      const deadline = now() + SIG_WINDOW
      const signature = await sign(key, uDomain, 'ChangePassword', {
        agentId: BigInt(agentId),
        account: checksumAddress(row.account),
        newLogin: checksumAddress(next.address),
        nonce: BigInt(row.nonce),
        deadline: BigInt(deadline),
      })
      await users.changePasswordBySig(String(agentId), row.account, next.address, String(deadline), signature)
      // Đổi mật khẩu tăng loginEpoch → ví phiên cũ mất hiệu lực: mở lại bằng khoá mới.
      await open({ ...row, loginAddress: next.address }, next)
    },

    async logout() {
      const cur = asRecord(await reg.sessionOf(String(agentId), delegate), ['account', 'expiresAt', 'loginEpoch'])
      if (!isZero(asString(cur.account))) await reg.revokeSession(String(agentId), delegate)
    },
  }
}

// ─── Bản giả lập ────────────────────────────────────────────────────────

export type MockMemberSeed = { username: string; password: string; displayName?: string; phone?: string }

/**
 * Quầy + đăng nhập + phiên máy trạm dùng chung một kho trong bộ nhớ (cùng luật sinh khoá như bản chain).
 * `can(branchId, bit)`: ví đang chọn có quyền nền tảng `bit` ở chi nhánh không (mặc định: có).
 */
export async function createMockMembers(
  opts: {
    agentId?: number
    cost?: number
    seed?: MockMemberSeed[]
    can?: (branchId: number, bit: number) => Promise<boolean> | boolean
    now?: () => number
  } = {},
): Promise<{ desk: MemberDesk; login: MemberLogin; session: (delegate: string) => MemberSession }> {
  const agentId = opts.agentId ?? 1
  const cost = opts.cost ?? LOGIN_COST
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000))
  const can = opts.can ?? (() => true)
  const users = new Map<string, UserRow>()
  const otps = new Map<string, { account: string; expiresAt: number }>()
  const sessions = new Map<string, string>() // ví phiên → account

  const add = async (branchId: number, username: string, password: string, profile: Pick<MemberProfile, 'displayName' | 'phone'>) => {
    const { address } = await deriveLoginKey(agentId, username, password, cost)
    const row: UserRow = {
      account: address,
      loginAddress: address,
      nonce: 0,
      username,
      displayName: profile.displayName,
      phone: profile.phone,
      status: 'active',
      createdAt: now(),
      registeredBranch: branchId,
    }
    users.set(username, row)
    return row
  }
  for (const s of opts.seed ?? []) {
    await add(0, normalizeUsername(s.username), s.password, { displayName: s.displayName ?? s.username, phone: s.phone ?? '' })
  }
  const requireCan = async (branchId: number, bit: number, what: string) => {
    if (!(await can(branchId, bit))) throw new Error(`Không có quyền ${what}: cần vào ca với vị trí có quyền này`)
  }
  const need = (username: string) => {
    const row = users.get(normalizeUsername(username))
    if (!row) throw new Error(`Không có hội viên "${normalizeUsername(username)}"`)
    return row
  }
  const checkPass = async (username: string, password: string) => {
    const row = users.get(normalizeUsername(username))
    if (!row || !password) throw new Error(BAD_LOGIN)
    const { address } = await deriveLoginKey(agentId, row.username, password, cost)
    if (address !== row.loginAddress) throw new Error(BAD_LOGIN)
    if (row.status !== 'active') throw new Error(BLOCKED)
    return row
  }
  const useOtp = async (username: string, code: string) => {
    const row = users.get(normalizeUsername(username))
    if (!row || !normalizeOtp(code)) throw new Error(BAD_OTP)
    const { address } = await deriveOtpKey(agentId, row.account, code, cost)
    const otp = otps.get(address)
    if (!otp || otp.account !== row.account || otp.expiresAt <= now()) throw new Error(BAD_OTP)
    otps.delete(address) // dùng một lần như contract
    return row
  }

  const desk: MemberDesk = {
    simulated: true,
    async register(branchId, input) {
      assertOk(validateRegister(input))
      await requireCan(branchId, 0, 'đăng ký khách')
      const username = normalizeUsername(input.username)
      if (users.has(username)) throw new Error(`Tên đăng nhập "${username}" đã có`)
      return strip(await add(branchId, username, passwordOf(input), trimProfile(input.profile)))
    },
    async find(username) {
      const row = users.get(normalizeUsername(username))
      return row ? strip(row) : null
    },
    async recent(limit) {
      return [...users.values()].reverse().slice(0, limit).map(strip)
    },
    async issueOtp(branchId, username, ttl = OTP_TTL) {
      await requireCan(branchId, 2, 'cấp OTP')
      const row = need(username)
      const code = generateOtp()
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      otps.set(address, { account: row.account, expiresAt: now() + ttl })
      return { code, expiresAt: now() + ttl, member: strip(row) }
    },
    async resetPassword(branchId, username) {
      await requireCan(branchId, 3, 'đặt lại mật khẩu khách')
      const row = need(username)
      const password = defaultPassword(row.phone)
      if (password.length < 8) throw new Error(NO_PHONE)
      row.loginAddress = (await deriveLoginKey(agentId, row.username, password, cost)).address
      return password
    },
  }

  const login: MemberLogin = {
    simulated: true,
    withPassword: async (u, p) => strip(await checkPass(u, p)),
    withOtp: async (u, c) => strip(await useOtp(u, c)),
  }

  const session = (delegate: string): MemberSession => ({
    simulated: true,
    delegate,
    async loginWithPassword(username, password) {
      const row = await checkPass(username, password)
      sessions.set(delegate, row.account)
      return { member: strip(row), mustChangePassword: isDefault(password, row.phone) }
    },
    async loginWithOtp(username, code) {
      const row = await useOtp(username, code)
      sessions.set(delegate, row.account)
      return { member: strip(row), mustChangePassword: false }
    },
    async changePassword(username, oldPassword, newPassword) {
      const row = await checkPass(username, oldPassword)
      assertOk(validateNewPassword(newPassword, row.username, row.phone))
      row.loginAddress = (await deriveLoginKey(agentId, row.username, newPassword, cost)).address
      row.nonce++
    },
    async logout() {
      sessions.delete(delegate)
    },
  })

  return { desk, login, session }
}
