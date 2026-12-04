import {
  asBigInt,
  createMockMembers,
  formatOtp,
  LOGIN_COST,
  type Member,
  type MemberSession,
} from '@meta-platform/chain'
import { DEMO_ACCOUNTS } from '../sim/store'

/*
 * Đăng nhập máy trạm: username + mật khẩu, hoặc username + OTP do quầy cấp (docs/modules/core-user.md §4.1a, §4.3).
 * Ví ẩn của máy (system-core `getHiddenWallet`) là ví phiên: máy sinh khoá từ bí mật (scrypt), khoá đó ký EIP-712,
 * ví ẩn gửi `DelegateRegistry.openSessionBySig` / `openSessionByOtp` để được uỷ quyền thay khách.
 * Trong phiên, khách đổi mật khẩu (`AgentUserRegistry.changePasswordBySig`); đóng phiên thì ví ẩn `revokeSession`.
 * Bản giả lập: tài khoản thử, quầy cấp OTP ngay trên màn chờ.
 */

export type StationLoginResult = {
  member: Member
  /** Số dư ví (xu); `null` = không đọc được, dùng số dư giả lập. */
  balance: number | null
  /** Vào bằng mật khẩu mặc định (số điện thoại): nhắc đổi. */
  mustChangePassword: boolean
}

export interface StationAuth {
  readonly simulated: boolean
  /** Mô tả nguồn (chi nhánh / agent) để hiện ở màn chờ. */
  readonly source: string
  /** Ví phiên của máy (ví ẩn). */
  readonly delegate: string
  withPassword(username: string, password: string): Promise<StationLoginResult>
  withOtp(username: string, code: string): Promise<StationLoginResult>
  changePassword(username: string, oldPassword: string, newPassword: string): Promise<void>
  /** Thu hồi uỷ quyền của ví ẩn (đóng phiên). */
  logout(): Promise<void>
  /** Chỉ bản giả lập: quầy cấp OTP (trả mã dạng ABCD-EFGH). */
  demoIssueOtp?(username: string): Promise<string>
}

/** Ví ẩn giả của máy trạm demo. */
export const DEMO_HIDDEN_WALLET = '0x00000000000000000000000000000000000c0001'

export async function createDemoAuth(cost = LOGIN_COST): Promise<StationAuth> {
  const { desk, session } = await createMockMembers({
    cost,
    seed: DEMO_ACCOUNTS.map((a) => ({ username: a.username, password: a.password, displayName: a.name, phone: a.phone })),
  })
  const s = session(DEMO_HIDDEN_WALLET)
  return {
    simulated: true,
    source: 'giả lập',
    delegate: s.delegate,
    withPassword: async (u, p) => ({ ...(await s.loginWithPassword(u, p)), balance: null }),
    withOtp: async (u, c) => ({ ...(await s.loginWithOtp(u, c)), balance: null }),
    changePassword: (u, o, n) => s.changePassword(u, o, n),
    logout: () => s.logout(),
    demoIssueOtp: async (u) => formatOtp((await desk.issueOtp(0, u)).code),
  }
}

/** Bản chain: `session` mở / đóng phiên bằng ví ẩn, `balanceOf` đọc Ledger. */
export function createChainAuth(source: string, session: MemberSession, balanceOf: (account: string) => Promise<unknown>): StationAuth {
  const withBalance = async (r: { member: Member; mustChangePassword: boolean }): Promise<StationLoginResult> => {
    try {
      return { ...r, balance: Number(asBigInt(await balanceOf(r.member.account))) }
    } catch {
      return { ...r, balance: null }
    }
  }
  return {
    simulated: false,
    source,
    delegate: session.delegate,
    withPassword: async (u, p) => withBalance(await session.loginWithPassword(u, p)),
    withOtp: async (u, c) => withBalance(await session.loginWithOtp(u, c)),
    changePassword: (u, o, n) => session.changePassword(u, o, n),
    logout: () => session.logout(),
  }
}
