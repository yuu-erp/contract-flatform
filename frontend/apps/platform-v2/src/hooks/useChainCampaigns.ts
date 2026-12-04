import { useQuery } from '@tanstack/react-query'
import { loadChainCampaigns } from '@/contracts/chain-campaigns'
import type { ChainStore } from '@/hooks/useChainBranches'

/** Loyalty campaigns of the branches in scope; `undefined` while the branch list loads. */
export function useChainCampaigns(stores: ChainStore[] | undefined) {
  return useQuery({
    queryKey: ['chain-campaigns', (stores ?? []).map((store) => store.id).join('|')],
    queryFn: () => loadChainCampaigns(stores ?? []),
    enabled: stores !== undefined,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
