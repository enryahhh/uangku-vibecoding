import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'
import { AppError } from '@/core/errors/AppError'

export interface FirebaseEnvConfig {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const

export function readFirebaseConfigFromEnv(
  env: Record<string, string | undefined> = import.meta.env,
): FirebaseEnvConfig {
  const missingKeys = REQUIRED_ENV_KEYS.filter((key) => {
    const value = env[key]
    return !value || value.trim().length === 0 || value.startsWith('your-')
  })

  if (missingKeys.length > 0) {
    throw new AppError(
      'CONFIG_MISSING',
      `Konfigurasi Firebase belum lengkap (${missingKeys.join(', ')}). Salin file .env.example menjadi .env.local lalu isi kredensial Firebase Anda.`,
    )
  }

  return {
    apiKey: env.VITE_FIREBASE_API_KEY!.trim(),
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN!.trim(),
    projectId: env.VITE_FIREBASE_PROJECT_ID!.trim(),
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET!.trim(),
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID!.trim(),
    appId: env.VITE_FIREBASE_APP_ID!.trim(),
  }
}

export function isFirebaseConfigured(
  env: Record<string, string | undefined> = import.meta.env,
): boolean {
  try {
    readFirebaseConfigFromEnv(env)
    return true
  } catch {
    return false
  }
}

let cachedApp: FirebaseApp | null = null
let cachedAuth: Auth | null = null
let cachedDb: Firestore | null = null

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp
  const config = readFirebaseConfigFromEnv()
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(config)
  return cachedApp
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp())
  }
  return cachedAuth
}

export function getFirestoreDb(): Firestore {
  if (!cachedDb) {
    cachedDb = getFirestore(getFirebaseApp())
  }
  return cachedDb
}
