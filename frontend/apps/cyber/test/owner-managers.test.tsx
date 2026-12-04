import { createMockBranchStaff } from '@meta-platform/chain'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OwnerManagersView } from '../src/pages/owner/OwnerManagers'

afterEach(cleanup)

const MGR = '0x00000000000000000000000000000000000000aa'
const OWNER = '0x00000000000000000000000000000000000000ee'

function setup() {
  const staff = createMockBranchStaff(
    [
      { id: 1, name: 'Q1' },
      { id: 2, name: 'Thủ Đức' },
    ],
    { 1: [{ account: '0x00000000000000000000000000000000000000b1', role: 'staff' }] },
    [OWNER],
  )
  render(<OwnerManagersView staff={staff} agentId={9} />)
  return staff
}

const dialog = () => screen.getByRole('dialog')
const addManager = (account: string) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Thêm manager' })[0]!)
  fireEvent.change(within(dialog()).getByLabelText(/^Địa chỉ ví/), { target: { value: account } })
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm manager' }))
}

describe('Owner: Manager & phân quyền', () => {
  it('thêm manager cho chi nhánh đang chọn', async () => {
    const staff = setup()
    expect(await screen.findByText('0 manager · 1 staff')).toBeTruthy()
    addManager(MGR)
    expect(await screen.findByText(/Đã thêm Manager/)).toBeTruthy()
    expect((await staff.members(1)).find((m) => m.account === MGR)?.role).toBe('manager')
    expect(await staff.members(2)).toEqual([])
  })

  it('chặn ví sai, ví đã có vai trò, ví chủ agent', async () => {
    setup()
    await screen.findByText('0 manager · 1 staff')
    addManager('0x123')
    expect(within(dialog()).getByText(/không hợp lệ/)).toBeTruthy()
    fireEvent.change(within(dialog()).getByLabelText(/^Địa chỉ ví/), { target: { value: '0x00000000000000000000000000000000000000b1' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm manager' }))
    expect(within(dialog()).getByText(/đã là Staff/)).toBeTruthy()
    fireEvent.change(within(dialog()).getByLabelText(/^Địa chỉ ví/), { target: { value: OWNER } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Thêm manager' }))
    await waitFor(() => expect(screen.getByText(/chủ agent không được/)).toBeTruthy())
  })

  it('thăng staff lên manager, thu hồi', async () => {
    const staff = setup()
    await screen.findByText('0 manager · 1 staff')
    fireEvent.click(screen.getByRole('button', { name: 'Thăng Manager' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Xác nhận' }))
    expect(await screen.findByText('1 manager · 0 staff')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Thu hồi' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Xác nhận' }))
    await waitFor(async () => expect(await staff.members(1)).toEqual([]))
  })
})
