import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'
import {
  InMemoryAuthRepository,
  InMemoryOnboardingSeeder,
} from './inMemoryAuthRepository'

describe('useAuthStore integration (with InMemoryAuthRepository)', () => {
  let authRepo: InMemoryAuthRepository
  let seeder: InMemoryOnboardingSeeder

  beforeEach(() => {
    setActivePinia(createPinia())
    eventBus.clear()
    authRepo = new InMemoryAuthRepository()
    seeder = new InMemoryOnboardingSeeder()
    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: seeder,
    })
  })

  afterEach(() => {
    const store = useAuthStore()
    store.dispose()
    resetRepositories()
    eventBus.clear()
  })

  it('registers a new user, seeds 13 default categories idempotently, and marks needsOnboarding (AC-1)', async () => {
    const signedInListener = vi.fn()
    eventBus.on('auth:signed-in', signedInListener)

    const store = useAuthStore()
    const profile = await store.registerWithEmail({
      displayName: 'Budi Santoso',
      email: 'budi@uangku.app',
      password: 'password123',
    })

    expect(profile.email).toBe('budi@uangku.app')
    expect(profile.currency).toBe('IDR')
    expect(store.isAuthenticated).toBe(true)
    expect(store.needsOnboarding).toBe(true)
    expect(seeder.categoriesByUid.get(profile.uid)?.size).toBe(13)
    expect(signedInListener).toHaveBeenCalledWith({ uid: profile.uid })

    // Edge Case E3: calling seeding repeatedly never duplicates categories
    await store.ensureOnboardingSeeded()
    await store.ensureOnboardingSeeded()
    expect(seeder.categoriesByUid.get(profile.uid)?.size).toBe(13)
  })

  it('completes onboarding with an optional initial account', async () => {
    const store = useAuthStore()
    const profile = await store.registerWithEmail({
      displayName: 'Rina',
      email: 'rina@uangku.app',
      password: 'password123',
    })

    await store.completeOnboarding({
      name: 'Tabungan BCA',
      type: 'bank',
      balance: 5000000,
    })

    expect(store.needsOnboarding).toBe(false)
    expect(store.user?.onboardingCompleted).toBe(true)
    expect(seeder.accountsByUid.get(profile.uid)).toEqual([
      { name: 'Tabungan BCA', type: 'bank', balance: 5000000 },
    ])
  })

  it('completes onboarding cleanly when user skips creating an initial account', async () => {
    const store = useAuthStore()
    const profile = await store.registerWithEmail({
      displayName: 'Sari',
      email: 'sari@uangku.app',
      password: 'password123',
    })

    await store.completeOnboarding()

    expect(store.needsOnboarding).toBe(false)
    expect(seeder.accountsByUid.get(profile.uid)).toBeUndefined()
  })

  it('emits auth:signed-out and resets user state on logout (AC-3)', async () => {
    const signedOutListener = vi.fn()
    eventBus.on('auth:signed-out', signedOutListener)

    const store = useAuthStore()
    await store.registerWithEmail({
      displayName: 'Doni',
      email: 'doni@uangku.app',
      password: 'password123',
    })

    await store.logout()

    expect(store.isAuthenticated).toBe(false)
    expect(store.user).toBeNull()
    expect(signedOutListener).toHaveBeenCalledTimes(1)
  })

  it('handles Google popup closed by user without setting error state (Edge Case E2)', async () => {
    authRepo.googleShouldCancel = true
    const store = useAuthStore()

    const result = await store.loginWithGoogle()

    expect(result).toBeNull()
    expect(store.error).toBeNull()
    expect(store.isAuthenticated).toBe(false)
  })

  it('emits auth:signed-out when another tab logs out via onAuthStateChanged (Edge Case E4)', async () => {
    const signedOutListener = vi.fn()
    eventBus.on('auth:signed-out', signedOutListener)

    authRepo = new InMemoryAuthRepository({
      initialUser: {
        uid: 'uid_tab',
        email: 'tab@uangku.app',
        displayName: 'Tab User',
        currency: 'IDR',
        onboardingCompleted: true,
        createdAt: new Date(2026, 11, 8),
      },
    })
    configureRepositories({ authRepository: authRepo, onboardingSeeder: seeder })

    const store = useAuthStore()
    await store.init()
    expect(store.isAuthenticated).toBe(true)

    // Simulate logout triggered in another browser tab
    authRepo.emitAuthState(null)

    expect(store.isAuthenticated).toBe(false)
    expect(signedOutListener).toHaveBeenCalledTimes(1)
  })
})
