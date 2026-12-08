import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { defineComponent } from 'vue'
import { configureRepositories, resetRepositories } from '@/core/di/repositories'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore, type UserProfile } from '@/modules/auth'
import { registerAuthGuards } from '@/router/guards'
import {
  InMemoryAuthRepository,
  InMemoryOnboardingSeeder,
} from './inMemoryAuthRepository'

const StubView = defineComponent({ template: '<div>stub</div>' })

function createTestRouter(): { router: Router; cleanup: () => void } {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: StubView, meta: { guestOnly: true } },
      { path: '/register', name: 'register', component: StubView, meta: { guestOnly: true } },
      {
        path: '/onboarding',
        name: 'onboarding',
        component: StubView,
        meta: { requiresAuth: true, onboardingOnly: true },
      },
      { path: '/', name: 'dashboard', component: StubView, meta: { requiresAuth: true } },
      { path: '/accounts', name: 'accounts', component: StubView, meta: { requiresAuth: true } },
      { path: '/budgets', name: 'budgets', component: StubView, meta: { requiresAuth: true } },
    ],
  })
  const cleanup = registerAuthGuards(router)
  return { router, cleanup }
}

describe('Auth Router Guards (AC-2, Edge Cases E1 & E4)', () => {
  let cleanupGuard: (() => void) | null = null

  beforeEach(() => {
    setActivePinia(createPinia())
    eventBus.clear()
  })

  afterEach(() => {
    cleanupGuard?.()
    cleanupGuard = null
    useAuthStore().dispose()
    resetRepositories()
    eventBus.clear()
  })

  it('redirects unauthenticated users from /accounts and / to /login (AC-2)', async () => {
    configureRepositories({
      authRepository: new InMemoryAuthRepository({ initialUser: null }),
      onboardingSeeder: new InMemoryOnboardingSeeder(),
    })

    const { router, cleanup } = createTestRouter()
    cleanupGuard = cleanup

    await router.push('/accounts')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/accounts')

    await router.push('/')
    expect(router.currentRoute.value.name).toBe('login')
  })

  it('waits for async auth initialization before deciding redirect on deep link /budgets (Edge Case E1)', async () => {
    const existingUser: UserProfile = {
      uid: 'uid_restored',
      email: 'restored@uangku.app',
      displayName: 'Restored',
      currency: 'IDR',
      onboardingCompleted: true,
      createdAt: new Date(2026, 11, 8),
    }

    // Do not emit immediately — simulate Firebase restoring persisted session asynchronously
    const authRepo = new InMemoryAuthRepository({ autoEmitOnSubscribe: false })
    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: new InMemoryOnboardingSeeder(),
    })

    const { router, cleanup } = createTestRouter()
    cleanupGuard = cleanup

    const navPromise = router.push('/budgets')

    // Emit restored user after a microtask delay
    setTimeout(() => {
      authRepo.emitAuthState(existingUser)
    }, 10)

    await navPromise
    expect(router.currentRoute.value.name).toBe('budgets')
  })

  it('redirects authenticated users who have not completed onboarding to /onboarding', async () => {
    const newUser: UserProfile = {
      uid: 'uid_new',
      email: 'new@uangku.app',
      displayName: 'New User',
      currency: 'IDR',
      onboardingCompleted: false,
      createdAt: new Date(2026, 11, 8),
    }

    configureRepositories({
      authRepository: new InMemoryAuthRepository({ initialUser: newUser }),
      onboardingSeeder: new InMemoryOnboardingSeeder(),
    })

    const { router, cleanup } = createTestRouter()
    cleanupGuard = cleanup

    await router.push('/')
    expect(router.currentRoute.value.name).toBe('onboarding')
  })

  it('redirects authenticated onboarded users away from /login and /onboarding to dashboard', async () => {
    const onboardedUser: UserProfile = {
      uid: 'uid_ready',
      email: 'ready@uangku.app',
      displayName: 'Ready User',
      currency: 'IDR',
      onboardingCompleted: true,
      createdAt: new Date(2026, 11, 8),
    }

    configureRepositories({
      authRepository: new InMemoryAuthRepository({ initialUser: onboardedUser }),
      onboardingSeeder: new InMemoryOnboardingSeeder(),
    })

    const { router, cleanup } = createTestRouter()
    cleanupGuard = cleanup

    await router.push('/login')
    expect(router.currentRoute.value.name).toBe('dashboard')

    await router.push('/onboarding')
    expect(router.currentRoute.value.name).toBe('dashboard')
  })

  it('redirects active tab to /login when auth:signed-out fires (Edge Case E4)', async () => {
    const user: UserProfile = {
      uid: 'uid_tab2',
      email: 'tab2@uangku.app',
      displayName: 'Tab 2',
      currency: 'IDR',
      onboardingCompleted: true,
      createdAt: new Date(2026, 11, 8),
    }

    const authRepo = new InMemoryAuthRepository({ initialUser: user })
    configureRepositories({
      authRepository: authRepo,
      onboardingSeeder: new InMemoryOnboardingSeeder(),
    })

    const { router, cleanup } = createTestRouter()
    cleanupGuard = cleanup

    await router.push('/budgets')
    expect(router.currentRoute.value.name).toBe('budgets')

    // Simulate logout from another tab
    authRepo.emitAuthState(null)
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(router.currentRoute.value.name).toBe('login')
  })
})
