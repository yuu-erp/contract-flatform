import { FiaiSDK } from '@metanodejs/fiai-sdk'
import {
  AgentUserRegistryContract,
  BranchRegistryApi,
  BranchRegistryContract,
  createChainMemberLogin,
  DelegateRegistryContract,
  LedgerContract,
  normalizeDomain,
  parseMemberDeployments,
  parsePlatformDeployments,
} from '@meta-platform/chain'
import { createChainAuth, createDemoAuth, type StationAuth } from './auth'
import { deploymentsMissing, stationDeployments } from './deployments'
import { stationEnv } from './env'

/** Máy trạm không có ví: đọc chain bằng địa chỉ 0 làm `from`. */
const READER = '0x0000000000000000000000000000000000000000'

/** Có VITE_BRANCH_DOMAIN thì đăng nhập qua chain, không thì giả lập. Lỗi cấu hình ném ra để màn chờ báo. */
export async function loadStationAuth(): Promise<StationAuth> {
  // giả lập: scrypt nhẹ hơn để màn chờ sẵn sàng nhanh (3 tài khoản thử)
  if (!stationEnv.branchDomain) return createDemoAuth(2 ** 14)
  if (deploymentsMissing) throw new Error(deploymentsMissing)
  const platform = parsePlatformDeployments(stationDeployments)
  const members = parseMemberDeployments(stationDeployments)
  if (!members) throw new Error('Deployments chưa có usersProxy / delegateProxy / deskProxy (make deploy-users)')
  await FiaiSDK.init({ basePath: '' })
  const domain = normalizeDomain(stationEnv.branchDomain)
  const branches = new BranchRegistryApi(new BranchRegistryContract(READER, platform.branches))
  const branchId = await branches.branchByDomain(domain)
  if (!branchId) throw new Error(`Domain "${domain}" chưa gắn chi nhánh nào`)
  const { agentId } = await branches.getBranch(branchId)
  const login = createChainMemberLogin(agentId, {
    users: new AgentUserRegistryContract(READER, members.users),
    delegate: new DelegateRegistryContract(READER, members.delegate),
  })
  const ledger = new LedgerContract(READER, platform.ledger)
  return createChainAuth(`${domain} · chi nhánh #${branchId} · agent #${agentId}`, login, (account) =>
    ledger.balanceOf(String(agentId), account),
  )
}
