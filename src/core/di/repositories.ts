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

export interface RepositoryRegistry {
  authRepository: IAuthRepository
  onboardingSeeder: IOnboardingSeeder
  accountRepository: IAccountRepository
  earmarkRepository: IEarmarkRepository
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
