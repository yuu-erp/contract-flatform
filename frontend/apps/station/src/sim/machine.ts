import { macToPcId, normalizeMac } from '@meta-platform/chain'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

/*
 * Danh tính máy trạm:
 *   - MAC card mạng → pcId (bytes32) để máy tự nhận ra mình (`NetCatalog.stationOfPc`).
 *   - Ví máy (khoá ký thiết bị ở Resource): sinh một lần, giữ trong máy. Manager nhập địa chỉ này khi "Thêm máy".
 * Trình duyệt không đọc được MAC thật: lấy từ `?mac=` (agent máy trạm truyền vào) hoặc sinh ngẫu nhiên rồi giữ lại.
 * Bản giả lập: khoá nằm ở localStorage (bản thật nằm trong agent máy trạm, không lộ ra trang web).
 */

export type MachineIdentity = { mac: string; pcId: string; signer: string }

const MAC_KEY = 'station.mac'
const KEY_KEY = 'station.signerKey'

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>

function randomMac(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  bytes[0] = (bytes[0]! & 0xfe) | 0x02 // unicast, quản lý cục bộ
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(':')
}

const pretty = (hex: string) => hex.match(/../g)!.join(':')

export function loadMachine(search: string, store: KeyStore = localStorage): MachineIdentity {
  const fromUrl = normalizeMac(new URLSearchParams(search).get('mac') ?? '')
  const saved = normalizeMac(store.getItem(MAC_KEY) ?? '')
  const mac = fromUrl ? pretty(fromUrl) : saved ? pretty(saved) : randomMac()
  store.setItem(MAC_KEY, mac)

  let key = store.getItem(KEY_KEY) as `0x${string}` | null
  if (!key || !/^0x[0-9a-f]{64}$/i.test(key)) {
    key = generatePrivateKey()
    store.setItem(KEY_KEY, key)
  }
  return { mac, pcId: macToPcId(mac), signer: privateKeyToAccount(key).address }
}
