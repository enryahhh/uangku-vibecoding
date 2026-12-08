import { computed, ref } from 'vue'
import {
  calculateAccountDeficit,
  calculateSafeToSpend,
  useAccountStore,
  type Account,
  type PortfolioSummary,
} from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import {
  useBudgetStore,
  type BudgetProgressItem,
  type MonthlyBudgetOverview,
} from '@/modules/budgets'
import { useGoalStore, type GoalWithProgress } from '@/modules/goals'
import {
  useTransactionStore,
  type Category,
  type MonthlyCashflowSummary,
  type Transaction,
  type TransactionType,
} from '@/modules/transactions'
import { toMonthKey } from '@/shared/utils/date'
import {
  buildTopExpenseSlices,
  calculateTodaySpendingStatus,
} from '../domain/dashboardAggregator'
import type { CategoryChartSlice, TodaySpendingGuard } from '../domain/dashboard.types'

export interface DashboardAccountItem {
  account: Account
  safeToSpend: number
  deficitAmount: number
  isDeficit: boolean
}

const monthLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
})

function formatMonthKeyLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-')
  const year = Number.parseInt(yearStr ?? '', 10)
  const month = Number.parseInt(monthStr ?? '', 10)
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return monthKey
  }
  return monthLabelFormatter.format(new Date(year, month - 1, 1))
}

/**
 * Pure read-only aggregation composable for Executive Dashboard (SPEC-006).
 * Consumes ONLY Public APIs (`@/modules/*`) — zero Firestore or repository access.
 */
export function useDashboardSummary() {
  const authStore = useAuthStore()
  const accountStore = useAccountStore()
  const transactionStore = useTransactionStore()
  const budgetStore = useBudgetStore()
  const goalStore = useGoalStore()

  const currentMonthKey = ref<string>(toMonthKey(new Date()))

  const currentMonthLabel = computed<string>(() =>
    formatMonthKeyLabel(currentMonthKey.value),
  )

  const greetingName = computed<string>(() => {
    const raw = authStore.user?.displayName?.trim()
    if (!raw) {
      return 'Pengguna'
    }
    return raw.split(/\s+/)[0] ?? raw
  })

  const isInitialLoading = computed<boolean>(() => {
    const accountsPending = accountStore.isLoading && accountStore.accounts.length === 0
    const transactionsPending =
      transactionStore.isLoading &&
      transactionStore.transactions.length === 0 &&
      transactionStore.recentTransactions.length === 0
    const budgetsPending = budgetStore.isLoading && budgetStore.budgets.length === 0
    const goalsPending = goalStore.isLoading && goalStore.goals.length === 0

    return accountsPending || transactionsPending || budgetsPending || goalsPending
  })

  const portfolioSummary = computed<PortfolioSummary>(() => accountStore.portfolioSummary)

  const activeAccounts = computed<DashboardAccountItem[]>(() =>
    accountStore.activeAccounts.map((account) => {
      const safeToSpend = calculateSafeToSpend(account.balance, account.earmarkedTotal)
      const deficitAmount = calculateAccountDeficit(account.balance, account.earmarkedTotal)
      return {
        account,
        safeToSpend,
        deficitAmount,
        isDeficit: deficitAmount > 0,
      }
    }),
  )

  const accountMap = computed<Record<string, Account>>(() => {
    const map: Record<string, Account> = {}
    for (const account of accountStore.accounts) {
      map[account.id] = account
    }
    return map
  })

  const categoryMap = computed<Record<string, Category>>(() => transactionStore.categoryMap)

  const monthlyCashflow = computed<MonthlyCashflowSummary>(() => transactionStore.monthlySummary)

  const expenseSlices = computed<CategoryChartSlice[]>(() =>
    buildTopExpenseSlices(
      transactionStore.monthlySummary.expenseByCategory,
      transactionStore.categories,
      5,
    ),
  )

  const budgetOverview = computed<MonthlyBudgetOverview>(() => budgetStore.budgetOverview)

  const topBudgetItems = computed<BudgetProgressItem[]>(() =>
    budgetStore.budgetOverview.items.slice(0, 3),
  )

  const primaryGoal = computed<GoalWithProgress | null>(
    () => goalStore.primaryGoalWithSimulation,
  )

  const todayExpenseTotal = computed<number>(() => transactionStore.todayExpenseTotal)

  const todaySpendingGuard = computed<TodaySpendingGuard | null>(() => {
    const goal = primaryGoal.value?.goal
    if (!goal || goal.customDailyExpenseCap === undefined) {
      return null
    }
    return calculateTodaySpendingStatus(
      transactionStore.todayExpenseTotal,
      goal.customDailyExpenseCap,
    )
  })

  const recentTransactions = computed<Transaction[]>(() => transactionStore.latestTransactions)

  function subscribeAll(uidOverride?: string): void {
    const targetUid = uidOverride ?? authStore.uid
    if (!targetUid) {
      return
    }
    const monthKey = toMonthKey(new Date())
    currentMonthKey.value = monthKey

    accountStore.subscribe(targetUid)
    transactionStore.subscribe(targetUid, monthKey)
    budgetStore.subscribe(targetUid, monthKey)
    goalStore.subscribe(targetUid)
  }

  function openQuickAdd(defaultType?: TransactionType): void {
    transactionStore.openQuickAdd({ defaultType })
  }

  return {
    currentMonthKey,
    currentMonthLabel,
    greetingName,
    isInitialLoading,
    portfolioSummary,
    activeAccounts,
    accountMap,
    categoryMap,
    monthlyCashflow,
    expenseSlices,
    budgetOverview,
    topBudgetItems,
    primaryGoal,
    todayExpenseTotal,
    todaySpendingGuard,
    recentTransactions,
    subscribeAll,
    openQuickAdd,
  }
}
