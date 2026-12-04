import { describe, expect, it } from 'vitest'
import { createChainWalletDesk, createMockWalletDesk, LEDGER_KIND_TOPUP } from '../src/wallet/wallet-desk'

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

describe('createChainWalletDesk', () => {
  const ME = '0x00000000000000000000000000000000000a1002'
  const CUSTOMER = '0x' + '1'.repeat(40)
  const team = (opts: { onDuty: boolean; bits: number[] }) =>
    ({
      duty: async () => (opts.onDuty ? { shiftId: 3, positionId: 1, startedAt: 0, scheduledEnd: 0, hardEnd: 0 } : null),
      can: async (_b: number, _a: string, _m: number, bit: number) => opts.bits.includes(bit),
    }) as unknown as Parameters<typeof createChainWalletDesk>[0]['team']

  it('gọi PaymentAccounts.topup (không gọi thẳng Ledger), clientRef mới mỗi lượt', async () => {
    const calls: unknown[][] = []
    let n = 0
    const desk = createChainWalletDesk({
      actor: ME,
      team: team({ onDuty: true, bits: [4] }),
      payments: { topup: async (...a: unknown[]) => void calls.push(a) },
      clientRef: () => `0x${String(++n).padStart(64, '0')}`,
    })
    await desk.topup({ branchId: 2, customer: CUSTOMER, amount: 50_000n, method: 'cash', needsDuty: true })
    await desk.topup({ branchId: 2, customer: CUSTOMER, amount: 50_000n, method: 'cash', needsDuty: true })
    expect(calls[0]).toEqual(['2', CUSTOMER, '1', '50000', '0x' + '0'.repeat(63) + '1'])
    expect(calls[1][4]).not.toBe(calls[0][4])
    await expect(desk.topup({ branchId: 2, customer: CUSTOMER, amount: 1n, method: 'transfer', needsDuty: true })).rejects.toThrow(
      'xác nhận chuyển khoản',
    )
  })

  it('Staff ngoài ca bị chặn trước khi gửi', async () => {
    const desk = createChainWalletDesk({ actor: ME, team: team({ onDuty: false, bits: [4] }), payments: { topup: async () => undefined } })
    await expect(desk.topup({ branchId: 2, customer: CUSTOMER, amount: 1n, method: 'cash', needsDuty: true })).rejects.toThrow('ngoài ca')
  })
})
