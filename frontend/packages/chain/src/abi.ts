import type { AbiItem } from '@metanodejs/system-core'
import platformAccessAbiJson from '../../../../abi/PlatformAccess.json'
import agentRegistryAbiJson from '../../../../abi/AgentRegistry.json'
import branchRegistryAbiJson from '../../../../abi/BranchRegistry.json'
import agentAccessAbiJson from '../../../../abi/AgentAccess.json'
import salesSettingsAbiJson from '../../../../abi/SalesSettings.json'
import ledgerAbiJson from '../../../../abi/Ledger.json'
import historyIndexAbiJson from '../../../../abi/HistoryIndex.json'
import resourceAbiJson from '../../../../abi/Resource.json'
import netCatalogAbiJson from '../../../../abi/NetCatalog.json'
import netSessionsAbiJson from '../../../../abi/NetSessions.json'
import netActivityAbiJson from '../../../../abi/NetActivity.json'
import dutyAbiJson from '../../../../abi/Duty.json'
import permissionAbiJson from '../../../../abi/Permission.json'
import customerDeskAbiJson from '../../../../abi/CustomerDesk.json'
import paymentAccountsAbiJson from '../../../../abi/PaymentAccounts.json'
import agentUserRegistryAbiJson from '../../../../abi/AgentUserRegistry.json'
import delegateRegistryAbiJson from '../../../../abi/DelegateRegistry.json'

export type AbiParam = {
  name?: string
  type?: string
  components?: AbiParam[]
}

export type AbiEntry = {
  type?: string
  name?: string
  inputs?: AbiParam[]
  outputs?: AbiParam[]
  stateMutability?: string
}

function functionMap(abi: AbiEntry[]): Record<string, AbiItem> {
  return abi.reduce(
    (acc, item) => {
      if (item.type === 'function' && item.name) acc[item.name] = item as AbiItem
      return acc
    },
    {} as Record<string, AbiItem>,
  )
}

export const platformAccessAbi = platformAccessAbiJson as AbiEntry[]
export const agentRegistryAbi = agentRegistryAbiJson as AbiEntry[]
export const branchRegistryAbi = branchRegistryAbiJson as AbiEntry[]
export const agentAccessAbi = agentAccessAbiJson as AbiEntry[]
export const salesSettingsAbi = salesSettingsAbiJson as AbiEntry[]
export const ledgerAbi = ledgerAbiJson as AbiEntry[]
export const historyIndexAbi = historyIndexAbiJson as AbiEntry[]
export const resourceAbi = resourceAbiJson as AbiEntry[]
export const netCatalogAbi = netCatalogAbiJson as AbiEntry[]
export const netSessionsAbi = netSessionsAbiJson as AbiEntry[]
export const netActivityAbi = netActivityAbiJson as AbiEntry[]
export const dutyAbi = dutyAbiJson as AbiEntry[]
export const permissionAbi = permissionAbiJson as AbiEntry[]
export const customerDeskAbi = customerDeskAbiJson as AbiEntry[]
export const paymentAccountsAbi = paymentAccountsAbiJson as AbiEntry[]
export const agentUserRegistryAbi = agentUserRegistryAbiJson as AbiEntry[]
export const delegateRegistryAbi = delegateRegistryAbiJson as AbiEntry[]

export const platformAccessABI = functionMap(platformAccessAbi)
export const agentRegistryABI = functionMap(agentRegistryAbi)
export const branchRegistryABI = functionMap(branchRegistryAbi)
export const agentAccessABI = functionMap(agentAccessAbi)
export const salesSettingsABI = functionMap(salesSettingsAbi)
export const ledgerABI = functionMap(ledgerAbi)
export const historyIndexABI = functionMap(historyIndexAbi)
export const resourceABI = functionMap(resourceAbi)
export const netCatalogABI = functionMap(netCatalogAbi)
export const netSessionsABI = functionMap(netSessionsAbi)
export const netActivityABI = functionMap(netActivityAbi)
export const dutyABI = functionMap(dutyAbi)
export const permissionABI = functionMap(permissionAbi)
export const customerDeskABI = functionMap(customerDeskAbi)
export const paymentAccountsABI = functionMap(paymentAccountsAbi)
export const agentUserRegistryABI = functionMap(agentUserRegistryAbi)
export const delegateRegistryABI = functionMap(delegateRegistryAbi)

export const allAbis: AbiEntry[] = [
  ...platformAccessAbi,
  ...agentRegistryAbi,
  ...branchRegistryAbi,
  ...agentAccessAbi,
  ...salesSettingsAbi,
  ...ledgerAbi,
  ...historyIndexAbi,
  ...resourceAbi,
  ...netCatalogAbi,
  ...netSessionsAbi,
  ...netActivityAbi,
]