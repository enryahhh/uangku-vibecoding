import type { Account, PortfolioSummary } from './account.types'
import type { Earmark } from './earmark.types'

export interface AffectedEarmarkSummary {
  id: string
  name: string
  amount: number
}

export interface SpendGuardrailResult {
  safeToSpendBefore: number
  safeToSpendAfter: number
  isBreachingEarmark: boolean
  breachAmount: number // 0 jika aman; > 0 jika memakan dana disisihkan
  isInsufficientBalance: boolean // true jika expenseAmount > account.balance
  affectedEarmarks: AffectedEarmarkSummary[]
}

export interface EarmarkValidationResult {
  valid: boolean
  maxAllowed: number
  reason?: 'non_positive' | 'exceeds_safe_to_spend'
}

export interface EarmarkAdjustmentValidationResult extends EarmarkValidationResult {
  delta: number
}

/**
 * Computes Safe-to-Spend = actual balance - earmarked total.
 * Result may be negative when an account is in earmark deficit.
 */
export function calculateSafeToSpend(balance: number, earmarkedTotal: number): number {
  const normalizedBalance = Number.isFinite(balance) ? Math.round(balance) : 0
  const normalizedEarmarked = Number.isFinite(earmarkedTotal)
    ? Math.max(0, Math.round(earmarkedTotal))
    : 0
  return normalizedBalance - normalizedEarmarked
}

/**
 * Computes how much earmarked money has been breached (deficit > 0) on an account.
 * Returns 0 if the account has no active earmarks or if balance >= earmarkedTotal.
 */
export function calculateAccountDeficit(balance: number, earmarkedTotal: number): number {
  const normalizedEarmarked = Number.isFinite(earmarkedTotal)
    ? Math.max(0, Math.round(earmarkedTotal))
    : 0
  if (normalizedEarmarked === 0) {
    return 0
  }
  const safeToSpend = calculateSafeToSpend(balance, normalizedEarmarked)
  return safeToSpend < 0 ? Math.abs(safeToSpend) : 0
}

/**
 * Evaluates whether an expense on an account breaches earmarked funds or exceeds total balance.
 * Exported through module Public API for SPEC-003 (Transactions).
 */
export function evaluateSpendGuardrail(
  account: Pick<Account, 'id' | 'balance' | 'earmarkedTotal'>,
  accountEarmarks: ReadonlyArray<Pick<Earmark, 'id' | 'accountId' | 'name' | 'amount'>>,
  expenseAmount: number,
): SpendGuardrailResult {
  const normalizedExpense = Number.isFinite(expenseAmount)
    ? Math.max(0, Math.round(expenseAmount))
    : 0
  const normalizedBalance = Number.isFinite(account.balance) ? Math.round(account.balance) : 0
  const normalizedEarmarked = Number.isFinite(account.earmarkedTotal)
    ? Math.max(0, Math.round(account.earmarkedTotal))
    : 0

  const safeToSpendBefore = calculateSafeToSpend(normalizedBalance, normalizedEarmarked)
  const safeToSpendAfter = safeToSpendBefore - normalizedExpense
  const isInsufficientBalance = normalizedExpense > normalizedBalance
  const isBreachingEarmark =
    normalizedEarmarked > 0 && normalizedExpense > 0 && safeToSpendAfter < 0

  const breachAmount = isBreachingEarmark
    ? Math.abs(Math.min(0, safeToSpendAfter)) - Math.max(0, -safeToSpendBefore)
    : 0

  const affectedEarmarks: AffectedEarmarkSummary[] = isBreachingEarmark
    ? accountEarmarks
        .filter((item) => item.accountId === account.id && item.amount > 0)
        .map((item) => ({
          id: item.id,
          name: item.name,
          amount: Math.round(item.amount),
        }))
    : []

  return {
    safeToSpendBefore,
    safeToSpendAfter,
    isBreachingEarmark,
    breachAmount,
    isInsufficientBalance,
    affectedEarmarks,
  }
}

/**
 * Aggregates portfolio summary across ACTIVE (non-archived) accounts only.
 */
export function calculateTotalPortfolioSummary(
  accounts: ReadonlyArray<Pick<Account, 'balance' | 'earmarkedTotal' | 'isArchived'>>,
): PortfolioSummary {
  let totalBalance = 0
  let totalEarmarked = 0
  let hasDeficitAccount = false

  for (const account of accounts) {
    if (account.isArchived) {
      continue
    }
    const balance = Number.isFinite(account.balance) ? Math.round(account.balance) : 0
    const earmarked = Number.isFinite(account.earmarkedTotal)
      ? Math.max(0, Math.round(account.earmarkedTotal))
      : 0

    totalBalance += balance
    totalEarmarked += earmarked

    if (calculateAccountDeficit(balance, earmarked) > 0) {
      hasDeficitAccount = true
    }
  }

  return {
    totalBalance,
    totalEarmarked,
    totalSafeToSpend: totalBalance - totalEarmarked,
    hasDeficitAccount,
  }
}

/**
 * Pure domain validator for creating a new earmark (Edge Cases E1 & E5).
 */
export function validateNewEarmarkAmount(
  account: Pick<Account, 'balance' | 'earmarkedTotal'>,
  amount: number,
): EarmarkValidationResult {
  const maxAllowed = Math.max(0, calculateSafeToSpend(account.balance, account.earmarkedTotal))
  if (!Number.isFinite(amount) || Math.round(amount) <= 0) {
    return { valid: false, maxAllowed, reason: 'non_positive' }
  }
  const normalizedAmount = Math.round(amount)
  if (normalizedAmount > maxAllowed) {
    return { valid: false, maxAllowed, reason: 'exceeds_safe_to_spend' }
  }
  return { valid: true, maxAllowed }
}

/**
 * Pure domain validator for adjusting an existing earmark amount.
 * Allows reducing amount even if the account is currently in deficit,
 * and allows increasing up to currentAmount + available Safe-to-Spend.
 */
export function validateAdjustedEarmarkAmount(
  account: Pick<Account, 'balance' | 'earmarkedTotal'>,
  currentAmount: number,
  newAmount: number,
): EarmarkAdjustmentValidationResult {
  const normalizedCurrent = Number.isFinite(currentAmount)
    ? Math.max(0, Math.round(currentAmount))
    : 0
  const availableSafeToSpend = Math.max(
    0,
    calculateSafeToSpend(account.balance, account.earmarkedTotal),
  )
  const maxAllowed = normalizedCurrent + availableSafeToSpend

  if (!Number.isFinite(newAmount) || Math.round(newAmount) <= 0) {
    return { valid: false, delta: -normalizedCurrent, maxAllowed, reason: 'non_positive' }
  }

  const normalizedNew = Math.round(newAmount)
  const delta = normalizedNew - normalizedCurrent

  if (delta > 0 && normalizedNew > maxAllowed) {
    return { valid: false, delta, maxAllowed, reason: 'exceeds_safe_to_spend' }
  }

  return { valid: true, delta, maxAllowed }
}

/**
 * Pure domain rule for Edge Case E3: accounts with active earmarks cannot be archived.
 */
export function canArchiveAccount(account: Pick<Account, 'earmarkedTotal'>): boolean {
  const normalizedEarmarked = Number.isFinite(account.earmarkedTotal)
    ? Math.max(0, Math.round(account.earmarkedTotal))
    : 0
  return normalizedEarmarked === 0
}
