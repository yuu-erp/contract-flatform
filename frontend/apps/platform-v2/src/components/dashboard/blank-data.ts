import type { SectionDetailInfo } from './mock-data'

/** Shown wherever a figure has no source on chain yet. */
export const NO_DATA = '—'

/**
 * Copy of a sample-data object with every value emptied: strings → '—', numbers → 0,
 * arrays → []. Lets a page keep its layout while showing no sample figures.
 */
export function blankMock<T>(value: T): T {
  if (typeof value === 'string') return NO_DATA as T
  if (typeof value === 'number') return 0 as T
  if (Array.isArray(value)) return [] as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, blankMock(item)]),
    ) as T
  }
  return value
}

/** Section detail popup without its sample figures: labels stay, values become '—'. */
export function blankSectionDetail(detail: SectionDetailInfo): SectionDetailInfo {
  return {
    ...detail,
    highlights: detail.highlights.map((item) => ({ ...item, value: NO_DATA, note: '' })),
    tableRows: [],
  }
}

/**
 * Like blankMock, but numbers become NaN so the shared formatters print '—' instead of 0.
 * null stays null (pages read null as "not applicable").
 */
export function blankNumbers<T>(value: T): T {
  if (typeof value === 'number') return Number.NaN as T
  if (typeof value === 'string') return NO_DATA as T
  if (Array.isArray(value)) return [] as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, blankNumbers(item)]),
    ) as T
  }
  return value
}
