export { useAccountStore } from './application/useAccountStore'
export {
  calculateAccountDeficit,
  calculateSafeToSpend,
  calculateTotalPortfolioSummary,
  canArchiveAccount,
  evaluateSpendGuardrail,
  validateAdjustedEarmarkAmount,
  validateNewEarmarkAmount,
} from './domain/safeToSpend'
export {
  ACCOUNT_COLOR_PALETTE,
  ACCOUNT_ICON_OPTIONS,
  ACCOUNT_TYPE_META,
} from './domain/account.types'
export type {
  Account,
  AccountType,
  AccountTypeMeta,
  CreateAccountInput,
  PortfolioSummary,
  UpdateAccountInput,
} from './domain/account.types'
export type {
  AdjustEarmarkInput,
  CreateEarmarkInput,
  Earmark,
} from './domain/earmark.types'
export type {
  AffectedEarmarkSummary,
  EarmarkAdjustmentValidationResult,
  EarmarkValidationResult,
  SpendGuardrailResult,
} from './domain/safeToSpend'
