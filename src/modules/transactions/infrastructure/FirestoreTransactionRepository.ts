import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import { toMonthKey } from '@/shared/utils/date'
import {
  computeBalanceDeltas,
  computeUpdateBalanceDeltas,
  negateBalanceDeltas,
  validateTransactionInput,
} from '../domain/balanceDelta'
import type { ITransactionRepository } from '../domain/transaction.repository'
import type {
  CreateTransactionInput,
  Transaction,
  UpdateTransactionInput,
} from '../domain/transaction.types'
import {
  mapFirestoreTransaction,
  type FirestoreTransactionDoc,
} from './transactionMapper'

interface AccountSnapshotData {
  balance?: unknown
  isArchived?: unknown
}

function readBalance(data: AccountSnapshotData): number {
  return typeof data.balance === 'number' && Number.isFinite(data.balance)
    ? Math.round(data.balance)
    : 0
}

export class FirestoreTransactionRepository implements ITransactionRepository {
  subscribeTransactionsByMonth(
    uid: string,
    monthKey: string,
    onNext: (transactions: Transaction[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('monthKey', '==', monthKey),
      orderBy('date', 'desc'),
    )

    return onSnapshot(
      txQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreTransaction(docSnap.id, docSnap.data() as FirestoreTransactionDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  subscribeRecentTransactions(
    uid: string,
    sinceDate: Date,
    onNext: (transactions: Transaction[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('date', '>=', Timestamp.fromDate(sinceDate)),
      orderBy('date', 'desc'),
    )

    return onSnapshot(
      txQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreTransaction(docSnap.id, docSnap.data() as FirestoreTransactionDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  async createTransactionAtomic(
    uid: string,
    input: CreateTransactionInput,
  ): Promise<Transaction> {
    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const normalizedAmount = Math.round(input.amount)
    const normalizedAdminFee =
      input.type === 'transfer' ? Math.max(0, Math.round(input.adminFee ?? 0)) : 0
    const trimmedAccountId = input.accountId.trim()
    const trimmedToAccountId =
      input.type === 'transfer' ? input.toAccountId?.trim() : undefined
    const trimmedCategoryId =
      input.type !== 'transfer' ? input.categoryId?.trim() : undefined
    const trimmedNote = input.note?.trim() ?? ''
    const monthKey = toMonthKey(input.date)
    const breachedEarmark = Boolean(input.breachedEarmark)

    const deltas = computeBalanceDeltas({
      type: input.type,
      amount: normalizedAmount,
      accountId: trimmedAccountId,
      toAccountId: trimmedToAccountId,
      adminFee: normalizedAdminFee,
    })

    try {
      const db = getFirestoreDb()
      const txRef = doc(collection(db, 'users', uid, 'transactions'))

      return await runTransaction(db, async (tx) => {
        // 1. Read all affected accounts before any writes
        const accountSnapshots = new Map<
          string,
          { ref: ReturnType<typeof doc>; balance: number; isArchived: boolean }
        >()

        for (const accountId of deltas.keys()) {
          const accountRef = doc(db, 'users', uid, 'accounts', accountId)
          const accountSnap = await tx.get(accountRef)
          if (!accountSnap.exists()) {
            throw new AppError('NOT_FOUND', 'Akun yang dipilih tidak ditemukan.')
          }
          const raw = accountSnap.data() as AccountSnapshotData
          if (Boolean(raw.isArchived)) {
            throw new AppError(
              'VALIDATION_ERROR',
              'Akun yang diarsipkan tidak dapat digunakan untuk transaksi baru.',
            )
          }
          accountSnapshots.set(accountId, {
            ref: accountRef,
            balance: readBalance(raw),
            isArchived: false,
          })
        }

        // 2. Write transaction document
        const docPayload: Record<string, unknown> = {
          type: input.type,
          amount: normalizedAmount,
          accountId: trimmedAccountId,
          adminFee: normalizedAdminFee,
          date: Timestamp.fromDate(input.date),
          monthKey,
          note: trimmedNote,
          breachedEarmark,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
        if (trimmedToAccountId) {
          docPayload.toAccountId = trimmedToAccountId
        }
        if (trimmedCategoryId) {
          docPayload.categoryId = trimmedCategoryId
        }

        tx.set(txRef, docPayload)

        // 3. Apply atomic balance updates to all affected accounts
        for (const [accountId, delta] of deltas.entries()) {
          const snap = accountSnapshots.get(accountId)
          if (snap) {
            tx.update(snap.ref, {
              balance: snap.balance + delta,
              updatedAt: serverTimestamp(),
            })
          }
        }

        const now = new Date()
        return {
          id: txRef.id,
          type: input.type,
          amount: normalizedAmount,
          accountId: trimmedAccountId,
          ...(trimmedToAccountId ? { toAccountId: trimmedToAccountId } : {}),
          adminFee: normalizedAdminFee,
          ...(trimmedCategoryId ? { categoryId: trimmedCategoryId } : {}),
          date: new Date(input.date.getTime()),
          monthKey,
          note: trimmedNote,
          breachedEarmark,
          createdAt: now,
          updatedAt: now,
        } satisfies Transaction
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async updateTransactionAtomic(
    uid: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<Transaction> {
    const validation = validateTransactionInput(input)
    if (!validation.valid) {
      throw new AppError('VALIDATION_ERROR', validation.message)
    }

    const normalizedAmount = Math.round(input.amount)
    const normalizedAdminFee =
      input.type === 'transfer' ? Math.max(0, Math.round(input.adminFee ?? 0)) : 0
    const trimmedAccountId = input.accountId.trim()
    const trimmedToAccountId =
      input.type === 'transfer' ? input.toAccountId?.trim() : undefined
    const trimmedCategoryId =
      input.type !== 'transfer' ? input.categoryId?.trim() : undefined
    const trimmedNote = input.note?.trim() ?? ''
    const monthKey = toMonthKey(input.date)
    const breachedEarmark = Boolean(input.breachedEarmark)

    try {
      const db = getFirestoreDb()
      const txRef = doc(db, 'users', uid, 'transactions', transactionId)

      return await runTransaction(db, async (tx) => {
        // 1. Read existing transaction
        const existingSnap = await tx.get(txRef)
        if (!existingSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan.')
        }

        const existingTx = mapFirestoreTransaction(
          existingSnap.id,
          existingSnap.data() as FirestoreTransactionDoc,
        )

        const netDeltas = computeUpdateBalanceDeltas(existingTx, {
          type: input.type,
          amount: normalizedAmount,
          accountId: trimmedAccountId,
          toAccountId: trimmedToAccountId,
          adminFee: normalizedAdminFee,
        })

        // Ensure all accounts touched by netDeltas AND target accounts exist
        const accountIdsToRead = new Set<string>(netDeltas.keys())
        accountIdsToRead.add(trimmedAccountId)
        if (trimmedToAccountId) {
          accountIdsToRead.add(trimmedToAccountId)
        }

        const accountSnapshots = new Map<
          string,
          { ref: ReturnType<typeof doc>; balance: number; exists: boolean }
        >()

        for (const accountId of accountIdsToRead) {
          const accountRef = doc(db, 'users', uid, 'accounts', accountId)
          const accountSnap = await tx.get(accountRef)
          const isNewTarget =
            accountId === trimmedAccountId || accountId === trimmedToAccountId
          if (!accountSnap.exists()) {
            if (isNewTarget) {
              throw new AppError('NOT_FOUND', 'Akun yang dipilih tidak ditemukan.')
            }
            accountSnapshots.set(accountId, { ref: accountRef, balance: 0, exists: false })
            continue
          }
          const raw = accountSnap.data() as AccountSnapshotData
          accountSnapshots.set(accountId, {
            ref: accountRef,
            balance: readBalance(raw),
            exists: true,
          })
        }

        // 2. Update transaction document (clean up type-specific optional fields)
        const updatePayload: Record<string, unknown> = {
          type: input.type,
          amount: normalizedAmount,
          accountId: trimmedAccountId,
          adminFee: normalizedAdminFee,
          date: Timestamp.fromDate(input.date),
          monthKey,
          note: trimmedNote,
          breachedEarmark,
          updatedAt: serverTimestamp(),
          toAccountId: trimmedToAccountId ?? deleteField(),
          categoryId: trimmedCategoryId ?? deleteField(),
        }

        tx.update(txRef, updatePayload)

        // 3. Apply net balance deltas across all affected accounts (1 to 4 accounts)
        for (const [accountId, delta] of netDeltas.entries()) {
          const snap = accountSnapshots.get(accountId)
          if (snap?.exists) {
            tx.update(snap.ref, {
              balance: snap.balance + delta,
              updatedAt: serverTimestamp(),
            })
          }
        }

        return {
          id: existingTx.id,
          type: input.type,
          amount: normalizedAmount,
          accountId: trimmedAccountId,
          ...(trimmedToAccountId ? { toAccountId: trimmedToAccountId } : {}),
          adminFee: normalizedAdminFee,
          ...(trimmedCategoryId ? { categoryId: trimmedCategoryId } : {}),
          date: new Date(input.date.getTime()),
          monthKey,
          note: trimmedNote,
          breachedEarmark,
          createdAt: existingTx.createdAt,
          updatedAt: new Date(),
        } satisfies Transaction
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async deleteTransactionAtomic(uid: string, transactionId: string): Promise<void> {
    try {
      const db = getFirestoreDb()
      const txRef = doc(db, 'users', uid, 'transactions', transactionId)

      await runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(txRef)
        if (!existingSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan.')
        }

        const existingTx = mapFirestoreTransaction(
          existingSnap.id,
          existingSnap.data() as FirestoreTransactionDoc,
        )

        const rollbackDeltas = negateBalanceDeltas(computeBalanceDeltas(existingTx))

        const accountSnapshots = new Map<
          string,
          { ref: ReturnType<typeof doc>; balance: number }
        >()

        for (const accountId of rollbackDeltas.keys()) {
          const accountRef = doc(db, 'users', uid, 'accounts', accountId)
          const accountSnap = await tx.get(accountRef)
          if (accountSnap.exists()) {
            accountSnapshots.set(accountId, {
              ref: accountRef,
              balance: readBalance(accountSnap.data() as AccountSnapshotData),
            })
          }
        }

        tx.delete(txRef)

        for (const [accountId, delta] of rollbackDeltas.entries()) {
          const snap = accountSnapshots.get(accountId)
          if (snap) {
            tx.update(snap.ref, {
              balance: snap.balance + delta,
              updatedAt: serverTimestamp(),
            })
          }
        }
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
