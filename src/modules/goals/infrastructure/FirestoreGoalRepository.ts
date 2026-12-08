import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import {
  normalizeLinkedEarmarkIds,
  validateCreateGoalInput,
  validateUpdateGoalInput,
} from '../domain/goalCalculator'
import type { IGoalRepository } from '../domain/goal.repository'
import type { CreateGoalInput, FinancialGoal, UpdateGoalInput } from '../domain/goal.types'
import { mapFirestoreGoal, type FirestoreGoalDoc } from './goalMapper'

export class FirestoreGoalRepository implements IGoalRepository {
  subscribeGoals(
    uid: string,
    onNext: (goals: FinancialGoal[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const goalsQuery = query(
      collection(db, 'users', uid, 'goals'),
      orderBy('targetDate', 'asc'),
    )

    return onSnapshot(
      goalsQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreGoal(docSnap.id, docSnap.data() as FirestoreGoalDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  async createGoal(uid: string, input: CreateGoalInput): Promise<FinancialGoal> {
    const validation = validateCreateGoalInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const name = input.name.trim()
    const targetAmount = Math.round(input.targetAmount)
    const manualSavedAmount = Math.max(0, Math.round(input.manualSavedAmount ?? 0))
    const linkedEarmarkIds = normalizeLinkedEarmarkIds(input.linkedEarmarkIds)
    const targetDate = new Date(
      input.targetDate.getFullYear(),
      input.targetDate.getMonth(),
      input.targetDate.getDate(),
    )
    const status = input.status ?? 'active'

    try {
      const db = getFirestoreDb()
      const goalsCol = collection(db, 'users', uid, 'goals')
      const docRef = await addDoc(goalsCol, {
        name,
        targetAmount,
        manualSavedAmount,
        linkedEarmarkIds,
        targetDate: Timestamp.fromDate(targetDate),
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      const now = new Date()
      return {
        id: docRef.id,
        name,
        targetAmount,
        manualSavedAmount,
        linkedEarmarkIds,
        targetDate,
        status,
        createdAt: now,
        updatedAt: now,
      }
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async updateGoal(uid: string, goalId: string, input: UpdateGoalInput): Promise<void> {
    if (!goalId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'ID goal tidak valid.')
    }

    const validation = validateUpdateGoalInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    }

    if (input.name !== undefined) {
      updates.name = input.name.trim()
    }
    if (input.targetAmount !== undefined) {
      updates.targetAmount = Math.round(input.targetAmount)
    }
    if (input.manualSavedAmount !== undefined) {
      updates.manualSavedAmount = Math.max(0, Math.round(input.manualSavedAmount))
    }
    if (input.linkedEarmarkIds !== undefined) {
      updates.linkedEarmarkIds = normalizeLinkedEarmarkIds(input.linkedEarmarkIds)
    }
    if (input.targetDate !== undefined) {
      const normalizedDate = new Date(
        input.targetDate.getFullYear(),
        input.targetDate.getMonth(),
        input.targetDate.getDate(),
      )
      updates.targetDate = Timestamp.fromDate(normalizedDate)
    }
    if (input.status !== undefined) {
      updates.status = input.status
    }
    if (input.customDailyExpenseCap !== undefined) {
      updates.customDailyExpenseCap =
        input.customDailyExpenseCap === null
          ? deleteField()
          : Math.max(0, Math.round(input.customDailyExpenseCap))
    }
    if (input.customDailyIncomeTarget !== undefined) {
      updates.customDailyIncomeTarget =
        input.customDailyIncomeTarget === null
          ? deleteField()
          : Math.max(0, Math.round(input.customDailyIncomeTarget))
    }

    try {
      const db = getFirestoreDb()
      const goalRef = doc(db, 'users', uid, 'goals', goalId.trim())
      await updateDoc(goalRef, updates)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async deleteGoal(uid: string, goalId: string): Promise<void> {
    if (!goalId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'ID goal tidak valid.')
    }

    try {
      const db = getFirestoreDb()
      const goalRef = doc(db, 'users', uid, 'goals', goalId.trim())
      await deleteDoc(goalRef)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
