import { useActiveWallet, useConnectWallet } from '@meta-platform/chain'
import { isPreviewMock } from '@/preview/env'
import { usePreviewWallet, type PreviewRole } from '@/preview/PreviewBootstrap'

/** Ví đang chọn (bản connect-wallet dùng cùng khoá query `activeWallet` với @meta-platform/chain). */
export function useGetActiveWallet() {
  return useActiveWallet()
}

const PREVIEW_CYCLE: PreviewRole[] = ['owner', 'admin', 'pending', 'none']

/** Xem trước: "Đổi ví" lần lượt chuyển Owner → Admin → Chờ nhận owner → Ví không quyền. */
function usePreviewSwitch() {
  const { role, setRole } = usePreviewWallet()
  return {
    isPending: false,
    mutate: () => setRole(PREVIEW_CYCLE[(PREVIEW_CYCLE.indexOf(role) + 1) % PREVIEW_CYCLE.length]),
  }
}

function useLiveSwitch() {
  const connect = useConnectWallet('light')
  return { isPending: connect.isPending, mutate: () => connect.mutate() }
}

/** Mở hộp chọn ví của fiai-sdk (bản xem trước: đổi vai trò ví giả). */
export const useSwitchWallet = isPreviewMock() ? usePreviewSwitch : useLiveSwitch
