import { AppError } from '@/core/errors/AppError'
import { DEFAULT_CATEGORIES } from '@/modules/auth/domain/defaultCategories'
import {
  computeBalanceDeltas,
  computeUpdateBalanceDeltas,
  negateBalanceDeltas,
  validateTransactionInput,
} from '@/modules/transactions/domain/balanceDelta'
import type { Category, CreateCategoryInput } from '@/modules/transactions/domain/category.types'
import type {
  ICategoryRepository,
  ITransactionRepository,
} from '@/modules/transactions/domain/transaction.repository'
import type {
  CreateTransactionInput,
  Transaction,
  UpdateTransactionInput,
} from '@/modules/transactions/domain/transaction.types'
import { toMonthKey } from '@/shared/utils/date'
import type { InMemoryAccountsDatabase } from '../accounts/inMemoryAccountRepository'

interface MonthListener {
  monthKey: string
  callback: (transactions: Transaction[]) => void
}

interface RecentListener {
  sinceDate: Date
  callback: (transactions: Transaction[]) => void
}

interface UserTransactionBucket {
  transactions: Map<string, Transaction>
  categories: Map<string, Category>
  monthListeners: Set<MonthListener>
  recentListeners: Set<RecentListener>
  categoryListeners: Set<(categories: Category[]) => void>
}

export class InMemoryTransactionsDatabase {
  private buckets = new Map<string, UserTransactionBucket>()
  private idCounter = 1

  public activeMonthListenerCount = 0
  public activeRecentListenerCount = 0
  public activeCategoryListenerCount = 0

  constructor(public readonly accountsDb: InMemoryAccountsDatabase) {}

  nextId(prefix: string): string {
    return `${prefix}-${this.idCounter++}`
  }

  getBucket(uid: string): UserTransactionBucket {
    let bucket = this.buckets.get(uid)
    if (!bucket) {
      const seededCategories = new Map<string, Category>()
      for (const cat of DEFAULT_CATEGORIES) {
        seededCategories.set(cat.id, {
          id: cat.id,
          name: cat.name,
          type: cat.type,
          icon: cat.icon,
          color: cat.color,
          isDefault: cat.isDefault,
        })
      }
      bucket = {
        transactions: new Map(),
        categories: seededCategories,
        monthListeners: new Set(),
        recentListeners: new Set(),
        categoryListeners: new Set(),
      }
      this.buckets.set(uid, bucket)
    }
    return bucket
  }

  private sortedTransactions(bucket: UserTransactionBucket): Transaction[] {
    return Array.from(bucket.transactions.values())
      .map((tx) => ({
        ...tx,
        date: new Date(tx.date.getTime()),
        createdAt: new Date(tx.createdAt.getTime()),
        updatedAt: new Date(tx.updatedAt.getTime()),
      }))
      .sort((a, b) => b.date.getTime() - a.date.getTime())
  }

  notifyTransactions(uid: string): void {
    const bucket = this.getBucket(uid)
    const all = this.sortedTransactions(bucket)

    for (const listener of bucket.monthListeners) {
      listener.callback(all.filter((tx) => tx.monthKey === listener.monthKey))
    }

    for (const listener of bucket.recentListeners) {
      listener.callback(
        all.filter((tx) => tx.date.getTime() >= listener.sinceDate.getTime()),
      )
    }
  }

  notifyCategories(uid: string): void {
    const bucket = this.getBucket(uid)
    const list = Array.from(bucket.categories.values())
      .map((c) => ({ ...c }))
      .sort((a, b) => a.name.localeCompare(b.name))
    for (const listener of bucket.categoryListeners) {
      listener(list)
    }
  }
}

export class InMemoryTransactionRepository implements ITransactionRepository {
  constructor(private readonly db: InMemoryTransactionsDatabase) {}

  subscribeTransactionsByMonth(
    uid: string,
    monthKey: string,
    onNext: (transactions: Transaction[]) => void,
  ): () => void {
    const bucket = this.db.getBucket(uid)
    const entry: MonthListener = { monthKey, callback: onNext }
    bucket.monthListeners.add(entry)
    this.db.activeMonthListenerCount++

    const initial = Array.from(bucket.transactions.values())
      .filter((tx) => tx.monthKey === monthKey)
      .map((tx) => ({ ...tx, date: new Date(tx.date.getTime()) }))
      .sort((a, b) => b.date.getTime() - a.date.getTime())
    onNext(initial)

    let active = true
    return () => {
      if (!active) return
      active = false
      bucket.monthListeners.delete(entry)
      this.db.activeMonthListenerCount--
    }
  }

  subscribeRecentTransactions(
    uid: string,
    sinceDate: Date,
    onNext: (transactions: Transaction[]) => void,
  ): () => void {
    const bucket = this.db.getBucket(uid)
    const entry: RecentListener = { sinceDate, callback: onNext }
    bucket.recentListeners.add(entry)
    this.db.activeRecentListenerCount++

    const initial = Array.from(bucket.transactions.values())
      .filter((tx) => tx.date.getTime() >= sinceDate.getTime())
      .map((tx) => ({ ...tx, date: new Date(tx.date.getTime()) }))
      .sort((a, b) => b.date.getTime() - a.date.getTime())
    onNext(initial)

    let active = true
    return () => {
      if (!active) return
      active = false
      bucket.recentListeners.delete(entry)
      this.db.activeRecentListenerCount--
    }
  }

  async createTransactionAtomic(
    uid: string,
    input: CreateTransactionInput,
  ): Promise<Transaction> {
    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const accountBucket = this.db.accountsDb.getBucket(uid)
    const txBucket = this.db.getBucket(uid)

    const normalizedAmount = Math.round(input.amount)
    const normalizedAdminFee =
      input.type === 'transfer' ? Math.max(0, Math.round(input.adminFee ?? 0)) : 0
    const accountId = input.accountId.trim()
    const toAccountId = input.type === 'transfer' ? input.toAccountId?.trim() : undefined
    const categoryId = input.type !== 'transfer' ? input.categoryId?.trim() : undefined

    const deltas = computeBalanceDeltas({
      type: input.type,
      amount: normalizedAmount,
      accountId,
      toAccountId,
      adminFee: normalizedAdminFee,
    })

    for (const accId of deltas.keys()) {
      const account = accountBucket.accounts.get(accId)
      if (!account) {
        throw new AppError('NOT_FOUND', 'Akun yang dipilih tidak ditemukan.')
      }
      if (account.isArchived) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Akun yang diarsipkan tidak dapat digunakan untuk transaksi baru.',
        )
      }
    }

    const now = new Date()
    const created: Transaction = {
      id: this.db.nextId('tx'),
      type: input.type,
      amount: normalizedAmount,
      accountId,
      ...(toAccountId ? { toAccountId } : {}),
      adminFee: normalizedAdminFee,
      ...(categoryId ? { categoryId } : {}),
      date: new Date(input.date.getTime()),
      monthKey: toMonthKey(input.date),
      note: input.note?.trim() ?? '',
      breachedEarmark: Boolean(input.breachedEarmark),
      createdAt: now,
      updatedAt: now,
    }

    txBucket.transactions.set(created.id, created)

    for (const [accId, delta] of deltas.entries()) {
      const acc = accountBucket.accounts.get(accId)!
      accountBucket.accounts.set(accId, {
        ...acc,
        balance: acc.balance + delta,
        updatedAt: now,
      })
    }

    this.db.notifyTransactions(uid)
    this.db.accountsDb.notifyAccounts(uid)
    return { ...created }
  }

  async updateTransactionAtomic(
    uid: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<Transaction> {
    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const accountBucket = this.db.accountsDb.getBucket(uid)
    const txBucket = this.db.getBucket(uid)

    const existing = txBucket.transactions.get(transactionId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan.')
    }

    const normalizedAmount = Math.round(input.amount)
    const normalizedAdminFee =
      input.type === 'transfer' ? Math.max(0, Math.round(input.adminFee ?? 0)) : 0
    const accountId = input.accountId.trim()
    const toAccountId = input.type === 'transfer' ? input.toAccountId?.trim() : undefined
    const categoryId = input.type !== 'transfer' ? input.categoryId?.trim() : undefined

    const netDeltas = computeUpdateBalanceDeltas(existing, {
      type: input.type,
      amount: normalizedAmount,
      accountId,
      toAccountId,
      adminFee: normalizedAdminFee,
    })

    if (!accountBucket.accounts.has(accountId)) {
      throw new AppError('NOT_FOUND', 'Akun yang dipilih tidak ditemukan.')
    }
    if (toAccountId && !accountBucket.accounts.has(toAccountId)) {
      throw new AppError('NOT_FOUND', 'Akun yang dipilih tidak ditemukan.')
    }

    const now = new Date()
    const updated: Transaction = {
      id: existing.id,
      type: input.type,
      amount: normalizedAmount,
      accountId,
      ...(toAccountId ? { toAccountId } : {}),
      adminFee: normalizedAdminFee,
      ...(categoryId ? { categoryId } : {}),
      date: new Date(input.date.getTime()),
      monthKey: toMonthKey(input.date),
      note: input.note?.trim() ?? '',
      breachedEarmark: Boolean(input.breachedEarmark),
      createdAt: existing.createdAt,
      updatedAt: now,
    }

    txBucket.transactions.set(transactionId, updated)

    for (const [accId, delta] of netDeltas.entries()) {
      const acc = accountBucket.accounts.get(accId)
      if (acc) {
        accountBucket.accounts.set(accId, {
          ...acc,
          balance: acc.balance + delta,
          updatedAt: now,
        })
      }
    }

    this.db.notifyTransactions(uid)
    this.db.accountsDb.notifyAccounts(uid)
    return { ...updated }
  }

  async deleteTransactionAtomic(uid: string, transactionId: string): Promise<void> {
    const accountBucket = this.db.accountsDb.getBucket(uid)
    const txBucket = this.db.getBucket(uid)

    const existing = txBucket.transactions.get(transactionId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan.')
    }

    const rollbackDeltas = negateBalanceDeltas(computeBalanceDeltas(existing))
    txBucket.transactions.delete(transactionId)

    const now = new Date()
    for (const [accId, delta] of rollbackDeltas.entries()) {
      const acc = accountBucket.accounts.get(accId)
      if (acc) {
        accountBucket.accounts.set(accId, {
          ...acc,
          balance: acc.balance + delta,
          updatedAt: now,
        })
      }
    }

    this.db.notifyTransactions(uid)
    this.db.accountsDb.notifyAccounts(uid)
  }
}

export class InMemoryCategoryRepository implements ICategoryRepository {
  constructor(private readonly db: InMemoryTransactionsDatabase) {}

  subscribeCategories(
    uid: string,
    onNext: (categories: Category[]) => void,
  ): () => void {
    const bucket = this.db.getBucket(uid)
    bucket.categoryListeners.add(onNext)
    this.db.activeCategoryListenerCount++

    const initial = Array.from(bucket.categories.values())
      .map((c) => ({ ...c }))
      .sort((a, b) => a.name.localeCompare(b.name))
    onNext(initial)

    let active = true
    return () => {
      if (!active) return
      active = false
      bucket.categoryListeners.delete(onNext)
      this.db.activeCategoryListenerCount--
    }
  }

  async createCategory(uid: string, input: CreateCategoryInput): Promise<Category> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama kategori wajib diisi.')
    }

    const bucket = this.db.getBucket(uid)
    const created: Category = {
      id: this.db.nextId('cat'),
      name: trimmedName,
      type: input.type,
      icon: input.icon.trim() || 'Tag',
      color: input.color.trim() || '#157A54',
      isDefault: false,
      createdAt: new Date(),
    }

    bucket.categories.set(created.id, created)
    this.db.notifyCategories(uid)
    return { ...created }
  }
}
