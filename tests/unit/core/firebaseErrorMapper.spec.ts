import { describe, expect, it } from 'vitest'
import { AppError } from '@/core/errors/AppError'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'

describe('firebaseErrorMapper', () => {
  it('returns existing AppError untouched', () => {
    const existing = new AppError('VALIDATION_ERROR', 'Pesan kustom')
    expect(mapFirebaseError(existing)).toBe(existing)
  })

  it('maps auth/popup-closed-by-user to AUTH_CANCELLED (Edge Case E2)', () => {
    const mapped = mapFirebaseError({ code: 'auth/popup-closed-by-user' })
    expect(mapped).toBeInstanceOf(AppError)
    expect(mapped.code).toBe('AUTH_CANCELLED')
    expect(mapped.userMessage).toContain('dibatalkan')
  })

  it('maps invalid credential errors to friendly Indonesian message', () => {
    expect(mapFirebaseError({ code: 'auth/invalid-credential' }).code).toBe(
      'AUTH_INVALID_CREDENTIALS',
    )
    expect(mapFirebaseError({ code: 'auth/wrong-password' }).userMessage).toBe(
      'Email atau password salah.',
    )
    expect(mapFirebaseError({ code: 'auth/user-not-found' }).userMessage).toBe(
      'Email atau password salah.',
    )
  })

  it('maps email-already-in-use, weak-password, network, and permission-denied errors', () => {
    expect(mapFirebaseError({ code: 'auth/email-already-in-use' }).code).toBe('AUTH_EMAIL_IN_USE')
    expect(mapFirebaseError({ code: 'auth/weak-password' }).code).toBe('AUTH_WEAK_PASSWORD')
    expect(mapFirebaseError({ code: 'auth/network-request-failed' }).code).toBe('NETWORK_ERROR')
    expect(mapFirebaseError({ code: 'permission-denied' }).code).toBe('PERMISSION_DENIED')
  })

  it('falls back to UNKNOWN_ERROR for unmapped errors', () => {
    const mapped = mapFirebaseError(new Error('raw internal error'))
    expect(mapped.code).toBe('UNKNOWN_ERROR')
    expect(mapped.userMessage).not.toContain('raw internal error')
  })
})
