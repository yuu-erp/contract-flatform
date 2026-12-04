/*
 * Thông số cấu hình máy trạm (CPU, GPU, RAM, màn hình, ghi chú): mô tả, không phải trạng thái nghiệp vụ
 * nên không ghi on-chain (nhãn on-chain ≤ 32 byte). Lưu theo pcId ở kho key-value (localStorage / máy chủ tiệm).
 */

export type StationSpecs = { cpu: string; gpu: string; ram: string; monitor: string; note: string }

export const EMPTY_SPECS: StationSpecs = { cpu: '', gpu: '', ram: '', monitor: '', note: '' }

export const SPEC_LABEL: Record<keyof StationSpecs, string> = {
  cpu: 'CPU',
  gpu: 'Card đồ hoạ',
  ram: 'RAM',
  monitor: 'Màn hình',
  note: 'Ghi chú',
}

export const SPEC_KEYS = Object.keys(SPEC_LABEL) as (keyof StationSpecs)[]

const MAX_SPEC = 64

/** Cắt khoảng trắng, bỏ trường lạ; `null` nếu không có trường nào. */
export function normalizeSpecs(input: Partial<StationSpecs> | null | undefined): StationSpecs | null {
  if (!input) return null
  const out = { ...EMPTY_SPECS }
  for (const k of SPEC_KEYS) out[k] = String(input[k] ?? '').trim()
  return SPEC_KEYS.some((k) => out[k]) ? out : null
}

export function validateSpecs(input: Partial<StationSpecs> | null | undefined): string | null {
  if (!input) return null
  for (const k of SPEC_KEYS) {
    if (String(input[k] ?? '').trim().length > MAX_SPEC) return `${SPEC_LABEL[k]} tối đa ${MAX_SPEC} ký tự`
  }
  return null
}

/** "i5-12400F · RTX 3060 · 16 GB · 24" 165Hz" */
export function formatSpecs(specs: StationSpecs | null | undefined): string {
  if (!specs) return ''
  return (['cpu', 'gpu', 'ram', 'monitor'] as const)
    .map((k) => specs[k])
    .filter(Boolean)
    .join(' · ')
}

export interface StationSpecsStore {
  get(pcId: string): StationSpecs | null
  set(pcId: string, specs: StationSpecs | null): void
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const PREFIX = 'net.stationSpecs.'

/** Kho theo pcId; không truyền `kv` thì giữ trong bộ nhớ. */
export function createStationSpecsStore(kv?: KeyValue): StationSpecsStore {
  const mem = new Map<string, StationSpecs>()
  const key = (pcId: string) => PREFIX + pcId.toLowerCase()
  return {
    get(pcId) {
      if (!kv) return mem.get(key(pcId)) ?? null
      try {
        return normalizeSpecs(JSON.parse(kv.getItem(key(pcId)) ?? 'null') as Partial<StationSpecs> | null)
      } catch {
        return null
      }
    },
    set(pcId, specs) {
      const s = normalizeSpecs(specs)
      if (!kv) {
        if (s) mem.set(key(pcId), s)
        else mem.delete(key(pcId))
      } else if (s) kv.setItem(key(pcId), JSON.stringify(s))
      else kv.removeItem(key(pcId))
    },
  }
}
