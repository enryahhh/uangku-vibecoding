import type { CreateTransactionInput, Transaction } from './transaction.types'

export type BalanceDeltaSource = Pick<
  Transaction,
  'type' | 'amount' | 'accountId' | 'toAccountId'
> & {
  adminFee?: number
}

export type TransactionValidationResult =
  | { valid: true }
  | { valid: false; message: string }

function normalizePositiveInt(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

function addDelta(target: Map<string, number>, accountId: string, delta: number): void {
  if (!accountId || delta === 0) {
    return
  }
  const next = (target.get(accountId) ?? 0) + delta
  if (next === 0) {
    target.delete(accountId)
  } else {
    target.set(accountId, next)
  }
}

/**
 * Computes balance deltas per accountId for creating a single transaction:
 * - income:   accountId -> +amount
 * - expense:  accountId -> -amount
 * - transfer: accountId -> -(amount + adminFee), toAccountId -> +amount
 */
export function computeBalanceDeltas(tx: BalanceDeltaSource): Map<string, number> {
  const deltas = new Map<string, number>()
  const amount = normalizePositiveInt(tx.amount)

  if (tx.type === 'income') {
    addDelta(deltas, tx.accountId, amount)
    return deltas
  }

  if (tx.type === 'expense') {
    addDelta(deltas, tx.accountId, -amount)
    return deltas
  }

  const adminFee = normalizePositiveInt(tx.adminFee)
  addDelta(deltas, tx.accountId, -(amount + adminFee))
  if (tx.toAccountId) {
    addDelta(deltas, tx.toAccountId, amount)
  }
  return deltas
}

/**
 * Returns the inverse of a balance delta map (used for transaction deletion or update rollback).
 */
export function negateBalanceDeltas(deltas: ReadonlyMap<string, number>): Map<string, number> {
  const negated = new Map<string, number>()
  for (const [accountId, delta] of deltas.entries()) {
    if (delta !== 0) {
      negated.set(accountId, -delta)
    }
  }
  return negated
}

/**
 * Merges multiple delta maps by summing values per accountId.
 * Accounts whose net delta resolves to 0 are omitted to avoid unnecessary writes.
 */
export function mergeBalanceDeltas(
  ...maps: ReadonlyArray<ReadonlyMap<string, number>>
): Map<string, number> {
  const merged = new Map<string, number>()
  for (const map of maps) {
    for (const [accountId, delta] of map.entries()) {
      addDelta(merged, accountId, delta)
    }
  }
  return merged
}

/**
 * Computes the net balance deltas required to atomically update an existing transaction
 * from `oldTx` to `newTx`: `merge(negate(deltas(oldTx)), deltas(newTx))`.
 */
export function computeUpdateBalanceDeltas(
  oldTx: BalanceDeltaSource,
  newTx: BalanceDeltaSource,
): Map<string, number> {
  return mergeBalanceDeltas(
    negateBalanceDeltas(computeBalanceDeltas(oldTx)),
    computeBalanceDeltas(newTx),
  )
}

/**
 * Computes the effective net outflow (positive integer) that will be deducted from `accountId`
 * when creating a new transaction or updating an existing one.
 * Returns 0 if the net impact on `accountId` is neutral or positive.
 */
export function computeEffectiveOutflowOnAccount(
  accountId: string,
  newTx: BalanceDeltaSource,
  previousTx?: BalanceDeltaSource | null,
): number {
  const deltas = previousTx
    ? computeUpdateBalanceDeltas(previousTx, newTx)
    : computeBalanceDeltas(newTx)
  const netDelta = deltas.get(accountId) ?? 0
  return netDelta < 0 ? Math.abs(netDelta) : 0
}

/**
 * Pure domain invariant validator for creating or updating a transaction.
 */
export function validateTransactionInput(
  input: CreateTransactionInput,
): TransactionValidationResult {
  if (!Number.isFinite(input.amount) || Math.round(input.amount) <= 0) {
    return {
      valid: false,
      message: 'Nominal transaksi harus lebih besar dari Rp0.',
    }
  }

  if (!input.accountId || !input.accountId.trim()) {
    return {
      valid: false,
      message: 'Akun wajib dipilih.',
    }
  }

  if (!(input.date instanceof Date) || Number.isNaN(input.date.getTime())) {
    return {
      valid: false,
      message: 'Tanggal transaksi tidak valid.',
    }
  }

  if (input.type === 'transfer') {
    if (!input.toAccountId || !input.toAccountId.trim()) {
      return {
        valid: false,
        message: 'Akun tujuan transfer wajib dipilih.',
      }
    }
    if (input.accountId.trim() === input.toAccountId.trim()) {
      return {
        valid: false,
        message: 'Akun asal dan akun tujuan tidak boleh sama.',
      }
    }
    if (
      input.adminFee !== undefined &&
      (!Number.isFinite(input.adminFee) || Math.round(input.adminFee) < 0)
    ) {
      return {
        valid: false,
        message: 'Biaya admin tidak boleh bernilai negatif.',
      }
    }
    return { valid: true }
  }

  if (!input.categoryId || !input.categoryId.trim()) {
    return {
      valid: false,
      message: 'Kategori wajib dipilih.',
    }
  }

  return { valid: true }
}
