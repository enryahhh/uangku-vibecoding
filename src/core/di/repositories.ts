/**
 * Composition Root & Dependency Injection Container (ARCHITECTURE.md Rule #3).
 * Concrete Infrastructure repositories are ONLY instantiated here.
 * Stores and Use-Cases consume ports (interfaces) via getters, making testing trivial.
 */
import type { IAuthRepository, IOnboardingSeeder } from '@/modules/auth/domain/auth.repository'
import { FirebaseAuthRepository } from '@/modules/auth/infrastructure/FirebaseAuthRepository'
import { FirestoreOnboardingSeeder } from '@/modules/auth/infrastructure/FirestoreOnboardingSeeder'
import type {
  IAccountRepository,
  IEarmarkRepository,
} from '@/modules/accounts/domain/account.repository'
import { FirestoreAccountRepository } from '@/modules/accounts/infrastructure/FirestoreAccountRepository'
import { FirestoreEarmarkRepository } from '@/modules/accounts/infrastructure/FirestoreEarmarkRepository'
import type { IBudgetRepository } from '@/modules/budgets/domain/budget.repository'
import { FirestoreBudgetRepository } from '@/modules/budgets/infrastructure/FirestoreBudgetRepository'
import type { IGoalRepository } from '@/modules/goals/domain/goal.repository'
import { FirestoreGoalRepository } from '@/modules/goals/infrastructure/FirestoreGoalRepository'
import type {
  ICategoryRepository,
  ITransactionRepository,
} from '@/modules/transactions/domain/transaction.repository'
import { FirestoreCategoryRepository } from '@/modules/transactions/infrastructure/FirestoreCategoryRepository'
import { FirestoreTransactionRepository } from '@/modules/transactions/infrastructure/FirestoreTransactionRepository'

export interface RepositoryRegistry {
  authRepository: IAuthRepository
  onboardingSeeder: IOnboardingSeeder
  accountRepository: IAccountRepository
  earmarkRepository: IEarmarkRepository
  transactionRepository: ITransactionRepository
  categoryRepository: ICategoryRepository
  budgetRepository: IBudgetRepository
  goalRepository: IGoalRepository
}

let customRegistry: Partial<RepositoryRegistry> = {}
let defaultRegistry: RepositoryRegistry | null = null

function getDefaultRegistry(): RepositoryRegistry {
  if (!defaultRegistry) {
    defaultRegistry = {
      authRepository: new FirebaseAuthRepository(),
      onboardingSeeder: new FirestoreOnboardingSeeder(),
      accountRepository: new FirestoreAccountRepository(),
      earmarkRepository: new FirestoreEarmarkRepository(),
      transactionRepository: new FirestoreTransactionRepository(),
      categoryRepository: new FirestoreCategoryRepository(),
      budgetRepository: new FirestoreBudgetRepository(),
      goalRepository: new FirestoreGoalRepository(),
    }
  }
  return defaultRegistry
}

export function getAuthRepository(): IAuthRepository {
  return customRegistry.authRepository ?? getDefaultRegistry().authRepository
}

export function getOnboardingSeeder(): IOnboardingSeeder {
  return customRegistry.onboardingSeeder ?? getDefaultRegistry().onboardingSeeder
}

export function getAccountRepository(): IAccountRepository {
  return customRegistry.accountRepository ?? getDefaultRegistry().accountRepository
}

export function getEarmarkRepository(): IEarmarkRepository {
  return customRegistry.earmarkRepository ?? getDefaultRegistry().earmarkRepository
}

export function getTransactionRepository(): ITransactionRepository {
  return customRegistry.transactionRepository ?? getDefaultRegistry().transactionRepository
}

export function getCategoryRepository(): ICategoryRepository {
  return customRegistry.categoryRepository ?? getDefaultRegistry().categoryRepository
}

export function getBudgetRepository(): IBudgetRepository {
  return customRegistry.budgetRepository ?? getDefaultRegistry().budgetRepository
}

export function getGoalRepository(): IGoalRepository {
  return customRegistry.goalRepository ?? getDefaultRegistry().goalRepository
}

/**
 * Overrides one or more repository ports (primarily used in tests with In-Memory implementations).
 */
export function configureRepositories(overrides: Partial<RepositoryRegistry>): void {
  customRegistry = { ...customRegistry, ...overrides }
}

/**
 * Restores default concrete repository bindings.
 */
export function resetRepositories(): void {
  customRegistry = {}
}
