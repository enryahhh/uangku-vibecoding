import type {
  InitialAccountInput,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from './auth.types'

export interface IAuthRepository {
  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void
  loginWithEmail(creds: LoginCredentials): Promise<UserProfile>
  registerWithEmail(creds: RegisterCredentials): Promise<UserProfile>
  loginWithGoogle(): Promise<UserProfile>
  logout(): Promise<void>
  markOnboardingCompleted(uid: string): Promise<void>
}

export interface IOnboardingSeeder {
  seedDefaultsIfNeeded(uid: string): Promise<void>
  createInitialAccount(uid: string, input: InitialAccountInput): Promise<void>
}
