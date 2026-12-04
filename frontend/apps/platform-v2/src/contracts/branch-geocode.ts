import type { ChainBranch, GeoPoint } from '@/contracts/chain-branches'

/**
 * Reverse geocoding for branch coordinates, used to show a normalized address
 * and to put a branch into one of the dashboard regions.
 *
 * Uses OpenStreetMap Nominatim (no key). Its policy is max 1 request/second, so
 * requests are serialized and results cached in localStorage by coordinate.
 * Only the branch's public lat/lng is sent.
 */
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/reverse'
const CACHE_KEY = 'vvp_branch_geocode_v1'
const MIN_GAP_MS = 1100

export type GeocodedAddress = {
  /** Normalized, human readable address (without country / postcode). */
  address: string
  /** Province / centrally-run city as returned by the geocoder. */
  province: string
  /** District / ward level, for short labels. */
  district: string
}

type NominatimResponse = {
  display_name?: string
  address?: Record<string, string>
  error?: string
}

function coordKey(point: GeoPoint) {
  return `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`
}

function readCache(): Record<string, GeocodedAddress> {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, GeocodedAddress>) : {}
  } catch {
    return {}
  }
}

function writeCache(key: string, value: GeocodedAddress) {
  try {
    const cache = readCache()
    cache[key] = value
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // storage unavailable: just skip caching
  }
}

let queue: Promise<unknown> = Promise.resolve()
let lastRequestAt = 0

function throttled<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequestAt + MIN_GAP_MS - Date.now()
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    lastRequestAt = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

function formatAddress(response: NominatimResponse): GeocodedAddress | null {
  const parts = response.address ?? {}
  const street = [parts.house_number, parts.road].filter(Boolean).join(' ')
  const ward = parts.quarter || parts.suburb || parts.village || parts.hamlet || ''
  const district = parts.city_district || parts.district || parts.county || parts.town || ''
  const province = parts.city || parts.state || parts.province || ''
  const ordered = [street, ward, district, province].filter(
    (part, index, list) => part && list.indexOf(part) === index,
  )
  if (ordered.length >= 2) {
    return { address: ordered.join(', '), province, district: district || ward }
  }
  // Fall back to display_name minus the country and postcode.
  const display = (response.display_name ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && part !== 'Việt Nam' && part !== 'Vietnam' && !/^\d{5,6}$/.test(part))
  if (display.length === 0) return null
  return { address: display.join(', '), province, district: district || ward }
}

export async function reverseGeocode(point: GeoPoint): Promise<GeocodedAddress | null> {
  const key = coordKey(point)
  const cached = readCache()[key]
  if (cached) return cached
  return throttled(async () => {
    const url = `${NOMINATIM_URL}?format=jsonv2&zoom=18&addressdetails=1&accept-language=vi&lat=${point.lat}&lon=${point.lng}`
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error(`Geocode HTTP ${response.status}`)
    const body = (await response.json()) as NominatimResponse
    if (body.error) return null
    const result = formatAddress(body)
    if (result) writeCache(key, result)
    return result
  })
}

function fold(text: string) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
}

/**
 * Maps free text (geocoded province/address or the on-chain `location`) onto
 * the dashboard REGIONS list. Returns null when no known region matches.
 */
export function regionFromText(...texts: Array<string | undefined>): string | null {
  const text = fold(texts.filter(Boolean).join(' | '))
  if (!text) return null
  if (text.includes('thu duc')) return 'TP. Thủ Đức'
  if (text.includes('ho chi minh') || /\b(hcm|tphcm|tp\.? ?hcm|sai gon)\b/.test(text)) {
    return 'TP. Hồ Chí Minh'
  }
  if (text.includes('ha noi') || text.includes('hanoi')) return 'Hà Nội'
  if (text.includes('da nang')) return 'Đà Nẵng'
  if (text.includes('hai phong')) return 'Hải Phòng'
  if (text.includes('can tho')) return 'Cần Thơ'
  return null
}

export type AddressSource = 'geocode' | 'chain' | 'none'

export type ResolvedBranchAddress = {
  address: string
  source: AddressSource
  region: string | null
  province: string
  /** Short warning shown next to the address when coordinates are unusable. */
  warning: string | null
}

const COORD_WARNINGS: Record<ChainBranch['coordStatus'], string | null> = {
  ok: null,
  repaired: 'Toạ độ on-chain thiếu dấu phân cách',
  missing: 'Chưa có toạ độ',
  invalid: 'Toạ độ sai định dạng',
  outside_vn: 'Toạ độ nằm ngoài Việt Nam',
}

/** Picks the address to display: geocoded when available, else the on-chain text. */
export function resolveBranchAddress(
  branch: ChainBranch,
  geocoded: GeocodedAddress | null | undefined,
): ResolvedBranchAddress {
  const warning = COORD_WARNINGS[branch.coordStatus]
  if (geocoded?.address) {
    return {
      address: geocoded.address,
      source: 'geocode',
      region: regionFromText(geocoded.province, geocoded.address) ?? regionFromText(branch.location),
      province: geocoded.province,
      warning,
    }
  }
  if (branch.location) {
    return {
      address: branch.location,
      source: 'chain',
      region: regionFromText(branch.location),
      province: '',
      warning,
    }
  }
  return { address: '', source: 'none', region: null, province: '', warning: warning ?? 'Chưa có địa chỉ' }
}
