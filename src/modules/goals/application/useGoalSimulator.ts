import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { simulateGoalActionPlan } from '../domain/goalSimulator'
import type {
  ApplyGoalStrategyInput,
  GoalSimulationResult,
  GoalWithProgress,
} from '../domain/goal.types'
import { useGoalStore } from './useGoalStore'

export const EXTRA_INCOME_SLIDER_STEP = 10_000
export const EXPENSE_CAP_SLIDER_STEP = 5_000

function roundUpToStep(value: number, step: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return step
  }
  return Math.ceil(value / step) * step
}

/**
 * Reactive composable powering the What-If Action Simulator (SPEC-005).
 * Keeps slider state purely in memory until the user explicitly clicks
 * "Terapkan sebagai Target Harian".
 */
export function useGoalSimulator(goalProgressRef: Ref<GoalWithProgress | null | undefined>) {
  const goalStore = useGoalStore()

  const extraDailyIncome = ref(0)
  const customDailyExpenseCap = ref(0)
  const hasUserTouchedSliders = ref(false)

  function syncSlidersFromGoalAndBaseline(): void {
    const item = goalProgressRef.value
    const baseline = goalStore.effectiveBaseline

    if (!item) {
      extraDailyIncome.value = 0
      customDailyExpenseCap.value = baseline.avgDailyExpense
      hasUserTouchedSliders.value = false
      return
    }

    const savedExpenseCap = item.goal.customDailyExpenseCap
    const savedIncomeTarget = item.goal.customDailyIncomeTarget

    customDailyExpenseCap.value =
      savedExpenseCap !== undefined ? savedExpenseCap : baseline.avgDailyExpense
    extraDailyIncome.value =
      savedIncomeTarget !== undefined
        ? Math.max(0, savedIncomeTarget - baseline.avgDailyIncome)
        : 0
    hasUserTouchedSliders.value = false
  }

  // Re-initialize sliders when switching goals
  watch(
    () => goalProgressRef.value?.goal.id,
    () => {
      syncSlidersFromGoalAndBaseline()
    },
    { immediate: true },
  )

  // Keep default sliders synced with baseline updates while the user hasn't dragged them yet
  watch(
    () => [
      goalStore.effectiveBaseline.avgDailyIncome,
      goalStore.effectiveBaseline.avgDailyExpense,
      goalProgressRef.value?.goal.customDailyExpenseCap,
      goalProgressRef.value?.goal.customDailyIncomeTarget,
    ],
    () => {
      if (!hasUserTouchedSliders.value) {
        syncSlidersFromGoalAndBaseline()
      }
    },
  )

  // Baseline simulation without What-If slider overrides (used for slider upper bounds)
  const baselineSimulation = computed<GoalSimulationResult | null>(() => {
    const item = goalProgressRef.value
    if (!item) return null

    const baseline = goalStore.effectiveBaseline
    return simulateGoalActionPlan({
      targetAmount: item.goal.targetAmount,
      currentSavedAmount: item.currentSavedAmount,
      targetDate: item.goal.targetDate,
      today: new Date(),
      avgDailyIncome: baseline.avgDailyIncome,
      avgDailyExpense: baseline.avgDailyExpense,
    })
  })

  const simulation: ComputedRef<GoalSimulationResult | null> = computed(() => {
    const item = goalProgressRef.value
    if (!item) return null

    const baseline = goalStore.effectiveBaseline
    return simulateGoalActionPlan({
      targetAmount: item.goal.targetAmount,
      currentSavedAmount: item.currentSavedAmount,
      targetDate: item.goal.targetDate,
      today: new Date(),
      avgDailyIncome: baseline.avgDailyIncome,
      avgDailyExpense: baseline.avgDailyExpense,
      extraDailyIncome: extraDailyIncome.value,
      customDailyExpenseCap: customDailyExpenseCap.value,
    })
  })

  const extraIncomeSliderMax = computed<number>(() => {
    const required = baselineSimulation.value?.requiredDailySaving ?? 0
    const gap = baselineSimulation.value?.dailyGap ?? 0
    const rawMax = Math.max(required * 1.5, gap * 1.25, extraDailyIncome.value, 100_000)
    return roundUpToStep(rawMax, EXTRA_INCOME_SLIDER_STEP)
  })

  const expenseCapSliderMax = computed<number>(() => {
    const avgExpense = goalStore.effectiveBaseline.avgDailyExpense
    const rawMax = Math.max(avgExpense * 1.2, customDailyExpenseCap.value, 100_000)
    return roundUpToStep(rawMax, EXPENSE_CAP_SLIDER_STEP)
  })

  function setExtraDailyIncome(value: number): void {
    hasUserTouchedSliders.value = true
    extraDailyIncome.value = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
  }

  function setCustomDailyExpenseCap(value: number): void {
    hasUserTouchedSliders.value = true
    customDailyExpenseCap.value = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
  }

  function applyIncreaseIncomePreset(): void {
    const sim = baselineSimulation.value
    if (!sim) return
    hasUserTouchedSliders.value = true
    extraDailyIncome.value = sim.strategies.increaseIncomeOnly.extraDailyIncomeNeeded
    customDailyExpenseCap.value = goalStore.effectiveBaseline.avgDailyExpense
  }

  function applyCutExpensePreset(): void {
    const sim = baselineSimulation.value
    if (!sim || !sim.strategies.cutExpenseOnly.feasible) return
    hasUserTouchedSliders.value = true
    extraDailyIncome.value = 0
    customDailyExpenseCap.value = Math.max(0, sim.strategies.cutExpenseOnly.maxDailyExpenseAllowed)
  }

  function resetSliders(): void {
    hasUserTouchedSliders.value = true
    extraDailyIncome.value = 0
    customDailyExpenseCap.value = goalStore.effectiveBaseline.avgDailyExpense
  }

  function buildStrategyPayload(): ApplyGoalStrategyInput {
    const baseline = goalStore.effectiveBaseline
    return {
      customDailyExpenseCap: Math.max(0, Math.round(customDailyExpenseCap.value)),
      customDailyIncomeTarget: Math.max(
        0,
        Math.round(baseline.avgDailyIncome + extraDailyIncome.value),
      ),
    }
  }

  return {
    extraDailyIncome,
    customDailyExpenseCap,
    hasUserTouchedSliders,
    baselineSimulation,
    simulation,
    extraIncomeSliderMax,
    expenseCapSliderMax,
    setExtraDailyIncome,
    setCustomDailyExpenseCap,
    applyIncreaseIncomePreset,
    applyCutExpensePreset,
    resetSliders,
    buildStrategyPayload,
  }
}
