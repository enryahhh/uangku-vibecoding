import { FirebaseError } from 'firebase/app'
import { AppError, isAppError } from '@/core/errors/AppError'

const FIREBASE_ERROR_MAP: Record<string, { code: AppError['code']; message: string }> = {
  'auth/popup-closed-by-user': {
    code: 'AUTH_CANCELLED',
    message: 'Login dengan Google dibatalkan.',
  },
  'auth/cancelled-popup-request': {
    code: 'AUTH_CANCELLED',
    message: 'Login dengan Google dibatalkan.',
  },
  'auth/popup-blocked': {
    code: 'AUTH_POPUP_BLOCKED',
    message: 'Popup login diblokir browser. Izinkan popup lalu coba lagi.',
  },
  'auth/invalid-credential': {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Email atau password salah.',
  },
  'auth/wrong-password': {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Email atau password salah.',
  },
  'auth/user-not-found': {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Email atau password salah.',
  },
  'auth/email-already-in-use': {
    code: 'AUTH_EMAIL_IN_USE',
    message: 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.',
  },
  'auth/weak-password': {
    code: 'AUTH_WEAK_PASSWORD',
    message: 'Password terlalu lemah. Gunakan minimal 6 karakter.',
  },
  'auth/invalid-email': {
    code: 'AUTH_INVALID_EMAIL',
    message: 'Format email tidak valid.',
  },
  'auth/too-many-requests': {
    code: 'AUTH_TOO_MANY_REQUESTS',
    message: 'Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.',
  },
  'auth/user-disabled': {
    code: 'AUTH_USER_DISABLED',
    message: 'Akun ini telah dinonaktifkan. Hubungi dukungan untuk bantuan.',
  },
  'auth/network-request-failed': {
    code: 'NETWORK_ERROR',
    message: 'Koneksi internet terganggu. Periksa jaringan Anda lalu coba lagi.',
  },
  unavailable: {
    code: 'NETWORK_ERROR',
    message: 'Layanan sedang tidak dapat dijangkau. Periksa koneksi internet Anda.',
  },
  'permission-denied': {
    code: 'PERMISSION_DENIED',
    message: 'Anda tidak memiliki izin untuk mengakses data ini.',
  },
  'not-found': {
    code: 'NOT_FOUND',
    message: 'Data yang diminta tidak ditemukan.',
  },
}

function extractFirebaseCode(error: unknown): string | null {
  if (error instanceof FirebaseError) {
    return error.code
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code
  }
  return null
}

export function mapFirebaseError(error: unknown): AppError {
  if (isAppError(error)) {
    return error
  }

  const firebaseCode = extractFirebaseCode(error)
  if (firebaseCode && firebaseCode in FIREBASE_ERROR_MAP) {
    const mapped = FIREBASE_ERROR_MAP[firebaseCode]!
    return new AppError(mapped.code, mapped.message, error)
  }

  return new AppError(
    'UNKNOWN_ERROR',
    'Terjadi kesalahan yang tidak terduga. Silakan coba lagi.',
    error,
  )
}
