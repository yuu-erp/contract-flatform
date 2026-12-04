import { useMemo } from 'react'
import { toAddress } from '../address'
import { parseNetDeployments } from '../config/net-addresses'
import { NetCatalogContract } from '../contracts/net-catalog.contract'
import { NetSessionsContract } from '../contracts/net-sessions.contract'
import { ResourceContract } from '../contracts/resource.contract'
import { createChainNetManager, createMockNetManager, type NetManager } from '../net/manage'
import { useActiveWallet } from './use-active-wallet'

/**
 * `NetManager` cho ví đang chọn.
 * - `forceMock` (VITE_NET_MOCK=1): bản giả lập trong bộ nhớ.
 * - Thiếu khoá NET trong deployments và không force mock: `null` (UI báo deploy, không giả vờ ghi chain).
 * - Đủ địa chỉ + ví: gọi contract thật.
 */
export function useNetManager(deployments: Record<string, unknown>, forceMock = false): NetManager | null {
  const { data: wallet } = useActiveWallet()
  const from = wallet?.address ? toAddress(wallet.address) : ''
  const addresses = useMemo(() => (forceMock ? null : parseNetDeployments(deployments)), [deployments, forceMock])
  const mock = useMemo(() => createMockNetManager(), [])

  return useMemo(() => {
    if (forceMock) return mock
    if (!addresses) return null
    if (!from) return null
    return createChainNetManager(
      new NetCatalogContract(from, addresses.netCatalog),
      new ResourceContract(from, addresses.resource),
      new NetSessionsContract(from, addresses.netSessions),
    )
  }, [addresses, forceMock, from, mock])
}
