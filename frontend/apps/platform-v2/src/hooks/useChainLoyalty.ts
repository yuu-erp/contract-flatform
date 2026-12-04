import { useQuery } from '@tanstack/react-query'
import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import { loadChainLoyalty } from '@/contracts/chain-loyalty'
import type { ChainStore } from '@/hooks/useChainBranches'

/**
 * Raw LoyaltySystem data (daily stats, transactions, members, reward batches)
 * for the given branches. Pass `undefined` while the branch directory loads.
 * The view (metrics, charts, table) is built from it with buildChainLoyaltyView.
 */
export function useChainLoyalty(timeframe: ChainTimeframe, stores: ChainStore[] | undefined) {
  return useQuery({
    queryKey: [
      'chain-loyalty',
      timeframe,
      (stores ?? []).map((store) => `${store.id}:${store.contracts.loyalty ?? '-'}`).join('|'),
    ],
    queryFn: () => loadChainLoyalty(timeframe, stores ?? []),
    enabled: stores !== undefined,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
