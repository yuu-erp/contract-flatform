import { macToPcId, normalizeMac, normalizeSpecs, type StationSpecs } from '@meta-platform/chain'

/*
 * Danh tính máy trạm (không có ví cố định):
 *   - MAC card mạng → pcId (bytes32) để máy tự nhận ra mình (`NetCatalog.stationOfPc`).
 *   - Thông số cấu hình (CPU, GPU, RAM, màn hình): Manager nhập khi "Thêm máy", lưu ngoài chain theo pcId.
 * Trình duyệt không đọc được MAC thật: lấy từ `?mac=` (agent máy trạm truyền vào) hoặc sinh ngẫu nhiên rồi giữ lại.
 * Cấu hình: `?cpu=&gpu=&ram=&monitor=` (agent máy trạm truyền vào), thiếu thì đoán từ trình duyệt.
 */

export type MachineIdentity = { mac: string; pcId: string; specs: StationSpecs | null }

const MAC_KEY = 'station.mac'

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>

function randomMac(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  bytes[0] = (bytes[0]! & 0xfe) | 0x02 // unicast, quản lý cục bộ
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(':')
}

const pretty = (hex: string) => hex.match(/../g)!.join(':')

/** Đoán cấu hình từ trình duyệt (số luồng CPU, RAM thô, độ phân giải, tên GPU qua WebGL). */
export function detectSpecs(): Partial<StationSpecs> {
  const out: Partial<StationSpecs> = {}
  if (typeof navigator !== 'undefined') {
    if (navigator.hardwareConcurrency) out.cpu = `${navigator.hardwareConcurrency} luồng`
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    if (mem) out.ram = `≥ ${mem} GB`
  }
  if (typeof screen !== 'undefined' && screen.width) out.monitor = `${screen.width}×${screen.height}`
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    if (gl && ext) out.gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 64)
  } catch {
    // không có WebGL (jsdom, máy tắt tăng tốc)
  }
  return out
}

export function loadMachine(search: string, store: KeyStore = localStorage, detect: () => Partial<StationSpecs> = detectSpecs): MachineIdentity {
  const q = new URLSearchParams(search)
  const fromUrl = normalizeMac(q.get('mac') ?? '')
  const saved = normalizeMac(store.getItem(MAC_KEY) ?? '')
  const mac = fromUrl ? pretty(fromUrl) : saved ? pretty(saved) : randomMac()
  store.setItem(MAC_KEY, mac)

  const guess = detect()
  const pick = (k: keyof StationSpecs) => (q.get(k) ?? guess[k] ?? '').slice(0, 64)
  const specs = normalizeSpecs({ cpu: pick('cpu'), gpu: pick('gpu'), ram: pick('ram'), monitor: pick('monitor'), note: pick('note') })
  return { mac, pcId: macToPcId(mac), specs }
}
