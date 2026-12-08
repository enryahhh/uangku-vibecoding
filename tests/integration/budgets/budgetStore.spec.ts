import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { AppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import { useAccountStore } from '@/modules/accounts'
import { useBudgetStore } from '@/modules/budgets'
import { useTransactionStore } from '@/modules/transactions'
import {
  InMemoryAccountRepository,
  InMemoryAccountsDatabase,
  InMemoryEarmarkRepository,
} from '../accounts/inMemoryAccountRepository'
import {
  InMemoryAuthRepository,
  InMemoryOnboardingSeeder,
} from '../auth/inMemoryAuthRepository'
import {
  InMemoryCategoryRepository,
  InMemoryTransactionRepository,
  InMemoryTransactionsDatabase,
} from '../transactions/inMemoryTransactionRepository'
import { InMemoryBudgetRepository } from './inMemoryBudgetRepository'

describe('useBudgetStore integration (with InMemoryBudgetRepository & InMemoryTransactionRepository)', () => {
  const uid = 'uid-spec-004'

  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder
  let accountsDb: InMemoryAccountsDatabase
  let txDb: InMemoryTransactionsDatabase
  let accountRepo: InMemoryAccountRepository
  let earmarkRepo: InMemoryEarmarkRepository
  let txRepo: InMemoryTransactionRepository
  let categoryRepo: InMemoryCategoryRepository
  let budgetRepo: InMemoryBudgetRepository

  beforeEach(async () => {
    vi.useFakeTimers()
    // Fixed local date: Dec 12, 2026 (20 days remaining in Dec 2026)
    vi.setSystemTime(new Date(2026, 11, 12, 10, 0, 0))

    setActivePinia(createPinia())
    eventBus.clear()

    authRepo = new InMemoryAuthRepository({
      initialUser: {
        uid,
        email: 'user@uangku.app',
        displayName: 'Lingga',
        currency: 'IDR',
        onboardingCompleted: true,
        createdAt: new Date(2026, 11, 1),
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

    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
      accountRepository: accountRepo,
      earmarkRepository: earmarkRepo,
      transactionRepository: txRepo,
      categoryRepository: categoryRepo,
      budgetRepository: budgetRepo,
    })

    const authStore = useAuthStore()
    await authStore.init()
  })

  afterEach(() => {
    useBudgetStore().dispose()
    useTransactionStore().dispose()
    useAccountStore().dispose()
    useAuthStore().dispose()
    resetRepositories()
    eventBus.clear()
    vi.useRealTimers()
  })

  it('tracks real-time expense progress and prevents duplicate category budgets via deterministic ID (AC-1, AC-2)', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const budgetStore = useBudgetStore()

    accountStore.subscribe()
    budgetStore.subscribe()

    const account = await accountStore.createAccount({
      name: 'BCA Utama',
      type: 'bank',
      balance: 10_000_000,
    })

    // Existing expense of Rp1.000.000 on "Keluarga" before budget is created
    await txStore.createTransaction({
      type: 'expense',
      amount: 1_000_000,
      accountId: account.id,
      categoryId: 'cat_exp_keluarga',
      date: new Date(2026, 11, 5),
      note: 'Belanja kebutuhan keluarga',
    })

    // AC-1: Create budget Rp2.000.000 for Keluarga
    const created = await budgetStore.upsertBudget({
      categoryId: 'cat_exp_keluarga',
      limitAmount: 2_000_000,
    })

    expect(created.id).toBe('2026-12_cat_exp_keluarga')
    expect(budgetStore.budgets).toHaveLength(1)
    expect(budgetStore.budgetOverview.items[0]).toMatchObject({
      categoryName: 'Keluarga',
      spentAmount: 1_000_000,
      remainingAmount: 1_000_000,
      usagePercent: 50,
      status: 'safe',
      dailyRemainingAllowance: 50_000, // Rp1.000.000 / 20 remaining days
    })

    // Upserting the same category updates in place without creating duplicates
    await budgetStore.upsertBudget({
      categoryId: 'cat_exp_keluarga',
      limitAmount: 1_250_000,
    })
    expect(budgetStore.budgets).toHaveLength(1)
    expect(budgetStore.budgetOverview.items[0]).toMatchObject({
      usagePercent: 80,
      status: 'warning',
    })

    // AC-2: Adding Rp300.000 expense pushes usage past 100% -> overbudget with Rp0 daily allowance
    await txStore.createTransaction({
      type: 'expense',
      amount: 300_000,
      accountId: account.id,
      categoryId: 'cat_exp_keluarga',
      date: new Date(2026, 11, 10),
      note: 'Tambahan keluarga',
    })
    expect(budgetStore.budgetOverview.items[0]).toMatchObject({
      spentAmount: 1_300_000,
      remainingAmount: -50_000,
      usagePercent: 104,
      status: 'overbudget',
      dailyRemainingAllowance: 0,
    })
  })

  it('copies previous month budgets atomically without overwriting manual entries and handles empty previous month (AC-3, E1)', async () => {
    const budgetStore = useBudgetStore()
    budgetStore.subscribe(undefined, '2026-12')

    // E1: Empty previous month (2026-11) returns sourceTotalCount = 0
    const emptyCopy = await budgetStore.copyFromPreviousMonth()
    expect(emptyCopy).toEqual({
      sourceMonthKey: '2026-11',
      targetMonthKey: '2026-12',
      copiedCount: 0,
      skippedCount: 0,
      sourceTotalCount: 0,
    })

    // Seed 3 budgets in 2026-11
    budgetStore.setActiveMonthKey('2026-11')
    await budgetStore.upsertBudget({ categoryId: 'cat_exp_keluarga', limitAmount: 2_000_000 })
    await budgetStore.upsertBudget({ categoryId: 'cat_exp_makan_minum', limitAmount: 1_500_000 })
    await budgetStore.upsertBudget({ categoryId: 'cat_exp_tabungan', limitAmount: 1_000_000 })
    expect(budgetStore.budgets).toHaveLength(3)

    // Switch back to 2026-12, create 1 manual budget on Makan with custom limit Rp1.800.000
    budgetStore.setActiveMonthKey('2026-12')
    expect(budgetStore.budgets).toHaveLength(0)

    await budgetStore.upsertBudget({ categoryId: 'cat_exp_makan_minum', limitAmount: 1_800_000 })

    // AC-3: Copy from 2026-11 -> copies Keluarga & Tabungan, skips Makan (keeps manual Rp1.800.000)
    const copyResult = await budgetStore.copyFromPreviousMonth()
    expect(copyResult).toEqual({
      sourceMonthKey: '2026-11',
      targetMonthKey: '2026-12',
      copiedCount: 2,
      skippedCount: 1,
      sourceTotalCount: 3,
    })

    expect(budgetStore.budgets).toHaveLength(3)
    expect(budgetStore.getBudgetByCategoryId('cat_exp_makan_minum')?.limitAmount).toBe(1_800_000)
    expect(budgetStore.getBudgetByCategoryId('cat_exp_keluarga')?.limitAmount).toBe(2_000_000)
    expect(budgetStore.getBudgetByCategoryId('cat_exp_tabungan')?.limitAmount).toBe(1_000_000)

    // Verify 2026-11 source data was not modified
    budgetStore.setActiveMonthKey('2026-11')
    expect(budgetStore.getBudgetByCategoryId('cat_exp_makan_minum')?.limitAmount).toBe(1_500_000)
  })

  it('detects unbudgeted spending accurately (AC-4, E3)', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const budgetStore = useBudgetStore()

    accountStore.subscribe()
    budgetStore.subscribe()

    const account = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 2_000_000,
    })

    await txStore.createTransaction({
      type: 'expense',
      amount: 250_000,
      accountId: account.id,
      categoryId: 'cat_exp_hiburan',
      date: new Date(2026, 11, 8),
      note: 'Nonton bioskop',
    })

    expect(budgetStore.budgetOverview.unbudgetedSpent).toBe(250_000)
    expect(budgetStore.budgetOverview.unbudgetedCategories).toEqual([
      {
        categoryId: 'cat_exp_hiburan',
        categoryName: 'Hiburan',
        categoryColor: '#526058',
        categoryIcon: 'Film',
        spentAmount: 250_000,
      },
    ])

    // Adding a budget for Hiburan moves it out of unbudgeted into tracked items
    await budgetStore.upsertBudget({
      categoryId: 'cat_exp_hiburan',
      limitAmount: 500_000,
    })
    expect(budgetStore.budgetOverview.unbudgetedSpent).toBe(0)
    expect(budgetStore.budgetOverview.unbudgetedCategories).toHaveLength(0)
    expect(budgetStore.budgetOverview.items[0]?.spentAmount).toBe(250_000)
  })

  it('deletes a budget and validates non-positive limitAmount', async () => {
    const budgetStore = useBudgetStore()
    budgetStore.subscribe()

    await expect(
      budgetStore.upsertBudget({ categoryId: 'cat_exp_makan_minum', limitAmount: 0 }),
    ).rejects.toThrow(AppError)

    const saved = await budgetStore.upsertBudget({
      categoryId: 'cat_exp_makan_minum',
      limitAmount: 1_000_000,
    })
    expect(budgetStore.budgets).toHaveLength(1)

    await budgetStore.deleteBudget(saved.id)
    expect(budgetStore.budgets).toHaveLength(0)
  })

  it('unsubscribes listeners and resets state automatically on auth:signed-out (Rule #7)', async () => {
    const authStore = useAuthStore()
    const budgetStore = useBudgetStore()
    budgetStore.subscribe()

    await budgetStore.upsertBudget({
      categoryId: 'cat_exp_keluarga',
      limitAmount: 2_000_000,
    })

    expect(budgetStore.budgets).toHaveLength(1)
    expect(budgetStore.isSubscribed).toBe(true)
    expect(budgetRepo.activeListenerCount).toBe(1)

    await authStore.logout()

    expect(budgetStore.budgets).toHaveLength(0)
    expect(budgetStore.isSubscribed).toBe(false)
    expect(budgetRepo.activeListenerCount).toBe(0)
  })
})
