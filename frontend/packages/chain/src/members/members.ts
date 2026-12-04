import { normalizeHexAddress } from '../address'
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
} from '../auth/login-key'
import { asNumber, asRecord, asString, unwrapValue } from '../normalize'

/*
 * Hội viên (tài khoản khách theo agent, docs/modules/core-user.md + tenant-delegate.md):
 *   - Quầy (`MemberDesk`): nhân viên đang trực, vị trí có quyền → `CustomerDesk.registerCustomer` / `issueOtp`.
 *     Mật khẩu khách nhập tại quầy chỉ dùng để sinh địa chỉ đăng nhập (scrypt), không lên chain.
 *   - Máy trạm (`MemberLogin`): kiểm username + mật khẩu hoặc username + OTP bằng cách sinh lại địa chỉ và
 *     **đọc** chain (máy trạm không có ví, không gửi giao dịch). OTP vì thế chưa bị xoá trên chain sau khi dùng.
 */

export type MemberProfile = { displayName: string; fullName: string; phone: string; birthday: string; note: string }

export type Member = {
  account: string
  username: string
  displayName: string
  status: 'active' | 'blocked'
  createdAt: number
  registeredBranch: number
}

export type RegisterInput = { username: string; password: string; profile: MemberProfile }

export type IssuedOtp = { code: string; expiresAt: number; member: Member }

export interface MemberDesk {
  readonly simulated: boolean
  register(branchId: number, input: RegisterInput): Promise<Member>
  find(username: string): Promise<Member | null>
  /** Hội viên mới nhất trước. */
  recent(limit: number): Promise<Member[]>
  issueOtp(branchId: number, username: string, ttl?: number): Promise<IssuedOtp>
}

export interface MemberLogin {
  readonly simulated: boolean
  withPassword(username: string, password: string): Promise<Member>
  withOtp(username: string, code: string): Promise<Member>
}

export const EMPTY_PROFILE: MemberProfile = { displayName: '', fullName: '', phone: '', birthday: '', note: '' }

const bytes = (s: string) => new TextEncoder().encode(s).length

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

export function validateRegister(input: RegisterInput, confirm?: string): string | null {
  return (
    validateUsername(input.username) ??
    validatePassword(input.password, input.username, input.profile.phone) ??
    (confirm !== undefined && confirm !== input.password ? 'Mật khẩu nhập lại không khớp' : null) ??
    validateProfile(input.profile)
  )
}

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

function assertOk(error: string | null) {
  if (error) throw new Error(error)
}

const ZERO = /^0x0{40}$/i
const isZero = (a: string) => !a || ZERO.test(a)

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

type UserRow = Member & { loginAddress: string }

function toUserRow(raw: unknown): UserRow {
  const u = asRecord(raw, USER_FIELDS)
  const username = asString(u.username)
  return {
    account: asString(u.account),
    loginAddress: asString(u.loginAddress),
    username,
    displayName: username,
    status: asNumber(u.status) === 2 ? 'blocked' : 'active',
    createdAt: asNumber(u.createdAt),
    registeredBranch: asNumber(u.registeredBranch),
  }
}

const strip = ({ loginAddress: _l, ...m }: UserRow): Member => m

async function readUser(users: UsersReader, agentId: number, username: string): Promise<UserRow | null> {
  const account = asString(await users.accountOf(String(agentId), normalizeUsername(username)))
  if (isZero(account)) return null
  const row = toUserRow(await users.getUser(String(agentId), account))
  try {
    const rec = asRecord(await users.getProfile(String(agentId), account), ['version', 'agentId', 'account', 'profile', 'updatedAt'])
    const name = asString(asRecord(rec.profile, ['displayName']).displayName)
    if (name) row.displayName = name
  } catch {
    // hồ sơ ở FullDB không đọc được: dùng username
  }
  return row
}

export function createChainMemberDesk(
  agentId: number,
  apis: { desk: CustomerDeskWriter; users: UsersReader },
  cost = LOGIN_COST,
  now: () => number = () => Math.floor(Date.now() / 1000),
): MemberDesk {
  return {
    simulated: false,

    async register(branchId, input) {
      assertOk(validateRegister(input))
      const username = normalizeUsername(input.username)
      if (await readUser(apis.users, agentId, username)) throw new Error(`Tên đăng nhập "${username}" đã có`)
      const { address } = await deriveLoginKey(agentId, username, input.password, cost)
      const profile = trimProfile(input.profile)
      await apis.desk.registerCustomer(String(branchId), address, username, profile)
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
      return (Array.isArray(raw) ? raw : []).map((r) => strip(toUserRow(r))).reverse()
    },

    async issueOtp(branchId, username, ttl = OTP_TTL) {
      const row = await readUser(apis.users, agentId, username)
      if (!row) throw new Error(`Không có hội viên "${normalizeUsername(username)}"`)
      if (row.status !== 'active') throw new Error(BLOCKED)
      const code = generateOtp()
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      await apis.desk.issueOtp(String(branchId), row.account, address, String(ttl))
      return { code, expiresAt: now() + ttl, member: strip(row) }
    },
  }
}

export function createChainMemberLogin(
  agentId: number,
  apis: { users: UsersReader; delegate: DelegateReader },
  cost = LOGIN_COST,
  now: () => number = () => Math.floor(Date.now() / 1000),
): MemberLogin {
  return {
    simulated: false,

    async withPassword(username, password) {
      if (validateUsername(username) || !password) throw new Error(BAD_LOGIN)
      const row = await readUser(apis.users, agentId, username)
      if (!row) throw new Error(BAD_LOGIN)
      const { address } = await deriveLoginKey(agentId, username, password, cost)
      if (normalizeHexAddress(address) !== normalizeHexAddress(row.loginAddress)) throw new Error(BAD_LOGIN)
      if (row.status !== 'active') throw new Error(BLOCKED)
      return strip(row)
    },

    async withOtp(username, code) {
      if (validateUsername(username) || !normalizeOtp(code)) throw new Error(BAD_OTP)
      const row = await readUser(apis.users, agentId, username)
      if (!row) throw new Error(BAD_OTP)
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      const otp = asRecord(await apis.delegate.otpOf(String(agentId), address), ['account', 'expiresAt'])
      const owner = asString(otp.account)
      if (isZero(owner) || normalizeHexAddress(owner) !== normalizeHexAddress(row.account)) throw new Error(BAD_OTP)
      if (asNumber(otp.expiresAt) <= now()) throw new Error(BAD_OTP)
      if (row.status !== 'active') throw new Error(BLOCKED)
      return strip(row)
    },
  }
}

// ─── Bản giả lập ────────────────────────────────────────────────────────

export type MockMemberSeed = { username: string; password: string; displayName?: string }

/**
 * Quầy + đăng nhập dùng chung một kho trong bộ nhớ (cùng luật sinh khoá như bản chain).
 * `can(branchId, bit)`: ví đang chọn có quyền nền tảng `bit` ở chi nhánh không (mặc định: có).
 */
export async function createMockMembers(opts: {
  agentId?: number
  cost?: number
  seed?: MockMemberSeed[]
  can?: (branchId: number, bit: number) => Promise<boolean> | boolean
  now?: () => number
} = {}): Promise<{ desk: MemberDesk; login: MemberLogin }> {
  const agentId = opts.agentId ?? 1
  const cost = opts.cost ?? LOGIN_COST
  const now = opts.now ?? (() => Math.floor(Date.now() / 1000))
  const can = opts.can ?? (() => true)
  const users = new Map<string, UserRow>()
  const otps = new Map<string, { account: string; expiresAt: number }>()

  const add = async (branchId: number, username: string, password: string, displayName: string) => {
    const { address } = await deriveLoginKey(agentId, username, password, cost)
    const row: UserRow = {
      account: address,
      loginAddress: address,
      username,
      displayName,
      status: 'active',
      createdAt: now(),
      registeredBranch: branchId,
    }
    users.set(username, row)
    return row
  }
  for (const s of opts.seed ?? []) await add(0, normalizeUsername(s.username), s.password, s.displayName ?? s.username)
  const requireCan = async (branchId: number, bit: number, what: string) => {
    if (!(await can(branchId, bit))) throw new Error(`Không có quyền ${what}: cần vào ca với vị trí có quyền này`)
  }

  const desk: MemberDesk = {
    simulated: true,
    async register(branchId, input) {
      assertOk(validateRegister(input))
      await requireCan(branchId, 0, 'đăng ký khách')
      const username = normalizeUsername(input.username)
      if (users.has(username)) throw new Error(`Tên đăng nhập "${username}" đã có`)
      return strip(await add(branchId, username, input.password, input.profile.displayName.trim()))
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
      const row = users.get(normalizeUsername(username))
      if (!row) throw new Error(`Không có hội viên "${normalizeUsername(username)}"`)
      const code = generateOtp()
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      otps.set(address, { account: row.account, expiresAt: now() + ttl })
      return { code, expiresAt: now() + ttl, member: strip(row) }
    },
  }

  const login: MemberLogin = {
    simulated: true,
    async withPassword(username, password) {
      const row = users.get(normalizeUsername(username))
      if (!row || !password) throw new Error(BAD_LOGIN)
      const { address } = await deriveLoginKey(agentId, username, password, cost)
      if (address !== row.loginAddress) throw new Error(BAD_LOGIN)
      return strip(row)
    },
    async withOtp(username, code) {
      const row = users.get(normalizeUsername(username))
      if (!row || !normalizeOtp(code)) throw new Error(BAD_OTP)
      const { address } = await deriveOtpKey(agentId, row.account, code, cost)
      const otp = otps.get(address)
      if (!otp || otp.account !== row.account || otp.expiresAt <= now()) throw new Error(BAD_OTP)
      otps.delete(address) // bản giả lập: dùng một lần như contract
      return strip(row)
    },
  }

  return { desk, login }
}
