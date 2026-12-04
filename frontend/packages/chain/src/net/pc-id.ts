import { getAddress, keccak256 } from 'viem'

/*
 * pcId của máy trạm (docs/modules/net.md mục 5): MAC 6 byte đặt căn phải trong bytes32.
 * "00:11:22:AA:BB:CC" / "00-11-22-aa-bb-cc" / "001122aabbcc" → 0x000…001122aabbcc.
 */

const ZERO_PC_ID = '0x' + '0'.repeat(64)

/** Chuẩn hoá MAC về 12 hex chữ thường; `null` nếu sai định dạng hoặc toàn 0. */
export function normalizeMac(mac: string): string | null {
  const hex = mac.trim().toLowerCase().replace(/[:\-.\s]/g, '')
  if (!/^[0-9a-f]{12}$/.test(hex) || /^0+$/.test(hex)) return null
  return hex
}

/** MAC → pcId (bytes32 hex). Ném lỗi nếu MAC sai. */
export function macToPcId(mac: string): string {
  const hex = normalizeMac(mac)
  if (!hex) throw new Error(`MAC không hợp lệ: ${mac}`)
  return '0x' + hex.padStart(64, '0')
}

/** pcId → MAC dạng `aa:bb:cc:dd:ee:ff`; `null` nếu là 0 hoặc không phải pcId từ MAC. */
export function pcIdToMac(pcId: string): string | null {
  const hex = pcId.toLowerCase().replace(/^0x/, '').padStart(64, '0')
  if (hex === ZERO_PC_ID.slice(2) || !/^0{52}[0-9a-f]{12}$/.test(hex)) return null
  return hex.slice(52).match(/../g)!.join(':')
}

export function isZeroPcId(pcId: string): boolean {
  return /^0x0*$/i.test(pcId)
}

const DEVICE_KEY_TAG = '6d6574612d6e65742e73746174696f6e' // "meta-net.station"

/**
 * Khoá thiết bị ở Resource cho máy trạm: máy trạm không có ví cố định, nhưng `Resource.registerDevice` cần một
 * địa chỉ khác 0 và duy nhất. Lấy 20 byte cuối của keccak256("meta-net.station" ‖ pcId): cố định theo MAC,
 * không có khoá riêng (không ai ký thay máy được).
 */
export function stationDeviceKey(pcId: string): `0x${string}` {
  const hex = pcId.toLowerCase().replace(/^0x/, '')
  if (!/^[0-9a-f]{64}$/.test(hex) || /^0+$/.test(hex)) throw new Error(`pcId không hợp lệ: ${pcId}`)
  return getAddress('0x' + keccak256(`0x${DEVICE_KEY_TAG}${hex}`).slice(-40))
}
