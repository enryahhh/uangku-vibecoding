import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { AppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAccountStore } from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import { useGoalSimulator, useGoalStore } from '@/modules/goals'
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
import {
  InMemoryCategoryRepository,
  InMemoryTransactionRepository,
  InMemoryTransactionsDatabase,
} from '../transactions/inMemoryTransactionRepository'
import { InMemoryGoalRepository } from './inMemoryGoalRepository'

describe('useGoalStore & useGoalSimulator integration (SPEC-005)', () => {
  const uid = 'uid-spec-005'
  const fixedToday = new Date(2026, 11, 8, 10, 0, 0) // 8 Dec 2026

  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder
  let accountsDb: InMemoryAccountsDatabase
  let txDb: InMemoryTransactionsDatabase
  let accountRepo: InMemoryAccountRepository
  let earmarkRepo: InMemoryEarmarkRepository
  let txRepo: InMemoryTransactionRepository
  let categoryRepo: InMemoryCategoryRepository
  let goalRepo: InMemoryGoalRepository

  beforeEach(async () => {
    vi.useFakeTimers()
    vi.setSystemTime(fixedToday)

    setActivePinia(createPinia())
    eventBus.clear()

    authRepo = new InMemoryAuthRepository({
      initialUser: {
        uid,
        email: 'user@uangku.app',
        displayName: 'Lingga',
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
    goalRepo = new InMemoryGoalRepository()

    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
      accountRepository: accountRepo,
      earmarkRepository: earmarkRepo,
      transactionRepository: txRepo,
      categoryRepository: categoryRepo,
      goalRepository: goalRepo,
    })

    const authStore = useAuthStore()
    await authStore.init()
  })

  afterEach(() => {
    useGoalStore().dispose()
    useTransactionStore().dispose()
    useAccountStore().dispose()
    useAuthStore().dispose()
    resetRepositories()
    eventBus.clear()
    vi.useRealTimers()
  })

  it('AC-4: auto-syncs goal saved amount & requiredDailySaving when linked earmark changes or is deleted (E4)', async () => {
    const accountStore = useAccountStore()
    const goalStore = useGoalStore()

    goalStore.subscribe()

    const bca = await accountStore.createAccount({
      name: 'BCA Utama',
      type: 'bank',
      balance: 10_000_000,
    })

    const mahar = await accountStore.createEarmark({
      accountId: bca.id,
      name: 'Mahar',
      amount: 2_000_000,
    })

    const goal = await goalStore.createGoal({
      name: 'Dana Menikah',
      targetAmount: 10_000_000,
      manualSavedAmount: 0,
      linkedEarmarkIds: [mahar.id],
      targetDate: addDays(fixedToday, 40),
    })

    expect(goalStore.goals).toHaveLength(1)
    let progress = goalStore.getGoalWithProgressById(goal.id)!
    expect(progress.linkedEarmarksTotal).toBe(2_000_000)
    expect(progress.currentSavedAmount).toBe(2_000_000)
    expect(progress.simulation.remainingTarget).toBe(8_000_000)
    expect(progress.simulation.requiredDailySaving).toBe(200_000)

    // AC-4: Top up earmark "Mahar" from Rp2.000.000 -> Rp3.000.000 in accounts module
    await accountStore.adjustEarmark(mahar.id, { amount: 3_000_000 })

    progress = goalStore.getGoalWithProgressById(goal.id)!
    expect(progress.linkedEarmarksTotal).toBe(3_000_000)
    expect(progress.currentSavedAmount).toBe(3_000_000)
    expect(progress.simulation.remainingTarget).toBe(7_000_000)
    expect(progress.simulation.requiredDailySaving).toBe(175_000)

    // E4: Deleting the linked earmark gracefully drops its contribution to 0 without NaN/errors
    await accountStore.deleteEarmark(mahar.id)
    progress = goalStore.getGoalWithProgressById(goal.id)!
    expect(progress.linkedEarmarksTotal).toBe(0)
    expect(progress.currentSavedAmount).toBe(0)
    expect(progress.simulation.remainingTarget).toBe(10_000_000)
  })

  it('supports full CRUD, applying/clearing daily strategy, status updates, and primaryGoal selection', async () => {
    const goalStore = useGoalStore()
    goalStore.subscribe()

    const first = await goalStore.createGoal({
      name: 'Dana Darurat',
      targetAmount: 10_000_000,
      manualSavedAmount: 1_000_000,
      targetDate: addDays(fixedToday, 50),
    })

    const second = await goalStore.createGoal({
      name: 'Laptop Kerja',
      targetAmount: 15_000_000,
      manualSavedAmount: 0,
      targetDate: addDays(fixedToday, 90),
    })

    // Without applied strategy, nearest deadline is primaryGoal
    expect(goalStore.primaryGoal?.id).toBe(first.id)
    expect(goalStore.totalActiveRequiredDailySaving).toBe(
      Math.ceil(9_000_000 / 50) + Math.ceil(15_000_000 / 90),
    )

    // Apply daily strategy on second goal -> second becomes primaryGoalWithSimulation
    await goalStore.applyDailyStrategy(second.id, {
      customDailyExpenseCap: 60_000,
      customDailyIncomeTarget: 300_000,
    })

    expect(goalStore.getGoalById(second.id)?.customDailyExpenseCap).toBe(60_000)
    expect(goalStore.getGoalById(second.id)?.customDailyIncomeTarget).toBe(300_000)
    expect(goalStore.primaryGoal?.id).toBe(second.id)
    expect(goalStore.primaryGoalWithSimulation?.goal.customDailyExpenseCap).toBe(60_000)

    // Clear applied strategy
    await goalStore.clearDailyStrategy(second.id)
    expect(goalStore.getGoalById(second.id)?.customDailyExpenseCap).toBeUndefined()
    expect(goalStore.primaryGoal?.id).toBe(first.id)

    // Update name, status, and delete
    await goalStore.updateGoal(first.id, { name: 'Dana Darurat 6 Bulan' })
    expect(goalStore.getGoalById(first.id)?.name).toBe('Dana Darurat 6 Bulan')

    await goalStore.updateGoalStatus(first.id, 'completed')
    expect(goalStore.completedGoalsWithProgress).toHaveLength(1)
    expect(goalStore.activeGoalsWithProgress).toHaveLength(1)

    await goalStore.deleteGoal(second.id)
    expect(goalStore.goals).toHaveLength(1)
  })

  it('powers useGoalSimulator reactively with manual cashflow estimate fallback (E3) and What-If sliders (AC-3)', async () => {
    const goalStore = useGoalStore()
    goalStore.subscribe()

    // New user has 0 transactions -> hasSufficientHistory is false
    expect(goalStore.effectiveBaseline.hasSufficientHistory).toBe(false)
    expect(goalStore.effectiveBaseline.source).toBe('history')

    // User enters quick monthly estimate: Rp4.500.000 income (Rp150k/day), Rp3.000.000 expense (Rp100k/day)
    goalStore.setManualBaselineEstimate(4_500_000, 3_000_000)
    expect(goalStore.effectiveBaseline.source).toBe('manual')
    expect(goalStore.effectiveBaseline.avgDailyIncome).toBe(150_000)
    expect(goalStore.effectiveBaseline.avgDailyExpense).toBe(100_000)

    const goal = await goalStore.createGoal({
      name: 'Target 10 Juta',
      targetAmount: 10_000_000,
      manualSavedAmount: 0,
      targetDate: addDays(fixedToday, 50),
    })

    const goalProgressRef = computed(() => goalStore.getGoalWithProgressById(goal.id) ?? null)
    const simulator = useGoalSimulator(goalProgressRef)

    expect(simulator.simulation.value?.feasibility).toBe('critical')
    expect(simulator.simulation.value?.strategies.cutExpenseOnly.feasible).toBe(false)

    // AC-3: Drag What-If sliders to extraDailyIncome = 100k, customDailyExpenseCap = 50k
    simulator.setExtraDailyIncome(100_000)
    simulator.setCustomDailyExpenseCap(50_000)

    expect(simulator.simulation.value?.strategies.simulatedCombination.projectedDailyNet).toBe(
      200_000,
    )
    expect(simulator.simulation.value?.strategies.simulatedCombination.isTargetMetOnTime).toBe(true)
    expect(simulator.simulation.value?.strategies.simulatedCombination.daysDeltaFromTarget).toBe(0)

    // Apply strategy to goal
    const payload = simulator.buildStrategyPayload()
    expect(payload).toEqual({
      customDailyExpenseCap: 50_000,
      customDailyIncomeTarget: 250_000,
    })

    await goalStore.applyDailyStrategy(goal.id, payload)
    expect(goalStore.getGoalById(goal.id)?.customDailyExpenseCap).toBe(50_000)
    expect(goalStore.getGoalById(goal.id)?.customDailyIncomeTarget).toBe(250_000)

    // Reset manual estimate switches back to history
    goalStore.clearManualBaselineEstimate()
    expect(goalStore.effectiveBaseline.source).toBe('history')
  })

  it('rejects invalid inputs with AppError', async () => {
    const goalStore = useGoalStore()
    goalStore.subscribe()

    await expect(
      goalStore.createGoal({
        name: ' ',
        targetAmount: 1_000_000,
        targetDate: addDays(fixedToday, 30),
      }),
    ).rejects.toThrow(AppError)

    await expect(
      goalStore.createGoal({
        name: 'Valid',
        targetAmount: 0,
        targetDate: addDays(fixedToday, 30),
      }),
    ).rejects.toThrow(AppError)

    const valid = await goalStore.createGoal({
      name: 'Valid Goal',
      targetAmount: 1_000_000,
      targetDate: addDays(fixedToday, 30),
    })

    await expect(
      goalStore.applyDailyStrategy(valid.id, {
        customDailyExpenseCap: -100,
        customDailyIncomeTarget: 200_000,
      }),
    ).rejects.toThrow(AppError)
  })

  it('Rule #7: unsubscribes listeners and resets state automatically on auth:signed-out', async () => {
    const authStore = useAuthStore()
    const goalStore = useGoalStore()
    goalStore.subscribe()

    await goalStore.createGoal({
      name: 'Target Liburan',
      targetAmount: 5_000_000,
      targetDate: addDays(fixedToday, 60),
    })
    goalStore.setManualBaselineEstimate(6_000_000, 3_000_000)

    expect(goalStore.goals).toHaveLength(1)
    expect(goalStore.isSubscribed).toBe(true)
    expect(goalStore.isManualBaselineActive).toBe(true)
    expect(goalRepo.activeListenerCount).toBe(1)

    await authStore.logout()

    expect(goalStore.goals).toHaveLength(0)
    expect(goalStore.isSubscribed).toBe(false)
    expect(goalStore.isManualBaselineActive).toBe(false)
    expect(goalRepo.activeListenerCount).toBe(0)
  })
})
