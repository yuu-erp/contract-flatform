import { useMemo } from 'react'
import { toAddress } from '../address'
import { parseNetDeployments } from '../config/net-addresses'
import { NetCatalogContract } from '../contracts/net-catalog.contract'
import { NetSessionsContract } from '../contracts/net-sessions.contract'
import { ResourceContract } from '../contracts/resource.contract'
import { createChainNetManager, createMockNetManager, type NetManager } from '../net/manage'
import { createStationSpecsStore } from '../net/station-specs'
import { useActiveWallet } from './use-active-wallet'

/**
 * `NetManager` cho ví đang chọn: deployments có đủ khoá NET thì gọi chain, không thì (hoặc `forceMock`) bản giả lập
 * trong bộ nhớ (giữ nguyên qua các lần render). Thông số cấu hình máy (ngoài chain) giữ ở localStorage của trình duyệt.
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
      createStationSpecsStore(typeof localStorage === 'undefined' ? undefined : localStorage),
    )
  }, [addresses, forceMock, from, mock])
}
