/*
 * Danh mục quyền theo module (Registry `permValid` / `permManagerOnly`, script/ModuleCatalog.sol):
 *   module 0 nền tảng: docs/modules/shared-permission-duty.md mục 1; module 1 NET: docs/modules/net.md mục 2.
 * Vị trí chỉ gồm bit không "chỉ Manager" (Permission.createPosition từ chối bit đó).
 */

export type PermBit = { bit: number; label: string; managerOnly: boolean }
export type PermModule = { moduleId: number; name: string; bits: PermBit[] }

export const PERM_CATALOG: PermModule[] = [
  {
    moduleId: 0,
    name: 'Nền tảng',
    bits: [
      { bit: 0, label: 'Đăng ký khách', managerOnly: false },
      { bit: 1, label: 'Sửa hồ sơ khách', managerOnly: false },
      { bit: 2, label: 'Cấp OTP đăng nhập', managerOnly: false },
      { bit: 3, label: 'Đặt lại mật khẩu khách', managerOnly: false },
      { bit: 4, label: 'Nhận tiền mặt nạp ví', managerOnly: false },
      { bit: 5, label: 'Xác nhận chuyển khoản', managerOnly: false },
      { bit: 6, label: 'Mở / đóng két, đối soát', managerOnly: false },
      { bit: 7, label: 'Xem doanh thu chi nhánh', managerOnly: false },
      { bit: 8, label: 'Hoàn tiền', managerOnly: true },
      { bit: 9, label: 'Chặn / mở khách', managerOnly: true },
      { bit: 10, label: 'Điều chỉnh doanh thu', managerOnly: true },
    ],
  },
  {
    moduleId: 1,
    name: 'NET',
    bits: [
      { bit: 0, label: 'Mở máy cho khách', managerOnly: false },
      { bit: 1, label: 'Tắt máy / đóng phiên hộ khách', managerOnly: false },
      { bit: 2, label: 'Chuyển máy', managerOnly: false },
      { bit: 3, label: 'Đặt máy trước / huỷ đặt', managerOnly: false },
      { bit: 4, label: 'Đưa máy vào / ra bảo trì', managerOnly: false },
      { bit: 5, label: 'Thêm, sửa máy và khu', managerOnly: true },
      { bit: 6, label: 'Sửa bảng giá', managerOnly: true },
      { bit: 7, label: 'Hoàn tiền phiên chơi', managerOnly: true },
    ],
  },
]

/** Quyền nền tảng dùng ở quầy khách. */
export const PERM = { register: 0, profile: 1, otp: 2, resetLogin: 3, cashTopup: 4, confirmTransfer: 5 } as const

/** Mặt nạ theo module: `{ 0: 0b101n, 1: 0b1n }`. Module vắng = 0. */
export type PermMasks = Record<number, bigint>

export const hasBit = (masks: PermMasks, moduleId: number, bit: number) => ((masks[moduleId] ?? 0n) >> BigInt(bit)) & 1n ? true : false

export function toggleBit(masks: PermMasks, moduleId: number, bit: number, on: boolean): PermMasks {
  const cur = masks[moduleId] ?? 0n
  const flag = 1n << BigInt(bit)
  return { ...masks, [moduleId]: on ? cur | flag : cur & ~flag }
}

/** Lỗi nếu chạm bit "chỉ Manager" hoặc bit không có trong danh mục. */
export function validateMasks(masks: PermMasks): string | null {
  for (const [id, mask] of Object.entries(masks)) {
    const mod = PERM_CATALOG.find((m) => m.moduleId === Number(id))
    if (!mod) return `Module ${id} chưa có trong danh mục quyền`
    for (let b = 0; b < 64; b++) {
      if (!((mask >> BigInt(b)) & 1n)) continue
      const bit = mod.bits.find((x) => x.bit === b)
      if (!bit) return `Bit ${b} không hợp lệ ở module ${mod.name}`
      if (bit.managerOnly) return `"${bit.label}" chỉ dành cho Manager, không gán cho vị trí`
    }
  }
  return null
}

/** Tên các quyền đang bật (để hiển thị). */
export function permLabels(masks: PermMasks): string[] {
  const out: string[] = []
  for (const mod of PERM_CATALOG) for (const b of mod.bits) if (hasBit(masks, mod.moduleId, b.bit)) out.push(b.label)
  return out
}
