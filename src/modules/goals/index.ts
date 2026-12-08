export { useGoalStore } from './application/useGoalStore'
export type { EffectiveCashflowBaseline } from './application/useGoalStore'
export {
  EXPENSE_CAP_SLIDER_STEP,
  EXTRA_INCOME_SLIDER_STEP,
  useGoalSimulator,
} from './application/useGoalSimulator'
export {
  calculateGoalProgressPercent,
  calculateGoalSavedAmount,
  calculateLinkedEarmarksTotal,
  normalizeLinkedEarmarkIds,
  selectPrimaryGoal,
  validateCreateGoalInput,
  validateUpdateGoalInput,
} from './domain/goalCalculator'
export { simulateGoalActionPlan } from './domain/goalSimulator'
export type {
  ApplyGoalStrategyInput,
  CreateGoalInput,
  FinancialGoal,
  GoalFeasibilityStatus,
  GoalSimulationInput,
  GoalSimulationResult,
  GoalStatus,
  GoalValidationResult,
  GoalWithProgress,
  UpdateGoalInput,
} from './domain/goal.types'
