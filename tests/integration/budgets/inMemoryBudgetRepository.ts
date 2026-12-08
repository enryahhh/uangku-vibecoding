import { AppError } from '@/core/errors/AppError'
import type { IBudgetRepository } from '@/modules/budgets/domain/budget.repository'
import type {
  BudgetItem,
  CopyBudgetsResult,
  UpsertBudgetInput,
} from '@/modules/budgets/domain/budget.types'
import {
  buildBudgetDocId,
  isValidMonthKey,
  validateUpsertBudgetInput,
} from '@/modules/budgets/domain/budgetCalculator'

interface MonthListener {
  uid: string
  monthKey: string
  callback: (budgets: BudgetItem[]) => void
}

export class InMemoryBudgetRepository implements IBudgetRepository {
  private readonly store = new Map<string, Map<string, BudgetItem>>()
  private readonly listeners = new Set<MonthListener>()

  get activeListenerCount(): number {
    return this.listeners.size
  }

  private getUserMap(uid: string): Map<string, BudgetItem> {
    let map = this.store.get(uid)
    if (!map) {
      map = new Map()
      this.store.set(uid, map)
    }
    return map
  }

  private listForMonth(uid: string, monthKey: string): BudgetItem[] {
    const userMap = this.getUserMap(uid)
    const items: BudgetItem[] = []
    for (const item of userMap.values()) {
      if (item.monthKey === monthKey) {
        items.push({ ...item })
      }
    }
    return items
  }

  private notify(uid: string, monthKey: string): void {
    const snapshot = this.listForMonth(uid, monthKey)
    for (const listener of this.listeners) {
      if (listener.uid === uid && listener.monthKey === monthKey) {
        listener.callback(snapshot.map((item) => ({ ...item })))
      }
    }
  }

  subscribeBudgetsByMonth(
    uid: string,
    monthKey: string,
    onNext: (budgets: BudgetItem[]) => void,
  ): () => void {
    const listener: MonthListener = { uid, monthKey, callback: onNext }
    this.listeners.add(listener)
    onNext(this.listForMonth(uid, monthKey))

    return () => {
      this.listeners.delete(listener)
    }
  }

  async upsertBudget(uid: string, input: UpsertBudgetInput): Promise<BudgetItem> {
    const validation = validateUpsertBudgetInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const monthKey = input.monthKey.trim()
    const categoryId = input.categoryId.trim()
    const limitAmount = Math.round(input.limitAmount)
    const docId = buildBudgetDocId(monthKey, categoryId)

    const userMap = this.getUserMap(uid)
    const existing = userMap.get(docId)
    const now = new Date()

    const saved: BudgetItem = {
      id: docId,
      monthKey,
      categoryId,
      limitAmount,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    userMap.set(docId, saved)
    this.notify(uid, monthKey)
    return { ...saved }
  }

  async deleteBudget(uid: string, budgetId: string): Promise<void> {
    const userMap = this.getUserMap(uid)
    const existing = userMap.get(budgetId)
    if (!existing) {
      return
    }
    userMap.delete(budgetId)
    this.notify(uid, existing.monthKey)
  }

  async copyMonthBudgets(
    uid: string,
    sourceMonthKey: string,
    targetMonthKey: string,
  ): Promise<CopyBudgetsResult> {
    if (!isValidMonthKey(sourceMonthKey) || !isValidMonthKey(targetMonthKey)) {
      throw new AppError('VALIDATION_ERROR', 'Periode bulan tidak valid.')
    }
    if (sourceMonthKey === targetMonthKey) {
      throw new AppError('VALIDATION_ERROR', 'Bulan sumber dan bulan tujuan tidak boleh sama.')
    }

    const sourceItems = this.listForMonth(uid, sourceMonthKey)
    if (sourceItems.length === 0) {
      return {
        sourceMonthKey,
        targetMonthKey,
        copiedCount: 0,
        skippedCount: 0,
        sourceTotalCount: 0,
      }
    }

    const targetItems = this.listForMonth(uid, targetMonthKey)
    const existingCategoryIds = new Set(targetItems.map((item) => item.categoryId))
    const userMap = this.getUserMap(uid)

    let copiedCount = 0
    let skippedCount = 0
    const now = new Date()

    for (const source of sourceItems) {
      if (existingCategoryIds.has(source.categoryId)) {
        skippedCount++
        continue
      }
      const targetDocId = buildBudgetDocId(targetMonthKey, source.categoryId)
      userMap.set(targetDocId, {
        id: targetDocId,
        monthKey: targetMonthKey,
        categoryId: source.categoryId,
        limitAmount: source.limitAmount,
        createdAt: now,
        updatedAt: now,
      })
      copiedCount++
    }

    if (copiedCount > 0) {
      this.notify(uid, targetMonthKey)
    }

    return {
      sourceMonthKey,
      targetMonthKey,
      copiedCount,
      skippedCount,
      sourceTotalCount: sourceItems.length,
    }
  }
}
