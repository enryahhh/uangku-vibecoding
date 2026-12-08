export { useTransactionStore } from './application/useTransactionStore'
export type { QuickAddOptions } from './application/useTransactionStore'
export { useRecordTransaction } from './application/useRecordTransaction'
export type {
  GuardrailConfirmationContext,
  RecordTransactionOutcome,
} from './application/useRecordTransaction'
export { default as QuickAddTransactionDialog } from './presentation/QuickAddTransactionDialog.vue'
export { resolveCategoryIcon } from './presentation/categoryIcons'
export {
  computeBalanceDeltas,
  computeEffectiveOutflowOnAccount,
  computeUpdateBalanceDeltas,
  mergeBalanceDeltas,
  negateBalanceDeltas,
  validateTransactionInput,
} from './domain/balanceDelta'
export {
  calculateCashflowBaseline,
  calculateExpenseByCategory,
  calculateMonthlyCashflow,
  calculateTodayExpenseTotal,
  filterTransactions,
  groupTransactionsByDate,
  toDateKey,
} from './domain/cashflowMetrics'
export {
  CATEGORY_COLOR_PALETTE,
  CATEGORY_ICON_OPTIONS,
} from './domain/category.types'
export { TRANSFER_ADMIN_FEE_CATEGORY_ID } from './domain/transaction.types'
export type {
  Category,
  CategoryType,
  CreateCategoryInput,
} from './domain/category.types'
export type {
  CashflowBaseline,
  CreateTransactionInput,
  DailyTransactionGroup,
  MonthlyCashflowSummary,
  Transaction,
  TransactionFilter,
  TransactionType,
  UpdateTransactionInput,
} from './domain/transaction.types'
