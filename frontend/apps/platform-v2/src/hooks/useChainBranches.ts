import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { type ChainBranch, type InactiveBranch, loadBranchDirectory } from '@/contracts/chain-branches'
import {
  type ResolvedBranchAddress,
  resolveBranchAddress,
  reverseGeocode,
} from '@/contracts/branch-geocode'

export type ChainStore = ChainBranch & { resolved: ResolvedBranchAddress }

const NO_BRANCHES: ChainBranch[] = []
const NO_INACTIVE: InactiveBranch[] = []

/**
 * All active branches on chain, with a display address resolved from lat/lng.
 * `onlyAgent`: keep that agent's branches only (an agent wallet sees its own).
 */
export function useChainBranches(address: string | undefined, onlyAgent?: string) {
  const directory = useQuery({
    queryKey: ['chain-branch-directory', address ?? 'system'],
    queryFn: () => loadBranchDirectory(address),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const agent = onlyAgent?.toLowerCase()
  const branches = useMemo(() => {
    const all = directory.data?.branches ?? NO_BRANCHES
    return agent ? all.filter((branch) => branch.agent.toLowerCase() === agent) : all
  }, [directory.data, agent])
  const inactive = useMemo(() => {
    const all = directory.data?.inactive ?? NO_INACTIVE
    return agent ? all.filter((branch) => branch.agent.toLowerCase() === agent) : all
  }, [directory.data, agent])
  const geocodes = useQueries({
    queries: branches.map((branch) => ({
      queryKey: ['branch-geocode', branch.coords?.lat, branch.coords?.lng],
      queryFn: () => (branch.coords ? reverseGeocode(branch.coords) : Promise.resolve(null)),
      enabled: branch.coords != null && (branch.coordStatus === 'ok' || branch.coordStatus === 'repaired'),
      staleTime: Infinity,
      gcTime: Infinity,
      retry: 1,
      refetchOnWindowFocus: false,
    })),
  })

  const geocodeKey = geocodes.map((query) => query.dataUpdatedAt).join(',')
  const stores = useMemo<ChainStore[]>(
    () =>
      branches.map((branch, index) => ({
        ...branch,
        resolved: resolveBranchAddress(branch, geocodes[index]?.data),
      })),
    // geocodes array identity changes every render; key on its update stamps.
    [branches, geocodeKey],
  )

  return {
    stores,
    /** Turned-off branches (churn); empty while loading. */
    inactive,
    isLoading: directory.isLoading,
    isError: directory.isError,
    error: directory.error,
  }
}
