import type { Timestamp } from 'firebase/firestore'
import { normalizeLinkedEarmarkIds } from '../domain/goalCalculator'
import type { FinancialGoal, GoalStatus } from '../domain/goal.types'

export interface FirestoreGoalDoc {
  name?: unknown
  targetAmount?: unknown
  manualSavedAmount?: unknown
  linkedEarmarkIds?: unknown
  targetDate?: unknown
  customDailyExpenseCap?: unknown
  customDailyIncomeTarget?: unknown
  status?: unknown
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

function toNonNegativeInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.round(value))
  }
  return 0
}

function toOptionalNonNegativeInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value)
  }
  return undefined
}

function toGoalStatus(value: unknown): GoalStatus {
  if (value === 'completed' || value === 'paused') {
    return value
  }
  return 'active'
}

function toLinkedEarmarkIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const stringIds = value.filter((item): item is string => typeof item === 'string')
  return normalizeLinkedEarmarkIds(stringIds)
}

export function mapFirestoreGoal(id: string, data: FirestoreGoalDoc): FinancialGoal {
  const customDailyExpenseCap = toOptionalNonNegativeInt(data.customDailyExpenseCap)
  const customDailyIncomeTarget = toOptionalNonNegativeInt(data.customDailyIncomeTarget)

  const goal: FinancialGoal = {
    id,
    name: typeof data.name === 'string' ? data.name.trim() : '',
    targetAmount: toNonNegativeInt(data.targetAmount),
    manualSavedAmount: toNonNegativeInt(data.manualSavedAmount),
    linkedEarmarkIds: toLinkedEarmarkIds(data.linkedEarmarkIds),
    targetDate: toDate(data.targetDate),
    status: toGoalStatus(data.status),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  }

  if (customDailyExpenseCap !== undefined) {
    goal.customDailyExpenseCap = customDailyExpenseCap
  }
  if (customDailyIncomeTarget !== undefined) {
    goal.customDailyIncomeTarget = customDailyIncomeTarget
  }

  return goal
}
