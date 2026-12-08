import type { BudgetItem, CopyBudgetsResult, UpsertBudgetInput } from './budget.types'

export interface IBudgetRepository {
  /**
   * Subscribes to all budget items for a user in a specific month ("YYYY-MM").
   */
  subscribeBudgetsByMonth(
    uid: string,
    monthKey: string,
    onNext: (budgets: BudgetItem[]) => void,
    onError?: (error: Error) => void,
  ): () => void

  /**
   * Creates or updates a category budget for a month using deterministic ID `${monthKey}_${categoryId}`.
   */
  upsertBudget(uid: string, input: UpsertBudgetInput): Promise<BudgetItem>

  /**
   * Deletes a budget allocation permanently.
   */
  deleteBudget(uid: string, budgetId: string): Promise<void>

  /**
   * Copies all budget allocations from `sourceMonthKey` to `targetMonthKey` via `writeBatch`,
   * skipping categories that already exist in `targetMonthKey`.
   */
  copyMonthBudgets(
    uid: string,
    sourceMonthKey: string,
    targetMonthKey: string,
  ): Promise<CopyBudgetsResult>
}
