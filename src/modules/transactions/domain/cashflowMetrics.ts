import { diffCalendarDays } from '@/shared/utils/date'
import {
  TRANSFER_ADMIN_FEE_CATEGORY_ID,
  type CashflowBaseline,
  type DailyTransactionGroup,
  type MonthlyCashflowSummary,
  type Transaction,
  type TransactionFilter,
} from './transaction.types'

const FALLBACK_EXPENSE_CATEGORY_ID = 'cat_exp_lainnya'
const MIN_HISTORY_DAYS_FOR_BASELINE = 14

function normalizePositiveInt(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

/**
 * Formats a local Date into a sortable "YYYY-MM-DD" calendar key.
 */
export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Aggregates total expense per categoryId.
 * - `expense` adds `amount` to `categoryId` (fallback `cat_exp_lainnya`).
 * - `transfer` NEVER adds `amount` to expense, but `adminFee > 0` IS recorded under `cat_exp_biaya_admin`.
 * - `income` is ignored.
 */
export function calculateExpenseByCategory(
  transactions: ReadonlyArray<Pick<Transaction, 'type' | 'amount' | 'adminFee' | 'categoryId'>>,
): Record<string, number> {
  const byCategory: Record<string, number> = {}

  for (const tx of transactions) {
    if (tx.type === 'expense') {
      const amount = normalizePositiveInt(tx.amount)
      if (amount > 0) {
        const categoryId = tx.categoryId?.trim() || FALLBACK_EXPENSE_CATEGORY_ID
        byCategory[categoryId] = (byCategory[categoryId] ?? 0) + amount
      }
    } else if (tx.type === 'transfer') {
      const adminFee = normalizePositiveInt(tx.adminFee)
      if (adminFee > 0) {
        byCategory[TRANSFER_ADMIN_FEE_CATEGORY_ID] =
          (byCategory[TRANSFER_ADMIN_FEE_CATEGORY_ID] ?? 0) + adminFee
      }
    }
  }

  return byCategory
}

/**
 * Calculates MonthlyCashflowSummary for a specific monthKey ("YYYY-MM").
 * Transfers do NOT inflate totalIncome or totalExpense, except their optional `adminFee`
 * which counts as an expense under `cat_exp_biaya_admin`.
 */
export function calculateMonthlyCashflow(
  transactions: ReadonlyArray<
    Pick<Transaction, 'type' | 'amount' | 'adminFee' | 'categoryId' | 'monthKey'>
  >,
  monthKey: string,
): MonthlyCashflowSummary {
  const monthTransactions = transactions.filter((tx) => tx.monthKey === monthKey)

  let totalIncome = 0
  let totalExpense = 0

  for (const tx of monthTransactions) {
    if (tx.type === 'income') {
      totalIncome += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'expense') {
      totalExpense += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'transfer') {
      totalExpense += normalizePositiveInt(tx.adminFee)
    }
  }

  return {
    monthKey,
    totalIncome,
    totalExpense,
    netCashflow: totalIncome - totalExpense,
    expenseByCategory: calculateExpenseByCategory(monthTransactions),
  }
}

/**
 * Calculates rolling 30-day CashflowBaseline for SPEC-005 (Smart Financial Goals).
 * Strictly pure: accepts explicit `today: Date` per ARCHITECTURE.md Rule #4.
 *
 * Window covers [today - (windowDays - 1), today] inclusive.
 * `sampleDays = Math.min(windowDays, Math.max(1, diffCalendarDays(earliestDate, today) + 1))`
 */
export function calculateCashflowBaseline(
  transactions: ReadonlyArray<Pick<Transaction, 'type' | 'amount' | 'adminFee' | 'date'>>,
  today: Date,
  windowDays = 30,
): CashflowBaseline {
  const normalizedWindow = Math.max(1, Math.round(windowDays))
  let totalIncome = 0
  let totalExpense = 0
  let maxDaysAgo = -1

  for (const tx of transactions) {
    const daysAgo = diffCalendarDays(tx.date, today)
    if (daysAgo < 0 || daysAgo >= normalizedWindow) {
      continue
    }

    if (daysAgo > maxDaysAgo) {
      maxDaysAgo = daysAgo
    }

    if (tx.type === 'income') {
      totalIncome += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'expense') {
      totalExpense += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'transfer') {
      totalExpense += normalizePositiveInt(tx.adminFee)
    }
  }

  if (maxDaysAgo < 0) {
    return {
      sampleDays: 0,
      totalIncome: 0,
      totalExpense: 0,
      avgDailyIncome: 0,
      avgDailyExpense: 0,
      avgDailyNet: 0,
      hasSufficientHistory: false,
    }
  }

  const sampleDays = Math.min(normalizedWindow, Math.max(1, maxDaysAgo + 1))
  const avgDailyIncome = Math.round(totalIncome / sampleDays)
  const avgDailyExpense = Math.round(totalExpense / sampleDays)

  return {
    sampleDays,
    totalIncome,
    totalExpense,
    avgDailyIncome,
    avgDailyExpense,
    avgDailyNet: avgDailyIncome - avgDailyExpense,
    hasSufficientHistory: sampleDays >= MIN_HISTORY_DAYS_FOR_BASELINE,
  }
}

/**
 * Calculates total expense (including transfer adminFee) occurring on the exact calendar day `today`.
 * Used by SPEC-006 (Executive Dashboard) for daily spending guidance.
 */
export function calculateTodayExpenseTotal(
  transactions: ReadonlyArray<Pick<Transaction, 'type' | 'amount' | 'adminFee' | 'date'>>,
  today: Date,
): number {
  let total = 0
  for (const tx of transactions) {
    if (diffCalendarDays(tx.date, today) !== 0) {
      continue
    }
    if (tx.type === 'expense') {
      total += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'transfer') {
      total += normalizePositiveInt(tx.adminFee)
    }
  }
  return total
}

/**
 * Filters transactions by month, account (source or destination for transfers),
 * type, category, and free-text note search.
 */
export function filterTransactions(
  transactions: ReadonlyArray<Transaction>,
  filter: TransactionFilter,
): Transaction[] {
  const normalizedQuery = filter.searchQuery?.trim().toLowerCase() ?? ''

  return transactions.filter((tx) => {
    if (filter.monthKey && tx.monthKey !== filter.monthKey) {
      return false
    }

    if (filter.type && filter.type !== 'all' && tx.type !== filter.type) {
      return false
    }

    if (filter.accountId) {
      const matchesSource = tx.accountId === filter.accountId
      const matchesDestination = tx.type === 'transfer' && tx.toAccountId === filter.accountId
      if (!matchesSource && !matchesDestination) {
        return false
      }
    }

    if (filter.categoryId) {
      const directMatch = tx.categoryId === filter.categoryId
      const transferAdminFeeMatch =
        tx.type === 'transfer' &&
        tx.adminFee > 0 &&
        filter.categoryId === TRANSFER_ADMIN_FEE_CATEGORY_ID
      if (!directMatch && !transferAdminFeeMatch) {
        return false
      }
    }

    if (normalizedQuery) {
      const noteText = tx.note.toLowerCase()
      if (!noteText.includes(normalizedQuery)) {
        return false
      }
    }

    return true
  })
}

/**
 * Groups transactions by local calendar day ("YYYY-MM-DD"), sorted descending by date,
 * with daily income and expense subtotals (transfer adminFee counts toward daily expense).
 */
export function groupTransactionsByDate(
  transactions: ReadonlyArray<Transaction>,
): DailyTransactionGroup[] {
  const groupMap = new Map<string, DailyTransactionGroup>()

  for (const tx of transactions) {
    const dateKey = toDateKey(tx.date)
    let group = groupMap.get(dateKey)
    if (!group) {
      group = {
        dateKey,
        date: new Date(tx.date.getFullYear(), tx.date.getMonth(), tx.date.getDate()),
        totalIncome: 0,
        totalExpense: 0,
        transactions: [],
      }
      groupMap.set(dateKey, group)
    }

    group.transactions.push(tx)
    if (tx.type === 'income') {
      group.totalIncome += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'expense') {
      group.totalExpense += normalizePositiveInt(tx.amount)
    } else if (tx.type === 'transfer') {
      group.totalExpense += normalizePositiveInt(tx.adminFee)
    }
  }

  const groups = Array.from(groupMap.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey),
  )

  for (const group of groups) {
    group.transactions.sort((a, b) => {
      const dateDiff = b.date.getTime() - a.date.getTime()
      if (dateDiff !== 0) {
        return dateDiff
      }
      return b.createdAt.getTime() - a.createdAt.getTime()
    })
  }

  return groups
}
