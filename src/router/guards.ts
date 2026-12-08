import type { NavigationGuardReturn, RouteLocationNormalized, Router } from 'vue-router'
import { eventBus } from '@/core/events/eventBus'
import { useAuthStore } from '@/modules/auth'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
    onboardingOnly?: boolean
    title?: string
  }
}

export async function authNavigationGuard(
  to: RouteLocationNormalized,
): Promise<NavigationGuardReturn> {
  const authStore = useAuthStore()

  // Edge Case E1: Wait for auth session restoration before evaluating redirect rules
  if (!authStore.isInitialized) {
    await authStore.init()
  }

  // Protected route without active session -> /login
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return {
      name: 'login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    }
  }

  // Guest-only route (/login, /register) while already authenticated
  if (to.meta.guestOnly && authStore.isAuthenticated) {
    if (authStore.needsOnboarding) {
      return { name: 'onboarding' }
    }
    return { name: 'dashboard' }
  }

  // Authenticated user who hasn't finished onboarding -> force /onboarding
  if (authStore.isAuthenticated && authStore.needsOnboarding && !to.meta.onboardingOnly) {
    return { name: 'onboarding' }
  }

  // Authenticated user who already completed onboarding trying to revisit /onboarding
  if (to.meta.onboardingOnly && authStore.isAuthenticated && !authStore.needsOnboarding) {
    return { name: 'dashboard' }
  }

  return true
}

/**
 * Installs route guard & cross-tab logout listener (Edge Case E4).
 */
export function registerAuthGuards(router: Router): () => void {
  router.beforeEach(authNavigationGuard)

  const unsubscribeSignedOut = eventBus.on('auth:signed-out', () => {
    const currentRoute = router.currentRoute.value
    if (currentRoute.meta.requiresAuth) {
      void router.replace({ name: 'login' })
    }
  })

  return unsubscribeSignedOut
}
