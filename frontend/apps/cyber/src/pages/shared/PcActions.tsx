import { useState, type ReactNode } from 'react'
import { useCyber, type Actor } from '../../data/store'
import type { Pc } from '../../data/types'
import type { PcCardActions } from '../../domain'
import { MovePcDialog, OpenPcDialog, OrderDialog, TopupDialog } from './Flows'

type Open = { kind: 'open'; pcId?: string } | { kind: 'move'; pcId: string } | { kind: 'topup'; memberId?: string } | { kind: 'order'; pcId?: string } | null

/**
 * Nối nút trên thẻ máy với kho + hộp thoại. `canMaintain` = có quyền NET 4 (bảo trì).
 * Trả `actionsFor(pc)` cho PcDetailCard, `open(...)` cho nút nhanh, và `dialogs` để đặt trong cây.
 */
export function usePcActions(branchId: string, actor: Actor, { canMaintain = true, disabled = false }: { canMaintain?: boolean; disabled?: boolean } = {}) {
  const { actions } = useCyber()
  const [dlg, setDlg] = useState<Open>(null)
  const close = () => setDlg(null)
  const actionsFor = (pc: Pc): PcCardActions =>
    disabled
      ? {}
      : {
          onOpen: () => setDlg({ kind: 'open', pcId: pc.id }),
          onStop: () => actions.stopPc(branchId, pc.id, actor),
          onMove: () => setDlg({ kind: 'move', pcId: pc.id }),
          onTopup: () => setDlg({ kind: 'topup', memberId: pc.session?.member.id }),
          onOrder: () => setDlg({ kind: 'order', pcId: pc.id }),
          onClearHelp: () => actions.clearHelp(branchId, pc.id),
          onSetState: (s) => actions.setPcState(branchId, pc.id, s, actor),
          noMaintenance: !canMaintain,
        }
  let dialogs: ReactNode = null
  if (dlg?.kind === 'open') dialogs = <OpenPcDialog branchId={branchId} pcId={dlg.pcId} actor={actor} onClose={close} />
  if (dlg?.kind === 'move') dialogs = <MovePcDialog branchId={branchId} fromId={dlg.pcId} actor={actor} onClose={close} />
  if (dlg?.kind === 'topup') dialogs = <TopupDialog branchId={branchId} actor={actor} memberId={dlg.memberId} onClose={close} />
  if (dlg?.kind === 'order') dialogs = <OrderDialog branchId={branchId} pcId={dlg.pcId} onClose={close} />
  return { actionsFor, open: setDlg, dialogs }
}
