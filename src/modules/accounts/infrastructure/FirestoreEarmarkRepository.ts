import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import { formatIDR } from '@/shared/utils/currency'
import type { IEarmarkRepository } from '../domain/account.repository'
import type { AdjustEarmarkInput, CreateEarmarkInput, Earmark } from '../domain/earmark.types'
import {
  calculateSafeToSpend,
  validateAdjustedEarmarkAmount,
  validateNewEarmarkAmount,
} from '../domain/safeToSpend'
import {
  mapFirestoreAccount,
  mapFirestoreEarmark,
  type FirestoreAccountDoc,
  type FirestoreEarmarkDoc,
} from './accountMapper'

export class FirestoreEarmarkRepository implements IEarmarkRepository {
  subscribeEarmarks(
    uid: string,
    onNext: (earmarks: Earmark[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const earmarksQuery = query(
      collection(db, 'users', uid, 'earmarks'),
      orderBy('createdAt', 'asc'),
    )

    return onSnapshot(
      earmarksQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreEarmark(docSnap.id, docSnap.data() as FirestoreEarmarkDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  async createEarmarkAtomic(uid: string, input: CreateEarmarkInput): Promise<Earmark> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama dana disisihkan wajib diisi.')
    }
    if (
      input.targetAmount !== undefined &&
      (!Number.isFinite(input.targetAmount) || Math.round(input.targetAmount) <= 0)
    ) {
      throw new AppError('VALIDATION_ERROR', 'Target nominal harus lebih besar dari Rp0.')
    }

    try {
      const db = getFirestoreDb()
      const accountRef = doc(db, 'users', uid, 'accounts', input.accountId)
      const earmarkRef = doc(collection(db, 'users', uid, 'earmarks'))

      const created = await runTransaction(db, async (tx) => {
        const accountSnap = await tx.get(accountRef)
        if (!accountSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Akun tidak ditemukan.')
        }

        const account = mapFirestoreAccount(
          accountSnap.id,
          accountSnap.data() as FirestoreAccountDoc,
        )

        if (account.isArchived) {
          throw new AppError(
            'VALIDATION_ERROR',
            'Akun yang diarsipkan tidak dapat ditambahkan dana disisihkan.',
          )
        }

        const validation = validateNewEarmarkAmount(account, input.amount)
        if (!validation.valid) {
          if (validation.reason === 'non_positive') {
            throw new AppError(
              'VALIDATION_ERROR',
              'Nominal dana disisihkan harus lebih besar dari Rp0.',
            )
          }
          throw new AppError(
            'VALIDATION_ERROR',
            `Nominal sisihan melebihi Saldo Aman Dipakai (${formatIDR(validation.maxAllowed)}).`,
          )
        }

        const normalizedAmount = Math.round(input.amount)
        const normalizedTarget =
          input.targetAmount !== undefined ? Math.round(input.targetAmount) : undefined
        const trimmedNotes = input.notes?.trim() || undefined

        const docPayload: Record<string, unknown> = {
          accountId: account.id,
          name: trimmedName,
          amount: normalizedAmount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
        if (normalizedTarget !== undefined) {
          docPayload.targetAmount = normalizedTarget
        }
        if (trimmedNotes !== undefined) {
          docPayload.notes = trimmedNotes
        }

        tx.set(earmarkRef, docPayload)
        tx.update(accountRef, {
          earmarkedTotal: account.earmarkedTotal + normalizedAmount,
          updatedAt: serverTimestamp(),
        })

        const now = new Date()
        return {
          id: earmarkRef.id,
          accountId: account.id,
          name: trimmedName,
          amount: normalizedAmount,
          ...(normalizedTarget !== undefined ? { targetAmount: normalizedTarget } : {}),
          ...(trimmedNotes !== undefined ? { notes: trimmedNotes } : {}),
          createdAt: now,
          updatedAt: now,
        } satisfies Earmark
      })

      return created
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async adjustEarmarkAtomic(
    uid: string,
    earmarkId: string,
    input: AdjustEarmarkInput,
  ): Promise<void> {
    if (input.name !== undefined && !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Nama dana disisihkan wajib diisi.')
    }
    if (
      input.targetAmount !== undefined &&
      input.targetAmount !== null &&
      (!Number.isFinite(input.targetAmount) || Math.round(input.targetAmount) <= 0)
    ) {
      throw new AppError('VALIDATION_ERROR', 'Target nominal harus lebih besar dari Rp0.')
    }

    try {
      const db = getFirestoreDb()
      const earmarkRef = doc(db, 'users', uid, 'earmarks', earmarkId)

      await runTransaction(db, async (tx) => {
        const earmarkSnap = await tx.get(earmarkRef)
        if (!earmarkSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
        }

        const existing = mapFirestoreEarmark(
          earmarkSnap.id,
          earmarkSnap.data() as FirestoreEarmarkDoc,
        )
        const accountRef = doc(db, 'users', uid, 'accounts', existing.accountId)
        const accountSnap = await tx.get(accountRef)
        if (!accountSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Akun terkait tidak ditemukan.')
        }

        const account = mapFirestoreAccount(
          accountSnap.id,
          accountSnap.data() as FirestoreAccountDoc,
        )

        const validation = validateAdjustedEarmarkAmount(account, existing.amount, input.amount)
        if (!validation.valid) {
          if (validation.reason === 'non_positive') {
            throw new AppError(
              'VALIDATION_ERROR',
              'Nominal dana disisihkan harus lebih besar dari Rp0. Gunakan aksi Cairkan Semua / Hapus untuk mengosongkan.',
            )
          }
          const remainingSafe = Math.max(
            0,
            calculateSafeToSpend(account.balance, account.earmarkedTotal),
          )
          throw new AppError(
            'VALIDATION_ERROR',
            `Tambahan sisihan melebihi Saldo Aman Dipakai tersisa (${formatIDR(remainingSafe)}).`,
          )
        }

        const normalizedNewAmount = Math.round(input.amount)
        const nextEarmarkedTotal = Math.max(0, account.earmarkedTotal + validation.delta)

        const earmarkUpdate: Record<string, unknown> = {
          amount: normalizedNewAmount,
          updatedAt: serverTimestamp(),
        }

        if (input.name !== undefined) {
          earmarkUpdate.name = input.name.trim()
        }
        if (input.targetAmount === null) {
          earmarkUpdate.targetAmount = deleteField()
        } else if (input.targetAmount !== undefined) {
          earmarkUpdate.targetAmount = Math.round(input.targetAmount)
        }
        if (input.notes === null) {
          earmarkUpdate.notes = deleteField()
        } else if (input.notes !== undefined) {
          const trimmed = input.notes.trim()
          earmarkUpdate.notes = trimmed ? trimmed : deleteField()
        }

        tx.update(earmarkRef, earmarkUpdate)
        tx.update(accountRef, {
          earmarkedTotal: nextEarmarkedTotal,
          updatedAt: serverTimestamp(),
        })
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async deleteEarmarkAtomic(uid: string, earmarkId: string): Promise<void> {
    try {
      const db = getFirestoreDb()
      const earmarkRef = doc(db, 'users', uid, 'earmarks', earmarkId)

      await runTransaction(db, async (tx) => {
        const earmarkSnap = await tx.get(earmarkRef)
        if (!earmarkSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Dana disisihkan tidak ditemukan.')
        }

        const existing = mapFirestoreEarmark(
          earmarkSnap.id,
          earmarkSnap.data() as FirestoreEarmarkDoc,
        )
        const accountRef = doc(db, 'users', uid, 'accounts', existing.accountId)
        const accountSnap = await tx.get(accountRef)

        tx.delete(earmarkRef)

        if (accountSnap.exists()) {
          const account = mapFirestoreAccount(
            accountSnap.id,
            accountSnap.data() as FirestoreAccountDoc,
          )
          const nextEarmarkedTotal = Math.max(0, account.earmarkedTotal - existing.amount)
          tx.update(accountRef, {
            earmarkedTotal: nextEarmarkedTotal,
            updatedAt: serverTimestamp(),
          })
        }
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
