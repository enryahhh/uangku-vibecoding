import type { Timestamp } from 'firebase/firestore'
import { toMonthKey } from '@/shared/utils/date'
import type { Category, CategoryType } from '../domain/category.types'
import type { Transaction, TransactionType } from '../domain/transaction.types'

export interface FirestoreTransactionDoc {
  type?: unknown
  amount?: unknown
  accountId?: unknown
  toAccountId?: unknown
  adminFee?: unknown
  categoryId?: unknown
  date?: unknown
  monthKey?: unknown
  note?: unknown
  breachedEarmark?: unknown
  createdAt?: unknown
  updatedAt?: unknown
}

export interface FirestoreCategoryDoc {
  name?: unknown
  type?: unknown
  icon?: unknown
  color?: unknown
  isDefault?: unknown
  createdAt?: unknown
}

function toDate(value: unknown): Date {
  if (value instanceof Date) {
    return value
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate()
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed
    }
  }
  return new Date()
}

function toTransactionType(value: unknown): TransactionType {
  if (value === 'income' || value === 'expense' || value === 'transfer') {
    return value
  }
  return 'expense'
}

function toCategoryType(value: unknown): CategoryType {
  return value === 'income' ? 'income' : 'expense'
}

function toSafeInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value)
  }
  return fallback
}

export function mapFirestoreTransaction(
  id: string,
  data: FirestoreTransactionDoc,
): Transaction {
  const type = toTransactionType(data.type)
  const date = toDate(data.date)
  const monthKey =
    typeof data.monthKey === 'string' && data.monthKey.trim()
      ? data.monthKey.trim()
      : toMonthKey(date)

  const tx: Transaction = {
    id,
    type,
    amount: Math.max(0, toSafeInt(data.amount, 0)),
    accountId: typeof data.accountId === 'string' ? data.accountId : '',
    adminFee: type === 'transfer' ? Math.max(0, toSafeInt(data.adminFee, 0)) : 0,
    date,
    monthKey,
    note: typeof data.note === 'string' ? data.note : '',
    breachedEarmark: Boolean(data.breachedEarmark),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  }

  if (type === 'transfer' && typeof data.toAccountId === 'string' && data.toAccountId.trim()) {
    tx.toAccountId = data.toAccountId.trim()
  }

  if (type !== 'transfer' && typeof data.categoryId === 'string' && data.categoryId.trim()) {
    tx.categoryId = data.categoryId.trim()
  }

  return tx
}

export function mapFirestoreCategory(id: string, data: FirestoreCategoryDoc): Category {
  const category: Category = {
    id,
    name: typeof data.name === 'string' ? data.name : 'Lainnya',
    type: toCategoryType(data.type),
    icon: typeof data.icon === 'string' && data.icon.trim() ? data.icon.trim() : 'Tag',
    color: typeof data.color === 'string' && data.color.trim() ? data.color.trim() : '#526058',
    isDefault: Boolean(data.isDefault),
  }

  if (data.createdAt !== undefined) {
    category.createdAt = toDate(data.createdAt)
  }

  return category
}
