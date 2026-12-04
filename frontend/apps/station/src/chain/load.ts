import { FiaiSDK } from '@metanodejs/fiai-sdk'
import { getHiddenWallet } from '@metanodejs/system-core'
import {
  AgentUserRegistryContract,
  BranchRegistryApi,
  BranchRegistryContract,
  createChainMemberSession,
  isAddress,
  DelegateRegistryContract,
  LedgerContract,
  normalizeDomain,
  toAddress,
  unwrapNamed,
  parseMemberDeployments,
  parsePlatformDeployments,
} from '@meta-platform/chain'
import { createChainAuth, createDemoAuth, type StationAuth } from './auth'
import { deploymentsMissing, stationDeployments } from './deployments'
import { stationEnv } from './env'

/** Đọc cấu hình chi nhánh trước khi có ví ẩn: địa chỉ 0 làm `from`. */
const READER = '0x0000000000000000000000000000000000000000'

/** Ví ẩn của máy trạm (system-core): người gửi giao dịch và là ví phiên uỷ quyền của khách. */
async function hiddenWallet(): Promise<string> {
  const w = await getHiddenWallet()
  const address = toAddress(String(w?.address ?? ''))
  if (!isAddress(address)) throw new Error('Không lấy được ví ẩn của máy trạm (getHiddenWallet)')
  return address
}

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
  const hidden = await hiddenWallet()
  const session = createChainMemberSession({
    agentId,
    chainId: stationEnv.chainId,
    delegate: hidden,
    users: new AgentUserRegistryContract(hidden, members.users),
    delegateRegistry: new DelegateRegistryContract(hidden, members.delegate),
    addresses: { users: members.users, delegate: members.delegate },
  })
  const ledger = new LedgerContract(hidden, platform.ledger)
  return createChainAuth(`${domain} · chi nhánh #${branchId} · agent #${agentId}`, session, async (account) =>
    unwrapNamed(await ledger.balanceOf(String(agentId), account), 'sum'),
  )
}
