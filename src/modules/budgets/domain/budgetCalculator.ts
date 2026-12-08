import { getDaysInMonth, getRemainingDaysInMonth, toMonthKey } from '@/shared/utils/date'
import type {
  BudgetCategoryMeta,
  BudgetItem,
  BudgetProgressItem,
  BudgetStatus,
  BudgetValidationResult,
  MonthlyBudgetOverview,
  UnbudgetedCategorySpending,
  UpsertBudgetInput,
} from './budget.types'

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/
const FALLBACK_CATEGORY_NAME = 'Kategori Lainnya'
const FALLBACK_CATEGORY_COLOR = '#526058'
const FALLBACK_CATEGORY_ICON = 'Tag'

export interface MonthlyBudgetOverviewInput {
  monthKey: string
  budgets: ReadonlyArray<BudgetItem>
  expenseByCategory: Readonly<Record<string, number>>
  categories: ReadonlyArray<BudgetCategoryMeta>
  today: Date
}

function normalizeNonNegativeInt(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

function parseMonthKey(monthKey: string): { year: number; month: number } {
  if (!MONTH_KEY_REGEX.test(monthKey)) {
    throw new Error(`Invalid monthKey format: "${monthKey}". Expected "YYYY-MM".`)
  }
  const [yearStr, monthStr] = monthKey.split('-')
  return {
    year: Number.parseInt(yearStr ?? '1970', 10),
    month: Number.parseInt(monthStr ?? '1', 10),
  }
}

/**
 * Checks whether a string conforms to a valid "YYYY-MM" month key (month 01..12).
 */
export function isValidMonthKey(monthKey: string): boolean {
  return MONTH_KEY_REGEX.test(monthKey)
}

/**
 * Deterministic Firestore document ID (`${monthKey}_${categoryId}`)
 * preventing duplicate budgets for the same category in the same month.
 */
export function buildBudgetDocId(monthKey: string, categoryId: string): string {
  return `${monthKey.trim()}_${categoryId.trim()}`
}

/**
 * Validates user input before creating or updating a monthly category budget.
 */
export function validateUpsertBudgetInput(input: UpsertBudgetInput): BudgetValidationResult {
  if (!isValidMonthKey(input.monthKey)) {
    return {
      valid: false,
      message: 'Periode bulan tidak valid. Gunakan format YYYY-MM.',
    }
  }
  if (!input.categoryId.trim()) {
    return {
      valid: false,
      message: 'Kategori pengeluaran wajib dipilih.',
    }
  }
  if (!Number.isFinite(input.limitAmount) || Math.round(input.limitAmount) <= 0) {
    return {
      valid: false,
      message: 'Batas anggaran harus lebih besar dari Rp0.',
    }
  }
  return { valid: true }
}

/**
 * Returns the previous calendar month key ("YYYY-MM"), accurately handling year rollovers
 * (e.g. "2027-01" -> "2026-12").
 */
export function getPreviousMonthKey(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey)
  const prevDate = new Date(year, month - 2, 1)
  return toMonthKey(prevDate)
}

/**
 * Returns the next calendar month key ("YYYY-MM"), accurately handling year rollovers
 * (e.g. "2026-12" -> "2027-01").
 */
export function getNextMonthKey(monthKey: string): string {
  const { year, month } = parseMonthKey(monthKey)
  const nextDate = new Date(year, month, 1)
  return toMonthKey(nextDate)
}

/**
 * Returns total calendar days for the given "YYYY-MM" month key.
 */
export function getDaysInMonthKey(monthKey: string): number {
  const { year, month } = parseMonthKey(monthKey)
  return getDaysInMonth(new Date(year, month - 1, 1))
}

/**
 * Calculates budget usage percentage rounded to 1 decimal place (e.g. 79.9, 80.0, 112.5).
 */
export function calculateUsagePercent(spentAmount: number, limitAmount: number): number {
  const safeLimit = normalizeNonNegativeInt(limitAmount)
  if (safeLimit <= 0) {
    return 0
  }
  const safeSpent = normalizeNonNegativeInt(spentAmount)
  return Math.round((safeSpent / safeLimit) * 1000) / 10
}

/**
 * Resolves visual status from usage percentage:
 * - >= 100  -> 'overbudget'
 * - >= 80   -> 'warning'
 * - < 80    -> 'safe'
 */
export function resolveBudgetStatus(usagePercent: number): BudgetStatus {
  if (usagePercent >= 100) {
    return 'overbudget'
  }
  if (usagePercent >= 80) {
    return 'warning'
  }
  return 'safe'
}

/**
 * Calculates remaining daily spending allowance for a budget month:
 * - If remainingAmount <= 0 -> 0
 * - Current month -> Math.floor(remainingAmount / getRemainingDaysInMonth(today))
 * - Future month  -> Math.floor(remainingAmount / getDaysInMonthKey(monthKey))
 * - Past month    -> 0
 */
export function calculateDailyRemainingAllowance(
  remainingAmount: number,
  monthKey: string,
  today: Date,
): number {
  if (!Number.isFinite(remainingAmount) || remainingAmount <= 0) {
    return 0
  }

  const safeRemaining = Math.floor(remainingAmount)
  const currentMonthKey = toMonthKey(today)

  if (monthKey === currentMonthKey) {
    const remainingDays = getRemainingDaysInMonth(today)
    return Math.max(0, Math.floor(safeRemaining / remainingDays))
  }

  if (monthKey > currentMonthKey) {
    const totalDays = getDaysInMonthKey(monthKey)
    return Math.max(0, Math.floor(safeRemaining / totalDays))
  }

  return 0
}

/**
 * Computes real-time progress metrics for a single category budget item.
 */
export function calculateBudgetProgress(
  budget: BudgetItem,
  spentAmount: number,
  category: BudgetCategoryMeta | undefined,
  today: Date,
): BudgetProgressItem {
  const normalizedSpent = normalizeNonNegativeInt(spentAmount)
  const normalizedLimit = normalizeNonNegativeInt(budget.limitAmount)
  const remainingAmount = normalizedLimit - normalizedSpent
  const usagePercent = calculateUsagePercent(normalizedSpent, normalizedLimit)
  const status = resolveBudgetStatus(usagePercent)
  const dailyRemainingAllowance = calculateDailyRemainingAllowance(
    remainingAmount,
    budget.monthKey,
    today,
  )

  return {
    budget,
    categoryName: category?.name ?? FALLBACK_CATEGORY_NAME,
    categoryColor: category?.color ?? FALLBACK_CATEGORY_COLOR,
    categoryIcon: category?.icon ?? FALLBACK_CATEGORY_ICON,
    spentAmount: normalizedSpent,
    remainingAmount,
    usagePercent,
    status,
    dailyRemainingAllowance,
  }
}

/**
 * Aggregates full monthly budget overview combining allocated category budgets
 * with read-only `expenseByCategory` from the transactions module.
 * - `items` sorted descending by `usagePercent` (most critical at top).
 * - `unbudgetedSpent` captures expenses on categories without an active budget for `monthKey`.
 */
export function calculateMonthlyBudgetOverview(
  input: MonthlyBudgetOverviewInput,
): MonthlyBudgetOverview {
  const { monthKey, budgets, expenseByCategory, categories, today } = input

  const categoryMap = new Map<string, BudgetCategoryMeta>()
  for (const cat of categories) {
    categoryMap.set(cat.id, cat)
  }

  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey)
  const budgetedCategoryIds = new Set<string>()
  const items: BudgetProgressItem[] = []

  let totalAllocated = 0
  let totalSpentBudgeted = 0

  for (const budget of monthBudgets) {
    budgetedCategoryIds.add(budget.categoryId)
    const spent = normalizeNonNegativeInt(expenseByCategory[budget.categoryId])
    const progress = calculateBudgetProgress(
      budget,
      spent,
      categoryMap.get(budget.categoryId),
      today,
    )
    items.push(progress)
    totalAllocated += normalizeNonNegativeInt(budget.limitAmount)
    totalSpentBudgeted += progress.spentAmount
  }

  // Sort descending by usagePercent so critical / near-limit items always appear first
  items.sort((a, b) => {
    if (b.usagePercent !== a.usagePercent) {
      return b.usagePercent - a.usagePercent
    }
    if (b.spentAmount !== a.spentAmount) {
      return b.spentAmount - a.spentAmount
    }
    return a.categoryName.localeCompare(b.categoryName, 'id')
  })

  let unbudgetedSpent = 0
  const unbudgetedCategories: UnbudgetedCategorySpending[] = []

  for (const [categoryId, rawAmount] of Object.entries(expenseByCategory)) {
    const amount = normalizeNonNegativeInt(rawAmount)
    if (amount <= 0 || budgetedCategoryIds.has(categoryId)) {
      continue
    }
    unbudgetedSpent += amount
    const category = categoryMap.get(categoryId)
    unbudgetedCategories.push({
      categoryId,
      categoryName: category?.name ?? FALLBACK_CATEGORY_NAME,
      categoryColor: category?.color ?? FALLBACK_CATEGORY_COLOR,
      categoryIcon: category?.icon ?? FALLBACK_CATEGORY_ICON,
      spentAmount: amount,
    })
  }

  unbudgetedCategories.sort((a, b) => b.spentAmount - a.spentAmount)

  const totalRemaining = totalAllocated - totalSpentBudgeted
  const overallUsagePercent = calculateUsagePercent(totalSpentBudgeted, totalAllocated)
  const overallStatus = resolveBudgetStatus(overallUsagePercent)

  return {
    monthKey,
    totalAllocated,
    totalSpentBudgeted,
    totalRemaining,
    overallUsagePercent,
    overallStatus,
    unbudgetedSpent,
    unbudgetedCategories,
    items,
  }
}
