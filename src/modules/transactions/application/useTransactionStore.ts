import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  getCategoryRepository,
  getTransactionRepository,
} from '@/core/di/repositories'
import { AppError, isAppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import { toMonthKey } from '@/shared/utils/date'
import { validateTransactionInput } from '../domain/balanceDelta'
import {
  calculateCashflowBaseline,
  calculateMonthlyCashflow,
  calculateTodayExpenseTotal,
} from '../domain/cashflowMetrics'
import type { Category, CreateCategoryInput } from '../domain/category.types'
import type {
  CashflowBaseline,
  CreateTransactionInput,
  MonthlyCashflowSummary,
  Transaction,
  TransactionType,
  UpdateTransactionInput,
} from '../domain/transaction.types'

function normalizeError(err: unknown, fallbackMessage: string): AppError {
  if (isAppError(err)) {
    return err
  }
  return new AppError('UNKNOWN_ERROR', fallbackMessage, err)
}

function getBaselineSinceDate(referenceDate: Date): Date {
  // Cover 30 inclusive days: [today - 29 days at 00:00:00]
  return new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 29,
    0,
    0,
    0,
    0,
  )
}

export interface QuickAddOptions {
  transaction?: Transaction | null
  defaultType?: TransactionType
}

export const useTransactionStore = defineStore('transactions', () => {
  const authStore = useAuthStore()

  const activeMonthKey = ref<string>(toMonthKey(new Date()))
  const transactions = ref<Transaction[]>([])
  const recentTransactions = ref<Transaction[]>([])
  const categories = ref<Category[]>([])
  const isLoading = ref(false)
  const isSubmitting = ref(false)
  const error = ref<AppError | null>(null)
  const isSubscribed = ref(false)

  // Global Quick-Add modal state (consumed by QuickAddTransactionDialog mounted in AppShell)
  const quickAddOpen = ref(false)
  const editingTransaction = ref<Transaction | null>(null)
  const quickAddDefaultType = ref<TransactionType>('expense')

  let unsubscribeMonth: (() => void) | null = null
  let unsubscribeRecent: (() => void) | null = null
  let unsubscribeCategories: (() => void) | null = null
  let subscribedUid: string | null = null

  const incomeCategories = computed<Category[]>(() =>
    categories.value.filter((category) => category.type === 'income'),
  )

  const expenseCategories = computed<Category[]>(() =>
    categories.value.filter((category) => category.type === 'expense'),
  )

  const categoryMap = computed<Record<string, Category>>(() => {
    const map: Record<string, Category> = {}
    for (const category of categories.value) {
      map[category.id] = category
    }
    return map
  })

  const monthlySummary = computed<MonthlyCashflowSummary>(() =>
    calculateMonthlyCashflow(transactions.value, activeMonthKey.value),
  )

  const expenseByCategory = computed<Record<string, number>>(
    () => monthlySummary.value.expenseByCategory,
  )

  const cashflowBaseline = computed<CashflowBaseline>(() =>
    calculateCashflowBaseline(recentTransactions.value, new Date()),
  )

  const todayExpenseTotal = computed<number>(() =>
    calculateTodayExpenseTotal(recentTransactions.value, new Date()),
  )

  const latestTransactions = computed<Transaction[]>(() =>
    recentTransactions.value.slice(0, 5),
  )

  function getCategoryById(id: string | undefined): Category | undefined {
    if (!id) return undefined
    return categoryMap.value[id]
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

  function openQuickAdd(options: QuickAddOptions = {}): void {
    editingTransaction.value = options.transaction ?? null
    quickAddDefaultType.value = options.transaction?.type ?? options.defaultType ?? 'expense'
    quickAddOpen.value = true
  }

  function closeQuickAdd(): void {
    quickAddOpen.value = false
    editingTransaction.value = null
  }

  function clearMonthSubscription(): void {
    if (unsubscribeMonth) {
      unsubscribeMonth()
      unsubscribeMonth = null
    }
  }

  function clearSubscriptionsOnly(): void {
    clearMonthSubscription()
    if (unsubscribeRecent) {
      unsubscribeRecent()
      unsubscribeRecent = null
    }
    if (unsubscribeCategories) {
      unsubscribeCategories()
      unsubscribeCategories = null
    }
    subscribedUid = null
    isSubscribed.value = false
  }

  function unsubscribeAll(): void {
    clearSubscriptionsOnly()
    transactions.value = []
    recentTransactions.value = []
    categories.value = []
    activeMonthKey.value = toMonthKey(new Date())
    isLoading.value = false
    isSubmitting.value = false
    error.value = null
    quickAddOpen.value = false
    editingTransaction.value = null
    quickAddDefaultType.value = 'expense'
  }

  function subscribeMonthListener(uid: string, monthKey: string, onLoaded?: () => void): void {
    clearMonthSubscription()
    const txRepo = getTransactionRepository()
    unsubscribeMonth = txRepo.subscribeTransactionsByMonth(
      uid,
      monthKey,
      (nextTransactions) => {
        transactions.value = nextTransactions
        onLoaded?.()
      },
      (err) => {
        error.value = normalizeError(err, 'Gagal memuat riwayat transaksi.')
        onLoaded?.()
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
      }
      return
    }

    if (subscribedUid && subscribedUid !== targetUid) {
      unsubscribeAll()
    }

    if (monthKeyOverride) {
      activeMonthKey.value = monthKeyOverride
    }

    clearError()
    isLoading.value = true
    subscribedUid = targetUid
    isSubscribed.value = true

    let monthLoaded = false
    let recentLoaded = false
    let categoriesLoaded = false

    const markLoadedIfReady = () => {
      if (monthLoaded && recentLoaded && categoriesLoaded) {
        isLoading.value = false
      }
    }

    try {
      const txRepo = getTransactionRepository()
      const categoryRepo = getCategoryRepository()

      subscribeMonthListener(targetUid, activeMonthKey.value, () => {
        monthLoaded = true
        markLoadedIfReady()
      })

      unsubscribeRecent = txRepo.subscribeRecentTransactions(
        targetUid,
        getBaselineSinceDate(new Date()),
        (nextRecent) => {
          recentTransactions.value = nextRecent
          recentLoaded = true
          markLoadedIfReady()
        },
        (err) => {
          error.value = normalizeError(err, 'Gagal memuat baseline arus kas 30 hari.')
          recentLoaded = true
          isLoading.value = false
        },
      )

      unsubscribeCategories = categoryRepo.subscribeCategories(
        targetUid,
        (nextCategories) => {
          categories.value = nextCategories
          categoriesLoaded = true
          markLoadedIfReady()
        },
        (err) => {
          error.value = normalizeError(err, 'Gagal memuat daftar kategori.')
          categoriesLoaded = true
          isLoading.value = false
        },
      )
    } catch (err) {
      error.value = normalizeError(err, 'Gagal menghubungkan sinkronisasi transaksi.')
      clearSubscriptionsOnly()
      isLoading.value = false
    }
  }

  function setActiveMonthKey(monthKey: string): void {
    if (!monthKey || monthKey === activeMonthKey.value) {
      return
    }
    activeMonthKey.value = monthKey
    if (isSubscribed.value && subscribedUid) {
      clearError()
      isLoading.value = true
      subscribeMonthListener(subscribedUid, monthKey, () => {
        isLoading.value = false
      })
    }
  }

  async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    clearError()
    const uid = requireUid()

    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      const err = new AppError('VALIDATION_ERROR', validation.message)
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const txRepo = getTransactionRepository()
      return await txRepo.createTransactionAtomic(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menyimpan transaksi.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function updateTransaction(
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<Transaction> {
    clearError()
    const uid = requireUid()

    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      const err = new AppError('VALIDATION_ERROR', validation.message)
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const txRepo = getTransactionRepository()
      return await txRepo.updateTransactionAtomic(uid, transactionId, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal memperbarui transaksi.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function deleteTransaction(transactionId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    isSubmitting.value = true
    try {
      const txRepo = getTransactionRepository()
      await txRepo.deleteTransactionAtomic(uid, transactionId)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menghapus transaksi.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function createCategory(input: CreateCategoryInput): Promise<Category> {
    clearError()
    const uid = requireUid()

    if (!input.name.trim()) {
      const err = new AppError('VALIDATION_ERROR', 'Nama kategori wajib diisi.')
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const categoryRepo = getCategoryRepository()
      return await categoryRepo.createCategory(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menambahkan kategori baru.')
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
    activeMonthKey,
    transactions,
    recentTransactions,
    categories,
    isLoading,
    isSubmitting,
    error,
    isSubscribed,
    quickAddOpen,
    editingTransaction,
    quickAddDefaultType,
    incomeCategories,
    expenseCategories,
    categoryMap,
    monthlySummary,
    expenseByCategory,
    cashflowBaseline,
    todayExpenseTotal,
    latestTransactions,
    getCategoryById,
    clearError,
    openQuickAdd,
    closeQuickAdd,
    subscribe,
    setActiveMonthKey,
    unsubscribeAll,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    createCategory,
    dispose,
  }
})
