import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getAuthRepository, getOnboardingSeeder } from '@/core/di/repositories'
import { AppError, isAppError } from '@/core/errors/AppError'
import { eventBus } from '@/core/events/eventBus'
import type {
  InitialAccountInput,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from '../domain/auth.types'

function normalizeError(err: unknown): AppError {
  if (isAppError(err)) {
    return err
  }
  return new AppError(
    'UNKNOWN_ERROR',
    'Terjadi kesalahan pada autentikasi. Silakan coba lagi.',
    err,
  )
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserProfile | null>(null)
  const isInitialized = ref(false)
  const isLoading = ref(false)
  const error = ref<AppError | null>(null)
  const configError = ref<AppError | null>(null)

  let unsubscribeAuth: (() => void) | null = null
  let initPromise: Promise<void> | null = null
  let activeSessionUid: string | null = null

  const isAuthenticated = computed(() => user.value !== null)
  const uid = computed(() => user.value?.uid ?? null)
  const needsOnboarding = computed(
    () => user.value !== null && !user.value.onboardingCompleted,
  )

  function clearError(): void {
    error.value = null
  }

  function syncSessionEvents(nextUser: UserProfile | null): void {
    if (nextUser) {
      if (activeSessionUid !== nextUser.uid) {
        activeSessionUid = nextUser.uid
        eventBus.emit('auth:signed-in', { uid: nextUser.uid })
      }
      return
    }

    if (activeSessionUid !== null) {
      activeSessionUid = null
      eventBus.emit('auth:signed-out')
    }
  }

  function init(): Promise<void> {
    if (isInitialized.value) {
      return Promise.resolve()
    }
    if (initPromise) {
      return initPromise
    }

    initPromise = new Promise<void>((resolve) => {
      try {
        const authRepo = getAuthRepository()
        unsubscribeAuth = authRepo.onAuthStateChanged((nextUser) => {
          user.value = nextUser
          syncSessionEvents(nextUser)

          if (!isInitialized.value) {
            isInitialized.value = true
            resolve()
          }
        })
      } catch (err) {
        const appErr = normalizeError(err)
        if (appErr.code === 'CONFIG_MISSING') {
          configError.value = appErr
        } else {
          error.value = appErr
        }
        isInitialized.value = true
        resolve()
      }
    })

    return initPromise
  }

  async function loginWithEmail(creds: LoginCredentials): Promise<UserProfile> {
    clearError()
    isLoading.value = true
    try {
      const authRepo = getAuthRepository()
      const seeder = getOnboardingSeeder()
      const profile = await authRepo.loginWithEmail(creds)
      if (!profile.onboardingCompleted) {
        await seeder.seedDefaultsIfNeeded(profile.uid)
      }
      user.value = profile
      isInitialized.value = true
      syncSessionEvents(profile)
      return profile
    } catch (err) {
      const appErr = normalizeError(err)
      error.value = appErr
      throw appErr
    } finally {
      isLoading.value = false
    }
  }

  async function registerWithEmail(creds: RegisterCredentials): Promise<UserProfile> {
    clearError()
    if (!creds.displayName.trim()) {
      const validationErr = new AppError('VALIDATION_ERROR', 'Nama lengkap wajib diisi.')
      error.value = validationErr
      throw validationErr
    }
    if (creds.password.length < 6) {
      const validationErr = new AppError(
        'AUTH_WEAK_PASSWORD',
        'Password minimal terdiri dari 6 karakter.',
      )
      error.value = validationErr
      throw validationErr
    }

    isLoading.value = true
    try {
      const authRepo = getAuthRepository()
      const seeder = getOnboardingSeeder()
      const profile = await authRepo.registerWithEmail(creds)
      await seeder.seedDefaultsIfNeeded(profile.uid)
      user.value = profile
      isInitialized.value = true
      syncSessionEvents(profile)
      return profile
    } catch (err) {
      const appErr = normalizeError(err)
      error.value = appErr
      throw appErr
    } finally {
      isLoading.value = false
    }
  }

  async function loginWithGoogle(): Promise<UserProfile | null> {
    clearError()
    isLoading.value = true
    try {
      const authRepo = getAuthRepository()
      const seeder = getOnboardingSeeder()
      const profile = await authRepo.loginWithGoogle()
      if (!profile.onboardingCompleted) {
        await seeder.seedDefaultsIfNeeded(profile.uid)
      }
      user.value = profile
      isInitialized.value = true
      syncSessionEvents(profile)
      return profile
    } catch (err) {
      const appErr = normalizeError(err)
      // Edge Case E2: Popup ditutup oleh user — jangan tampilkan error merah menakutkan
      if (appErr.code === 'AUTH_CANCELLED') {
        return null
      }
      error.value = appErr
      throw appErr
    } finally {
      isLoading.value = false
    }
  }

  async function ensureOnboardingSeeded(): Promise<void> {
    if (!user.value) return
    const seeder = getOnboardingSeeder()
    await seeder.seedDefaultsIfNeeded(user.value.uid)
  }

  async function completeOnboarding(initialAccount?: InitialAccountInput): Promise<void> {
    clearError()
    if (!user.value) {
      throw new AppError('AUTH_UNAUTHORIZED', 'Sesi pengguna tidak ditemukan. Silakan masuk kembali.')
    }

    isLoading.value = true
    try {
      const authRepo = getAuthRepository()
      const seeder = getOnboardingSeeder()
      const currentUid = user.value.uid

      await seeder.seedDefaultsIfNeeded(currentUid)
      if (initialAccount) {
        await seeder.createInitialAccount(currentUid, initialAccount)
      }
      await authRepo.markOnboardingCompleted(currentUid)
      user.value = {
        ...user.value,
        onboardingCompleted: true,
      }
    } catch (err) {
      const appErr = normalizeError(err)
      error.value = appErr
      throw appErr
    } finally {
      isLoading.value = false
    }
  }

  async function logout(): Promise<void> {
    clearError()
    isLoading.value = true
    try {
      const authRepo = getAuthRepository()
      await authRepo.logout()
      user.value = null
      syncSessionEvents(null)
    } catch (err) {
      const appErr = normalizeError(err)
      error.value = appErr
      throw appErr
    } finally {
      isLoading.value = false
    }
  }

  function dispose(): void {
    if (unsubscribeAuth) {
      unsubscribeAuth()
      unsubscribeAuth = null
    }
    initPromise = null
    activeSessionUid = null
    user.value = null
    isInitialized.value = false
    isLoading.value = false
    error.value = null
    configError.value = null
  }

  return {
    user,
    isInitialized,
    isLoading,
    error,
    configError,
    isAuthenticated,
    uid,
    needsOnboarding,
    clearError,
    init,
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    ensureOnboardingSeeded,
    completeOnboarding,
    logout,
    dispose,
  }
})
