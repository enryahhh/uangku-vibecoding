import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import type { IAccountRepository } from '../domain/account.repository'
import {
  ACCOUNT_TYPE_META,
  type Account,
  type CreateAccountInput,
  type UpdateAccountInput,
} from '../domain/account.types'
import { canArchiveAccount } from '../domain/safeToSpend'
import { mapFirestoreAccount, type FirestoreAccountDoc } from './accountMapper'

export class FirestoreAccountRepository implements IAccountRepository {
  subscribeAccounts(
    uid: string,
    onNext: (accounts: Account[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const accountsQuery = query(
      collection(db, 'users', uid, 'accounts'),
      orderBy('createdAt', 'asc'),
    )

    return onSnapshot(
      accountsQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreAccount(docSnap.id, docSnap.data() as FirestoreAccountDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  async createAccount(uid: string, input: CreateAccountInput): Promise<Account> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama akun wajib diisi.')
    }
    if (!Number.isFinite(input.balance) || input.balance < 0) {
      throw new AppError('VALIDATION_ERROR', 'Saldo awal tidak boleh bernilai negatif.')
    }

    try {
      const db = getFirestoreDb()
      const accountRef = doc(collection(db, 'users', uid, 'accounts'))
      const defaults = ACCOUNT_TYPE_META[input.type]
      const normalizedBalance = Math.round(input.balance)
      const color = input.color?.trim() || defaults.color
      const icon = input.icon?.trim() || defaults.icon

      await setDoc(accountRef, {
        name: trimmedName,
        type: input.type,
        balance: normalizedBalance,
        earmarkedTotal: 0,
        color,
        icon,
        isArchived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      const now = new Date()
      return {
        id: accountRef.id,
        name: trimmedName,
        type: input.type,
        balance: normalizedBalance,
        earmarkedTotal: 0,
        color,
        icon,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      }
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async updateAccount(uid: string, accountId: string, input: UpdateAccountInput): Promise<void> {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    }

    if (input.name !== undefined) {
      const trimmedName = input.name.trim()
      if (!trimmedName) {
        throw new AppError('VALIDATION_ERROR', 'Nama akun wajib diisi.')
      }
      payload.name = trimmedName
    }
    if (input.type !== undefined) {
      payload.type = input.type
    }
    if (input.balance !== undefined) {
      if (!Number.isFinite(input.balance)) {
        throw new AppError('VALIDATION_ERROR', 'Nominal saldo tidak valid.')
      }
      payload.balance = Math.round(input.balance)
    }
    if (input.color !== undefined) {
      payload.color = input.color.trim()
    }
    if (input.icon !== undefined) {
      payload.icon = input.icon.trim()
    }

    try {
      const db = getFirestoreDb()
      const accountRef = doc(db, 'users', uid, 'accounts', accountId)
      await updateDoc(accountRef, payload)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async setAccountArchived(uid: string, accountId: string, isArchived: boolean): Promise<void> {
    try {
      const db = getFirestoreDb()
      const accountRef = doc(db, 'users', uid, 'accounts', accountId)

      await runTransaction(db, async (tx) => {
        const accountSnap = await tx.get(accountRef)
        if (!accountSnap.exists()) {
          throw new AppError('NOT_FOUND', 'Akun tidak ditemukan.')
        }

        const account = mapFirestoreAccount(
          accountSnap.id,
          accountSnap.data() as FirestoreAccountDoc,
        )

        if (isArchived && !canArchiveAccount(account)) {
          throw new AppError(
            'VALIDATION_ERROR',
            'Akun masih memiliki dana disisihkan aktif. Cairkan atau hapus seluruh dana disisihkan terlebih dahulu sebelum mengarsipkan akun.',
          )
        }

        tx.update(accountRef, {
          isArchived,
          updatedAt: serverTimestamp(),
        })
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
