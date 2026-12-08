import {
  DASHBOARD_CHART_COLORS,
  OTHER_CATEGORY_SLICE_COLOR,
  OTHER_CATEGORY_SLICE_ID,
  OTHER_CATEGORY_SLICE_NAME,
  type CategoryChartSlice,
  type DashboardCategoryMeta,
  type TodaySpendingGuard,
} from './dashboard.types'

function toNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

function roundPercent(part: number, total: number): number {
  if (total <= 0 || part <= 0) {
    return 0
  }
  return Math.round((part / total) * 1000) / 10
}

/**
 * Evaluates today's spending against the active goal's daily expense cap.
 * Pure function per SPEC-006 §4.1.
 */
export function calculateTodaySpendingStatus(
  spentToday: number,
  dailyExpenseCap: number,
): TodaySpendingGuard {
  const safeSpent = toNonNegativeInt(spentToday)
  const safeCap = toNonNegativeInt(dailyExpenseCap)
  const remainingToday = safeCap - safeSpent
  const isExceeded = remainingToday < 0
  const usagePercent =
    safeCap > 0 ? Math.min(100, Math.round((safeSpent / safeCap) * 100)) : 100

  return {
    dailyExpenseCap: safeCap,
    spentToday: safeSpent,
    remainingToday,
    isExceeded,
    usagePercent,
  }
}

/**
 * Builds top expense slices for the monthly expense composition chart.
 *
 * Rules (SPEC-006 §4.1 & Edge Cases E2, E3):
 * - Only includes categories with spending > 0.
 * - Sorted descending by amount (tie-breaker: name ascending).
 * - If categories count > maxSlices (default 5), keeps top (maxSlices - 1) slices
 *   and aggregates the rest into a single "Lainnya" slice (#86948C).
 */
export function buildTopExpenseSlices(
  expenseByCategory: Record<string, number>,
  categories: readonly DashboardCategoryMeta[],
  maxSlices = 5,
): CategoryChartSlice[] {
  const safeMaxSlices = Math.max(2, Math.floor(Number.isFinite(maxSlices) ? maxSlices : 5))

  const categoryMap = new Map<string, DashboardCategoryMeta>()
  for (const cat of categories) {
    categoryMap.set(cat.id, cat)
  }

  const entries: Array<{ categoryId: string; name: string; amount: number }> = []
  let totalExpense = 0

  for (const [categoryId, rawAmount] of Object.entries(expenseByCategory)) {
    const amount = toNonNegativeInt(rawAmount)
    if (amount <= 0) {
      continue
    }
    const meta = categoryMap.get(categoryId)
    entries.push({
      categoryId,
      name: meta?.name ?? 'Kategori Lainnya',
      amount,
    })
    totalExpense += amount
  }

  if (entries.length === 0 || totalExpense <= 0) {
    return []
  }

  entries.sort((a, b) => {
    if (b.amount !== a.amount) {
      return b.amount - a.amount
    }
    return a.name.localeCompare(b.name, 'id-ID')
  })

  if (entries.length <= safeMaxSlices) {
    return entries.map((entry, index) => ({
      categoryId: entry.categoryId,
      name: entry.name,
      color:
        DASHBOARD_CHART_COLORS[index] ??
        (index === safeMaxSlices - 1 ? OTHER_CATEGORY_SLICE_COLOR : DASHBOARD_CHART_COLORS[index % DASHBOARD_CHART_COLORS.length]!),
      amount: entry.amount,
      percent: roundPercent(entry.amount, totalExpense),
    }))
  }

  const topCount = safeMaxSlices - 1
  const topEntries = entries.slice(0, topCount)
  const restEntries = entries.slice(topCount)

  const slices: CategoryChartSlice[] = topEntries.map((entry, index) => ({
    categoryId: entry.categoryId,
    name: entry.name,
    color: DASHBOARD_CHART_COLORS[index % DASHBOARD_CHART_COLORS.length]!,
    amount: entry.amount,
    percent: roundPercent(entry.amount, totalExpense),
  }))

  const otherAmount = restEntries.reduce((sum, item) => sum + item.amount, 0)
  slices.push({
    categoryId: OTHER_CATEGORY_SLICE_ID,
    name: OTHER_CATEGORY_SLICE_NAME,
    color: OTHER_CATEGORY_SLICE_COLOR,
    amount: otherAmount,
    percent: roundPercent(otherAmount, totalExpense),
  })

  return slices
}
