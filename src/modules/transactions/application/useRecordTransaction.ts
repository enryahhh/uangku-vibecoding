import { ref } from 'vue'
import { AppError } from '@/core/errors/AppError'
import {
  evaluateSpendGuardrail,
  useAccountStore,
  type SpendGuardrailResult,
} from '@/modules/accounts'
import {
  computeEffectiveOutflowOnAccount,
  computeUpdateBalanceDeltas,
  validateTransactionInput,
} from '../domain/balanceDelta'
import type { CreateTransactionInput, Transaction } from '../domain/transaction.types'
import { useTransactionStore } from './useTransactionStore'

export interface GuardrailConfirmationContext {
  input: CreateTransactionInput
  editingTransactionId: string | null
  accountName: string
  currentBalance: number
  outflowAmount: number
  guardrail: SpendGuardrailResult
}

export type RecordTransactionOutcome =
  | { status: 'saved'; transaction: Transaction }
  | { status: 'needs_confirmation'; confirmation: GuardrailConfirmationContext }

/**
 * Application composable orchestrating transaction submission + Safe-to-Spend Guardrail check
 * across `transactions` and `accounts` modules via Public API only (ARCHITECTURE.md §5.1).
 */
export function useRecordTransaction() {
  const accountStore = useAccountStore()
  const transactionStore = useTransactionStore()

  const pendingConfirmation = ref<GuardrailConfirmationContext | null>(null)

  async function commitTransaction(
    input: CreateTransactionInput,
    editingTransactionId: string | null,
    breachedEarmark: boolean,
  ): Promise<Transaction> {
    const payload: CreateTransactionInput = {
      ...input,
      breachedEarmark,
    }

    if (editingTransactionId) {
      return await transactionStore.updateTransaction(editingTransactionId, payload)
    }
    return await transactionStore.createTransaction(payload)
  }

  /**
   * Validates input, evaluates Safe-to-Spend & negative balance guardrail on the source account,
   * and either saves immediately or pauses with `needs_confirmation` so the UI can show AlertDialog.
   */
  async function submitTransaction(
    input: CreateTransactionInput,
    editingTransaction?: Transaction | null,
  ): Promise<RecordTransactionOutcome> {
    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const sourceAccount = accountStore.getAccountById(input.accountId.trim())
    const effectiveOutflow = computeEffectiveOutflowOnAccount(
      input.accountId.trim(),
      input,
      editingTransaction ?? null,
    )

    if (sourceAccount && effectiveOutflow > 0) {
      const accountEarmarks = accountStore.getEarmarksByAccountId(sourceAccount.id)
      const guardrail = evaluateSpendGuardrail(sourceAccount, accountEarmarks, effectiveOutflow)

      if (guardrail.isBreachingEarmark || guardrail.isInsufficientBalance) {
        const confirmation: GuardrailConfirmationContext = {
          input: { ...input },
          editingTransactionId: editingTransaction?.id ?? null,
          accountName: sourceAccount.name,
          currentBalance: sourceAccount.balance,
          outflowAmount: effectiveOutflow,
          guardrail,
        }
        pendingConfirmation.value = confirmation
        return { status: 'needs_confirmation', confirmation }
      }
    }

    const preserveBreachFlag =
      editingTransaction !== null &&
      editingTransaction !== undefined &&
      computeUpdateBalanceDeltas(editingTransaction, input).size === 0
        ? editingTransaction.breachedEarmark
        : false

    const saved = await commitTransaction(
      input,
      editingTransaction?.id ?? null,
      preserveBreachFlag,
    )
    return { status: 'saved', transaction: saved }
  }

  /**
   * Commits a previously guarded transaction after explicit user override confirmation.
   */
  async function confirmPendingTransaction(): Promise<Transaction | null> {
    const pending = pendingConfirmation.value
    if (!pending) {
      return null
    }

    const saved = await commitTransaction(
      pending.input,
      pending.editingTransactionId,
      pending.guardrail.isBreachingEarmark,
    )
    pendingConfirmation.value = null
    return saved
  }

  function cancelPendingTransaction(): void {
    pendingConfirmation.value = null
  }

  return {
    pendingConfirmation,
    submitTransaction,
    confirmPendingTransaction,
    cancelPendingTransaction,
  }
}
