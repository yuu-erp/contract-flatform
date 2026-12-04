import { useQuery } from '@tanstack/react-query'
import { loadBranchPeople } from '@/contracts/chain-branches'

/** Managers / co-owners of one chain branch; idle when no branch is selected. */
export function useBranchPeople(
  address: string | undefined,
  branch: { agent: string; branchId: string } | null,
) {
  return useQuery({
    queryKey: ['branch-people', address ?? 'system', branch?.agent, branch?.branchId],
    queryFn: () => loadBranchPeople(address, branch!.agent, branch!.branchId),
    enabled: branch != null,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
