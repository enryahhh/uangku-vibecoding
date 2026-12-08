import { describe, expect, it } from 'vitest'
import {
  computeBalanceDeltas,
  computeEffectiveOutflowOnAccount,
  computeUpdateBalanceDeltas,
  mergeBalanceDeltas,
  negateBalanceDeltas,
  validateTransactionInput,
} from '@/modules/transactions/domain/balanceDelta'

describe('balanceDelta (pure domain logic)', () => {
  describe('computeBalanceDeltas', () => {
    it('adds positive delta for income', () => {
      const deltas = computeBalanceDeltas({
        type: 'income',
        amount: 2_500_000,
        accountId: 'acc_bca',
      })
      expect(deltas.get('acc_bca')).toBe(2_500_000)
      expect(deltas.size).toBe(1)
    })

    it('subtracts delta for expense', () => {
      const deltas = computeBalanceDeltas({
        type: 'expense',
        amount: 50_000,
        accountId: 'acc_gopay',
      })
      expect(deltas.get('acc_gopay')).toBe(-50_000)
      expect(deltas.size).toBe(1)
    })

    it('computes transfer without adminFee (AC-3 baseline)', () => {
      const deltas = computeBalanceDeltas({
        type: 'transfer',
        amount: 500_000,
        accountId: 'acc_bca',
        toAccountId: 'acc_gopay',
        adminFee: 0,
      })
      expect(deltas.get('acc_bca')).toBe(-500_000)
      expect(deltas.get('acc_gopay')).toBe(500_000)
      expect(deltas.size).toBe(2)
    })

    it('computes transfer with adminFee (AC-3)', () => {
      const deltas = computeBalanceDeltas({
        type: 'transfer',
        amount: 500_000,
        accountId: 'acc_bca',
        toAccountId: 'acc_gopay',
        adminFee: 2_500,
      })
      expect(deltas.get('acc_bca')).toBe(-502_500)
      expect(deltas.get('acc_gopay')).toBe(500_000)
      expect(deltas.size).toBe(2)
    })

    it('omits zero/non-finite/empty-account deltas safely', () => {
      expect(
        computeBalanceDeltas({
          type: 'expense',
          amount: Number.NaN,
          accountId: 'acc_bca',
        }).size,
      ).toBe(0)

      expect(
        computeBalanceDeltas({
          type: 'income',
          amount: 100_000,
          accountId: '',
        }).size,
      ).toBe(0)

      const transferNoTarget = computeBalanceDeltas({
        type: 'transfer',
        amount: 100_000,
        accountId: 'acc_bca',
      })
      expect(transferNoTarget.get('acc_bca')).toBe(-100_000)
      expect(transferNoTarget.size).toBe(1)
    })
  })

  describe('negateBalanceDeltas & mergeBalanceDeltas', () => {
    it('negates non-zero entries and skips zero entries', () => {
      const original = new Map<string, number>([
        ['acc_a', -100_000],
        ['acc_b', 250_000],
        ['acc_zero', 0],
      ])
      const negated = negateBalanceDeltas(original)
      expect(negated.get('acc_a')).toBe(100_000)
      expect(negated.get('acc_b')).toBe(-250_000)
      expect(negated.has('acc_zero')).toBe(false)
    })

    it('cancels out opposing deltas to zero and omits zeroed accounts', () => {
      const d1 = computeBalanceDeltas({ type: 'expense', amount: 100_000, accountId: 'acc_a' })
      const d2 = negateBalanceDeltas(d1)
      const merged = mergeBalanceDeltas(d1, d2)
      expect(merged.size).toBe(0)
    })
  })

  describe('computeUpdateBalanceDeltas', () => {
    it('handles amount change on same account', () => {
      const deltas = computeUpdateBalanceDeltas(
        { type: 'expense', amount: 100_000, accountId: 'acc_gopay' },
        { type: 'expense', amount: 150_000, accountId: 'acc_gopay' },
      )
      expect(deltas.get('acc_gopay')).toBe(-50_000)
      expect(deltas.size).toBe(1)
    })

    it('handles Edge Case E5: changing expense 100k on Account A to income 200k on Account B', () => {
      const deltas = computeUpdateBalanceDeltas(
        { type: 'expense', amount: 100_000, accountId: 'acc_a' },
        { type: 'income', amount: 200_000, accountId: 'acc_b' },
      )
      expect(deltas.get('acc_a')).toBe(100_000)
      expect(deltas.get('acc_b')).toBe(200_000)
      expect(deltas.size).toBe(2)
    })

    it('handles changing transfer destination and adminFee across 3 accounts', () => {
      const deltas = computeUpdateBalanceDeltas(
        {
          type: 'transfer',
          amount: 500_000,
          accountId: 'acc_bca',
          toAccountId: 'acc_gopay',
          adminFee: 2_500,
        },
        {
          type: 'transfer',
          amount: 600_000,
          accountId: 'acc_bca',
          toAccountId: 'acc_ovo',
          adminFee: 1_000,
        },
      )
      // BCA: rollback +502_500, apply -601_000 => -98_500
      expect(deltas.get('acc_bca')).toBe(-98_500)
      // GoPay: rollback -500_000
      expect(deltas.get('acc_gopay')).toBe(-500_000)
      // OVO: apply +600_000
      expect(deltas.get('acc_ovo')).toBe(600_000)
      expect(deltas.size).toBe(3)
    })

    it('returns empty map when nothing affecting balances changed', () => {
      const tx = { type: 'expense' as const, amount: 75_000, accountId: 'acc_a' }
      expect(computeUpdateBalanceDeltas(tx, tx).size).toBe(0)
    })
  })

  describe('computeEffectiveOutflowOnAccount', () => {
    it('returns full outflow for create expense and transfer + adminFee, 0 for income', () => {
      expect(
        computeEffectiveOutflowOnAccount('acc_a', {
          type: 'expense',
          amount: 350_000,
          accountId: 'acc_a',
        }),
      ).toBe(350_000)

      expect(
        computeEffectiveOutflowOnAccount('acc_a', {
          type: 'transfer',
          amount: 500_000,
          accountId: 'acc_a',
          toAccountId: 'acc_b',
          adminFee: 2_500,
        }),
      ).toBe(502_500)

      expect(
        computeEffectiveOutflowOnAccount('acc_a', {
          type: 'income',
          amount: 1_000_000,
          accountId: 'acc_a',
        }),
      ).toBe(0)
    })

    it('returns incremental outflow when editing an existing transaction', () => {
      // Increasing expense from 1M to 1.5M => additional outflow is 500k
      expect(
        computeEffectiveOutflowOnAccount(
          'acc_a',
          { type: 'expense', amount: 1_500_000, accountId: 'acc_a' },
          { type: 'expense', amount: 1_000_000, accountId: 'acc_a' },
        ),
      ).toBe(500_000)

      // Decreasing expense from 1.5M to 1M => 0 outflow (balance increases)
      expect(
        computeEffectiveOutflowOnAccount(
          'acc_a',
          { type: 'expense', amount: 1_000_000, accountId: 'acc_a' },
          { type: 'expense', amount: 1_500_000, accountId: 'acc_a' },
        ),
      ).toBe(0)

      // Switching from Account A to Account B => full outflow on Account B
      expect(
        computeEffectiveOutflowOnAccount(
          'acc_b',
          { type: 'expense', amount: 800_000, accountId: 'acc_b' },
          { type: 'expense', amount: 800_000, accountId: 'acc_a' },
        ),
      ).toBe(800_000)

      // Unrelated account has 0 outflow
      expect(
        computeEffectiveOutflowOnAccount('acc_c', {
          type: 'expense',
          amount: 100_000,
          accountId: 'acc_a',
        }),
      ).toBe(0)
    })
  })

  describe('validateTransactionInput', () => {
    const validDate = new Date(2026, 11, 8)

    it('rejects non-positive or non-finite amount', () => {
      expect(
        validateTransactionInput({
          type: 'expense',
          amount: 0,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Nominal transaksi harus lebih besar dari Rp0.' })

      expect(
        validateTransactionInput({
          type: 'expense',
          amount: Number.NaN,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          date: validDate,
        }).valid,
      ).toBe(false)
    })

    it('rejects missing accountId or invalid date', () => {
      expect(
        validateTransactionInput({
          type: 'expense',
          amount: 50_000,
          accountId: '   ',
          categoryId: 'cat_1',
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Akun wajib dipilih.' })

      expect(
        validateTransactionInput({
          type: 'expense',
          amount: 50_000,
          accountId: 'acc_1',
          categoryId: 'cat_1',
          date: new Date('invalid'),
        }),
      ).toEqual({ valid: false, message: 'Tanggal transaksi tidak valid.' })
    })

    it('rejects Edge Case E1: transfer to same account, missing toAccountId, or negative adminFee', () => {
      expect(
        validateTransactionInput({
          type: 'transfer',
          amount: 100_000,
          accountId: 'acc_1',
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Akun tujuan transfer wajib dipilih.' })

      expect(
        validateTransactionInput({
          type: 'transfer',
          amount: 100_000,
          accountId: 'acc_1',
          toAccountId: 'acc_1',
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Akun asal dan akun tujuan tidak boleh sama.' })

      expect(
        validateTransactionInput({
          type: 'transfer',
          amount: 100_000,
          accountId: 'acc_1',
          toAccountId: 'acc_2',
          adminFee: -500,
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Biaya admin tidak boleh bernilai negatif.' })

      expect(
        validateTransactionInput({
          type: 'transfer',
          amount: 100_000,
          accountId: 'acc_1',
          toAccountId: 'acc_2',
          adminFee: 2_500,
          date: validDate,
        }),
      ).toEqual({ valid: true })
    })

    it('requires categoryId for income and expense', () => {
      expect(
        validateTransactionInput({
          type: 'income',
          amount: 500_000,
          accountId: 'acc_1',
          date: validDate,
        }),
      ).toEqual({ valid: false, message: 'Kategori wajib dipilih.' })

      expect(
        validateTransactionInput({
          type: 'income',
          amount: 500_000,
          accountId: 'acc_1',
          categoryId: 'cat_inc_gaji',
          date: validDate,
        }),
      ).toEqual({ valid: true })
    })
  })
})
