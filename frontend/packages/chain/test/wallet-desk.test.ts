import { describe, expect, it } from 'vitest'
import { createMockWalletDesk, LEDGER_KIND_TOPUP } from '../src/wallet/wallet-desk'

describe('wallet desk', () => {
  it('mock rejects without permission bit', async () => {
    const desk = createMockWalletDesk(async (_b, bit) => bit === 4)
    await desk.topup({ branchId: 1, customer: '0x' + '1'.repeat(40), amount: 100n, method: 'cash', needsDuty: false })
    await expect(
      desk.topup({ branchId: 1, customer: '0x' + '1'.repeat(40), amount: 100n, method: 'transfer', needsDuty: false }),
    ).rejects.toThrow(/quyền/)
  })

  it('topup kind mask matches Ledger Topup entry kind', () => {
    expect(1 << LEDGER_KIND_TOPUP).toBe(1 << 1)
  })
})