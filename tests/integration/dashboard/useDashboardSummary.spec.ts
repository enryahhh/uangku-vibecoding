import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { eventBus } from '@/core/events/eventBus'
import { useAccountStore } from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import { useBudgetStore } from '@/modules/budgets'
import { useDashboardSummary } from '@/modules/dashboard/application/useDashboardSummary'
import { useGoalStore } from '@/modules/goals'
import { useTransactionStore } from '@/modules/transactions'
import { addDays } from '@/shared/utils/date'
import {
  InMemoryAccountRepository,
  InMemoryAccountsDatabase,
  InMemoryEarmarkRepository,
} from '../accounts/inMemoryAccountRepository'
import {
  InMemoryAuthRepository,
  InMemoryOnboardingSeeder,
} from '../auth/inMemoryAuthRepository'
import { InMemoryBudgetRepository } from '../budgets/inMemoryBudgetRepository'
import { InMemoryGoalRepository } from '../goals/inMemoryGoalRepository'
import {
  InMemoryCategoryRepository,
  InMemoryTransactionRepository,
  InMemoryTransactionsDatabase,
} from '../transactions/inMemoryTransactionRepository'

describe('useDashboardSummary integration (SPEC-006)', () => {
  const uid = 'uid-spec-006'
  const fixedToday = new Date(2026, 11, 8, 10, 0, 0) // 8 Dec 2026

  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder
  let accountsDb: InMemoryAccountsDatabase
  let txDb: InMemoryTransactionsDatabase
  let accountRepo: InMemoryAccountRepository
  let earmarkRepo: InMemoryEarmarkRepository
  let txRepo: InMemoryTransactionRepository
  let categoryRepo: InMemoryCategoryRepository
  let budgetRepo: InMemoryBudgetRepository
  let goalRepo: InMemoryGoalRepository

  beforeEach(async () => {
    vi.useFakeTimers()
    vi.setSystemTime(fixedToday)

    setActivePinia(createPinia())
    eventBus.clear()

    authRepo = new InMemoryAuthRepository({
      initialUser: {
        uid,
        email: 'lingga@uangku.app',
        displayName: 'Lingga Pratama',
        currency: 'IDR',
        onboardingCompleted: true,
        createdAt: new Date(2026, 10, 1),
      },
    })
    seeder = new InMemoryOnboardingSeeder()
    accountsDb = new InMemoryAccountsDatabase()
    txDb = new InMemoryTransactionsDatabase(accountsDb)
    accountRepo = new InMemoryAccountRepository(accountsDb)
    earmarkRepo = new InMemoryEarmarkRepository(accountsDb)
    txRepo = new InMemoryTransactionRepository(txDb)
    categoryRepo = new InMemoryCategoryRepository(txDb)
    budgetRepo = new InMemoryBudgetRepository()
    goalRepo = new InMemoryGoalRepository()

    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
      accountRepository: accountRepo,
      earmarkRepository: earmarkRepo,
      transactionRepository: txRepo,
      categoryRepository: categoryRepo,
      budgetRepository: budgetRepo,
      goalRepository: goalRepo,
    })

    const authStore = useAuthStore()
    await authStore.init()
  })

  afterEach(() => {
    useGoalStore().dispose()
    useBudgetStore().dispose()
    useTransactionStore().dispose()
    useAccountStore().dispose()
    useAuthStore().dispose()
    resetRepositories()
    eventBus.clear()
    vi.useRealTimers()
  })

  it('AC-4: returns clean empty state with zero NaN values for a brand-new user', () => {
    const dashboard = useDashboardSummary()
    dashboard.subscribeAll()

    expect(dashboard.greetingName.value).toBe('Lingga')
    expect(dashboard.currentMonthKey.value).toBe('2026-12')
    expect(dashboard.portfolioSummary.value).toEqual({
      totalBalance: 0,
      totalEarmarked: 0,
      totalSafeToSpend: 0,
      hasDeficitAccount: false,
    })
    expect(dashboard.activeAccounts.value).toEqual([])
    expect(dashboard.monthlyCashflow.value.totalIncome).toBe(0)
    expect(dashboard.monthlyCashflow.value.totalExpense).toBe(0)
    expect(dashboard.monthlyCashflow.value.netCashflow).toBe(0)
    expect(dashboard.expenseSlices.value).toEqual([])
    expect(dashboard.topBudgetItems.value).toEqual([])
    expect(dashboard.primaryGoal.value).toBeNull()
    expect(dashboard.todaySpendingGuard.value).toBeNull()
    expect(dashboard.recentTransactions.value).toEqual([])
  })

  it('AC-1 & AC-2: accurately aggregates portfolio, cashflow, budget, and reacts immediately after recording an expense', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const budgetStore = useBudgetStore()
    const dashboard = useDashboardSummary()
    dashboard.subscribeAll()

    // Setup AC-1: BCA Rp5.000.000 (Earmark Mahar Rp2.000.000) & GoPay Rp500.000 (Earmark Rp0)
    const bca = await accountStore.createAccount({
      name: 'BCA',
      type: 'bank',
      balance: 5_000_000,
    })
    const gopay = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 500_000,
    })
    await accountStore.createEarmark({
      accountId: bca.id,
      name: 'Mahar',
      amount: 2_000_000,
    })

    // Setup category "Makan" & budget Rp500.000
    const makanCat = await txStore.createCategory({
      name: 'Makan',
      type: 'expense',
      icon: 'Utensils',
      color: '#157A54',
    })
    await budgetStore.upsertBudget({
      categoryId: makanCat.id,
      limitAmount: 500_000,
    })

    // Verify AC-1
    expect(dashboard.portfolioSummary.value).toEqual({
      totalBalance: 5_500_000,
      totalEarmarked: 2_000_000,
      totalSafeToSpend: 3_500_000,
      hasDeficitAccount: false,
    })
    expect(dashboard.activeAccounts.value).toHaveLength(2)

    // Execute AC-2: record expense Rp50.000 from GoPay for "Makan"
    const tx = await txStore.createTransaction({
      type: 'expense',
      amount: 50_000,
      accountId: gopay.id,
      categoryId: makanCat.id,
      date: fixedToday,
      note: 'Makan siang',
    })

    // Verify reactive updates without reload
    expect(dashboard.portfolioSummary.value.totalSafeToSpend).toBe(3_450_000)
    expect(dashboard.monthlyCashflow.value.totalExpense).toBe(50_000)
    expect(dashboard.monthlyCashflow.value.netCashflow).toBe(-50_000)
    expect(dashboard.expenseSlices.value).toHaveLength(1)
    expect(dashboard.expenseSlices.value[0]?.name).toBe('Makan')
    expect(dashboard.expenseSlices.value[0]?.amount).toBe(50_000)
    expect(dashboard.topBudgetItems.value[0]?.spentAmount).toBe(50_000)
    expect(dashboard.topBudgetItems.value[0]?.usagePercent).toBe(10)
    expect(dashboard.recentTransactions.value[0]?.id).toBe(tx.id)
  })

  it('AC-3 & E4: computes todaySpendingGuard when customDailyExpenseCap is set and falls back cleanly when unset', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const goalStore = useGoalStore()
    const dashboard = useDashboardSummary()
    dashboard.subscribeAll()

    const gopay = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 1_000_000,
    })
    const makanCat = await txStore.createCategory({
      name: 'Makan',
      type: 'expense',
      icon: 'Utensils',
      color: '#157A54',
    })

    // Goal without customDailyExpenseCap (Edge Case E4)
    const goal = await goalStore.createGoal({
      name: 'Dana Darurat',
      targetAmount: 10_000_000,
      manualSavedAmount: 2_000_000,
      targetDate: addDays(fixedToday, 40),
    })

    expect(dashboard.primaryGoal.value?.goal.id).toBe(goal.id)
    expect(dashboard.todaySpendingGuard.value).toBeNull()
    expect(dashboard.primaryGoal.value?.simulation.requiredDailySaving).toBe(200_000)

    // Apply daily strategy with customDailyExpenseCap = Rp100.000 & spend Rp40.000 today (AC-3)
    await goalStore.applyDailyStrategy(goal.id, {
      customDailyExpenseCap: 100_000,
      customDailyIncomeTarget: 300_000,
    })
    await txStore.createTransaction({
      type: 'expense',
      amount: 40_000,
      accountId: gopay.id,
      categoryId: makanCat.id,
      date: fixedToday,
      note: 'Kopi & sarapan',
    })

    expect(dashboard.todayExpenseTotal.value).toBe(40_000)
    expect(dashboard.todaySpendingGuard.value).toEqual({
      dailyExpenseCap: 100_000,
      spentToday: 40_000,
      remainingToday: 60_000,
      isExceeded: false,
      usagePercent: 40,
    })
  })
})
