import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from '../src/App'
import { loadMachine } from '../src/sim/machine'
import { DEFAULT_CONFIG } from '../src/sim/store'

afterEach(cleanup)

function memoryStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('máy trạm', () => {
  it('MAC từ URL → pcId, giữ MAC giữa các lần mở; cấu hình từ URL đè lên phần đoán', () => {
    const store = memoryStore()
    const detect = () => ({ cpu: '8 luồng', monitor: '1920×1080' })
    const a = loadMachine('?mac=00-11-22-AA-BB-CC&cpu=i5-12400F&gpu=RTX%203060', store, detect)
    expect(a.mac).toBe('00:11:22:aa:bb:cc')
    expect(a.pcId).toBe('0x' + '0'.repeat(52) + '001122aabbcc')
    expect(a.specs).toEqual({ cpu: 'i5-12400F', gpu: 'RTX 3060', ram: '', monitor: '1920×1080', note: '' })
    expect(a).not.toHaveProperty('signer')
    const b = loadMachine('', store, detect)
    expect(b.mac).toBe(a.mac)
    expect(loadMachine('', memoryStore(), () => ({})).specs).toBeNull()
    expect(loadMachine('', memoryStore()).mac).toMatch(/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/)
  })

  it('đăng nhập → màn phiên → đăng xuất về màn chờ', () => {
    const machine = loadMachine('?mac=001122334455&cpu=i5-12400F', memoryStore(), () => ({}))
    render(<App machine={machine} config={DEFAULT_CONFIG} />)
    expect(screen.getByText('00:11:22:33:44:55')).toBeTruthy()
    expect(screen.getByText('i5-12400F')).toBeTruthy()
    expect(screen.queryByText(/Ví máy/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^teo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Vào máy/ }))
    expect(screen.getByLabelText('Thời gian còn lại').textContent).toMatch(/^\d+:\d{2}:\d{2}$/)
    fireEvent.click(screen.getByRole('button', { name: /Yêu cầu nạp/ }))
    expect(screen.getByText('Chờ xác nhận')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/ }))
    expect(screen.getByText(/Phiên của teo đã đóng \(đăng xuất\)/)).toBeTruthy()
  })
})
