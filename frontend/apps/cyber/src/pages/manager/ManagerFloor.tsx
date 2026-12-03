import { MANAGER_ACTOR } from '../../data/store'
import { FloorView } from '../shared/FloorView'
import { useManagerBranch } from './ManagerLayout'

export function ManagerFloor() {
  return <FloorView branchId={useManagerBranch()} actor={MANAGER_ACTOR} />
}
