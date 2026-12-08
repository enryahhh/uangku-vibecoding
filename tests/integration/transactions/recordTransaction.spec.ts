import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { eventBus } from '@/core/events/eventBus'
import { useAccountStore } from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import { useRecordTransaction } from '@/modules/transactions/application/useRecordTransaction'
import { useTransactionStore } from '@/modules/transactions/application/useTransactionStore'
import { filterTransactions } from '@/modules/transactions/domain/cashflowMetrics'
import { TRANSFER_ADMIN_FEE_CATEGORY_ID } from '@/modules/transactions/domain/transaction.types'
import { toMonthKey } from '@/shared/utils/date'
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
} from './inMemoryTransactionRepository'

describe('Transactions & Cashflow integration (SPEC-003)', () => {
  let accountsDb: InMemoryAccountsDatabase
  let txDb: InMemoryTransactionsDatabase
  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder

  beforeEach(async () => {
    setActivePinia(createPinia())
    eventBus.clear()

    accountsDb = new InMemoryAccountsDatabase()
    txDb = new InMemoryTransactionsDatabase(accountsDb)
    authRepo = new InMemoryAuthRepository()
    seeder = new InMemoryOnboardingSeeder()

    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
      accountRepository: new InMemoryAccountRepository(accountsDb),
      earmarkRepository: new InMemoryEarmarkRepository(accountsDb),
      transactionRepository: new InMemoryTransactionRepository(txDb),
      categoryRepository: new InMemoryCategoryRepository(txDb),
    })

    const authStore = useAuthStore()
    await authStore.registerWithEmail({
      displayName: 'Budi Santoso',
      email: 'budi@uangku.test',
      password: 'password123',
    })
  })

  afterEach(() => {
    resetRepositories()
    eventBus.clear()
  })

  it('AC-1: records expense atomically and updates account balance & monthly summary', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const recorder = useRecordTransaction()

    const now = new Date()
    accountStore.subscribe()
    txStore.subscribe(undefined, toMonthKey(now))

    const gopay = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 500_000,
    })

    const outcome = await recorder.submitTransaction({
      type: 'expense',
      amount: 50_000,
      accountId: gopay.id,
      categoryId: 'cat_exp_makan_minum',
      date: now,
      note: 'Nasi padang',
    })

    expect(outcome.status).toBe('saved')
    expect(accountStore.getAccountById(gopay.id)?.balance).toBe(450_000)
    expect(txStore.monthlySummary.totalExpense).toBe(50_000)
    expect(txStore.expenseByCategory.cat_exp_makan_minum).toBe(50_000)
  })

  it('AC-2: triggers Safe-to-Spend guardrail alert, supports cancel & override with breachedEarmark=true', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const recorder = useRecordTransaction()

    const now = new Date()
    accountStore.subscribe()
    txStore.subscribe(undefined, toMonthKey(now))

    const bca = await accountStore.createAccount({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
    })
    await accountStore.createEarmark({
      accountId: bca.id,
      name: 'Mahar',
      amount: 2_000_000,
    })

    // Try spending Rp3.500.000 (Safe-to-Spend = Rp3.000.000 -> breach Rp500.000)
    const firstAttempt = await recorder.submitTransaction({
      type: 'expense',
      amount: 3_500_000,
      accountId: bca.id,
      categoryId: 'cat_exp_belanja',
      date: now,
      note: 'Laptop kerja',
    })

    expect(firstAttempt.status).toBe('needs_confirmation')
    if (firstAttempt.status === 'needs_confirmation') {
      expect(firstAttempt.confirmation.guardrail.isBreachingEarmark).toBe(true)
      expect(firstAttempt.confirmation.guardrail.breachAmount).toBe(500_000)
      expect(firstAttempt.confirmation.guardrail.affectedEarmarks.map((e) => e.name)).toEqual([
        'Mahar',
      ])
    }

    // Cancel -> nothing saved, balance intact
    recorder.cancelPendingTransaction()
    expect(recorder.pendingConfirmation.value).toBeNull()
    expect(txStore.transactions).toHaveLength(0)
    expect(accountStore.getAccountById(bca.id)?.balance).toBe(5_000_000)

    // Retry and confirm override
    const secondAttempt = await recorder.submitTransaction({
      type: 'expense',
      amount: 3_500_000,
      accountId: bca.id,
      categoryId: 'cat_exp_belanja',
      date: now,
      note: 'Laptop kerja',
    })
    expect(secondAttempt.status).toBe('needs_confirmation')

    const saved = await recorder.confirmPendingTransaction()
    expect(saved?.breachedEarmark).toBe(true)
    expect(accountStore.getAccountById(bca.id)?.balance).toBe(1_500_000)
    expect(txStore.transactions).toHaveLength(1)
  })

  it('Edge Case E3: triggers guardrail confirmation when expense exceeds total account balance', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const recorder = useRecordTransaction()

    const now = new Date()
    accountStore.subscribe()
    txStore.subscribe(undefined, toMonthKey(now))

    const cash = await accountStore.createAccount({
      name: 'Dompet Tunai',
      type: 'cash',
      balance: 100_000,
    })

    const attempt = await recorder.submitTransaction({
      type: 'expense',
      amount: 150_000,
      accountId: cash.id,
      categoryId: 'cat_exp_makan_minum',
      date: now,
      note: 'Traktir',
    })

    expect(attempt.status).toBe('needs_confirmation')
    if (attempt.status === 'needs_confirmation') {
      expect(attempt.confirmation.guardrail.isInsufficientBalance).toBe(true)
      expect(attempt.confirmation.guardrail.isBreachingEarmark).toBe(false)
    }

    const saved = await recorder.confirmPendingTransaction()
    expect(saved?.breachedEarmark).toBe(false)
    expect(accountStore.getAccountById(cash.id)?.balance).toBe(-50_000)
  })

  it('AC-3 & E1: transfers funds between accounts with adminFee and rejects same-account transfer', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const recorder = useRecordTransaction()

    const now = new Date()
    accountStore.subscribe()
    txStore.subscribe(undefined, toMonthKey(now))

    const bca = await accountStore.createAccount({
      name: 'BCA',
      type: 'bank',
      balance: 5_000_000,
    })
    const gopay = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 100_000,
    })

    // Edge case E1: same account rejected
    await expect(
      recorder.submitTransaction({
        type: 'transfer',
        amount: 200_000,
        accountId: bca.id,
        toAccountId: bca.id,
        date: now,
      }),
    ).rejects.toThrow('Akun asal dan akun tujuan tidak boleh sama.')

    // Valid transfer with Rp2.500 adminFee
    const outcome = await recorder.submitTransaction({
      type: 'transfer',
      amount: 500_000,
      accountId: bca.id,
      toAccountId: gopay.id,
      adminFee: 2_500,
      date: now,
      note: 'Top up GoPay',
    })

    expect(outcome.status).toBe('saved')
    expect(accountStore.getAccountById(bca.id)?.balance).toBe(4_497_500)
    expect(accountStore.getAccountById(gopay.id)?.balance).toBe(600_000)
    expect(txStore.monthlySummary.totalIncome).toBe(0)
    expect(txStore.monthlySummary.totalExpense).toBe(2_500)
    expect(txStore.expenseByCategory[TRANSFER_ADMIN_FEE_CATEGORY_ID]).toBe(2_500)
  })

  it('AC-4, E4, E5: edits across type/account/month and deletes transaction with exact atomic rollback', async () => {
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()
    const recorder = useRecordTransaction()

    const decDate = new Date(2026, 11, 8, 10, 0)
    const novDate = new Date(2026, 10, 20, 10, 0)

    accountStore.subscribe()
    txStore.subscribe(undefined, '2026-12')

    const accA = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 500_000,
    })
    const accB = await accountStore.createAccount({
      name: 'BCA',
      type: 'bank',
      balance: 1_000_000,
    })

    // Create Rp100.000 expense on GoPay
    const created = await txStore.createTransaction({
      type: 'expense',
      amount: 100_000,
      accountId: accA.id,
      categoryId: 'cat_exp_makan_minum',
      date: decDate,
      note: 'Makan malam',
    })
    expect(accountStore.getAccountById(accA.id)?.balance).toBe(400_000)

    // E5 + E4: Edit from expense Rp100.000 on accA (Dec) -> income Rp200.000 on accB (Nov)
    const editedOutcome = await recorder.submitTransaction(
      {
        type: 'income',
        amount: 200_000,
        accountId: accB.id,
        categoryId: 'cat_inc_bonus',
        date: novDate,
        note: 'Reimburse November',
      },
      created,
    )

    expect(editedOutcome.status).toBe('saved')
    expect(accountStore.getAccountById(accA.id)?.balance).toBe(500_000)
    expect(accountStore.getAccountById(accB.id)?.balance).toBe(1_200_000)
    // Moved out of 2026-12 into 2026-11
    expect(txStore.transactions).toHaveLength(0)

    txStore.setActiveMonthKey('2026-11')
    expect(txStore.transactions).toHaveLength(1)
    expect(txStore.transactions[0]!.monthKey).toBe('2026-11')

    // AC-4: Delete restores accB back to 1.000.000
    await txStore.deleteTransaction(created.id)
    expect(txStore.transactions).toHaveLength(0)
    expect(accountStore.getAccountById(accB.id)?.balance).toBe(1_000_000)
  })

  it('AC-5, custom category creation, and auth:signed-out cleanup (Rule #7)', async () => {
    const authStore = useAuthStore()
    const accountStore = useAccountStore()
    const txStore = useTransactionStore()

    const now = new Date()
    const monthKey = toMonthKey(now)
    accountStore.subscribe()
    txStore.subscribe(undefined, monthKey)

    const bca = await accountStore.createAccount({ name: 'BCA', type: 'bank', balance: 2_000_000 })
    const gopay = await accountStore.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 300_000,
    })

    // Add custom expense category
    const customCat = await txStore.createCategory({
      name: 'Kopi & Nongkrong',
      type: 'expense',
      icon: 'Utensils',
      color: '#C68B2C',
    })
    expect(txStore.getCategoryById(customCat.id)?.name).toBe('Kopi & Nongkrong')

    await txStore.createTransaction({
      type: 'expense',
      amount: 35_000,
      accountId: gopay.id,
      categoryId: customCat.id,
      date: now,
      note: 'Es kopi susu',
    })
    await txStore.createTransaction({
      type: 'income',
      amount: 5_000_000,
      accountId: bca.id,
      categoryId: 'cat_inc_gaji',
      date: now,
      note: 'Gaji bulanan',
    })

    // AC-5 filter by GoPay + expense
    const filtered = filterTransactions(txStore.transactions, {
      accountId: gopay.id,
      type: 'expense',
    })
    expect(filtered).toHaveLength(1)
    expect(filtered[0]!.note).toBe('Es kopi susu')

    expect(txDb.activeMonthListenerCount).toBe(1)
    expect(txDb.activeRecentListenerCount).toBe(1)
    expect(txDb.activeCategoryListenerCount).toBe(1)

    // Logout -> auto-cleanup listeners & reset state
    await authStore.logout()
    expect(txDb.activeMonthListenerCount).toBe(0)
    expect(txDb.activeRecentListenerCount).toBe(0)
    expect(txDb.activeCategoryListenerCount).toBe(0)
    expect(txStore.transactions).toHaveLength(0)
    expect(txStore.categories).toHaveLength(0)
  })
})
