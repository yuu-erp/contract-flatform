import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ChainAnalytics } from '@/contracts/chain-analytics'
import type { ChainTimeframe } from '@/components/dashboard/mock-data'
import { loadChainAnalytics, loadUsageByDay } from '@/contracts/chain-analytics'
import type { ChainStore } from '@/hooks/useChainBranches'

/**
 * Per-branch analytics for the detail pages. `stores` is the already-filtered
 * branch list; `undefined` while the branch directory is loading (query waits).
 */
export function useChainAnalytics(
  stores: ChainStore[] | undefined,
  timeframe: ChainTimeframe,
  comparePrevious = true,
) {
  // Geocoding resolves after the query starts: always show the latest store record
  // (region, address) instead of the one captured when the reads began.
  const select = useCallback(
    (data: ChainAnalytics): ChainAnalytics => {
      const latest = new Map((stores ?? []).map((store) => [store.id, store]))
      return {
        ...data,
        branches: data.branches.map((branch) => ({
          ...branch,
          store: latest.get(branch.store.id) ?? branch.store,
        })),
      }
    },
    [stores],
  )
  return useQuery({
    queryKey: [
      'chain-analytics',
      timeframe,
      (stores ?? []).map((store) => store.id).join('|'),
      comparePrevious,
    ],
    queryFn: () => loadChainAnalytics(stores ?? [], timeframe, comparePrevious),
    select,
    enabled: stores !== undefined,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

export function useChainUsageByDay(stores: ChainStore[] | undefined, timeframe: ChainTimeframe) {
  return useQuery({
    queryKey: ['chain-usage-by-day', timeframe, (stores ?? []).map((store) => store.id).join('|')],
    queryFn: () => loadUsageByDay(stores ?? [], timeframe),
    enabled: stores !== undefined,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
