import { addDays, diffCalendarDays } from '@/shared/utils/date'
import { calculateGoalProgressPercent } from './goalCalculator'
import type {
  GoalFeasibilityStatus,
  GoalSimulationInput,
  GoalSimulationResult,
} from './goal.types'

function toNonNegativeInt(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

/**
 * Pure, deterministic Smart Action Plan Engine for SPEC-005.
 * Converts an abstract financial goal + cashflow baseline (+ optional What-If sliders)
 * into concrete daily/weekly/monthly saving requirements and 3 actionable strategies.
 */
export function simulateGoalActionPlan(input: GoalSimulationInput): GoalSimulationResult {
  const targetAmount = toNonNegativeInt(input.targetAmount)
  const currentSavedAmount = toNonNegativeInt(input.currentSavedAmount)
  const avgDailyIncome = toNonNegativeInt(input.avgDailyIncome)
  const avgDailyExpense = toNonNegativeInt(input.avgDailyExpense)

  const extraDailyIncome = toNonNegativeInt(input.extraDailyIncome)
  const projectedDailyIncome = avgDailyIncome + extraDailyIncome
  const projectedDailyExpense =
    input.customDailyExpenseCap !== undefined
      ? toNonNegativeInt(input.customDailyExpenseCap)
      : avgDailyExpense
  const projectedDailyNet = projectedDailyIncome - projectedDailyExpense

  const remainingTarget = Math.max(0, targetAmount - currentSavedAmount)
  const remainingDays = diffCalendarDays(input.today, input.targetDate)
  const currentDailyNet = avgDailyIncome - avgDailyExpense

  // Case 1: Target already achieved (E5)
  if (remainingTarget === 0) {
    return {
      remainingTarget: 0,
      remainingDays,
      progressPercent: targetAmount > 0 ? 100 : calculateGoalProgressPercent(currentSavedAmount, targetAmount),
      requiredDailySaving: 0,
      requiredWeeklySaving: 0,
      requiredMonthlySaving: 0,
      currentDailyNet,
      dailyGap: 0,
      feasibility: 'achieved',
      strategies: {
        increaseIncomeOnly: {
          extraDailyIncomeNeeded: 0,
          newDailyIncomeTarget: avgDailyIncome,
        },
        cutExpenseOnly: {
          feasible: true,
          dailyCutNeeded: 0,
          maxDailyExpenseAllowed: avgDailyExpense,
        },
        simulatedCombination: {
          projectedDailyIncome,
          projectedDailyExpense,
          projectedDailyNet,
          isTargetMetOnTime: true,
          estimatedDaysNeeded: 0,
          estimatedCompletionDate: addDays(input.today, 0),
          daysDeltaFromTarget: remainingDays > 0 ? -remainingDays : 0,
        },
      },
    }
  }

  const progressPercent = calculateGoalProgressPercent(currentSavedAmount, targetAmount)

  // Case 2: Past or on deadline with remaining target > 0 (overdue)
  if (remainingDays <= 0) {
    const requiredDailySaving = remainingTarget
    const dailyGap = Math.max(0, requiredDailySaving - currentDailyNet)
    const maxDailyExpenseAllowed = avgDailyExpense - dailyGap

    const hasPositiveProjectedNet = projectedDailyNet > 0
    const estimatedDaysNeeded = hasPositiveProjectedNet
      ? Math.ceil(remainingTarget / projectedDailyNet)
      : null
    const estimatedCompletionDate =
      estimatedDaysNeeded !== null ? addDays(input.today, estimatedDaysNeeded) : null
    const daysDeltaFromTarget =
      estimatedDaysNeeded !== null ? estimatedDaysNeeded - remainingDays : null

    return {
      remainingTarget,
      remainingDays,
      progressPercent,
      requiredDailySaving,
      requiredWeeklySaving: remainingTarget,
      requiredMonthlySaving: remainingTarget,
      currentDailyNet,
      dailyGap,
      feasibility: 'overdue',
      strategies: {
        increaseIncomeOnly: {
          extraDailyIncomeNeeded: dailyGap,
          newDailyIncomeTarget: avgDailyIncome + dailyGap,
        },
        cutExpenseOnly: {
          feasible: maxDailyExpenseAllowed > 0,
          dailyCutNeeded: dailyGap,
          maxDailyExpenseAllowed,
        },
        simulatedCombination: {
          projectedDailyIncome,
          projectedDailyExpense,
          projectedDailyNet,
          isTargetMetOnTime: false,
          estimatedDaysNeeded,
          estimatedCompletionDate,
          daysDeltaFromTarget,
        },
      },
    }
  }

  // Case 3: Normal active timeline (remainingDays > 0 && remainingTarget > 0)
  const requiredDailySaving = Math.ceil(remainingTarget / remainingDays)
  const requiredWeeklySaving = Math.ceil(requiredDailySaving * 7)
  const requiredMonthlySaving = Math.ceil(requiredDailySaving * 30)
  const dailyGap = Math.max(0, requiredDailySaving - currentDailyNet)

  let feasibility: GoalFeasibilityStatus
  if (dailyGap === 0) {
    feasibility = 'on_track'
  } else if (requiredDailySaving > avgDailyIncome) {
    feasibility = 'critical'
  } else {
    feasibility = 'needs_adjustment'
  }

  const maxDailyExpenseAllowed = avgDailyExpense - dailyGap

  let estimatedDaysNeeded: number | null = null
  let estimatedCompletionDate: Date | null = null
  let daysDeltaFromTarget: number | null = null
  let isTargetMetOnTime = false

  if (projectedDailyNet > 0) {
    estimatedDaysNeeded = Math.ceil(remainingTarget / projectedDailyNet)
    estimatedCompletionDate = addDays(input.today, estimatedDaysNeeded)
    daysDeltaFromTarget = estimatedDaysNeeded - remainingDays
    isTargetMetOnTime = estimatedDaysNeeded <= remainingDays
  }

  return {
    remainingTarget,
    remainingDays,
    progressPercent,
    requiredDailySaving,
    requiredWeeklySaving,
    requiredMonthlySaving,
    currentDailyNet,
    dailyGap,
    feasibility,
    strategies: {
      increaseIncomeOnly: {
        extraDailyIncomeNeeded: dailyGap,
        newDailyIncomeTarget: avgDailyIncome + dailyGap,
      },
      cutExpenseOnly: {
        feasible: maxDailyExpenseAllowed > 0,
        dailyCutNeeded: dailyGap,
        maxDailyExpenseAllowed,
      },
      simulatedCombination: {
        projectedDailyIncome,
        projectedDailyExpense,
        projectedDailyNet,
        isTargetMetOnTime,
        estimatedDaysNeeded,
        estimatedCompletionDate,
        daysDeltaFromTarget,
      },
    },
  }
}
