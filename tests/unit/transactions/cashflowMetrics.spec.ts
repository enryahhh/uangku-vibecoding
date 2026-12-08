import { describe, expect, it } from 'vitest'
import {
  calculateCashflowBaseline,
  calculateExpenseByCategory,
  calculateMonthlyCashflow,
  calculateTodayExpenseTotal,
  filterTransactions,
  groupTransactionsByDate,
  toDateKey,
} from '@/modules/transactions/domain/cashflowMetrics'
import {
  TRANSFER_ADMIN_FEE_CATEGORY_ID,
  type Transaction,
} from '@/modules/transactions/domain/transaction.types'

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  const date = overrides.date ?? new Date(2026, 11, 8, 10, 0, 0)
  const monthKey =
    overrides.monthKey ??
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  return {
    id: overrides.id ?? 'tx-1',
    type: overrides.type ?? 'expense',
    amount: overrides.amount ?? 50_000,
    accountId: overrides.accountId ?? 'acc_gopay',
    toAccountId: overrides.toAccountId,
    adminFee: overrides.adminFee ?? 0,
    categoryId: overrides.categoryId ?? 'cat_exp_makan_minum',
    date,
    monthKey,
    note: overrides.note ?? 'Makan siang',
    breachedEarmark: overrides.breachedEarmark ?? false,
    createdAt: overrides.createdAt ?? date,
    updatedAt: overrides.updatedAt ?? date,
  }
}

describe('cashflowMetrics (pure domain logic)', () => {
  describe('calculateExpenseByCategory', () => {
    it('groups expenses by category, ignores income, and maps transfer adminFee to cat_exp_biaya_admin', () => {
      const result = calculateExpenseByCategory([
        makeTx({ type: 'income', amount: 5_000_000, categoryId: 'cat_inc_gaji' }),
        makeTx({ type: 'expense', amount: 50_000, categoryId: 'cat_exp_makan_minum' }),
        makeTx({ type: 'expense', amount: 30_000, categoryId: 'cat_exp_makan_minum' }),
        makeTx({ type: 'expense', amount: 120_000, categoryId: 'cat_exp_transportasi' }),
        makeTx({ type: 'expense', amount: 10_000, categoryId: '' }),
        makeTx({ type: 'expense', amount: Number.NaN, categoryId: 'cat_exp_hiburan' }),
        makeTx({
          type: 'transfer',
          amount: 1_000_000,
          adminFee: 2_500,
          categoryId: undefined,
        }),
        makeTx({
          type: 'transfer',
          amount: 500_000,
          adminFee: 0,
          categoryId: undefined,
        }),
      ])

      expect(result).toEqual({
        cat_exp_makan_minum: 80_000,
        cat_exp_transportasi: 120_000,
        cat_exp_lainnya: 10_000,
        [TRANSFER_ADMIN_FEE_CATEGORY_ID]: 2_500,
      })
    })
  })

  describe('calculateMonthlyCashflow', () => {
    it('excludes transfer principal from income/expense, includes transfer adminFee in expense, and filters by monthKey', () => {
      const summary = calculateMonthlyCashflow(
        [
          makeTx({
            id: 't1',
            type: 'income',
            amount: 8_000_000,
            categoryId: 'cat_inc_gaji',
            monthKey: '2026-12',
          }),
          makeTx({
            id: 't2',
            type: 'expense',
            amount: 150_000,
            categoryId: 'cat_exp_makan_minum',
            monthKey: '2026-12',
          }),
          makeTx({
            id: 't3',
            type: 'transfer',
            amount: 1_000_000,
            adminFee: 2_500,
            accountId: 'acc_bca',
            toAccountId: 'acc_gopay',
            categoryId: undefined,
            monthKey: '2026-12',
          }),
          // Different month should be ignored
          makeTx({
            id: 't4',
            type: 'expense',
            amount: 999_000,
            categoryId: 'cat_exp_belanja',
            monthKey: '2026-11',
          }),
        ],
        '2026-12',
      )

      expect(summary).toEqual({
        monthKey: '2026-12',
        totalIncome: 8_000_000,
        totalExpense: 152_500,
        netCashflow: 7_847_500,
        expenseByCategory: {
          cat_exp_makan_minum: 150_000,
          [TRANSFER_ADMIN_FEE_CATEGORY_ID]: 2_500,
        },
      })
    })
  })

  describe('calculateCashflowBaseline', () => {
    const today = new Date(2026, 11, 30, 12, 0, 0) // 2026-12-30

    it('returns zeros and hasSufficientHistory=false when history is empty or outside window', () => {
      expect(calculateCashflowBaseline([], today)).toEqual({
        sampleDays: 0,
        totalIncome: 0,
        totalExpense: 0,
        avgDailyIncome: 0,
        avgDailyExpense: 0,
        avgDailyNet: 0,
        hasSufficientHistory: false,
      })

      // 35 days ago (outside 30-day window) and future date (daysAgo < 0)
      const outside = calculateCashflowBaseline(
        [
          makeTx({ date: new Date(2026, 10, 20), type: 'income', amount: 5_000_000 }),
          makeTx({ date: new Date(2027, 0, 2), type: 'expense', amount: 50_000 }),
        ],
        today,
      )
      expect(outside.sampleDays).toBe(0)
      expect(outside.hasSufficientHistory).toBe(false)
    })

    it('calculates sampleDays < 14 accurately with hasSufficientHistory=false', () => {
      // Earliest transaction is 5 days ago (2026-12-25) -> sampleDays = 6
      const result = calculateCashflowBaseline(
        [
          makeTx({ date: new Date(2026, 11, 25), type: 'income', amount: 600_000 }),
          makeTx({ date: new Date(2026, 11, 28), type: 'expense', amount: 180_000 }),
          makeTx({
            date: new Date(2026, 11, 30),
            type: 'transfer',
            amount: 500_000,
            adminFee: 6_000,
          }),
        ],
        today,
      )

      expect(result.sampleDays).toBe(6)
      expect(result.totalIncome).toBe(600_000)
      expect(result.totalExpense).toBe(186_000)
      expect(result.avgDailyIncome).toBe(100_000)
      expect(result.avgDailyExpense).toBe(31_000)
      expect(result.avgDailyNet).toBe(69_000)
      expect(result.hasSufficientHistory).toBe(false)
    })

    it('sets hasSufficientHistory=true at >= 14 days and caps sampleDays at 30', () => {
      // Earliest transaction is 29 days ago (2026-12-01) -> sampleDays = 30
      const result = calculateCashflowBaseline(
        [
          makeTx({ date: new Date(2026, 11, 1), type: 'income', amount: 9_000_000 }),
          makeTx({ date: new Date(2026, 11, 15), type: 'expense', amount: 3_000_000 }),
        ],
        today,
      )

      expect(result.sampleDays).toBe(30)
      expect(result.avgDailyIncome).toBe(300_000)
      expect(result.avgDailyExpense).toBe(100_000)
      expect(result.avgDailyNet).toBe(200_000)
      expect(result.hasSufficientHistory).toBe(true)
    })
  })

  describe('calculateTodayExpenseTotal', () => {
    it('sums only today expenses and transfer adminFee', () => {
      const today = new Date(2026, 11, 8, 15, 0, 0)
      const total = calculateTodayExpenseTotal(
        [
          makeTx({ date: new Date(2026, 11, 8, 8, 30), type: 'expense', amount: 40_000 }),
          makeTx({
            date: new Date(2026, 11, 8, 12, 0),
            type: 'transfer',
            amount: 500_000,
            adminFee: 2_500,
          }),
          makeTx({ date: new Date(2026, 11, 8, 13, 0), type: 'income', amount: 1_000_000 }),
          makeTx({ date: new Date(2026, 11, 7, 23, 0), type: 'expense', amount: 90_000 }),
        ],
        today,
      )

      expect(total).toBe(42_500)
    })
  })

  describe('filterTransactions', () => {
    const txs: Transaction[] = [
      makeTx({
        id: 'tx-1',
        type: 'expense',
        accountId: 'acc_gopay',
        categoryId: 'cat_exp_makan_minum',
        amount: 50_000,
        note: 'Kopi susu pagi',
        monthKey: '2026-12',
      }),
      makeTx({
        id: 'tx-2',
        type: 'income',
        accountId: 'acc_bca',
        categoryId: 'cat_inc_gaji',
        amount: 8_000_000,
        note: 'Gaji Desember',
        monthKey: '2026-12',
      }),
      makeTx({
        id: 'tx-3',
        type: 'transfer',
        accountId: 'acc_bca',
        toAccountId: 'acc_gopay',
        amount: 500_000,
        adminFee: 2_500,
        categoryId: undefined,
        note: 'Top up ewallet',
        monthKey: '2026-12',
      }),
      makeTx({
        id: 'tx-4',
        type: 'expense',
        accountId: 'acc_tunai',
        categoryId: 'cat_exp_transportasi',
        amount: 20_000,
        note: 'Parkir',
        monthKey: '2026-11',
      }),
    ]

    it('filters by account and type (AC-5)', () => {
      const filtered = filterTransactions(txs, {
        monthKey: '2026-12',
        accountId: 'acc_gopay',
        type: 'expense',
      })
      expect(filtered.map((t) => t.id)).toEqual(['tx-1'])
    })

    it('includes transfers where accountId is either source or destination', () => {
      const filtered = filterTransactions(txs, {
        accountId: 'acc_gopay',
        type: 'all',
      })
      expect(filtered.map((t) => t.id)).toEqual(['tx-1', 'tx-3'])
    })

    it('filters by category including transfer adminFee category and searchQuery', () => {
      expect(
        filterTransactions(txs, { categoryId: TRANSFER_ADMIN_FEE_CATEGORY_ID }).map((t) => t.id),
      ).toEqual(['tx-3'])

      expect(filterTransactions(txs, { searchQuery: '  KOPI  ' }).map((t) => t.id)).toEqual([
        'tx-1',
      ])
    })
  })

  describe('groupTransactionsByDate & toDateKey', () => {
    it('groups by local calendar day descending with daily subtotals and sorts items within day', () => {
      const d1 = new Date(2026, 11, 8, 9, 0, 0)
      const d2 = new Date(2026, 11, 8, 14, 0, 0)
      const d2SameTimeLaterCreated = new Date(2026, 11, 8, 14, 0, 0)
      const dPrev = new Date(2026, 11, 7, 18, 0, 0)

      expect(toDateKey(d1)).toBe('2026-12-08')

      const groups = groupTransactionsByDate([
        makeTx({
          id: 'prev-1',
          type: 'income',
          amount: 1_000_000,
          date: dPrev,
        }),
        makeTx({
          id: 'today-early',
          type: 'expense',
          amount: 25_000,
          date: d1,
        }),
        makeTx({
          id: 'today-late-1',
          type: 'transfer',
          amount: 300_000,
          adminFee: 2_500,
          date: d2,
          createdAt: new Date(2026, 11, 8, 14, 0, 1),
        }),
        makeTx({
          id: 'today-late-2',
          type: 'expense',
          amount: 45_000,
          date: d2SameTimeLaterCreated,
          createdAt: new Date(2026, 11, 8, 14, 0, 5),
        }),
      ])

      expect(groups).toHaveLength(2)
      expect(groups[0]!.dateKey).toBe('2026-12-08')
      expect(groups[0]!.totalIncome).toBe(0)
      expect(groups[0]!.totalExpense).toBe(72_500)
      expect(groups[0]!.transactions.map((t) => t.id)).toEqual([
        'today-late-2',
        'today-late-1',
        'today-early',
      ])

      expect(groups[1]!.dateKey).toBe('2026-12-07')
      expect(groups[1]!.totalIncome).toBe(1_000_000)
      expect(groups[1]!.totalExpense).toBe(0)
    })
  })
})
