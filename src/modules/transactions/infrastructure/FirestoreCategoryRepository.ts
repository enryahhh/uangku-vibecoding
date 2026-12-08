import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirestoreDb } from '@/core/firebase/client'
import type { Category, CreateCategoryInput } from '../domain/category.types'
import type { ICategoryRepository } from '../domain/transaction.repository'
import { mapFirestoreCategory, type FirestoreCategoryDoc } from './transactionMapper'

export class FirestoreCategoryRepository implements ICategoryRepository {
  subscribeCategories(
    uid: string,
    onNext: (categories: Category[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const db = getFirestoreDb()
    const categoriesQuery = query(
      collection(db, 'users', uid, 'categories'),
      orderBy('name', 'asc'),
    )

    return onSnapshot(
      categoriesQuery,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) =>
          mapFirestoreCategory(docSnap.id, docSnap.data() as FirestoreCategoryDoc),
        )
        onNext(items)
      },
      (error) => {
        onError?.(mapFirebaseError(error))
      },
    )
  }

  async createCategory(uid: string, input: CreateCategoryInput): Promise<Category> {
    const trimmedName = input.name.trim()
    if (!trimmedName) {
      throw new AppError('VALIDATION_ERROR', 'Nama kategori wajib diisi.')
    }

    const icon = input.icon.trim() || 'Tag'
    const color = input.color.trim() || '#157A54'

    try {
      const db = getFirestoreDb()
      const ref = await addDoc(collection(db, 'users', uid, 'categories'), {
        name: trimmedName,
        type: input.type,
        icon,
        color,
        isDefault: false,
        createdAt: serverTimestamp(),
      })

      return {
        id: ref.id,
        name: trimmedName,
        type: input.type,
        icon,
        color,
        isDefault: false,
        createdAt: new Date(),
      }
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
