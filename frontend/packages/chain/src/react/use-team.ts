import { useMemo } from 'react'
import { toAddress } from '../address'
import { parseMemberDeployments, parseTeamDeployments } from '../config/team-addresses'
import { AgentUserRegistryContract } from '../contracts/agent-user-registry.contract'
import { CustomerDeskContract } from '../contracts/customer-desk.contract'
import { DutyContract } from '../contracts/duty.contract'
import { LedgerContract } from '../contracts/ledger.contract'
import { PaymentAccountsContract } from '../contracts/payment-accounts.contract'
import { asBigInt, unwrapNamed } from '../normalize'
import { PermissionContract } from '../contracts/permission.contract'
import { createChainMemberDesk, type MemberDesk } from '../members/members'
import { createChainTeam, type BranchTeam } from '../team/team'
import { createChainWalletDesk, type WalletDesk } from '../wallet/wallet-desk'
import { useActiveWallet } from './use-active-wallet'

/** `BranchTeam` (ca, vị trí, phân công, vào ca) cho ví đang chọn; `null` khi thiếu địa chỉ hoặc chưa có ví. */
export function useTeam(deployments: Record<string, unknown>): BranchTeam | null {
  const { data: wallet } = useActiveWallet()
  const from = wallet?.address ? toAddress(wallet.address) : ''
  const addresses = useMemo(() => parseTeamDeployments(deployments), [deployments])
  return useMemo(() => {
    if (!addresses || !from) return null
    return createChainTeam(new DutyContract(from, addresses.duty), new PermissionContract(from, addresses.permission))
  }, [addresses, from])
}

/** Quầy hội viên của agent cho ví đang chọn; `null` khi thiếu địa chỉ, chưa có ví hoặc chưa biết agent. */
export function useMemberDesk(deployments: Record<string, unknown>, agentId: number | null): MemberDesk | null {
  const { data: wallet } = useActiveWallet()
  const from = wallet?.address ? toAddress(wallet.address) : ''
  const addresses = useMemo(() => parseMemberDeployments(deployments), [deployments])
  return useMemo(() => {
    if (!addresses || !from || !agentId) return null
    return createChainMemberDesk(agentId, {
      desk: new CustomerDeskContract(from, addresses.desk),
      users: new AgentUserRegistryContract(from, addresses.users),
    })
  }, [addresses, from, agentId])
}

/** Nạp ví tại quầy qua PaymentAccounts; `null` khi thiếu `paymentProxy` hoặc chưa có ví / team. */
export function useWalletDesk(
  deployments: Record<string, unknown>,
  team: BranchTeam | null,
  actor: string | null,
): WalletDesk | null {
  const { data: wallet } = useActiveWallet()
  const from = wallet?.address ? toAddress(wallet.address) : ''
  const payment = typeof deployments.paymentProxy === 'string' ? deployments.paymentProxy.trim() : ''
  return useMemo(() => {
    if (!from || !payment || !team || !actor) return null
    return createChainWalletDesk({ actor, payments: new PaymentAccountsContract(from, toAddress(payment)), team })
  }, [from, payment, team, actor])
}

/** Đọc số dư Ledger của hội viên (xu) cho ví đang chọn; `null` khi thiếu `ledgerProxy` hoặc chưa có ví. */
export function useMemberBalance(deployments: Record<string, unknown>): ((agentId: number, account: string) => Promise<bigint>) | null {
  const { data: wallet } = useActiveWallet()
  const from = wallet?.address ? toAddress(wallet.address) : ''
  const ledger = typeof deployments.ledgerProxy === 'string' ? deployments.ledgerProxy.trim() : ''
  return useMemo(() => {
    if (!from || !ledger) return null
    const c = new LedgerContract(from, toAddress(ledger))
    return async (agentId: number, account: string) => asBigInt(unwrapNamed(await c.balanceOf(String(agentId), account), 'sum'))
  }, [from, ledger])
}
