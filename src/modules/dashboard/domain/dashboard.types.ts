/**
 * Pure view-model contracts for the Executive Dashboard (SPEC-006).
 * Zero cross-module imports: structurally compatible with Category metadata.
 */

export interface DashboardCategoryMeta {
  id: string
  name: string
  color: string
  icon?: string
}

export interface TodaySpendingGuard {
  dailyExpenseCap: number // dari goal.customDailyExpenseCap atau hasil simulator
  spentToday: number // total pengeluaran (expense + adminFee) pada tanggal hari ini
  remainingToday: number // bisa negatif jika sudah lewat batas hari ini
  isExceeded: boolean
  usagePercent: number
}

export interface CategoryChartSlice {
  categoryId: string
  name: string
  color: string
  amount: number
  percent: number
}

export const OTHER_CATEGORY_SLICE_ID = '__other__'
export const OTHER_CATEGORY_SLICE_NAME = 'Lainnya'
export const OTHER_CATEGORY_SLICE_COLOR = '#86948C'

/**
 * Flat solid chart palette per DESIGN_SYSTEM.md §3.4 (max 5 colors).
 * The 5th color (#86948C) is reserved exclusively for the "Lainnya" slice.
 */
export const DASHBOARD_CHART_COLORS: readonly string[] = [
  '#157A54', // Forest Green
  '#2D5B75', // Muted Slate Blue
  '#C68B2C', // Warm Ochre
  '#C2594B', // Muted Terracotta
]
