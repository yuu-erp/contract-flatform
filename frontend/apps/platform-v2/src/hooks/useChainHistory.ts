import { useQuery } from '@tanstack/react-query'
import { loadChainHistory } from '@/contracts/chain-history'
import type { ChainStore } from '@/hooks/useChainBranches'

/** History records of the branches in scope; `undefined` while the branch list loads. */
export function useChainHistory(stores: ChainStore[] | undefined) {
  return useQuery({
    queryKey: ['chain-history', (stores ?? []).map((store) => store.id).join('|')],
    queryFn: () => loadChainHistory(stores ?? []),
    enabled: stores !== undefined,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
