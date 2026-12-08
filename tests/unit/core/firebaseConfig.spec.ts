import { describe, expect, it } from 'vitest'
import { AppError } from '@/core/errors/AppError'
import { isFirebaseConfigured, readFirebaseConfigFromEnv } from '@/core/firebase/client'

describe('Firebase env configuration validation (Edge Case E5)', () => {
  const validEnv = {
    VITE_FIREBASE_API_KEY: 'AIzaSyTestKey123',
    VITE_FIREBASE_AUTH_DOMAIN: 'uangku-dev.firebaseapp.com',
    VITE_FIREBASE_PROJECT_ID: 'uangku-dev',
    VITE_FIREBASE_STORAGE_BUCKET: 'uangku-dev.firebasestorage.app',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
    VITE_FIREBASE_APP_ID: '1:1234567890:web:abcdef',
  }

  it('parses complete Firebase env configuration', () => {
    const config = readFirebaseConfigFromEnv(validEnv)
    expect(config.projectId).toBe('uangku-dev')
    expect(isFirebaseConfigured(validEnv)).toBe(true)
  })

  it('throws clear CONFIG_MISSING AppError when env vars are missing or placeholders', () => {
    expect(() => readFirebaseConfigFromEnv({})).toThrowError(AppError)
    try {
      readFirebaseConfigFromEnv({
        ...validEnv,
        VITE_FIREBASE_API_KEY: 'your-api-key',
      })
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      const appErr = err as AppError
      expect(appErr.code).toBe('CONFIG_MISSING')
      expect(appErr.userMessage).toContain('VITE_FIREBASE_API_KEY')
    }

    expect(isFirebaseConfigured({})).toBe(false)
  })
})
