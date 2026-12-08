import { describe, expect, it } from 'vitest'
import {
  buildBudgetDocId,
  calculateBudgetProgress,
  calculateDailyRemainingAllowance,
  calculateMonthlyBudgetOverview,
  calculateUsagePercent,
  getDaysInMonthKey,
  getNextMonthKey,
  getPreviousMonthKey,
  isValidMonthKey,
  resolveBudgetStatus,
  validateUpsertBudgetInput,
} from '@/modules/budgets/domain/budgetCalculator'
import type { BudgetCategoryMeta, BudgetItem } from '@/modules/budgets/domain/budget.types'

function makeBudget(
  categoryId: string,
  limitAmount: number,
  monthKey = '2026-12',
): BudgetItem {
  const now = new Date('2026-12-01T00:00:00Z')
  return {
    id: buildBudgetDocId(monthKey, categoryId),
    monthKey,
    categoryId,
    limitAmount,
    createdAt: now,
    updatedAt: now,
  }
}

const sampleCategories: BudgetCategoryMeta[] = [
  { id: 'cat_exp_keluarga', name: 'Keluarga', color: '#157a54', icon: 'Users' },
  { id: 'cat_exp_makan', name: 'Makan & Minum', color: '#c68b2c', icon: 'Utensils' },
  { id: 'cat_exp_hiburan', name: 'Hiburan', color: '#2d5b75', icon: 'Film' },
  { id: 'cat_exp_tabungan', name: 'Tabungan', color: '#115e42', icon: 'PiggyBank' },
]

describe('budgetCalculator', () => {
  describe('monthKey & deterministic ID helpers', () => {
    it('builds deterministic budget document IDs', () => {
      expect(buildBudgetDocId('2026-12', 'cat_exp_makan')).toBe('2026-12_cat_exp_makan')
    })

    it('validates YYYY-MM month keys strictly', () => {
      expect(isValidMonthKey('2026-01')).toBe(true)
      expect(isValidMonthKey('2026-12')).toBe(true)
      expect(isValidMonthKey('2026-00')).toBe(false)
      expect(isValidMonthKey('2026-13')).toBe(false)
      expect(isValidMonthKey('2026-1')).toBe(false)
      expect(isValidMonthKey('invalid')).toBe(false)
    })

    it('computes previous month key for normal months and year rollover (E5)', () => {
      expect(getPreviousMonthKey('2026-12')).toBe('2026-11')
      expect(getPreviousMonthKey('2026-10')).toBe('2026-09')
      expect(getPreviousMonthKey('2027-01')).toBe('2026-12')
      expect(getPreviousMonthKey('2026-01')).toBe('2025-12')
    })

    it('computes next month key across year rollover', () => {
      expect(getNextMonthKey('2026-11')).toBe('2026-12')
      expect(getNextMonthKey('2026-12')).toBe('2027-01')
    })

    it('returns accurate calendar days for month keys including leap years', () => {
      expect(getDaysInMonthKey('2026-12')).toBe(31)
      expect(getDaysInMonthKey('2026-11')).toBe(30)
      expect(getDaysInMonthKey('2026-02')).toBe(28)
      expect(getDaysInMonthKey('2028-02')).toBe(29)
    })

    it('validates upsert budget inputs', () => {
      expect(
        validateUpsertBudgetInput({
          monthKey: '2026-12',
          categoryId: 'cat_exp_makan',
          limitAmount: 1_000_000,
        }),
      ).toEqual({ valid: true })

      expect(
        validateUpsertBudgetInput({
          monthKey: '2026-13',
          categoryId: 'cat_exp_makan',
          limitAmount: 1_000_000,
        }).valid,
      ).toBe(false)

      expect(
        validateUpsertBudgetInput({
          monthKey: '2026-12',
          categoryId: '   ',
          limitAmount: 1_000_000,
        }).valid,
      ).toBe(false)

      expect(
        validateUpsertBudgetInput({
          monthKey: '2026-12',
          categoryId: 'cat_exp_makan',
          limitAmount: 0,
        }).valid,
      ).toBe(false)

      expect(
        validateUpsertBudgetInput({
          monthKey: '2026-12',
          categoryId: 'cat_exp_makan',
          limitAmount: -50_000,
        }).valid,
      ).toBe(false)
    })
  })

  describe('usagePercent & status thresholds (AC-2)', () => {
    it('classifies exact boundary thresholds: 79.9% safe, 80.0% warning, 99.9% warning, 100.0% overbudget', () => {
      const p799 = calculateUsagePercent(799_000, 1_000_000)
      expect(p799).toBe(79.9)
      expect(resolveBudgetStatus(p799)).toBe('safe')

      const p800 = calculateUsagePercent(800_000, 1_000_000)
      expect(p800).toBe(80.0)
      expect(resolveBudgetStatus(p800)).toBe('warning')

      const p999 = calculateUsagePercent(999_000, 1_000_000)
      expect(p999).toBe(99.9)
      expect(resolveBudgetStatus(p999)).toBe('warning')

      const p1000 = calculateUsagePercent(1_000_000, 1_000_000)
      expect(p1000).toBe(100.0)
      expect(resolveBudgetStatus(p1000)).toBe('overbudget')

      const p1200 = calculateUsagePercent(2_400_000, 2_000_000)
      expect(p1200).toBe(120)
      expect(resolveBudgetStatus(p1200)).toBe('overbudget')
    })

    it('returns 0% safely when limitAmount is 0', () => {
      expect(calculateUsagePercent(500_000, 0)).toBe(0)
      expect(resolveBudgetStatus(0)).toBe('safe')
    })
  })

  describe('dailyRemainingAllowance (E2, E4)', () => {
    it('divides remaining amount by remaining calendar days in the current month (mid-month)', () => {
      // Dec 12 -> 31 - 12 + 1 = 20 days remaining
      const today = new Date(2026, 11, 12)
      expect(calculateDailyRemainingAllowance(1_000_000, '2026-12', today)).toBe(50_000)
    })

    it('handles final day of month without division by zero (E4)', () => {
      // Dec 31 -> 1 day remaining
      const dec31 = new Date(2026, 11, 31)
      expect(calculateDailyRemainingAllowance(450_000, '2026-12', dec31)).toBe(450_000)
    })

    it('returns 0 for past months regardless of remaining budget', () => {
      const today = new Date(2026, 11, 8)
      expect(calculateDailyRemainingAllowance(1_000_000, '2026-11', today)).toBe(0)
      expect(calculateDailyRemainingAllowance(1_000_000, '2025-12', today)).toBe(0)
    })

    it('divides remaining amount by total days in month for future months', () => {
      const today = new Date(2026, 11, 8)
      // Jan 2027 has 31 days: Math.floor(3_100_000 / 31) = 100_000
      expect(calculateDailyRemainingAllowance(3_100_000, '2027-01', today)).toBe(100_000)
      // Feb 2027 has 28 days: Math.floor(2_800_000 / 28) = 100_000
      expect(calculateDailyRemainingAllowance(2_800_000, '2027-02', today)).toBe(100_000)
    })

    it('returns 0 when remainingAmount is 0 or negative (overbudget E2)', () => {
      const today = new Date(2026, 11, 8)
      expect(calculateDailyRemainingAllowance(0, '2026-12', today)).toBe(0)
      expect(calculateDailyRemainingAllowance(-400_000, '2026-12', today)).toBe(0)
    })
  })

  describe('calculateBudgetProgress & calculateMonthlyBudgetOverview', () => {
    it('computes single item progress for AC-1 (50% safe) and E2 (120% overbudget)', () => {
      const today = new Date(2026, 11, 12) // 20 remaining days in Dec 2026

      // AC-1: Keluarga spent Rp1.000.000 of Rp2.000.000
      const keluargaProgress = calculateBudgetProgress(
        makeBudget('cat_exp_keluarga', 2_000_000),
        1_000_000,
        sampleCategories[0],
        today,
      )
      expect(keluargaProgress).toMatchObject({
        categoryName: 'Keluarga',
        spentAmount: 1_000_000,
        remainingAmount: 1_000_000,
        usagePercent: 50,
        status: 'safe',
        dailyRemainingAllowance: 50_000,
      })

      // E2: Overbudget Rp2.400.000 / Rp2.000.000 -> 120%, remaining -400.000, daily 0
      const overbudgetProgress = calculateBudgetProgress(
        makeBudget('cat_exp_makan', 2_000_000),
        2_400_000,
        sampleCategories[1],
        today,
      )
      expect(overbudgetProgress).toMatchObject({
        categoryName: 'Makan & Minum',
        spentAmount: 2_400_000,
        remainingAmount: -400_000,
        usagePercent: 120,
        status: 'overbudget',
        dailyRemainingAllowance: 0,
      })
    })

    it('sorts items descending by usagePercent and detects unbudgetedSpent (E3, AC-4)', () => {
      const today = new Date(2026, 11, 8) // 24 remaining days in Dec 2026
      const budgets: BudgetItem[] = [
        makeBudget('cat_exp_keluarga', 2_000_000, '2026-12'), // 50%
        makeBudget('cat_exp_makan', 1_000_000, '2026-12'), // 105%
        makeBudget('cat_exp_tabungan', 1_000_000, '2026-12'), // 80%
        // Different month should be ignored
        makeBudget('cat_exp_hiburan', 500_000, '2026-11'),
      ]

      const expenseByCategory: Record<string, number> = {
        cat_exp_keluarga: 1_000_000,
        cat_exp_makan: 1_050_000,
        cat_exp_tabungan: 800_000,
        cat_exp_hiburan: 300_000, // Unbudgeted in 2026-12!
      }

      const overview = calculateMonthlyBudgetOverview({
        monthKey: '2026-12',
        budgets,
        expenseByCategory,
        categories: sampleCategories,
        today,
      })

      expect(overview.monthKey).toBe('2026-12')
      expect(overview.items.map((item) => item.budget.categoryId)).toEqual([
        'cat_exp_makan', // 105%
        'cat_exp_tabungan', // 80%
        'cat_exp_keluarga', // 50%
      ])
      expect(overview.items.map((item) => item.status)).toEqual([
        'overbudget',
        'warning',
        'safe',
      ])

      expect(overview.totalAllocated).toBe(4_000_000)
      expect(overview.totalSpentBudgeted).toBe(2_850_000)
      expect(overview.totalRemaining).toBe(1_150_000)
      expect(overview.overallUsagePercent).toBe(71.3)
      expect(overview.overallStatus).toBe('safe')

      // E3 / AC-4: Unbudgeted spending
      expect(overview.unbudgetedSpent).toBe(300_000)
      expect(overview.unbudgetedCategories).toEqual([
        {
          categoryId: 'cat_exp_hiburan',
          categoryName: 'Hiburan',
          categoryColor: '#2d5b75',
          categoryIcon: 'Film',
          spentAmount: 300_000,
        },
      ])
    })

    it('handles empty budgets with existing unbudgeted expenses cleanly', () => {
      const overview = calculateMonthlyBudgetOverview({
        monthKey: '2026-12',
        budgets: [],
        expenseByCategory: { cat_exp_hiburan: 250_000 },
        categories: sampleCategories,
        today: new Date(2026, 11, 8),
      })

      expect(overview.totalAllocated).toBe(0)
      expect(overview.totalSpentBudgeted).toBe(0)
      expect(overview.totalRemaining).toBe(0)
      expect(overview.overallUsagePercent).toBe(0)
      expect(overview.overallStatus).toBe('safe')
      expect(overview.items).toEqual([])
      expect(overview.unbudgetedSpent).toBe(250_000)
      expect(overview.unbudgetedCategories).toHaveLength(1)
    })
  })
})
