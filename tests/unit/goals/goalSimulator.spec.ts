import { describe, expect, it } from 'vitest'
import { addDays } from '@/shared/utils/date'
import { simulateGoalActionPlan } from '@/modules/goals/domain/goalSimulator'

describe('simulateGoalActionPlan (pure domain engine)', () => {
  const today = new Date(2026, 11, 8, 10, 0, 0) // 8 Dec 2026

  it('AC-1: calculates remainingTarget, dailyGap, needs_adjustment, and feasible strategies accurately', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 2_000_000,
      targetDate: addDays(today, 40),
      today,
      avgDailyIncome: 250_000,
      avgDailyExpense: 150_000,
    })

    expect(result.remainingTarget).toBe(8_000_000)
    expect(result.remainingDays).toBe(40)
    expect(result.progressPercent).toBe(20)
    expect(result.requiredDailySaving).toBe(200_000)
    expect(result.requiredWeeklySaving).toBe(1_400_000)
    expect(result.requiredMonthlySaving).toBe(6_000_000)
    expect(result.currentDailyNet).toBe(100_000)
    expect(result.dailyGap).toBe(100_000)
    expect(result.feasibility).toBe('needs_adjustment')

    // Strategy 1: Increase Income
    expect(result.strategies.increaseIncomeOnly).toEqual({
      extraDailyIncomeNeeded: 100_000,
      newDailyIncomeTarget: 350_000,
    })

    // Strategy 2: Cut Expense
    expect(result.strategies.cutExpenseOnly).toEqual({
      feasible: true,
      dailyCutNeeded: 100_000,
      maxDailyExpenseAllowed: 50_000,
    })

    // Strategy 3 default (no slider override -> uses baseline 100k/day -> 80 days -> 40 days late)
    expect(result.strategies.simulatedCombination.projectedDailyNet).toBe(100_000)
    expect(result.strategies.simulatedCombination.estimatedDaysNeeded).toBe(80)
    expect(result.strategies.simulatedCombination.daysDeltaFromTarget).toBe(40)
    expect(result.strategies.simulatedCombination.isTargetMetOnTime).toBe(false)
    expect(result.strategies.simulatedCombination.estimatedCompletionDate).toEqual(addDays(today, 80))
  })

  it('AC-2 & E1: detects critical feasibility and cutExpenseOnly.feasible === false when requiredDailySaving > avgDailyIncome', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 50),
      today,
      avgDailyIncome: 150_000,
      avgDailyExpense: 100_000,
    })

    expect(result.requiredDailySaving).toBe(200_000)
    expect(result.currentDailyNet).toBe(50_000)
    expect(result.dailyGap).toBe(150_000)
    expect(result.feasibility).toBe('critical')
    expect(result.strategies.increaseIncomeOnly).toEqual({
      extraDailyIncomeNeeded: 150_000,
      newDailyIncomeTarget: 300_000,
    })
    expect(result.strategies.cutExpenseOnly).toEqual({
      feasible: false,
      dailyCutNeeded: 150_000,
      maxDailyExpenseAllowed: -50_000,
    })
  })

  it('marks cutExpenseOnly.feasible === false at exact zero boundary (maxDailyExpenseAllowed === 0)', () => {
    // requiredDailySaving = 200k, avgDailyIncome = 200k, avgDailyExpense = 100k
    // currentDailyNet = 100k, dailyGap = 100k, maxDailyExpenseAllowed = 100k - 100k = 0 -> not feasible!
    const result = simulateGoalActionPlan({
      targetAmount: 2_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 10),
      today,
      avgDailyIncome: 200_000,
      avgDailyExpense: 100_000,
    })

    expect(result.feasibility).toBe('needs_adjustment')
    expect(result.strategies.cutExpenseOnly.maxDailyExpenseAllowed).toBe(0)
    expect(result.strategies.cutExpenseOnly.feasible).toBe(false)
  })

  it('AC-3: simulates What-If combination sliders in real-time (on-time, faster, late, and non-positive net)', () => {
    // Exact on-time scenario from AC-3
    const onTime = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 50),
      today,
      avgDailyIncome: 150_000,
      avgDailyExpense: 100_000,
      extraDailyIncome: 100_000,
      customDailyExpenseCap: 50_000,
    })

    expect(onTime.strategies.simulatedCombination).toEqual({
      projectedDailyIncome: 250_000,
      projectedDailyExpense: 50_000,
      projectedDailyNet: 200_000,
      isTargetMetOnTime: true,
      estimatedDaysNeeded: 50,
      estimatedCompletionDate: addDays(today, 50),
      daysDeltaFromTarget: 0,
    })

    // Faster than target (negative daysDeltaFromTarget)
    const faster = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 50),
      today,
      avgDailyIncome: 150_000,
      avgDailyExpense: 100_000,
      extraDailyIncome: 150_000,
      customDailyExpenseCap: 50_000,
    })
    expect(faster.strategies.simulatedCombination.projectedDailyNet).toBe(250_000)
    expect(faster.strategies.simulatedCombination.estimatedDaysNeeded).toBe(40)
    expect(faster.strategies.simulatedCombination.daysDeltaFromTarget).toBe(-10)
    expect(faster.strategies.simulatedCombination.isTargetMetOnTime).toBe(true)

    // Non-positive projected net -> null completion estimates
    const deficitSim = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 50),
      today,
      avgDailyIncome: 150_000,
      avgDailyExpense: 100_000,
      extraDailyIncome: 0,
      customDailyExpenseCap: 150_000,
    })
    expect(deficitSim.strategies.simulatedCombination).toEqual({
      projectedDailyIncome: 150_000,
      projectedDailyExpense: 150_000,
      projectedDailyNet: 0,
      isTargetMetOnTime: false,
      estimatedDaysNeeded: null,
      estimatedCompletionDate: null,
      daysDeltaFromTarget: null,
    })
  })

  it('returns on_track with zero gap when currentDailyNet already meets or exceeds requiredDailySaving', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 5_000_000,
      currentSavedAmount: 1_000_000,
      targetDate: addDays(today, 40),
      today,
      avgDailyIncome: 250_000,
      avgDailyExpense: 120_000, // net 130k vs required 100k
    })

    expect(result.requiredDailySaving).toBe(100_000)
    expect(result.currentDailyNet).toBe(130_000)
    expect(result.dailyGap).toBe(0)
    expect(result.feasibility).toBe('on_track')
    expect(result.strategies.increaseIncomeOnly.extraDailyIncomeNeeded).toBe(0)
    expect(result.strategies.cutExpenseOnly.feasible).toBe(true)
    expect(result.strategies.simulatedCombination.isTargetMetOnTime).toBe(true)
    expect(result.strategies.simulatedCombination.daysDeltaFromTarget).toBeLessThan(0)
  })

  it('E2: covers cashflow deficit before saving (avgDailyExpense > avgDailyIncome)', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 1_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 10),
      today,
      avgDailyIncome: 80_000,
      avgDailyExpense: 100_000, // net = -20k
    })

    expect(result.requiredDailySaving).toBe(100_000)
    expect(result.currentDailyNet).toBe(-20_000)
    expect(result.dailyGap).toBe(120_000) // covers -20k deficit + 100k saving
    expect(result.feasibility).toBe('critical')
    expect(result.strategies.increaseIncomeOnly).toEqual({
      extraDailyIncomeNeeded: 120_000,
      newDailyIncomeTarget: 200_000,
    })
    expect(result.strategies.cutExpenseOnly).toEqual({
      feasible: false,
      dailyCutNeeded: 120_000,
      maxDailyExpenseAllowed: -20_000,
    })
    expect(result.strategies.simulatedCombination.estimatedCompletionDate).toBeNull()
  })

  it('rounds requiredDailySaving UP (Math.ceil) so target is guaranteed to be met', () => {
    // 1_000_000 / 3 = 333_333.33 -> 333_334
    const result = simulateGoalActionPlan({
      targetAmount: 1_000_000,
      currentSavedAmount: 0,
      targetDate: addDays(today, 3),
      today,
      avgDailyIncome: 500_000,
      avgDailyExpense: 100_000,
    })

    expect(result.requiredDailySaving).toBe(333_334)
    expect(result.requiredDailySaving * 3).toBeGreaterThanOrEqual(1_000_000)
  })

  it('E5: handles achieved goals (currentSavedAmount >= targetAmount) cleanly', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 10_000_000,
      currentSavedAmount: 10_500_000,
      targetDate: addDays(today, 20),
      today,
      avgDailyIncome: 150_000,
      avgDailyExpense: 100_000,
    })

    expect(result.remainingTarget).toBe(0)
    expect(result.progressPercent).toBe(100)
    expect(result.requiredDailySaving).toBe(0)
    expect(result.requiredWeeklySaving).toBe(0)
    expect(result.requiredMonthlySaving).toBe(0)
    expect(result.dailyGap).toBe(0)
    expect(result.feasibility).toBe('achieved')
    expect(result.strategies.simulatedCombination.isTargetMetOnTime).toBe(true)
    expect(result.strategies.simulatedCombination.estimatedDaysNeeded).toBe(0)
    expect(result.strategies.simulatedCombination.daysDeltaFromTarget).toBe(-20)

    // Achieved even when past deadline or targetAmount === 0
    const achievedPast = simulateGoalActionPlan({
      targetAmount: 0,
      currentSavedAmount: 0,
      targetDate: addDays(today, -5),
      today,
      avgDailyIncome: 0,
      avgDailyExpense: 0,
    })
    expect(achievedPast.feasibility).toBe('achieved')
    expect(achievedPast.progressPercent).toBe(0)
    expect(achievedPast.strategies.simulatedCombination.daysDeltaFromTarget).toBe(0)
  })

  it('handles overdue goals (remainingDays <= 0 and remainingTarget > 0) for both positive and non-positive projected net', () => {
    const overduePositive = simulateGoalActionPlan({
      targetAmount: 5_000_000,
      currentSavedAmount: 2_000_000,
      targetDate: addDays(today, -5),
      today,
      avgDailyIncome: 200_000,
      avgDailyExpense: 100_000,
    })

    expect(overduePositive.feasibility).toBe('overdue')
    expect(overduePositive.remainingDays).toBe(-5)
    expect(overduePositive.remainingTarget).toBe(3_000_000)
    expect(overduePositive.requiredDailySaving).toBe(3_000_000)
    expect(overduePositive.strategies.simulatedCombination.isTargetMetOnTime).toBe(false)
    expect(overduePositive.strategies.simulatedCombination.estimatedDaysNeeded).toBe(30)
    expect(overduePositive.strategies.simulatedCombination.estimatedCompletionDate).toEqual(
      addDays(today, 30),
    )
    expect(overduePositive.strategies.simulatedCombination.daysDeltaFromTarget).toBe(35)

    const overdueZeroNet = simulateGoalActionPlan({
      targetAmount: 1_000_000,
      currentSavedAmount: 0,
      targetDate: today, // remainingDays === 0
      today,
      avgDailyIncome: 100_000,
      avgDailyExpense: 100_000,
    })

    expect(overdueZeroNet.feasibility).toBe('overdue')
    expect(overdueZeroNet.strategies.simulatedCombination.estimatedDaysNeeded).toBeNull()
    expect(overdueZeroNet.strategies.simulatedCombination.estimatedCompletionDate).toBeNull()
    expect(overdueZeroNet.strategies.simulatedCombination.daysDeltaFromTarget).toBeNull()
  })

  it('sanitizes non-finite numeric inputs safely', () => {
    const result = simulateGoalActionPlan({
      targetAmount: 1_000_000,
      currentSavedAmount: Number.NaN,
      targetDate: addDays(today, 10),
      today,
      avgDailyIncome: Number.NaN,
      avgDailyExpense: Number.NaN,
    })

    expect(result.remainingTarget).toBe(1_000_000)
    expect(result.requiredDailySaving).toBe(100_000)
    expect(result.feasibility).toBe('critical')
  })
})
