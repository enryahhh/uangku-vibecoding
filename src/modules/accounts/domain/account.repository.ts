import type { Account, CreateAccountInput, UpdateAccountInput } from './account.types'
import type { AdjustEarmarkInput, CreateEarmarkInput, Earmark } from './earmark.types'

export interface IAccountRepository {
  subscribeAccounts(
    uid: string,
    onNext: (accounts: Account[]) => void,
    onError?: (error: Error) => void,
  ): () => void
  createAccount(uid: string, input: CreateAccountInput): Promise<Account>
  updateAccount(uid: string, accountId: string, input: UpdateAccountInput): Promise<void>
  setAccountArchived(uid: string, accountId: string, isArchived: boolean): Promise<void>
}

export interface IEarmarkRepository {
  subscribeEarmarks(
    uid: string,
    onNext: (earmarks: Earmark[]) => void,
    onError?: (error: Error) => void,
  ): () => void
  createEarmarkAtomic(uid: string, input: CreateEarmarkInput): Promise<Earmark>
  adjustEarmarkAtomic(uid: string, earmarkId: string, input: AdjustEarmarkInput): Promise<void>
  deleteEarmarkAtomic(uid: string, earmarkId: string): Promise<void>
}
