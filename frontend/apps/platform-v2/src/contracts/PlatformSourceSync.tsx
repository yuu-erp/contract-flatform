import { useContracts } from '@meta-platform/chain'
import type { PropsWithChildren } from 'react'
import { setPlatformSource } from '@/contracts/platform-source'

/**
 * Đưa bộ contract hiện tại (thật hoặc giả lập) cho các hàm load* của dashboard.
 * Gán ngay trong render (không đổi state, gọi lại vô hại) để query đầu tiên đã có nguồn.
 */
export function PlatformSourceSync({ children }: PropsWithChildren) {
  const contracts = useContracts()
  setPlatformSource(contracts ?? null)
  return children
}
