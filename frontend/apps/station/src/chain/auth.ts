import {
  asBigInt,
  createMockMembers,
  formatOtp,
  LOGIN_COST,
  type Member,
  type MemberLogin,
} from '@meta-platform/chain'
import { DEMO_ACCOUNTS } from '../sim/store'

/*
 * Đăng nhập máy trạm: username + mật khẩu, hoặc username + OTP do quầy cấp (docs/modules/core-user.md §4.1a, §4.3).
 * Máy sinh lại địa chỉ từ bí mật (scrypt) rồi ĐỌC chain để so — máy trạm không có ví nên không gửi giao dịch
 * (chưa mở ví phiên DelegateRegistry, OTP chưa bị xoá trên chain sau khi dùng).
 * Bản giả lập: tài khoản thử, quầy cấp OTP ngay trên màn chờ.
 */

export type StationLoginResult = { member: Member; /** Số dư ví (xu); `null` = không đọc được, dùng số dư giả lập. */ balance: number | null }

export interface StationAuth {
  readonly simulated: boolean
  /** Mô tả nguồn (chi nhánh / agent) để hiện ở màn chờ. */
  readonly source: string
  withPassword(username: string, password: string): Promise<StationLoginResult>
  withOtp(username: string, code: string): Promise<StationLoginResult>
  /** Chỉ bản giả lập: quầy cấp OTP (trả mã dạng ABCD-EFGH). */
  demoIssueOtp?(username: string): Promise<string>
}

export async function createDemoAuth(cost = LOGIN_COST): Promise<StationAuth> {
  const { desk, login } = await createMockMembers({
    cost,
    seed: DEMO_ACCOUNTS.map((a) => ({ username: a.username, password: a.password, displayName: a.name })),
  })
  return {
    simulated: true,
    source: 'giả lập',
    withPassword: async (u, p) => ({ member: await login.withPassword(u, p), balance: null }),
    withOtp: async (u, c) => ({ member: await login.withOtp(u, c), balance: null }),
    demoIssueOtp: async (u) => formatOtp((await desk.issueOtp(0, u)).code),
  }
}

/** Bản chain: `login` đọc AgentUserRegistry / DelegateRegistry, `balanceOf` đọc Ledger. */
export function createChainAuth(
  source: string,
  login: MemberLogin,
  balanceOf: (account: string) => Promise<unknown>,
): StationAuth {
  const withBalance = async (member: Member): Promise<StationLoginResult> => {
    try {
      return { member, balance: Number(asBigInt(await balanceOf(member.account))) }
    } catch {
      return { member, balance: null }
    }
  }
  return {
    simulated: false,
    source,
    withPassword: async (u, p) => withBalance(await login.withPassword(u, p)),
    withOtp: async (u, c) => withBalance(await login.withOtp(u, c)),
  }
}
