import { AppError } from '@/core/errors/AppError'
import type { IAuthRepository, IOnboardingSeeder } from '@/modules/auth/domain/auth.repository'
import type {
  DefaultCategorySeed,
  InitialAccountInput,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from '@/modules/auth/domain/auth.types'
import { DEFAULT_CATEGORIES } from '@/modules/auth/domain/defaultCategories'

export class InMemoryAuthRepository implements IAuthRepository {
  public currentUser: UserProfile | null = null
  public usersByEmail = new Map<string, { profile: UserProfile; password: string }>()
  public googleShouldCancel = false
  public nextGoogleProfile: UserProfile | null = null

  private listeners = new Set<(user: UserProfile | null) => void>()
  private autoEmitOnSubscribe = true

  constructor(options?: { initialUser?: UserProfile | null; autoEmitOnSubscribe?: boolean }) {
    this.currentUser = options?.initialUser ?? null
    if (options?.autoEmitOnSubscribe !== undefined) {
      this.autoEmitOnSubscribe = options.autoEmitOnSubscribe
    }
    if (this.currentUser) {
      this.usersByEmail.set(this.currentUser.email, {
        profile: this.currentUser,
        password: 'password123',
      })
    }
  }

  emitAuthState(user: UserProfile | null): void {
    this.currentUser = user
    for (const listener of Array.from(this.listeners)) {
      listener(user)
    }
  }

  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void {
    this.listeners.add(callback)
    if (this.autoEmitOnSubscribe) {
      callback(this.currentUser)
    }
    return () => {
      this.listeners.delete(callback)
    }
  }

  async loginWithEmail(creds: LoginCredentials): Promise<UserProfile> {
    const record = this.usersByEmail.get(creds.email.trim())
    if (!record || record.password !== creds.password) {
      throw new AppError('AUTH_INVALID_CREDENTIALS', 'Email atau password salah.')
    }
    this.currentUser = { ...record.profile }
    this.emitAuthState(this.currentUser)
    return this.currentUser
  }

  async registerWithEmail(creds: RegisterCredentials): Promise<UserProfile> {
    const email = creds.email.trim()
    if (this.usersByEmail.has(email)) {
      throw new AppError(
        'AUTH_EMAIL_IN_USE',
        'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.',
      )
    }

    const profile: UserProfile = {
      uid: `uid_${this.usersByEmail.size + 1}`,
      email,
      displayName: creds.displayName.trim(),
      currency: 'IDR',
      onboardingCompleted: false,
      createdAt: new Date(2026, 11, 8),
    }

    this.usersByEmail.set(email, { profile, password: creds.password })
    this.currentUser = { ...profile }
    this.emitAuthState(this.currentUser)
    return this.currentUser
  }

  async loginWithGoogle(): Promise<UserProfile> {
    if (this.googleShouldCancel) {
      throw new AppError('AUTH_CANCELLED', 'Login dengan Google dibatalkan.')
    }
    const profile: UserProfile = this.nextGoogleProfile ?? {
      uid: 'uid_google_1',
      email: 'google@uangku.app',
      displayName: 'Google User',
      currency: 'IDR',
      onboardingCompleted: false,
      createdAt: new Date(2026, 11, 8),
    }
    this.currentUser = { ...profile }
    this.emitAuthState(this.currentUser)
    return this.currentUser
  }

  async logout(): Promise<void> {
    this.currentUser = null
    this.emitAuthState(null)
  }

  async markOnboardingCompleted(uid: string): Promise<void> {
    if (this.currentUser && this.currentUser.uid === uid) {
      this.currentUser = { ...this.currentUser, onboardingCompleted: true }
    }
    for (const [email, record] of this.usersByEmail.entries()) {
      if (record.profile.uid === uid) {
        this.usersByEmail.set(email, {
          ...record,
          profile: { ...record.profile, onboardingCompleted: true },
        })
      }
    }
  }
}

export class InMemoryOnboardingSeeder implements IOnboardingSeeder {
  public categoriesByUid = new Map<string, Map<string, DefaultCategorySeed>>()
  public accountsByUid = new Map<string, InitialAccountInput[]>()
  public seedCallCount = 0

  async seedDefaultsIfNeeded(uid: string): Promise<void> {
    this.seedCallCount += 1
    let userCategories = this.categoriesByUid.get(uid)
    if (!userCategories) {
      userCategories = new Map()
      this.categoriesByUid.set(uid, userCategories)
    }

    // Deterministic ID upsert (idempotent like Firestore merge: true)
    for (const category of DEFAULT_CATEGORIES) {
      userCategories.set(category.id, { ...category })
    }
  }

  async createInitialAccount(uid: string, input: InitialAccountInput): Promise<void> {
    const existing = this.accountsByUid.get(uid) ?? []
    existing.push({ ...input, name: input.name.trim(), balance: Math.round(input.balance) })
    this.accountsByUid.set(uid, existing)
  }
}
