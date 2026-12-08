import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { AppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import { calculateSafeToSpend, useAccountStore } from '@/modules/accounts'
import {
  InMemoryAuthRepository,
  InMemoryOnboardingSeeder,
} from '../auth/inMemoryAuthRepository'
import {
  InMemoryAccountRepository,
  InMemoryAccountsDatabase,
  InMemoryEarmarkRepository,
} from './inMemoryAccountRepository'

describe('useAccountStore integration (with InMemoryAccountRepository & InMemoryEarmarkRepository)', () => {
  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder
  let accountsDb: InMemoryAccountsDatabase
  let accountRepo: InMemoryAccountRepository
  let earmarkRepo: InMemoryEarmarkRepository

  beforeEach(async () => {
    setActivePinia(createPinia())
    eventBus.clear()

    authRepo = new InMemoryAuthRepository({
      initialUser: {
        uid: 'uid-spec-002',
        email: 'user@uangku.app',
        displayName: 'Lingga',
        currency: 'IDR',
        onboardingCompleted: true,
        createdAt: new Date('2026-12-08T00:00:00Z'),
      },
    })
    seeder = new InMemoryOnboardingSeeder()
    accountsDb = new InMemoryAccountsDatabase()
    accountRepo = new InMemoryAccountRepository(accountsDb)
    earmarkRepo = new InMemoryEarmarkRepository(accountsDb)

    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
      accountRepository: accountRepo,
      earmarkRepository: earmarkRepo,
    })

    const authStore = useAuthStore()
    await authStore.init()
  })

  afterEach(() => {
    const accountStore = useAccountStore()
    accountStore.dispose()
    const authStore = useAuthStore()
    authStore.dispose()
    resetRepositories()
    eventBus.clear()
  })

  it('creates an account and reflects balance, earmarkedTotal, and Safe-to-Spend (AC-1)', async () => {
    const store = useAccountStore()
    store.subscribe()

    const created = await store.createAccount({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
    })

    expect(created.name).toBe('Tabungan BCA')
    expect(store.activeAccounts).toHaveLength(1)
    expect(store.getAccountById(created.id)).toMatchObject({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
      earmarkedTotal: 0,
    })
    expect(store.portfolioSummary).toEqual({
      totalBalance: 5_000_000,
      totalEarmarked: 0,
      totalSafeToSpend: 5_000_000,
      hasDeficitAccount: false,
    })
  })

  it('atomically updates earmarkedTotal and Safe-to-Spend when creating an earmark (AC-2)', async () => {
    const store = useAccountStore()
    store.subscribe()

    const account = await store.createAccount({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
    })

    const earmark = await store.createEarmark({
      accountId: account.id,
      name: 'Mahar',
      amount: 2_000_000,
      targetAmount: 10_000_000,
    })

    const updatedAccount = store.getAccountById(account.id)!
    expect(updatedAccount.balance).toBe(5_000_000)
    expect(updatedAccount.earmarkedTotal).toBe(2_000_000)
    expect(calculateSafeToSpend(updatedAccount.balance, updatedAccount.earmarkedTotal)).toBe(
      3_000_000,
    )
    expect(store.earmarkAmountMap[earmark.id]).toBe(2_000_000)
    expect(store.getEarmarksByAccountId(account.id)).toHaveLength(1)
    expect(store.portfolioSummary).toEqual({
      totalBalance: 5_000_000,
      totalEarmarked: 2_000_000,
      totalSafeToSpend: 3_000_000,
      hasDeficitAccount: false,
    })
  })

  it('rejects over-earmarking and non-positive earmark amounts (AC-3, E1, E5)', async () => {
    const store = useAccountStore()
    store.subscribe()

    const account = await store.createAccount({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
    })

    await store.createEarmark({
      accountId: account.id,
      name: 'Mahar',
      amount: 2_000_000,
    })

    // AC-3: Safe-to-Spend remaining is Rp3.000.000, attempting Rp3.500.000 must fail
    await expect(
      store.createEarmark({
        accountId: account.id,
        name: 'Dana Darurat',
        amount: 3_500_000,
      }),
    ).rejects.toThrowError(/melebihi Saldo Aman Dipakai \(Rp3\.000\.000\)/)

    // E5: Zero or negative amount must fail
    await expect(
      store.createEarmark({
        accountId: account.id,
        name: 'Kosong',
        amount: 0,
      }),
    ).rejects.toThrow(AppError)

    await expect(
      store.createEarmark({
        accountId: account.id,
        name: 'Negatif',
        amount: -50_000,
      }),
    ).rejects.toThrow(AppError)

    // Account earmarkedTotal remains intact at Rp2.000.000
    expect(store.getAccountById(account.id)?.earmarkedTotal).toBe(2_000_000)
  })

  it('supports top-up, partial withdrawal, and full deletion/withdrawal of earmarks (AC-5)', async () => {
    const store = useAccountStore()
    store.subscribe()

    const account = await store.createAccount({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5_000_000,
    })
    const earmark = await store.createEarmark({
      accountId: account.id,
      name: 'Mahar',
      amount: 2_000_000,
    })

    // Top up +500k -> 2.5M
    await store.topUpEarmark(earmark.id, 500_000)
    expect(store.getAccountById(account.id)?.earmarkedTotal).toBe(2_500_000)
    expect(store.earmarkAmountMap[earmark.id]).toBe(2_500_000)

    // Partial withdraw -500k -> 2.0M
    await store.withdrawEarmark(earmark.id, 500_000)
    expect(store.getAccountById(account.id)?.earmarkedTotal).toBe(2_000_000)
    expect(store.earmarkAmountMap[earmark.id]).toBe(2_000_000)

    // AC-5: Full withdraw/delete -> balance stays Rp5.000.000, earmarkedTotal becomes Rp0
    await store.deleteEarmark(earmark.id)
    const afterDelete = store.getAccountById(account.id)!
    expect(afterDelete.balance).toBe(5_000_000)
    expect(afterDelete.earmarkedTotal).toBe(0)
    expect(calculateSafeToSpend(afterDelete.balance, afterDelete.earmarkedTotal)).toBe(5_000_000)
    expect(store.earmarks).toHaveLength(0)
  })

  it('rejects archiving an account with active earmarks and preserves archived account balance on restore (E3 & E4)', async () => {
    const store = useAccountStore()
    store.subscribe()

    const account = await store.createAccount({
      name: 'GoPay',
      type: 'ewallet',
      balance: 1_500_000,
    })
    const earmark = await store.createEarmark({
      accountId: account.id,
      name: 'Transport',
      amount: 500_000,
    })

    // E3: Cannot archive while earmarkedTotal > 0
    await expect(store.archiveAccount(account.id)).rejects.toThrowError(
      /dana disisihkan aktif/i,
    )
    expect(store.getAccountById(account.id)?.isArchived).toBe(false)

    // Delete earmark, then archive succeeds
    await store.deleteEarmark(earmark.id)
    await store.archiveAccount(account.id)

    // E4: Excluded from activeAccounts & portfolioSummary
    expect(store.activeAccounts).toHaveLength(0)
    expect(store.archivedAccounts).toHaveLength(1)
    expect(store.portfolioSummary.totalBalance).toBe(0)

    // Reactivate restores balance intact
    await store.unarchiveAccount(account.id)
    expect(store.activeAccounts).toHaveLength(1)
    expect(store.portfolioSummary.totalBalance).toBe(1_500_000)
  })

  it('unsubscribes all listeners and resets state automatically on auth:signed-out (Rule #7)', async () => {
    const authStore = useAuthStore()
    const accountStore = useAccountStore()
    accountStore.subscribe()

    await accountStore.createAccount({
      name: 'Dompet Tunai',
      type: 'cash',
      balance: 500_000,
    })

    expect(accountStore.accounts).toHaveLength(1)
    expect(accountStore.isSubscribed).toBe(true)
    expect(accountsDb.activeAccountListenerCount).toBe(1)
    expect(accountsDb.activeEarmarkListenerCount).toBe(1)

    await authStore.logout()

    expect(accountStore.accounts).toHaveLength(0)
    expect(accountStore.earmarks).toHaveLength(0)
    expect(accountStore.isSubscribed).toBe(false)
    expect(accountsDb.activeAccountListenerCount).toBe(0)
    expect(accountsDb.activeEarmarkListenerCount).toBe(0)
  })
})
