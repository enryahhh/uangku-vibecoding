import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import type { IBudgetRepository } from '../domain/budget.repository'
import type { BudgetItem, CopyBudgetsResult, UpsertBudgetInput } from '../domain/budget.types'
import {
  buildBudgetDocId,
  isValidMonthKey,
  validateUpsertBudgetInput,
} from '../domain/budgetCalculator'
import { mapFirestoreBudget, type FirestoreBudgetDoc } from './budgetMapper'

export class FirestoreBudgetRepository implements IBudgetRepository {
  subscribeBudgetsByMonth(
    uid: string,
    monthKey: string,
    onNext: (budgets: BudgetItem[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const budgetsQuery = query(
      collection(db, 'users', uid, 'budgets'),
      where('monthKey', '==', monthKey),
    )

    return onSnapshot(
      budgetsQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreBudget(docSnap.id, docSnap.data() as FirestoreBudgetDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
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

    try {
      const db = getFirestoreDb()
      const budgetRef = doc(db, 'users', uid, 'budgets', docId)
      const existingSnap = await getDoc(budgetRef)
      const existingItem = existingSnap.exists()
        ? mapFirestoreBudget(existingSnap.id, existingSnap.data() as FirestoreBudgetDoc)
        : null

      const payload: Record<string, unknown> = {
        monthKey,
        categoryId,
        limitAmount,
        updatedAt: serverTimestamp(),
      }

      if (!existingItem) {
        payload.createdAt = serverTimestamp()
      }

      await setDoc(budgetRef, payload, { merge: true })

      const now = new Date()
      return {
        id: docId,
        monthKey,
        categoryId,
        limitAmount,
        createdAt: existingItem?.createdAt ?? now,
        updatedAt: now,
      }
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async deleteBudget(uid: string, budgetId: string): Promise<void> {
    if (!budgetId.trim()) {
      throw new AppError('VALIDATION_ERROR', 'ID budget tidak valid.')
    }

    try {
      const db = getFirestoreDb()
      const budgetRef = doc(db, 'users', uid, 'budgets', budgetId.trim())
      await deleteDoc(budgetRef)
    } catch (error) {
      throw mapFirebaseError(error)
    }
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

    try {
      const db = getFirestoreDb()
      const budgetsCol = collection(db, 'users', uid, 'budgets')

      const sourceSnap = await getDocs(
        query(budgetsCol, where('monthKey', '==', sourceMonthKey)),
      )

      if (sourceSnap.empty) {
        return {
          sourceMonthKey,
          targetMonthKey,
          copiedCount: 0,
          skippedCount: 0,
          sourceTotalCount: 0,
        }
      }

      const targetSnap = await getDocs(
        query(budgetsCol, where('monthKey', '==', targetMonthKey)),
      )
      const existingTargetCategoryIds = new Set<string>()
      for (const docSnap of targetSnap.docs) {
        const mapped = mapFirestoreBudget(docSnap.id, docSnap.data() as FirestoreBudgetDoc)
        existingTargetCategoryIds.add(mapped.categoryId)
      }

      const batch = writeBatch(db)
      let copiedCount = 0
      let skippedCount = 0

      for (const docSnap of sourceSnap.docs) {
        const sourceItem = mapFirestoreBudget(docSnap.id, docSnap.data() as FirestoreBudgetDoc)
        if (!sourceItem.categoryId || sourceItem.limitAmount <= 0) {
          continue
        }
        if (existingTargetCategoryIds.has(sourceItem.categoryId)) {
          skippedCount++
          continue
        }

        const targetDocId = buildBudgetDocId(targetMonthKey, sourceItem.categoryId)
        const targetRef = doc(budgetsCol, targetDocId)
        batch.set(
          targetRef,
          {
            monthKey: targetMonthKey,
            categoryId: sourceItem.categoryId,
            limitAmount: sourceItem.limitAmount,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        )
        copiedCount++
      }

      if (copiedCount > 0) {
        await batch.commit()
      }

      return {
        sourceMonthKey,
        targetMonthKey,
        copiedCount,
        skippedCount,
        sourceTotalCount: sourceSnap.size,
      }
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
