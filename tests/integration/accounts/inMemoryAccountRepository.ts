import { AppError } from '@/core/errors/AppError'
import type {
  IAccountRepository,
  IEarmarkRepository,
} from '@/modules/accounts/domain/account.repository'
import {
  ACCOUNT_TYPE_META,
  type Account,
  type CreateAccountInput,
  type UpdateAccountInput,
} from '@/modules/accounts/domain/account.types'
import type {
  AdjustEarmarkInput,
  CreateEarmarkInput,
  Earmark,
} from '@/modules/accounts/domain/earmark.types'
import {
  calculateSafeToSpend,
  canArchiveAccount,
  validateAdjustedEarmarkAmount,
  validateNewEarmarkAmount,
} from '@/modules/accounts/domain/safeToSpend'
import { formatIDR } from '@/shared/utils/currency'

interface UserBucket {
  accounts: Map<string, Account>
  earmarks: Map<string, Earmark>
  accountListeners: Set<(accounts: Account[]) => void>
  earmarkListeners: Set<(earmarks: Earmark[]) => void>
}

export class InMemoryAccountsDatabase {
  private buckets = new Map<string, UserBucket>()
  private idCounter = 1

  public activeAccountListenerCount = 0
  public activeEarmarkListenerCount = 0

  nextId(prefix: string): string {
    return `${prefix}-${this.idCounter++}`
  }

  getBucket(uid: string): UserBucket {
    let bucket = this.buckets.get(uid)
    if (!bucket) {
      bucket = {
        accounts: new Map(),
        earmarks: new Map(),
        accountListeners: new Set(),
        earmarkListeners: new Set(),
      }
      this.buckets.set(uid, bucket)
    }
    return bucket
  }

  notifyAccounts(uid: string): void {
    const bucket = this.getBucket(uid)
    const snapshot = Array.from(bucket.accounts.values()).map((item) => ({ ...item }))
    for (const listener of bucket.accountListeners) {
      listener(snapshot)
    }
  }

  notifyEarmarks(uid: string): void {
    const bucket = this.getBucket(uid)
    const snapshot = Array.from(bucket.earmarks.values()).map((item) => ({ ...item }))
    for (const listener of bucket.earmarkListeners) {
      listener(snapshot)
    }
  }
}

export class InMemoryAccountRepository implements IAccountRepository {
  constructor(private readonly db: InMemoryAccountsDatabase) {}

  subscribeAccounts(
    uid: string,
    onNext: (accounts: Account[]) => void,
  ): () => void {
    const bucket = this.db.getBucket(uid)
    bucket.accountListeners.add(onNext)
    this.db.activeAccountListenerCount++
    onNext(Array.from(bucket.accounts.values()).map((item) => ({ ...item })))

    let active = true
    return () => {
      if (!active) return
      active = false
      bucket.accountListeners.delete(onNext)
      this.db.activeAccountListenerCount--
    }
  }

  async createAccount(uid: string, input: CreateAccountInput): Promise<Account> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama akun wajib diisi.')
    }
    if (!Number.isFinite(input.balance) || input.balance < 0) {
      throw new AppError('VALIDATION_ERROR', 'Saldo awal tidak boleh bernilai negatif.')
    }

    const bucket = this.db.getBucket(uid)
    const defaults = ACCOUNT_TYPE_META[input.type]
    const now = new Date()
    const account: Account = {
      id: this.db.nextId('acc'),
      name: trimmedName,
      type: input.type,
      balance: Math.round(input.balance),
      earmarkedTotal: 0,
      color: input.color?.trim() || defaults.color,
      icon: input.icon?.trim() || defaults.icon,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    }
    bucket.accounts.set(account.id, account)
    this.db.notifyAccounts(uid)
    return { ...account }
  }

  async updateAccount(uid: string, accountId: string, input: UpdateAccountInput): Promise<void> {
    const bucket = this.db.getBucket(uid)
    const existing = bucket.accounts.get(accountId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Akun tidak ditemukan.')
    }

    const updated: Account = {
      ...existing,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      type: input.type ?? existing.type,
      balance: input.balance !== undefined ? Math.round(input.balance) : existing.balance,
      color: input.color !== undefined ? input.color.trim() : existing.color,
      icon: input.icon !== undefined ? input.icon.trim() : existing.icon,
      updatedAt: new Date(),
    }
    bucket.accounts.set(accountId, updated)
    this.db.notifyAccounts(uid)
  }

  async setAccountArchived(uid: string, accountId: string, isArchived: boolean): Promise<void> {
    const bucket = this.db.getBucket(uid)
    const existing = bucket.accounts.get(accountId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Akun tidak ditemukan.')
    }
    if (isArchived && !canArchiveAccount(existing)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Akun masih memiliki dana disisihkan aktif. Cairkan atau hapus seluruh dana disisihkan terlebih dahulu sebelum mengarsipkan akun.',
      )
    }

    bucket.accounts.set(accountId, {
      ...existing,
      isArchived,
      updatedAt: new Date(),
    })
    this.db.notifyAccounts(uid)
  }
}

export class InMemoryEarmarkRepository implements IEarmarkRepository {
  constructor(private readonly db: InMemoryAccountsDatabase) {}

  subscribeEarmarks(
    uid: string,
    onNext: (earmarks: Earmark[]) => void,
  ): () => void {
    const bucket = this.db.getBucket(uid)
    bucket.earmarkListeners.add(onNext)
    this.db.activeEarmarkListenerCount++
    onNext(Array.from(bucket.earmarks.values()).map((item) => ({ ...item })))

    let active = true
    return () => {
      if (!active) return
      active = false
      bucket.earmarkListeners.delete(onNext)
      this.db.activeEarmarkListenerCount--
    }
  }

  async createEarmarkAtomic(uid: string, input: CreateEarmarkInput): Promise<Earmark> {
    const bucket = this.db.getBucket(uid)
    const account = bucket.accounts.get(input.accountId)
    if (!account) {
      throw new AppError('NOT_FOUND', 'Akun tidak ditemukan.')
    }
    if (account.isArchived) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Akun yang diarsipkan tidak dapat ditambahkan dana disisihkan.',
      )
    }

    const validation = validateNewEarmarkAmount(account, input.amount)
    if (!validation.valid) {
      if (validation.reason === 'non_positive') {
        throw new AppError('VALIDATION_ERROR', 'Nominal dana disisihkan harus lebih besar dari Rp0.')
      }
      throw new AppError(
        'VALIDATION_ERROR',
        `Nominal sisihan melebihi Saldo Aman Dipakai (${formatIDR(validation.maxAllowed)}).`,
      )
    }

    const now = new Date()
    const normalizedAmount = Math.round(input.amount)
    const earmark: Earmark = {
      id: this.db.nextId('em'),
      accountId: account.id,
      name: input.name.trim(),
      amount: normalizedAmount,
      ...(input.targetAmount !== undefined ? { targetAmount: Math.round(input.targetAmount) } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    }

    bucket.earmarks.set(earmark.id, earmark)
    bucket.accounts.set(account.id, {
      ...account,
      earmarkedTotal: account.earmarkedTotal + normalizedAmount,
      updatedAt: now,
    })

    this.db.notifyEarmarks(uid)
    this.db.notifyAccounts(uid)
    return { ...earmark }
  }

  async adjustEarmarkAtomic(
    uid: string,
    earmarkId: string,
    input: AdjustEarmarkInput,
  ): Promise<void> {
    const bucket = this.db.getBucket(uid)
    const existing = bucket.earmarks.get(earmarkId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
    }

    const account = bucket.accounts.get(existing.accountId)
    if (!account) {
      throw new AppError('NOT_FOUND', 'Akun terkait tidak ditemukan.')
    }

    const validation = validateAdjustedEarmarkAmount(account, existing.amount, input.amount)
    if (!validation.valid) {
      if (validation.reason === 'non_positive') {
        throw new AppError(
          'VALIDATION_ERROR',
          'Nominal dana disisihkan harus lebih besar dari Rp0. Gunakan aksi Cairkan Semua / Hapus untuk mengosongkan.',
        )
      }
      const remainingSafe = Math.max(
        0,
        calculateSafeToSpend(account.balance, account.earmarkedTotal),
      )
      throw new AppError(
        'VALIDATION_ERROR',
        `Tambahan sisihan melebihi Saldo Aman Dipakai tersisa (${formatIDR(remainingSafe)}).`,
      )
    }

    const now = new Date()
    const normalizedNew = Math.round(input.amount)
    const nextEarmark: Earmark = {
      ...existing,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      amount: normalizedNew,
      updatedAt: now,
    }

    if (input.targetAmount === null) {
      delete nextEarmark.targetAmount
    } else if (input.targetAmount !== undefined) {
      nextEarmark.targetAmount = Math.round(input.targetAmount)
    }

    if (input.notes === null) {
      delete nextEarmark.notes
    } else if (input.notes !== undefined) {
      const trimmed = input.notes.trim()
      if (trimmed) {
        nextEarmark.notes = trimmed
      } else {
        delete nextEarmark.notes
      }
    }

    bucket.earmarks.set(earmarkId, nextEarmark)
    bucket.accounts.set(account.id, {
      ...account,
      earmarkedTotal: Math.max(0, account.earmarkedTotal + validation.delta),
      updatedAt: now,
    })

    this.db.notifyEarmarks(uid)
    this.db.notifyAccounts(uid)
  }

  async deleteEarmarkAtomic(uid: string, earmarkId: string): Promise<void> {
    const bucket = this.db.getBucket(uid)
    const existing = bucket.earmarks.get(earmarkId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
    }

    const account = bucket.accounts.get(existing.accountId)
    bucket.earmarks.delete(earmarkId)

    if (account) {
      bucket.accounts.set(account.id, {
        ...account,
        earmarkedTotal: Math.max(0, account.earmarkedTotal - existing.amount),
        updatedAt: new Date(),
      })
    }

    this.db.notifyEarmarks(uid)
    this.db.notifyAccounts(uid)
  }
}
