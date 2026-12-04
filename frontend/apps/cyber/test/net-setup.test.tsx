import { createMockNetManager } from '@meta-platform/chain'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { NetSetupView } from '../src/pages/manager/ManagerNetSetup'

afterEach(cleanup)

const btn = (name: string | RegExp) => screen.getByRole('button', { name })
const dialog = () => screen.getByRole('dialog')
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } })

describe('Manager dựng phòng máy NET (giả lập)', () => {
  it('mức giá → khu gắn mức giá → thêm máy kèm MAC', async () => {
    const manager = createMockNetManager()
    render(<NetSetupView manager={manager} branchId={3} />)
    expect(await screen.findByText(/Chưa có mức giá/)).toBeTruthy()
    expect((btn('Tạo khu') as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(btn('Tạo mức giá'))
    type('Tên mức giá', 'VIP')
    type(/Giá gốc/, '15000')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Khung' }))
    type('Giá khung 1', '9000')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lưu' }))
    expect(await screen.findByText('Đã tạo mức giá "VIP"')).toBeTruthy()
    expect(screen.getByText(/22:00–06:00/)).toBeTruthy()

    fireEvent.click(btn('Tạo khu'))
    type('Tên khu', 'Phòng VIP')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Tạo khu' }))
    expect(await screen.findByText('Đã tạo khu "Phòng VIP"')).toBeTruthy()

    fireEvent.click(btn('Thêm máy'))
    expect(within(dialog()).queryByLabelText(/Ví máy/)).toBeNull()
    type('Tên máy', 'VIP-01')
    type(/^MAC card mạng/, '00-11-22-AA-BB-CC')
    type('CPU', 'i5-12400F')
    type('RAM', '16 GB')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm máy' }))
    expect(await screen.findByText('Đã thêm máy "VIP-01"')).toBeTruthy()
    expect(screen.getByText('00:11:22:aa:bb:cc')).toBeTruthy()
    expect(screen.getByText('i5-12400F · 16 GB')).toBeTruthy()

    const floor = await manager.floor(3)
    expect(floor.zones[0]).toMatchObject({ name: 'Phòng VIP', planId: 1 })
    expect(await manager.stationByMac('001122aabbcc')).toBe(floor.stations[0]!.deviceId)

    // MAC trùng bị chặn
    fireEvent.click(btn('Thêm máy'))
    type('Tên máy', 'VIP-02')
    type(/^MAC card mạng/, '00:11:22:aa:bb:cc')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm máy' }))
    await waitFor(() => expect(screen.getByText(/MAC này đã gắn cho máy khác/)).toBeTruthy())
  })
})
