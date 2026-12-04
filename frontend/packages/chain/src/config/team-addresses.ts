import { toAddress } from '../address'

/*
 * Địa chỉ đội ngũ (Duty, Permission — T2) và hội viên (AgentUserRegistry, DelegateRegistry — T1; CustomerDesk — T2)
 * trong JSON deployments. Tách riêng như NET: thiếu thì phần đó chạy giả lập, nền tảng vẫn dựng được.
 */

export type TeamAddresses = { duty: string; permission: string }
export type MemberAddresses = { users: string; delegate: string; desk: string }

const TEAM_KEYS = ['dutyProxy', 'permissionProxy'] as const
const MEMBER_KEYS = ['usersProxy', 'delegateProxy', 'deskProxy'] as const

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export function missingTeamKeys(data: Record<string, unknown>): string[] {
  return TEAM_KEYS.filter((k) => !str(data[k]))
}

export function missingMemberKeys(data: Record<string, unknown>): string[] {
  return MEMBER_KEYS.filter((k) => !str(data[k]))
}

export function parseTeamDeployments(data: Record<string, unknown>): TeamAddresses | null {
  if (missingTeamKeys(data).length) return null
  return { duty: toAddress(str(data.dutyProxy)), permission: toAddress(str(data.permissionProxy)) }
}

export function parseMemberDeployments(data: Record<string, unknown>): MemberAddresses | null {
  if (missingMemberKeys(data).length) return null
  return {
    users: toAddress(str(data.usersProxy)),
    delegate: toAddress(str(data.delegateProxy)),
    desk: toAddress(str(data.deskProxy)),
  }
}

/** PaymentAccounts (T2, poster nạp xu) — `make deploy-payment`. */
export function missingPaymentKeys(data: Record<string, unknown>): string[] {
  return str(data.paymentProxy) ? [] : ['paymentProxy']
}
