export type GoalStatus = 'active' | 'completed' | 'paused'

export type GoalFeasibilityStatus =
  | 'achieved'
  | 'on_track'
  | 'needs_adjustment'
  | 'critical'
  | 'overdue'

export interface FinancialGoal {
  id: string
  name: string
  targetAmount: number // integer IDR > 0
  manualSavedAmount: number // integer IDR >= 0
  linkedEarmarkIds: string[] // IDs from accounts module (read-only soft reference)
  targetDate: Date
  customDailyExpenseCap?: number // saved from "Terapkan Strategi"
  customDailyIncomeTarget?: number
  status: GoalStatus
  createdAt: Date
  updatedAt: Date
}

export interface CreateGoalInput {
  name: string
  targetAmount: number
  manualSavedAmount?: number
  linkedEarmarkIds?: string[]
  targetDate: Date
  status?: GoalStatus
}

export interface UpdateGoalInput {
  name?: string
  targetAmount?: number
  manualSavedAmount?: number
  linkedEarmarkIds?: string[]
  targetDate?: Date
  status?: GoalStatus
  customDailyExpenseCap?: number | null
  customDailyIncomeTarget?: number | null
}

export interface ApplyGoalStrategyInput {
  customDailyExpenseCap: number
  customDailyIncomeTarget: number
}

export interface GoalSimulationInput {
  targetAmount: number
  currentSavedAmount: number
  targetDate: Date
  today: Date
  avgDailyIncome: number // integer IDR >= 0
  avgDailyExpense: number // integer IDR >= 0
  extraDailyIncome?: number // What-If slider (>= 0)
  customDailyExpenseCap?: number // What-If slider (>= 0)
}

export interface GoalSimulationResult {
  remainingTarget: number
  remainingDays: number
  progressPercent: number
  requiredDailySaving: number
  requiredWeeklySaving: number
  requiredMonthlySaving: number
  currentDailyNet: number
  dailyGap: number // Math.max(0, requiredDailySaving - currentDailyNet)
  feasibility: GoalFeasibilityStatus
  strategies: {
    increaseIncomeOnly: {
      extraDailyIncomeNeeded: number
      newDailyIncomeTarget: number
    }
    cutExpenseOnly: {
      feasible: boolean
      dailyCutNeeded: number
      maxDailyExpenseAllowed: number // can be <= 0 when not feasible
    }
    simulatedCombination: {
      projectedDailyIncome: number
      projectedDailyExpense: number
      projectedDailyNet: number
      isTargetMetOnTime: boolean
      estimatedDaysNeeded: number | null // null when projectedDailyNet <= 0
      estimatedCompletionDate: Date | null // null when projectedDailyNet <= 0
      daysDeltaFromTarget: number | null // negative = faster, positive = late
    }
  }
}

export interface GoalWithProgress {
  goal: FinancialGoal
  linkedEarmarksTotal: number
  currentSavedAmount: number
  simulation: GoalSimulationResult
}

export type GoalValidationResult =
  | { valid: true }
  | {
      valid: false
      field: 'name' | 'targetAmount' | 'manualSavedAmount' | 'targetDate'
      message: string
    }
