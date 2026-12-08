import type { Category, CreateCategoryInput } from './category.types'
import type {
  CreateTransactionInput,
  Transaction,
  UpdateTransactionInput,
} from './transaction.types'

export interface ITransactionRepository {
  subscribeTransactionsByMonth(
    uid: string,
    monthKey: string,
    onNext: (transactions: Transaction[]) => void,
    onError?: (error: Error) => void,
  ): () => void

  subscribeRecentTransactions(
    uid: string,
    sinceDate: Date,
    onNext: (transactions: Transaction[]) => void,
    onError?: (error: Error) => void,
  ): () => void

  createTransactionAtomic(uid: string, input: CreateTransactionInput): Promise<Transaction>

  updateTransactionAtomic(
    uid: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<Transaction>

  deleteTransactionAtomic(uid: string, transactionId: string): Promise<void>
}

export interface ICategoryRepository {
  subscribeCategories(
    uid: string,
    onNext: (categories: Category[]) => void,
    onError?: (error: Error) => void,
  ): () => void

  createCategory(uid: string, input: CreateCategoryInput): Promise<Category>
}
