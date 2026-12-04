import { toAddress } from '../address'

/*
 * Địa chỉ module NET (T3) và Resource (T2) trong JSON deployments. Tách khỏi `PlatformAddresses`:
 * module chết / chưa deploy thì nền tảng vẫn dựng được (ADR 0031).
 */

export type NetAddresses = {
  resource: string
  netCatalog: string
  netSessions: string
  /** Tuỳ chọn (ADR 0037). */
  netActivity: string | null
}

const NET_KEYS = ['resourceProxy', 'netCatalogProxy', 'netSessionsProxy'] as const

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Các khoá NET còn thiếu (rỗng = đủ). */
export function missingNetKeys(data: Record<string, unknown>): string[] {
  return NET_KEYS.filter((k) => !str(data[k]))
}

/** `null` nếu thiếu khoá bắt buộc. */
export function parseNetDeployments(data: Record<string, unknown>): NetAddresses | null {
  if (missingNetKeys(data).length) return null
  const activity = str(data.netActivityProxy)
  return {
    resource: toAddress(str(data.resourceProxy)),
    netCatalog: toAddress(str(data.netCatalogProxy)),
    netSessions: toAddress(str(data.netSessionsProxy)),
    netActivity: activity ? toAddress(activity) : null,
  }
}
