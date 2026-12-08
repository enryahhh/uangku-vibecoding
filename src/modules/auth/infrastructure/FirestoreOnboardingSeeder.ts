import { collection, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import type { IOnboardingSeeder } from '../domain/auth.repository'
import type { InitialAccountInput, OnboardingAccountType } from '../domain/auth.types'
import { DEFAULT_CATEGORIES } from '../domain/defaultCategories'

const ACCOUNT_TYPE_DEFAULTS: Record<OnboardingAccountType, { icon: string; color: string }> = {
  bank: { icon: 'Landmark', color: '#157A54' },
  ewallet: { icon: 'Smartphone', color: '#2D5B75' },
  cash: { icon: 'Banknote', color: '#C68B2C' },
  savings: { icon: 'PiggyBank', color: '#115E42' },
}

export class FirestoreOnboardingSeeder implements IOnboardingSeeder {
  /**
   * Idempotently seeds all 13 default categories under `users/{uid}/categories/{id}`
   * using deterministic document IDs and `{ merge: true }` inside a single atomic writeBatch.
   */
  async seedDefaultsIfNeeded(uid: string): Promise<void> {
    try {
      const db = getFirestoreDb()
      const batch = writeBatch(db)

      for (const category of DEFAULT_CATEGORIES) {
        const categoryRef = doc(db, 'users', uid, 'categories', category.id)
        batch.set(
          categoryRef,
          {
            name: category.name,
            type: category.type,
            icon: category.icon,
            color: category.color,
            isDefault: true,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        )
      }

      await batch.commit()
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  /**
   * Creates the optional initial account during Onboarding Step 2
   * matching the Firestore schema defined in SPEC-002.
   */
  async createInitialAccount(uid: string, input: InitialAccountInput): Promise<void> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama akun tidak boleh kosong.')
    }
    if (!Number.isFinite(input.balance) || input.balance < 0) {
      throw new AppError('VALIDATION_ERROR', 'Saldo awal tidak boleh bernilai negatif.')
    }

    try {
      const db = getFirestoreDb()
      const accountRef = doc(collection(db, 'users', uid, 'accounts'))
      const defaults = ACCOUNT_TYPE_DEFAULTS[input.type]

      await setDoc(accountRef, {
        name: trimmedName,
        type: input.type,
        balance: Math.round(input.balance),
        earmarkedTotal: 0,
        color: input.color ?? defaults.color,
        icon: input.icon ?? defaults.icon,
        isArchived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
