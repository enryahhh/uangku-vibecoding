import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getBudgetRepository } from '@/core/di/repositories'
import { AppError, isAppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import { useTransactionStore, type Category } from '@/modules/transactions'
import { toMonthKey } from '@/shared/utils/date'
import {
  calculateMonthlyBudgetOverview,
  getPreviousMonthKey,
  isValidMonthKey,
  validateUpsertBudgetInput,
} from '../domain/budgetCalculator'
import type {
  BudgetItem,
  BudgetProgressItem,
  CopyBudgetsResult,
  MonthlyBudgetOverview,
  UpsertBudgetInput,
} from '../domain/budget.types'

function normalizeError(err: unknown, fallbackMessage: string): AppError {
  if (isAppError(err)) {
    return err
  }
  return new AppError('UNKNOWN_ERROR', fallbackMessage, err)
}

export interface UpsertActiveBudgetPayload {
  categoryId: string
  limitAmount: number
  monthKey?: string
}

export const useBudgetStore = defineStore('budgets', () => {
  const authStore = useAuthStore()
  const transactionStore = useTransactionStore()

  const activeMonthKey = ref<string>(toMonthKey(new Date()))
  const budgets = ref<BudgetItem[]>([])
  const isLoading = ref(false)
  const isSubmitting = ref(false)
  const isCopying = ref(false)
  const error = ref<AppError | null>(null)
  const isSubscribed = ref(false)

  let unsubscribeMonth: (() => void) | null = null
  let subscribedUid: string | null = null

  const previousMonthKey = computed<string>(() => getPreviousMonthKey(activeMonthKey.value))

  const budgetByCategoryMap = computed<Record<string, BudgetItem>>(() => {
    const map: Record<string, BudgetItem> = {}
    for (const item of budgets.value) {
      map[item.categoryId] = item
    }
    return map
  })

  const expenseCategories = computed<Category[]>(() => transactionStore.expenseCategories)

  const unbudgetedExpenseCategories = computed<Category[]>(() =>
    expenseCategories.value.filter((category) => !budgetByCategoryMap.value[category.id]),
  )

  const budgetOverview = computed<MonthlyBudgetOverview>(() => {
    const expenseByCategory =
      transactionStore.activeMonthKey === activeMonthKey.value
        ? transactionStore.expenseByCategory
        : {}

    return calculateMonthlyBudgetOverview({
      monthKey: activeMonthKey.value,
      budgets: budgets.value,
      expenseByCategory,
      categories: transactionStore.categories,
      today: new Date(),
    })
  })

  /**
   * Top 5 budget categories sorted by highest usage percentage (exposed for SPEC-006 Dashboard).
   */
  const topBudgetItems = computed<BudgetProgressItem[]>(() =>
    budgetOverview.value.items.slice(0, 5),
  )

  function getBudgetByCategoryId(categoryId: string): BudgetItem | undefined {
    return budgetByCategoryMap.value[categoryId]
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

  function clearMonthSubscription(): void {
    if (unsubscribeMonth) {
      unsubscribeMonth()
      unsubscribeMonth = null
    }
  }

  function clearSubscriptionsOnly(): void {
    clearMonthSubscription()
    subscribedUid = null
    isSubscribed.value = false
  }

  function unsubscribeAll(): void {
    clearSubscriptionsOnly()
    budgets.value = []
    activeMonthKey.value = toMonthKey(new Date())
    isLoading.value = false
    isSubmitting.value = false
    isCopying.value = false
    error.value = null
  }

  function subscribeMonthListener(uid: string, monthKey: string): void {
    clearMonthSubscription()
    const budgetRepo = getBudgetRepository()
    unsubscribeMonth = budgetRepo.subscribeBudgetsByMonth(
      uid,
      monthKey,
      (nextBudgets) => {
        budgets.value = nextBudgets
        isLoading.value = false
      },
      (err) => {
        error.value = normalizeError(err, 'Gagal memuat data budget bulanan.')
        isLoading.value = false
      },
    )
  }

  function subscribe(uidOverride?: string, monthKeyOverride?: string): void {
    const targetUid = uidOverride ?? authStore.uid
    if (!targetUid) {
      return
    }

    if (isSubscribed.value && subscribedUid === targetUid) {
      if (monthKeyOverride && monthKeyOverride !== activeMonthKey.value) {
        setActiveMonthKey(monthKeyOverride)
      } else {
        transactionStore.subscribe(targetUid, activeMonthKey.value)
      }
      return
    }

    if (subscribedUid && subscribedUid !== targetUid) {
      unsubscribeAll()
    }

    if (monthKeyOverride && isValidMonthKey(monthKeyOverride)) {
      activeMonthKey.value = monthKeyOverride
    }

    clearError()
    isLoading.value = true
    subscribedUid = targetUid
    isSubscribed.value = true

    try {
      // Ensure read-only transaction expenses & categories are synced for the same month
      transactionStore.subscribe(targetUid, activeMonthKey.value)
      subscribeMonthListener(targetUid, activeMonthKey.value)
    } catch (err) {
      error.value = normalizeError(err, 'Gagal menghubungkan sinkronisasi budget.')
      clearSubscriptionsOnly()
      isLoading.value = false
    }
  }

  function setActiveMonthKey(monthKey: string): void {
    if (!isValidMonthKey(monthKey) || monthKey === activeMonthKey.value) {
      return
    }
    activeMonthKey.value = monthKey
    transactionStore.setActiveMonthKey(monthKey)

    if (isSubscribed.value && subscribedUid) {
      clearError()
      isLoading.value = true
      subscribeMonthListener(subscribedUid, monthKey)
    }
  }

  async function upsertBudget(payload: UpsertActiveBudgetPayload): Promise<BudgetItem> {
    clearError()
    const uid = requireUid()

    const input: UpsertBudgetInput = {
      monthKey: payload.monthKey ?? activeMonthKey.value,
      categoryId: payload.categoryId.trim(),
      limitAmount: Math.round(payload.limitAmount),
    }

    const validation = validateUpsertBudgetInput(input)
    if (!validation.valid) {
      const err = new AppError('VALIDATION_ERROR', validation.message)
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const budgetRepo = getBudgetRepository()
      return await budgetRepo.upsertBudget(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menyimpan alokasi budget.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function deleteBudget(budgetId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    isSubmitting.value = true
    try {
      const budgetRepo = getBudgetRepository()
      await budgetRepo.deleteBudget(uid, budgetId)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menghapus pos budget.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function copyFromPreviousMonth(): Promise<CopyBudgetsResult> {
    clearError()
    const uid = requireUid()
    const sourceMonthKey = getPreviousMonthKey(activeMonthKey.value)
    const targetMonthKey = activeMonthKey.value

    isCopying.value = true
    try {
      const budgetRepo = getBudgetRepository()
      return await budgetRepo.copyMonthBudgets(uid, sourceMonthKey, targetMonthKey)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menyalin budget dari bulan sebelumnya.')
      error.value = appErr
      throw appErr
    } finally {
      isCopying.value = false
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
    activeMonthKey,
    previousMonthKey,
    budgets,
    isLoading,
    isSubmitting,
    isCopying,
    error,
    isSubscribed,
    budgetByCategoryMap,
    expenseCategories,
    unbudgetedExpenseCategories,
    budgetOverview,
    topBudgetItems,
    getBudgetByCategoryId,
    clearError,
    subscribe,
    setActiveMonthKey,
    unsubscribeAll,
    upsertBudget,
    deleteBudget,
    copyFromPreviousMonth,
    dispose,
  }
})
