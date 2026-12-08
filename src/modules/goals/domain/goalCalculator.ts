import type {
  CreateGoalInput,
  FinancialGoal,
  GoalValidationResult,
  GoalWithProgress,
  UpdateGoalInput,
} from './goal.types'

function toNonNegativeInt(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.round(value))
}

/**
 * Deduplicates and cleans a list of linked earmark IDs.
 */
export function normalizeLinkedEarmarkIds(ids: ReadonlyArray<string> | undefined): string[] {
  if (!ids || ids.length === 0) {
    return []
  }
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const rawId of ids) {
    const trimmed = rawId.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      normalized.push(trimmed)
    }
  }
  return normalized
}

/**
 * Sums amounts for all linked earmark IDs that still exist in `earmarkAmountMap`.
 * Deleted or missing earmark IDs are safely ignored as 0 (Edge Case E4).
 */
export function calculateLinkedEarmarksTotal(
  linkedEarmarkIds: ReadonlyArray<string>,
  earmarkAmountMap: Readonly<Record<string, number>>,
): number {
  const uniqueIds = normalizeLinkedEarmarkIds(linkedEarmarkIds)
  let total = 0
  for (const id of uniqueIds) {
    total += toNonNegativeInt(earmarkAmountMap[id])
  }
  return total
}

/**
 * Computes total saved amount for a FinancialGoal:
 * sum of existing linked earmarks + optional manualSavedAmount.
 */
export function calculateGoalSavedAmount(
  goal: Pick<FinancialGoal, 'linkedEarmarkIds' | 'manualSavedAmount'>,
  earmarkAmountMap: Readonly<Record<string, number>>,
): number {
  const linkedTotal = calculateLinkedEarmarksTotal(goal.linkedEarmarkIds, earmarkAmountMap)
  const manualSaved = toNonNegativeInt(goal.manualSavedAmount)
  return linkedTotal + manualSaved
}

/**
 * Computes goal completion progress percentage clamped to [0, 100].
 */
export function calculateGoalProgressPercent(
  currentSavedAmount: number,
  targetAmount: number,
): number {
  const safeTarget = toNonNegativeInt(targetAmount)
  const safeSaved = toNonNegativeInt(currentSavedAmount)
  if (safeTarget <= 0) {
    return safeSaved > 0 ? 100 : 0
  }
  return Math.min(100, Math.round((safeSaved / safeTarget) * 100))
}

/**
 * Validates CreateGoalInput invariants before persistence.
 */
export function validateCreateGoalInput(input: CreateGoalInput): GoalValidationResult {
  if (!input.name || !input.name.trim()) {
    return { valid: false, field: 'name', message: 'Nama goal wajib diisi.' }
  }

  if (!Number.isFinite(input.targetAmount) || Math.round(input.targetAmount) <= 0) {
    return {
      valid: false,
      field: 'targetAmount',
      message: 'Target nominal harus lebih besar dari Rp0.',
    }
  }

  if (
    input.manualSavedAmount !== undefined &&
    (!Number.isFinite(input.manualSavedAmount) || Math.round(input.manualSavedAmount) < 0)
  ) {
    return {
      valid: false,
      field: 'manualSavedAmount',
      message: 'Dana terkumpul manual tidak boleh bernilai negatif.',
    }
  }

  if (!(input.targetDate instanceof Date) || Number.isNaN(input.targetDate.getTime())) {
    return { valid: false, field: 'targetDate', message: 'Tanggal target tidak valid.' }
  }

  return { valid: true }
}

/**
 * Validates partial UpdateGoalInput fields that are explicitly provided.
 */
export function validateUpdateGoalInput(input: UpdateGoalInput): GoalValidationResult {
  if (input.name !== undefined && !input.name.trim()) {
    return { valid: false, field: 'name', message: 'Nama goal wajib diisi.' }
  }

  if (
    input.targetAmount !== undefined &&
    (!Number.isFinite(input.targetAmount) || Math.round(input.targetAmount) <= 0)
  ) {
    return {
      valid: false,
      field: 'targetAmount',
      message: 'Target nominal harus lebih besar dari Rp0.',
    }
  }

  if (
    input.manualSavedAmount !== undefined &&
    (!Number.isFinite(input.manualSavedAmount) || Math.round(input.manualSavedAmount) < 0)
  ) {
    return {
      valid: false,
      field: 'manualSavedAmount',
      message: 'Dana terkumpul manual tidak boleh bernilai negatif.',
    }
  }

  if (
    input.targetDate !== undefined &&
    (!(input.targetDate instanceof Date) || Number.isNaN(input.targetDate.getTime()))
  ) {
    return { valid: false, field: 'targetDate', message: 'Tanggal target tidak valid.' }
  }

  return { valid: true }
}

/**
 * Selects the primary active goal to highlight on Dashboard (SPEC-006):
 * - Considers only `active` goals.
 * - Prioritizes active goals with an applied `customDailyExpenseCap` (nearest deadline first).
 * - Otherwise picks the active goal with the nearest deadline (tie-break by earliest createdAt).
 */
export function selectPrimaryGoal(
  goalsWithProgress: ReadonlyArray<GoalWithProgress>,
): GoalWithProgress | null {
  const active = goalsWithProgress.filter((item) => item.goal.status === 'active')
  if (active.length === 0) {
    return null
  }

  const withCustomCap = active.filter(
    (item) =>
      item.goal.customDailyExpenseCap !== undefined && item.goal.customDailyExpenseCap >= 0,
  )
  const pool = withCustomCap.length > 0 ? withCustomCap : active

  const sorted = [...pool].sort((a, b) => {
    const deadlineDiff = a.goal.targetDate.getTime() - b.goal.targetDate.getTime()
    if (deadlineDiff !== 0) {
      return deadlineDiff
    }
    return a.goal.createdAt.getTime() - b.goal.createdAt.getTime()
  })

  return sorted[0]!
}
