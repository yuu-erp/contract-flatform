import { getAddress } from 'viem'

export function toAddress(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  return trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`
}

export function normalizeHexAddress(value: string): string {
  return toAddress(value).toLowerCase()
}

export function isAddress(value: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(toAddress(value))
}

/** SDK / RPC đôi khi trả 40 hex không `0x` hoặc chữ thường — viem EIP-712 cần checksum. */
export function checksumAddress(value: string): `0x${string}` {
  return getAddress(toAddress(value))
}