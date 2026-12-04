/**
 * Nguồn dữ liệu cho các hàm load* của dashboard (bản chuyển từ connect-wallet).
 * connect-wallet đọc hợp đồng meta-iqr qua fiai-sdk; ở đây đọc hợp đồng hệ mới
 * (AgentRegistry, BranchRegistry, AgentAccess, Ledger) qua PlatformContracts.
 *
 * Các hàm load* là hàm thường (react-query gọi), nên giữ tham chiếu ở mức module;
 * `PlatformSourceSync` cập nhật mỗi khi bộ contract đổi (đổi ví / đổi vai trò preview).
 */
import type { PlatformContracts } from '@meta-platform/chain'

let current: PlatformContracts | null = null
let version = 0

export function setPlatformSource(contracts: PlatformContracts | null) {
  if (contracts === current) return
  current = contracts
  version += 1
}

/** Đổi mỗi lần bộ contract đổi; đưa vào queryKey nếu cần. */
export function platformSourceVersion() {
  return version
}

export function platformSource(): PlatformContracts {
  if (!current) throw new Error('Chưa nối hợp đồng nền tảng.')
  return current
}

/** Ngày kinh doanh UTC+7 của Ledger (khớp `dayOf(ts, 420)` của @meta-platform/chain). */
export const LEDGER_TZ_SECONDS = 7 * 3600

export const SCOPE_PLATFORM = 0
export const SCOPE_AGENT = 1
export const SCOPE_BRANCH = 2

/** Trần ngày cho một lần `Ledger.rollup` (khớp `chunkDays` mặc định). */
const ROLLUP_CHUNK = 93

/** Tổng hợp theo ngày của một phạm vi; mảng rỗng khi khoảng ngày rỗng. */
export async function rollupDays(scope: number, id: number, fromDay: number, toDay: number): Promise<bigint[][]> {
  if (toDay < fromDay) return []
  const ledger = platformSource().ledger
  const rows: bigint[][] = []
  for (let start = fromDay; start <= toDay; start += ROLLUP_CHUNK) {
    const end = Math.min(start + ROLLUP_CHUNK - 1, toDay)
    rows.push(...(await ledger.rollup(scope, id, start, end)))
  }
  return rows
}

/** Cộng dồn các hàng metric theo vị trí. */
export function sumRows(rows: bigint[][]): bigint[] {
  const out: bigint[] = []
  for (const row of rows) {
    row.forEach((value, index) => {
      out[index] = (out[index] ?? 0n) + value
    })
  }
  return out
}
