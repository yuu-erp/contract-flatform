import { scryptAsync } from '@noble/hashes/scrypt'
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils'
import { keccak256 } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

/*
 * Ví sinh từ mật khẩu / OTP (docs/modules/core-user.md §4.1a, §4.3). Không lưu mật khẩu, OTP hay khoá ở đâu cả:
 *   khoá riêng = scrypt(bí mật, salt, N = 2^17, r = 8, p = 1, 32 byte) → địa chỉ (cách tính như mọi ví Ethereum).
 *   - Mật khẩu: salt = "meta-net:" + agentId + ":" + username (chữ thường). Địa chỉ lần đầu = `account` = `loginAddress`.
 *   - OTP:      salt = "meta-net-otp:" + agentId + ":" + account (chữ thường). Địa chỉ = `otp` ở DelegateRegistry.
 * `cost` (N) chỉ hạ trong test.
 */

export const LOGIN_COST = 2 ** 17
const SECP_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n

export type DerivedKey = { privateKey: `0x${string}`; address: `0x${string}` }

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase()
}

/** Luật `TextRules.isUsername`: 3–24 ký tự a-z, 0-9, '.', '_'; không bắt đầu bằng '.' hoặc '_'. */
export function validateUsername(username: string): string | null {
  const u = normalizeUsername(username)
  if (u.length < 3 || u.length > 24) return 'Tên đăng nhập 3–24 ký tự'
  if (!/^[a-z0-9._]+$/.test(u)) return 'Tên đăng nhập chỉ gồm a-z, 0-9, dấu chấm, gạch dưới'
  if (u[0] === '.' || u[0] === '_') return 'Tên đăng nhập không bắt đầu bằng dấu chấm / gạch dưới'
  return null
}

const COMMON = new Set([
  '12345678', '123456789', '1234567890', '11111111', '00000000', '88888888', '66666666', '12341234', '87654321',
  'password', 'password1', 'matkhau', 'matkhau1', 'matkhau123', 'qwertyui', 'qwerty123', 'abcd1234', 'abc12345',
  'iloveyou', 'admin123', 'anhyeuem', 'yeuemnhieu', '1q2w3e4r', 'zxcvbnm1',
])

/** Luật mật khẩu kiểm ở client (§4.1a): ≥ 8 ký tự, không phổ biến, không chứa username / SĐT. */
export function validatePassword(password: string, username = '', phone = ''): string | null {
  if (password.length < 8) return 'Mật khẩu tối thiểu 8 ký tự'
  if (password.length > 64) return 'Mật khẩu tối đa 64 ký tự'
  const lower = password.toLowerCase()
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return 'Mật khẩu quá phổ biến'
  const u = normalizeUsername(username)
  if (u.length >= 3 && lower.includes(u)) return 'Mật khẩu không được chứa tên đăng nhập'
  const digits = phone.replace(/\D/g, '')
  if (digits.length >= 6 && password.includes(digits.slice(-6))) return 'Mật khẩu không được chứa số điện thoại'
  return null
}

async function deriveKey(secret: string, salt: string, cost: number): Promise<DerivedKey> {
  let seed = await scryptAsync(utf8ToBytes(secret), utf8ToBytes(salt), { N: cost, r: 8, p: 1, dkLen: 32 })
  // Khoá ngoài khoảng secp256k1 (xác suất ~10^-38): băm lại với hậu tố ":i".
  for (let i = 1; BigInt('0x' + bytesToHex(seed)) === 0n || BigInt('0x' + bytesToHex(seed)) >= SECP_N; i++) {
    seed = hexToBytes(keccak256(concatBytes(seed, utf8ToBytes(`:${i}`))).slice(2))
  }
  const privateKey = `0x${bytesToHex(seed)}` as const
  return { privateKey, address: privateKeyToAccount(privateKey).address }
}

export function loginSalt(agentId: number, username: string): string {
  return `meta-net:${agentId}:${normalizeUsername(username)}`
}

/** Khoá đăng nhập từ username + mật khẩu (~0,5–1 giây, ~128 MB RAM). */
export function deriveLoginKey(agentId: number, username: string, password: string, cost = LOGIN_COST): Promise<DerivedKey> {
  return deriveKey(password, loginSalt(agentId, username), cost)
}

// ─── OTP ────────────────────────────────────────────────────────────────

/** Bỏ ký tự dễ nhầm (0/O, 1/I/L). 31^8 ≈ 8,5×10^11 mã. */
export const OTP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const OTP_LENGTH = 8
/** Hạn OTP mặc định (DelegateRegistry cho ≤ 10 phút). */
export const OTP_TTL = 5 * 60

export function generateOtp(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const out: string[] = []
  while (out.length < OTP_LENGTH) {
    for (const b of random(OTP_LENGTH * 2)) {
      if (b < 248 && out.length < OTP_LENGTH) out.push(OTP_ALPHABET[b % OTP_ALPHABET.length]!) // 248 = 31 × 8: không lệch
    }
  }
  return out.join('')
}

/** "abcd-efgh" / "ABCD EFGH" → "ABCDEFGH"; `null` nếu sai định dạng. */
export function normalizeOtp(code: string): string | null {
  const c = code.toUpperCase().replace(/[\s-]/g, '')
  if (c.length !== OTP_LENGTH) return null
  for (const ch of c) if (!OTP_ALPHABET.includes(ch)) return null
  return c
}

/** "ABCDEFGH" → "ABCD-EFGH" để đọc cho khách. */
export function formatOtp(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export function otpSalt(agentId: number, account: string): string {
  return `meta-net-otp:${agentId}:${account.toLowerCase()}`
}

export function deriveOtpKey(agentId: number, account: string, code: string, cost = LOGIN_COST): Promise<DerivedKey> {
  const c = normalizeOtp(code)
  if (!c) throw new Error('Mã OTP gồm 8 ký tự (chữ in hoa và số)')
  return deriveKey(c, otpSalt(agentId, account), cost)
}
