import { AppError } from '@/core/errors/AppError'
import {
  normalizeLinkedEarmarkIds,
  validateCreateGoalInput,
  validateUpdateGoalInput,
} from '@/modules/goals/domain/goalCalculator'
import type { IGoalRepository } from '@/modules/goals/domain/goal.repository'
import type {
  CreateGoalInput,
  FinancialGoal,
  UpdateGoalInput,
} from '@/modules/goals/domain/goal.types'

type GoalListener = (goals: FinancialGoal[]) => void

function cloneGoal(goal: FinancialGoal): FinancialGoal {
  return {
    ...goal,
    linkedEarmarkIds: [...goal.linkedEarmarkIds],
    targetDate: new Date(goal.targetDate.getTime()),
    createdAt: new Date(goal.createdAt.getTime()),
    updatedAt: new Date(goal.updatedAt.getTime()),
  }
}

export class InMemoryGoalRepository implements IGoalRepository {
  private readonly store = new Map<string, Map<string, FinancialGoal>>()
  private readonly listeners = new Map<string, Set<GoalListener>>()
  private idCounter = 1

  get activeListenerCount(): number {
    let total = 0
    for (const set of this.listeners.values()) {
      total += set.size
    }
    return total
  }

  private getUserGoalsMap(uid: string): Map<string, FinancialGoal> {
    let map = this.store.get(uid)
    if (!map) {
      map = new Map()
      this.store.set(uid, map)
    }
    return map
  }

  private getSortedGoals(uid: string): FinancialGoal[] {
    return Array.from(this.getUserGoalsMap(uid).values())
      .sort((a, b) => a.targetDate.getTime() - b.targetDate.getTime())
      .map(cloneGoal)
  }

  private notify(uid: string): void {
    const userListeners = this.listeners.get(uid)
    if (!userListeners || userListeners.size === 0) return
    const snapshot = this.getSortedGoals(uid)
    for (const cb of userListeners) {
      cb(snapshot)
    }
  }

  subscribeGoals(uid: string, onNext: (goals: FinancialGoal[]) => void): () => void {
    let set = this.listeners.get(uid)
    if (!set) {
      set = new Set()
      this.listeners.set(uid, set)
    }
    set.add(onNext)
    onNext(this.getSortedGoals(uid))

    return () => {
      const current = this.listeners.get(uid)
      if (current) {
        current.delete(onNext)
        if (current.size === 0) {
          this.listeners.delete(uid)
        }
      }
    }
  }

  async createGoal(uid: string, input: CreateGoalInput): Promise<FinancialGoal> {
    const validation = validateCreateGoalInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const now = new Date()
    const id = `goal_${this.idCounter++}`
    const goal: FinancialGoal = {
      id,
      name: input.name.trim(),
      targetAmount: Math.round(input.targetAmount),
      manualSavedAmount: Math.max(0, Math.round(input.manualSavedAmount ?? 0)),
      linkedEarmarkIds: normalizeLinkedEarmarkIds(input.linkedEarmarkIds),
      targetDate: new Date(
        input.targetDate.getFullYear(),
        input.targetDate.getMonth(),
        input.targetDate.getDate(),
      ),
      status: input.status ?? 'active',
      createdAt: now,
      updatedAt: now,
    }

    this.getUserGoalsMap(uid).set(id, goal)
    this.notify(uid)
    return cloneGoal(goal)
  }

  async updateGoal(uid: string, goalId: string, input: UpdateGoalInput): Promise<void> {
    const validation = validateUpdateGoalInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const userMap = this.getUserGoalsMap(uid)
    const existing = userMap.get(goalId)
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Financial goal tidak ditemukan.')
    }

    const updated: FinancialGoal = {
      ...existing,
      updatedAt: new Date(),
    }

    if (input.name !== undefined) updated.name = input.name.trim()
    if (input.targetAmount !== undefined) updated.targetAmount = Math.round(input.targetAmount)
    if (input.manualSavedAmount !== undefined) {
      updated.manualSavedAmount = Math.max(0, Math.round(input.manualSavedAmount))
    }
    if (input.linkedEarmarkIds !== undefined) {
      updated.linkedEarmarkIds = normalizeLinkedEarmarkIds(input.linkedEarmarkIds)
    }
    if (input.targetDate !== undefined) {
      updated.targetDate = new Date(
        input.targetDate.getFullYear(),
        input.targetDate.getMonth(),
        input.targetDate.getDate(),
      )
    }
    if (input.status !== undefined) updated.status = input.status

    if (input.customDailyExpenseCap === null) {
      delete updated.customDailyExpenseCap
    } else if (input.customDailyExpenseCap !== undefined) {
      updated.customDailyExpenseCap = Math.max(0, Math.round(input.customDailyExpenseCap))
    }

    if (input.customDailyIncomeTarget === null) {
      delete updated.customDailyIncomeTarget
    } else if (input.customDailyIncomeTarget !== undefined) {
      updated.customDailyIncomeTarget = Math.max(0, Math.round(input.customDailyIncomeTarget))
    }

    userMap.set(goalId, updated)
    this.notify(uid)
  }

  async deleteGoal(uid: string, goalId: string): Promise<void> {
    const userMap = this.getUserGoalsMap(uid)
    userMap.delete(goalId)
    this.notify(uid)
  }
}
