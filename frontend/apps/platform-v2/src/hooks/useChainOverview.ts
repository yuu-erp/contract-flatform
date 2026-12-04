import { useQuery } from '@tanstack/react-query'
import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import type { ChainBranch } from '@/contracts/chain-branches'
import { loadChainOverview } from '@/contracts/chain-overview'

/**
 * Period metrics (revenue, loyalty, games) for the given branches.
 * `branches` is the already-filtered list; pass `undefined` while the branch
 * directory is still loading.
 */
export function useChainOverview(
  address: string | undefined,
  timeframe: ChainTimeframe,
  branches: ChainBranch[] | undefined,
  comparePrevious = true,
) {
  return useQuery({
    queryKey: [
      'chain-overview',
      address ?? 'system',
      timeframe,
      (branches ?? []).map((branch) => branch.id).join('|'),
      comparePrevious,
    ],
    queryFn: () => loadChainOverview(address, timeframe, branches ?? [], comparePrevious),
    enabled: branches !== undefined,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
