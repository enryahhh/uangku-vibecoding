import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getAccountRepository, getEarmarkRepository } from '@/core/di/repositories'
import { AppError, isAppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import { formatIDR } from '@/shared/utils/currency'
import type {
  Account,
  CreateAccountInput,
  PortfolioSummary,
  UpdateAccountInput,
} from '../domain/account.types'
import type { AdjustEarmarkInput, CreateEarmarkInput, Earmark } from '../domain/earmark.types'
import {
  calculateSafeToSpend,
  calculateTotalPortfolioSummary,
  canArchiveAccount,
  validateAdjustedEarmarkAmount,
  validateNewEarmarkAmount,
} from '../domain/safeToSpend'

function normalizeError(err: unknown, fallbackMessage: string): AppError {
  if (isAppError(err)) {
    return err
  }
  return new AppError('UNKNOWN_ERROR', fallbackMessage, err)
}

export const useAccountStore = defineStore('accounts', () => {
  const authStore = useAuthStore()

  const accounts = ref<Account[]>([])
  const earmarks = ref<Earmark[]>([])
  const isLoading = ref(false)
  const isSubmitting = ref(false)
  const error = ref<AppError | null>(null)
  const isSubscribed = ref(false)

  let unsubscribeAccounts: (() => void) | null = null
  let unsubscribeEarmarks: (() => void) | null = null
  let subscribedUid: string | null = null

  const activeAccounts = computed<Account[]>(() =>
    accounts.value.filter((account) => !account.isArchived),
  )

  const archivedAccounts = computed<Account[]>(() =>
    accounts.value.filter((account) => account.isArchived),
  )

  const portfolioSummary = computed<PortfolioSummary>(() =>
    calculateTotalPortfolioSummary(accounts.value),
  )

  /**
   * Read-only lookup map `{ earmarkId -> amount }` exposed for SPEC-005 (Goals).
   */
  const earmarkAmountMap = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const earmark of earmarks.value) {
      map[earmark.id] = earmark.amount
    }
    return map
  })

  const earmarksByAccountMap = computed<Record<string, Earmark[]>>(() => {
    const grouped: Record<string, Earmark[]> = {}
    for (const earmark of earmarks.value) {
      const list = grouped[earmark.accountId]
      if (list) {
        list.push(earmark)
      } else {
        grouped[earmark.accountId] = [earmark]
      }
    }
    return grouped
  })

  function getAccountById(id: string): Account | undefined {
    return accounts.value.find((account) => account.id === id)
  }

  function getEarmarksByAccountId(accountId: string): Earmark[] {
    return earmarksByAccountMap.value[accountId] ?? []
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
    if (unsubscribeAccounts) {
      unsubscribeAccounts()
      unsubscribeAccounts = null
    }
    if (unsubscribeEarmarks) {
      unsubscribeEarmarks()
      unsubscribeEarmarks = null
    }
    subscribedUid = null
    isSubscribed.value = false
  }

  function unsubscribeAll(): void {
    clearSubscriptionsOnly()
    accounts.value = []
    earmarks.value = []
    isLoading.value = false
    isSubmitting.value = false
    error.value = null
  }

  function subscribe(uidOverride?: string): void {
    const targetUid = uidOverride ?? authStore.uid
    if (!targetUid) {
      return
    }
    if (isSubscribed.value && subscribedUid === targetUid) {
      return
    }
    if (subscribedUid && subscribedUid !== targetUid) {
      unsubscribeAll()
    }

    clearError()
    isLoading.value = true
    subscribedUid = targetUid
    isSubscribed.value = true

    let accountsLoaded = false
    let earmarksLoaded = false

    const markLoadedIfReady = () => {
      if (accountsLoaded && earmarksLoaded) {
        isLoading.value = false
      }
    }

    try {
      const accountRepo = getAccountRepository()
      const earmarkRepo = getEarmarkRepository()

      unsubscribeAccounts = accountRepo.subscribeAccounts(
        targetUid,
        (nextAccounts) => {
          accounts.value = nextAccounts
          accountsLoaded = true
          markLoadedIfReady()
        },
        (err) => {
          error.value = normalizeError(err, 'Gagal memuat daftar akun.')
          accountsLoaded = true
          isLoading.value = false
        },
      )

      unsubscribeEarmarks = earmarkRepo.subscribeEarmarks(
        targetUid,
        (nextEarmarks) => {
          earmarks.value = nextEarmarks
          earmarksLoaded = true
          markLoadedIfReady()
        },
        (err) => {
          error.value = normalizeError(err, 'Gagal memuat dana disisihkan.')
          earmarksLoaded = true
          isLoading.value = false
        },
      )
    } catch (err) {
      error.value = normalizeError(err, 'Gagal menghubungkan sinkronisasi akun.')
      clearSubscriptionsOnly()
      isLoading.value = false
    }
  }

  async function createAccount(input: CreateAccountInput): Promise<Account> {
    clearError()
    const uid = requireUid()

    if (!input.name.trim()) {
      const err = new AppError('VALIDATION_ERROR', 'Nama akun wajib diisi.')
      error.value = err
      throw err
    }
    if (!Number.isFinite(input.balance) || input.balance < 0) {
      const err = new AppError('VALIDATION_ERROR', 'Saldo awal tidak boleh bernilai negatif.')
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const accountRepo = getAccountRepository()
      return await accountRepo.createAccount(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menambahkan akun baru.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function updateAccount(accountId: string, input: UpdateAccountInput): Promise<void> {
    clearError()
    const uid = requireUid()

    if (input.name !== undefined && !input.name.trim()) {
      const err = new AppError('VALIDATION_ERROR', 'Nama akun wajib diisi.')
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const accountRepo = getAccountRepository()
      await accountRepo.updateAccount(uid, accountId, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal memperbarui akun.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function archiveAccount(accountId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    const localAccount = getAccountById(accountId)
    if (localAccount && !canArchiveAccount(localAccount)) {
      const err = new AppError(
        'VALIDATION_ERROR',
        'Akun masih memiliki dana disisihkan aktif. Cairkan atau hapus seluruh dana disisihkan terlebih dahulu sebelum mengarsipkan akun.',
      )
      error.value = err
      throw err
    }

    isSubmitting.value = true
    try {
      const accountRepo = getAccountRepository()
      await accountRepo.setAccountArchived(uid, accountId, true)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal mengarsipkan akun.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function unarchiveAccount(accountId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    isSubmitting.value = true
    try {
      const accountRepo = getAccountRepository()
      await accountRepo.setAccountArchived(uid, accountId, false)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal mengaktifkan kembali akun.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function createEarmark(input: CreateEarmarkInput): Promise<Earmark> {
    clearError()
    const uid = requireUid()

    if (!input.name.trim()) {
      const err = new AppError('VALIDATION_ERROR', 'Nama dana disisihkan wajib diisi.')
      error.value = err
      throw err
    }

    const localAccount = getAccountById(input.accountId)
    if (localAccount) {
      if (localAccount.isArchived) {
        const err = new AppError(
          'VALIDATION_ERROR',
          'Akun yang diarsipkan tidak dapat ditambahkan dana disisihkan.',
        )
        error.value = err
        throw err
      }
      const validation = validateNewEarmarkAmount(localAccount, input.amount)
      if (!validation.valid) {
        const err =
          validation.reason === 'non_positive'
            ? new AppError('VALIDATION_ERROR', 'Nominal dana disisihkan harus lebih besar dari Rp0.')
            : new AppError(
                'VALIDATION_ERROR',
                `Nominal sisihan melebihi Saldo Aman Dipakai (${formatIDR(validation.maxAllowed)}).`,
              )
        error.value = err
        throw err
      }
    }

    isSubmitting.value = true
    try {
      const earmarkRepo = getEarmarkRepository()
      return await earmarkRepo.createEarmarkAtomic(uid, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menyisihkan dana.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function adjustEarmark(earmarkId: string, input: AdjustEarmarkInput): Promise<void> {
    clearError()
    const uid = requireUid()

    if (input.name !== undefined && !input.name.trim()) {
      const err = new AppError('VALIDATION_ERROR', 'Nama dana disisihkan wajib diisi.')
      error.value = err
      throw err
    }

    const localEarmark = earmarks.value.find((item) => item.id === earmarkId)
    const localAccount = localEarmark ? getAccountById(localEarmark.accountId) : undefined
    if (localEarmark && localAccount) {
      const validation = validateAdjustedEarmarkAmount(
        localAccount,
        localEarmark.amount,
        input.amount,
      )
      if (!validation.valid) {
        const remainingSafe = Math.max(
          0,
          calculateSafeToSpend(localAccount.balance, localAccount.earmarkedTotal),
        )
        const err =
          validation.reason === 'non_positive'
            ? new AppError(
                'VALIDATION_ERROR',
                'Nominal dana disisihkan harus lebih besar dari Rp0. Gunakan aksi Cairkan Semua / Hapus untuk mengosongkan.',
              )
            : new AppError(
                'VALIDATION_ERROR',
                `Tambahan sisihan melebihi Saldo Aman Dipakai tersisa (${formatIDR(remainingSafe)}).`,
              )
        error.value = err
        throw err
      }
    }

    isSubmitting.value = true
    try {
      const earmarkRepo = getEarmarkRepository()
      await earmarkRepo.adjustEarmarkAtomic(uid, earmarkId, input)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal memperbarui dana disisihkan.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  async function topUpEarmark(earmarkId: string, addAmount: number): Promise<void> {
    clearError()
    const localEarmark = earmarks.value.find((item) => item.id === earmarkId)
    if (!localEarmark) {
      const err = new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
      error.value = err
      throw err
    }
    if (!Number.isFinite(addAmount) || Math.round(addAmount) <= 0) {
      const err = new AppError('VALIDATION_ERROR', 'Nominal tambahan harus lebih besar dari Rp0.')
      error.value = err
      throw err
    }
    await adjustEarmark(earmarkId, {
      amount: localEarmark.amount + Math.round(addAmount),
    })
  }

  async function withdrawEarmark(earmarkId: string, withdrawAmount: number): Promise<void> {
    clearError()
    const localEarmark = earmarks.value.find((item) => item.id === earmarkId)
    if (!localEarmark) {
      const err = new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
      error.value = err
      throw err
    }
    if (!Number.isFinite(withdrawAmount) || Math.round(withdrawAmount) <= 0) {
      const err = new AppError('VALIDATION_ERROR', 'Nominal pencairan harus lebih besar dari Rp0.')
      error.value = err
      throw err
    }

    const normalizedWithdraw = Math.round(withdrawAmount)
    if (normalizedWithdraw > localEarmark.amount) {
      const err = new AppError(
        'VALIDATION_ERROR',
        `Nominal pencairan melebihi saldo sisihan saat ini (${formatIDR(localEarmark.amount)}).`,
      )
      error.value = err
      throw err
    }

    if (normalizedWithdraw === localEarmark.amount) {
      await deleteEarmark(earmarkId)
      return
    }

    await adjustEarmark(earmarkId, {
      amount: localEarmark.amount - normalizedWithdraw,
    })
  }

  async function deleteEarmark(earmarkId: string): Promise<void> {
    clearError()
    const uid = requireUid()

    isSubmitting.value = true
    try {
      const earmarkRepo = getEarmarkRepository()
      await earmarkRepo.deleteEarmarkAtomic(uid, earmarkId)
    } catch (err) {
      const appErr = normalizeError(err, 'Gagal menghapus dana disisihkan.')
      error.value = appErr
      throw appErr
    } finally {
      isSubmitting.value = false
    }
  }

  // Rule #7: Auto-cleanup listeners & reset state upon user sign-out
  const unsubscribeSignedOut = eventBus.on('auth:signed-out', () => {
    unsubscribeAll()
  })

  function dispose(): void {
    unsubscribeSignedOut()
    unsubscribeAll()
  }

  return {
    accounts,
    earmarks,
    isLoading,
    isSubmitting,
    error,
    isSubscribed,
    activeAccounts,
    archivedAccounts,
    portfolioSummary,
    earmarkAmountMap,
    earmarksByAccountMap,
    getAccountById,
    getEarmarksByAccountId,
    clearError,
    subscribe,
    unsubscribeAll,
    createAccount,
    updateAccount,
    archiveAccount,
    unarchiveAccount,
    createEarmark,
    adjustEarmark,
    topUpEarmark,
    withdrawEarmark,
    deleteEarmark,
    dispose,
  }
})
