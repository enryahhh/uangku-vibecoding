import type { Timestamp } from 'firebase/firestore'
import type { BudgetItem } from '../domain/budget.types'

export interface FirestoreBudgetDoc {
  monthKey?: unknown
  categoryId?: unknown
  limitAmount?: unknown
  createdAt?: unknown
  updatedAt?: unknown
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

function toSafePositiveInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value))
  }
  return 0
}

export function mapFirestoreBudget(id: string, data: FirestoreBudgetDoc): BudgetItem {
  const underscoreIdx = id.indexOf('_')
  const fallbackMonthKey = underscoreIdx > 0 ? id.slice(0, underscoreIdx) : ''
  const fallbackCategoryId = underscoreIdx > 0 ? id.slice(underscoreIdx + 1) : ''

  const monthKey =
    typeof data.monthKey === 'string' && data.monthKey.trim()
      ? data.monthKey.trim()
      : fallbackMonthKey

  const categoryId =
    typeof data.categoryId === 'string' && data.categoryId.trim()
      ? data.categoryId.trim()
      : fallbackCategoryId

  return {
    id,
    monthKey,
    categoryId,
    limitAmount: toSafePositiveInt(data.limitAmount),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  }
}
