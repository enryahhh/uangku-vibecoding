export type BudgetStatus = 'safe' | 'warning' | 'overbudget'

export interface BudgetItem {
  id: string // deterministic: `${monthKey}_${categoryId}`
  monthKey: string // "YYYY-MM"
  categoryId: string
  limitAmount: number // integer IDR > 0
  createdAt: Date
  updatedAt: Date
}

export interface UpsertBudgetInput {
  monthKey: string
  categoryId: string
  limitAmount: number // integer IDR > 0
}

/**
 * Minimal category metadata required for budget presentation & calculation.
 * Structurally compatible with `Category` from `@/modules/transactions`
 * without coupling domain types across modules.
 */
export interface BudgetCategoryMeta {
  id: string
  name: string
  color: string
  icon: string
}

export interface BudgetProgressItem {
  budget: BudgetItem
  categoryName: string
  categoryColor: string
  categoryIcon: string
  spentAmount: number
  remainingAmount: number // bisa negatif jika overbudget
  usagePercent: number // mis. 85.5 (bisa > 100)
  status: BudgetStatus
  dailyRemainingAllowance: number // >= 0
}

export interface UnbudgetedCategorySpending {
  categoryId: string
  categoryName: string
  categoryColor: string
  categoryIcon: string
  spentAmount: number
}

export interface MonthlyBudgetOverview {
  monthKey: string
  totalAllocated: number
  totalSpentBudgeted: number
  totalRemaining: number
  overallUsagePercent: number
  overallStatus: BudgetStatus
  unbudgetedSpent: number // pengeluaran bulan ini pada kategori tanpa budget
  unbudgetedCategories: UnbudgetedCategorySpending[]
  items: BudgetProgressItem[] // terurut dari usagePercent tertinggi ke terendah
}

export interface CopyBudgetsResult {
  sourceMonthKey: string
  targetMonthKey: string
  copiedCount: number
  skippedCount: number
  sourceTotalCount: number
}

export type BudgetValidationResult =
  | { valid: true }
  | { valid: false; message: string }
