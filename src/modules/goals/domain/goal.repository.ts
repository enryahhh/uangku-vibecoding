import type { CreateGoalInput, FinancialGoal, UpdateGoalInput } from './goal.types'

/**
 * Repository Port (Interface) for Financial Goals.
 * Implemented by FirestoreGoalRepository (production) and InMemoryGoalRepository (tests).
 */
export interface IGoalRepository {
  subscribeGoals(
    uid: string,
    onNext: (goals: FinancialGoal[]) => void,
    onError?: (error: Error) => void,
  ): () => void

  createGoal(uid: string, input: CreateGoalInput): Promise<FinancialGoal>

  updateGoal(uid: string, goalId: string, input: UpdateGoalInput): Promise<void>

  deleteGoal(uid: string, goalId: string): Promise<void>
}
