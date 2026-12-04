import { useMemo } from 'react'
import { toAddress } from '../address'
import { parseMemberDeployments, parseTeamDeployments } from '../config/team-addresses'
import { AgentUserRegistryContract } from '../contracts/agent-user-registry.contract'
import { CustomerDeskContract } from '../contracts/customer-desk.contract'
import { DutyContract } from '../contracts/duty.contract'
import { PermissionContract } from '../contracts/permission.contract'
import { createChainMemberDesk, type MemberDesk } from '../members/members'
import { createChainTeam, type BranchTeam } from '../team/team'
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
