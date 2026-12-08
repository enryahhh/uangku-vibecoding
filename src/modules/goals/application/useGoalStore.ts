import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getGoalRepository } from '@/core/di/repositories'
import { AppError, isAppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAccountStore } from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import { useTransactionStore, type CashflowBaseline } from '@/modules/transactions'
import {
  calculateGoalSavedAmount,
  calculateLinkedEarmarksTotal,
  selectPrimaryGoal,
  validateCreateGoalInput,
  validateUpdateGoalInput,
} from '../domain/goalCalculator'
import { simulateGoalActionPlan } from '../domain/goalSimulator'
import type {
  ApplyGoalStrategyInput,
  CreateGoalInput,
  FinancialGoal,
  GoalStatus,
  GoalWithProgress,
  UpdateGoalInput,
} from '../domain/goal.types'

function normalizeError(err: unknown, fallbackMessage: string): AppError {
  if (isAppError(err)) {
    return err
  }
  return new AppError('UNKNOWN_ERROR', fallbackMessage, err)
}

export interface EffectiveCashflowBaseline {
  avgDailyIncome: number
  avgDailyExpense: number
  avgDailyNet: number
  source: 'history' | 'manual'
  hasSufficientHistory: boolean
  sampleDays: number
}

export const useGoalStore = defineStore('goals', () => {
  const authStore = useAuthStore()
  const accountStore = useAccountStore()
  const transactionStore = useTransactionStore()

  const goals = ref<FinancialGoal[]>([])
  const isLoading = ref(false)
  const isSubmitting = ref(false)
  const error = ref<AppError | null>(null)
  const isSubscribed = ref(false)

  // Optional manual monthly cashflow estimate for new users (< 14 days history, Edge Case E3)
  const manualMonthlyIncome = ref<number | null>(null)
  const manualMonthlyExpense = ref<number | null>(null)
  const isManualBaselineActive = ref(false)

  let unsubscribeGoals: (() => void) | null = null
  let subscribedUid: string | null = null

  const cashflowBaseline = computed<CashflowBaseline>(() => transactionStore.cashflowBaseline)

  const effectiveBaseline = computed<EffectiveCashflowBaseline>(() => {
    const history = cashflowBaseline.value
    if (
      isManualBaselineActive.value &&
      manualMonthlyIncome.value !== null &&
      manualMonthlyExpense.value !== null
    ) {
      const avgDailyIncome = Math.max(0, Math.round(manualMonthlyIncome.value / 30))
      const avgDailyExpense = Math.max(0, Math.round(manualMonthlyExpense.value / 30))
      return {
        avgDailyIncome,
        avgDailyExpense,
        avgDailyNet: avgDailyIncome - avgDailyExpense,
        source: 'manual',
        hasSufficientHistory: history.hasSufficientHistory,
        sampleDays: history.sampleDays,
      }
    }

    return {
      avgDailyIncome: history.avgDailyIncome,
      avgDailyExpense: history.avgDailyExpense,
      avgDailyNet: history.avgDailyNet,
      source: 'history',
      hasSufficientHistory: history.hasSufficientHistory,
      sampleDays: history.sampleDays,
    }
  })

  const allGoalsWithProgress = computed<GoalWithProgress[]>(() => {
    const earmarkMap = accountStore.earmarkAmountMap
    const baseline = effectiveBaseline.value
    const today = new Date()

    return goals.value.map((goal) => {
      const linkedEarmarksTotal = calculateLinkedEarmarksTotal(goal.linkedEarmarkIds, earmarkMap)
      const currentSavedAmount = calculateGoalSavedAmount(goal, earmarkMap)
      const extraDailyIncome =
        goal.customDailyIncomeTarget !== undefined
          ? Math.max(0, goal.customDailyIncomeTarget - baseline.avgDailyIncome)
          : undefined

      const simulation = simulateGoalActionPlan({
        targetAmount: goal.targetAmount,
        currentSavedAmount,
        targetDate: goal.targetDate,
        today,
        avgDailyIncome: baseline.avgDailyIncome,
        avgDailyExpense: baseline.avgDailyExpense,
        extraDailyIncome,
        customDailyExpenseCap: goal.customDailyExpenseCap,
      })

      return {
        goal,
        linkedEarmarksTotal,
        currentSavedAmount,
        simulation,
      }
    })
  })

  const activeGoalsWithProgress = computed<GoalWithProgress[]>(() =>
    allGoalsWithProgress.value.filter((item) => item.goal.status === 'active'),
  )

  const completedGoalsWithProgress = computed<GoalWithProgress[]>(() =>
    allGoalsWithProgress.value.filter((item) => item.goal.status === 'completed'),
  )

  const pausedGoalsWithProgress = computed<GoalWithProgress[]>(() =>
    allGoalsWithProgress.value.filter((item) => item.goal.status === 'paused'),
  )

  /**
   * Primary active goal with full simulation result (exposed for SPEC-006 Dashboard).
   */
  const primaryGoalWithSimulation = computed<GoalWithProgress | null>(() =>
    selectPrimaryGoal(activeGoalsWithProgress.value),
  )

  const primaryGoal = computed<FinancialGoal | null>(
    () => primaryGoalWithSimulation.value?.goal ?? null,
  )

  /**
   * Sum of required daily savings across all active unachieved goals (overview summary).
   */
  const totalActiveRequiredDailySaving = computed<number>(() =>
    activeGoalsWithProgress.value.reduce(
      (sum, item) => sum + item.simulation.requiredDailySaving,
      0,
    ),
  )

  function getGoalById(goalId: string): FinancialGoal | undefined {
    return goals.value.find((goal) => goal.id === goalId)
  }

  function getGoalWithProgressById(goalId: string): GoalWithProgress | undefined {
    return allGoalsWithProgress.value.find((item) => item.goal.id === goalId)
  }

  function setManualBaselineEstimate(monthlyIncome: number, monthlyExpense: number): void {
    const safeIncome = Number.isFinite(monthlyIncome) ? Math.max(0, Math.round(monthlyIncome)) : 0
    const safeExpense = Number.isFinite(monthlyExpense)
      ? Math.max(0, Math.round(monthlyExpense))
      : 0
    manualMonthlyIncome.value = safeIncome
    manualMonthlyExpense.value = safeExpense
    isManualBaselineActive.value = true
  }

  function clearManualBaselineEstimate(): void {
    isManualBaselineActive.value = false
    manualMonthlyIncome.value = null
    manualMonthlyExpense.value = null
  }

  function clearError(): void {
    error.value = null
  }

  function requireUid(): string {
    const currentUid = authStore.uid
    if (!currentUid) {
      throw new AppError(
        'AUTH_UNAUTHORIZED',
        'Sesi pengguna tidak ditemukan. Silakan masuk kembali.',
      )
    }
    return currentUid
  }

  function clearSubscriptionsOnly(): void {
    if (unsubscribeGoals) {
      unsubscribeGoals()
      unsubscribeGoals = null
    }
    subscribedUid = null
    isSubscribed.value = false
  }

  function unsubscribeAll(): void {
    clearSubscriptionsOnly()
    goals.value = []
    isLoading.value = false
    isSubmitting.value = false
    error.value = null
    clearManualBaselineEstimate()
  }

  function subscribe(uidOverride?: string): void {
    const targetUid = uidOverride ?? authStore.uid
    if (!targetUid) {
      return
    }

    if (isSubscribed.value && subscribedUid === targetUid) {
      accountStore.subscribe(targetUid)
      transactionStore.subscribe(targetUid)
      return
    }

    if (subscribedUid && subscribedUid !== targetUid) {
      unsubscribeAll()
    }

    clearError()
    isLoading.value = true
    subscribedUid = targetUid
    isSubscribed.value = true

    try {
      // Ensure read-only earmarks and 30-day cashflow baseline are synced
      accountStore.subscribe(targetUid)
      transactionStore.subscribe(targetUid)

      const goalRepo = getGoalRepository()
      unsubscribeGoals = goalRepo.subscribeGoals(
        targetUid,
        (nextGoals) => {
          goals.value = nextGoals
          isLoading.value = false
        },
        (err) => {
          error.value = normalizeError(err, 'Gagal memuat daftar financial goals.')
          isLoading.value = false
        },
      )
    } catch (err) {
      error.value = normalizeError(err, 'Gagal menghubungkan sinkronisasi goals.')
      clearSubscriptionsOnly()
      isLoading.value = false
    }
  }

  async function createGoal(input: CreateGoalInput): Promise<FinancialGoal> {
    clearError()
    const uid = requireUid()

    const validation = validateCreateGoalInput(input)
    if (!validation.valid) {
      const err = new AppError('VALIDATION_ERROR', validation.message)
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const goalRepo = getGoalRepository()
      return await goalRepo.createGoal(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal membuat financial goal baru.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function updateGoal(goalId: string, input: UpdateGoalInput): Promise<void> {
    clearError()
    const uid = requireUid()

    const validation = validateUpdateGoalInput(input)
    if (!validation.valid) {
      const err = new AppError('VALIDATION_ERROR', validation.message)
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const goalRepo = getGoalRepository()
      await goalRepo.updateGoal(uid, goalId, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal memperbarui financial goal.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function updateGoalStatus(goalId: string, status: GoalStatus): Promise<void> {
    await updateGoal(goalId, { status })
  }

  async function applyDailyStrategy(
    goalId: string,
    strategy: ApplyGoalStrategyInput,
  ): Promise<void> {
    clearError()
    const uid = requireUid()

    if (
      !Number.isFinite(strategy.customDailyExpenseCap) ||
      strategy.customDailyExpenseCap < 0 ||
      !Number.isFinite(strategy.customDailyIncomeTarget) ||
      strategy.customDailyIncomeTarget < 0
    ) {
      const err = new AppError(
        'VALIDATION_ERROR',
        'Target harian tidak valid dan tidak boleh bernilai negatif.',
      )
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const goalRepo = getGoalRepository()
      await goalRepo.updateGoal(uid, goalId, {
        customDailyExpenseCap: Math.round(strategy.customDailyExpenseCap),
        customDailyIncomeTarget: Math.round(strategy.customDailyIncomeTarget),
      })
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menerapkan strategi target harian.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function clearDailyStrategy(goalId: string): Promise<void> {
    await updateGoal(goalId, {
      customDailyExpenseCap: null,
      customDailyIncomeTarget: null,
    })
  }

  async function deleteGoal(goalId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    isSubmitting.value = true
    try {
      const goalRepo = getGoalRepository()
      await goalRepo.deleteGoal(uid, goalId)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menghapus financial goal.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  // Rule #7: Auto-cleanup real-time listeners & reset state on sign-out
  const unsubscribeSignedOut = eventBus.on('auth:signed-out', () => {
    unsubscribeAll()
  })

  function dispose(): void {
    unsubscribeSignedOut()
    unsubscribeAll()
  }

  return {
    goals,
    isLoading,
    isSubmitting,
    error,
    isSubscribed,
    manualMonthlyIncome,
    manualMonthlyExpense,
    isManualBaselineActive,
    cashflowBaseline,
    effectiveBaseline,
    allGoalsWithProgress,
    activeGoalsWithProgress,
    completedGoalsWithProgress,
    pausedGoalsWithProgress,
    primaryGoalWithSimulation,
    primaryGoal,
    totalActiveRequiredDailySaving,
    getGoalById,
    getGoalWithProgressById,
    setManualBaselineEstimate,
    clearManualBaselineEstimate,
    clearError,
    subscribe,
    unsubscribeAll,
    createGoal,
    updateGoal,
    updateGoalStatus,
    applyDailyStrategy,
    clearDailyStrategy,
    deleteGoal,
    dispose,
  }
})
