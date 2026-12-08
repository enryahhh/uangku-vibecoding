import { describe, expect, it } from 'vitest'
import {
  calculateGoalProgressPercent,
  calculateGoalSavedAmount,
  calculateLinkedEarmarksTotal,
  normalizeLinkedEarmarkIds,
  selectPrimaryGoal,
  validateCreateGoalInput,
  validateUpdateGoalInput,
} from '@/modules/goals/domain/goalCalculator'
import { simulateGoalActionPlan } from '@/modules/goals/domain/goalSimulator'
import type { FinancialGoal, GoalWithProgress } from '@/modules/goals/domain/goal.types'

function makeGoal(overrides: Partial<FinancialGoal> = {}): FinancialGoal {
  return {
    id: 'goal-1',
    name: 'Dana Menikah',
    targetAmount: 10_000_000,
    manualSavedAmount: 0,
    linkedEarmarkIds: [],
    targetDate: new Date(2027, 1, 1),
    status: 'active',
    createdAt: new Date(2026, 11, 1),
    updatedAt: new Date(2026, 11, 1),
    ...overrides,
  }
}

function makeGoalWithProgress(overrides: Partial<FinancialGoal> = {}): GoalWithProgress {
  const goal = makeGoal(overrides)
  const simulation = simulateGoalActionPlan({
    targetAmount: goal.targetAmount,
    currentSavedAmount: goal.manualSavedAmount,
    targetDate: goal.targetDate,
    today: new Date(2026, 11, 8),
    avgDailyIncome: 200_000,
    avgDailyExpense: 100_000,
  })
  return {
    goal,
    linkedEarmarksTotal: 0,
    currentSavedAmount: goal.manualSavedAmount,
    simulation,
  }
}

describe('goalCalculator (pure domain logic)', () => {
  describe('normalizeLinkedEarmarkIds', () => {
    it('returns empty array for undefined or empty lists', () => {
      expect(normalizeLinkedEarmarkIds(undefined)).toEqual([])
      expect(normalizeLinkedEarmarkIds([])).toEqual([])
    })

    it('trims whitespace, removes empty strings, and deduplicates IDs preserving order', () => {
      expect(normalizeLinkedEarmarkIds([' em-1 ', '', '  ', 'em-2', 'em-1', 'em-3'])).toEqual([
        'em-1',
        'em-2',
        'em-3',
      ])
    })
  })

  describe('calculateLinkedEarmarksTotal & calculateGoalSavedAmount', () => {
    it('sums existing linked earmarks and manualSavedAmount accurately', () => {
      const earmarkMap = {
        'em-mahar': 2_000_000,
        'em-darurat': 1_500_000,
        'em-other': 500_000,
      }

      expect(calculateLinkedEarmarksTotal(['em-mahar', 'em-darurat'], earmarkMap)).toBe(3_500_000)

      const saved = calculateGoalSavedAmount(
        { linkedEarmarkIds: ['em-mahar', 'em-darurat'], manualSavedAmount: 500_000 },
        earmarkMap,
      )
      expect(saved).toBe(4_000_000)
    })

    it('safely ignores deleted/missing earmark IDs without throwing or returning NaN (Edge Case E4)', () => {
      const earmarkMap = {
        'em-mahar': 2_000_000,
        'em-bad': Number.NaN,
      }

      const saved = calculateGoalSavedAmount(
        {
          linkedEarmarkIds: ['em-mahar', 'em-deleted-id', 'em-bad', 'em-mahar'],
          manualSavedAmount: 250_000,
        },
        earmarkMap,
      )
      expect(saved).toBe(2_250_000)
      expect(Number.isNaN(saved)).toBe(false)
    })

    it('clamps negative or non-finite manualSavedAmount to 0', () => {
      expect(
        calculateGoalSavedAmount({ linkedEarmarkIds: [], manualSavedAmount: -50_000 }, {}),
      ).toBe(0)
      expect(
        calculateGoalSavedAmount({ linkedEarmarkIds: [], manualSavedAmount: Number.NaN }, {}),
      ).toBe(0)
    })
  })

  describe('calculateGoalProgressPercent', () => {
    it('computes rounded percentages and clamps at 0 and 100', () => {
      expect(calculateGoalProgressPercent(0, 10_000_000)).toBe(0)
      expect(calculateGoalProgressPercent(2_000_000, 10_000_000)).toBe(20)
      expect(calculateGoalProgressPercent(10_000_000, 10_000_000)).toBe(100)
      expect(calculateGoalProgressPercent(15_000_000, 10_000_000)).toBe(100)
    })

    it('handles zero or invalid targetAmount safely', () => {
      expect(calculateGoalProgressPercent(0, 0)).toBe(0)
      expect(calculateGoalProgressPercent(100_000, 0)).toBe(100)
      expect(calculateGoalProgressPercent(Number.NaN, 1_000_000)).toBe(0)
    })
  })

  describe('validateCreateGoalInput', () => {
    it('accepts valid goal input', () => {
      expect(
        validateCreateGoalInput({
          name: 'Target 10 Juta',
          targetAmount: 10_000_000,
          manualSavedAmount: 500_000,
          linkedEarmarkIds: ['em-1'],
          targetDate: new Date(2027, 7, 1),
        }),
      ).toEqual({ valid: true })
    })

    it('rejects empty name, non-positive targetAmount, negative manualSavedAmount, and invalid targetDate', () => {
      expect(
        validateCreateGoalInput({
          name: '   ',
          targetAmount: 10_000_000,
          targetDate: new Date(2027, 7, 1),
        }),
      ).toMatchObject({ valid: false, field: 'name' })

      expect(
        validateCreateGoalInput({
          name: 'Goal',
          targetAmount: 0,
          targetDate: new Date(2027, 7, 1),
        }),
      ).toMatchObject({ valid: false, field: 'targetAmount' })

      expect(
        validateCreateGoalInput({
          name: 'Goal',
          targetAmount: 1_000_000,
          manualSavedAmount: -100,
          targetDate: new Date(2027, 7, 1),
        }),
      ).toMatchObject({ valid: false, field: 'manualSavedAmount' })

      expect(
        validateCreateGoalInput({
          name: 'Goal',
          targetAmount: 1_000_000,
          targetDate: new Date('invalid'),
        }),
      ).toMatchObject({ valid: false, field: 'targetDate' })
    })
  })

  describe('validateUpdateGoalInput', () => {
    it('allows empty partial update or valid fields', () => {
      expect(validateUpdateGoalInput({})).toEqual({ valid: true })
      expect(
        validateUpdateGoalInput({
          name: 'Updated',
          targetAmount: 5_000_000,
          manualSavedAmount: 0,
          targetDate: new Date(2027, 5, 1),
        }),
      ).toEqual({ valid: true })
    })

    it('rejects invalid explicitly provided fields', () => {
      expect(validateUpdateGoalInput({ name: '  ' })).toMatchObject({
        valid: false,
        field: 'name',
      })
      expect(validateUpdateGoalInput({ targetAmount: -5 })).toMatchObject({
        valid: false,
        field: 'targetAmount',
      })
      expect(validateUpdateGoalInput({ manualSavedAmount: -1 })).toMatchObject({
        valid: false,
        field: 'manualSavedAmount',
      })
      expect(validateUpdateGoalInput({ targetDate: new Date('invalid') })).toMatchObject({
        valid: false,
        field: 'targetDate',
      })
    })
  })

  describe('selectPrimaryGoal', () => {
    it('returns null when there are no active goals', () => {
      expect(selectPrimaryGoal([])).toBeNull()
      expect(
        selectPrimaryGoal([
          makeGoalWithProgress({ id: 'g1', status: 'completed' }),
          makeGoalWithProgress({ id: 'g2', status: 'paused' }),
        ]),
      ).toBeNull()
    })

    it('prioritizes active goals with customDailyExpenseCap over ones without', () => {
      const nearestWithoutCap = makeGoalWithProgress({
        id: 'g-soon',
        targetDate: new Date(2027, 0, 15),
      })
      const laterWithCap = makeGoalWithProgress({
        id: 'g-capped',
        targetDate: new Date(2027, 5, 1),
        customDailyExpenseCap: 75_000,
      })

      expect(selectPrimaryGoal([nearestWithoutCap, laterWithCap])?.goal.id).toBe('g-capped')
    })

    it('picks nearest deadline among candidates and breaks ties by earliest createdAt', () => {
      const later = makeGoalWithProgress({
        id: 'g-later',
        targetDate: new Date(2027, 4, 1),
        createdAt: new Date(2026, 11, 1),
      })
      const tieNewer = makeGoalWithProgress({
        id: 'g-tie-newer',
        targetDate: new Date(2027, 1, 1),
        createdAt: new Date(2026, 11, 5),
      })
      const tieOlder = makeGoalWithProgress({
        id: 'g-tie-older',
        targetDate: new Date(2027, 1, 1),
        createdAt: new Date(2026, 11, 2),
      })

      expect(selectPrimaryGoal([later, tieNewer, tieOlder])?.goal.id).toBe('g-tie-older')
    })
  })
})
