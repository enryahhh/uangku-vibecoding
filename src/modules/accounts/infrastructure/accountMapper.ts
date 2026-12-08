import { Timestamp } from 'firebase/firestore'
import { ACCOUNT_TYPE_META, type Account, type AccountType } from '../domain/account.types'
import type { Earmark } from '../domain/earmark.types'

export interface FirestoreAccountDoc {
  name?: string
  type?: AccountType
  balance?: number
  earmarkedTotal?: number
  color?: string
  icon?: string
  isArchived?: boolean
  createdAt?: Timestamp | Date
  updatedAt?: Timestamp | Date
}

export interface FirestoreEarmarkDoc {
  accountId?: string
  name?: string
  amount?: number
  targetAmount?: number
  notes?: string
  createdAt?: Timestamp | Date
  updatedAt?: Timestamp | Date
}

function toDate(value: Timestamp | Date | undefined): Date {
  if (value instanceof Timestamp) {
    return value.toDate()
  }
  if (value instanceof Date) {
    return value
  }
  return new Date()
}

function normalizeAccountType(raw: unknown): AccountType {
  if (raw === 'bank' || raw === 'ewallet' || raw === 'cash' || raw === 'savings') {
    return raw
  }
  return 'bank'
}

export function mapFirestoreAccount(id: string, data: FirestoreAccountDoc): Account {
  const type = normalizeAccountType(data.type)
  const meta = ACCOUNT_TYPE_META[type]
  const balance =
    typeof data.balance === 'number' && Number.isFinite(data.balance)
      ? Math.round(data.balance)
      : 0
  const earmarkedTotal =
    typeof data.earmarkedTotal === 'number' && Number.isFinite(data.earmarkedTotal)
      ? Math.max(0, Math.round(data.earmarkedTotal))
      : 0

  return {
    id,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Akun Tanpa Nama',
    type,
    balance,
    earmarkedTotal,
    color: typeof data.color === 'string' && data.color.trim() ? data.color : meta.color,
    icon: typeof data.icon === 'string' && data.icon.trim() ? data.icon : meta.icon,
    isArchived: Boolean(data.isArchived),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  }
}

export function mapFirestoreEarmark(id: string, data: FirestoreEarmarkDoc): Earmark {
  const amount =
    typeof data.amount === 'number' && Number.isFinite(data.amount)
      ? Math.max(0, Math.round(data.amount))
      : 0
  const targetAmount =
    typeof data.targetAmount === 'number' &&
    Number.isFinite(data.targetAmount) &&
    data.targetAmount > 0
      ? Math.round(data.targetAmount)
      : undefined
  const notes = typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim() : undefined

  return {
    id,
    accountId: typeof data.accountId === 'string' ? data.accountId : '',
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Dana Disisihkan',
    amount,
    ...(targetAmount !== undefined ? { targetAmount } : {}),
    ...(notes !== undefined ? { notes } : {}),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  }
}
