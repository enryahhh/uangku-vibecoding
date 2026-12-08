import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth'
import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { mapFirebaseError } from '@/core/errors/firebaseErrorMapper'
import { getFirebaseAuth, getFirestoreDb } from '@/core/firebase/client'
import type { IAuthRepository } from '../domain/auth.repository'
import type {
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from '../domain/auth.types'

interface FirestoreUserDoc {
  email?: string
  displayName?: string
  currency?: 'IDR'
  onboardingCompleted?: boolean
  createdAt?: Timestamp | Date
}

function toDate(value: Timestamp | Date | undefined): Date {
  if (value instanceof Timestamp) {
    return value.toDate()
  }
  if (value instanceof Date) {
    return value
  }
  return new Date()
}

export class FirebaseAuthRepository implements IAuthRepository {
  private async ensureUserProfile(
    fbUser: FirebaseUser,
    fallbackDisplayName?: string,
  ): Promise<UserProfile> {
    const db = getFirestoreDb()
    const userRef = doc(db, 'users', fbUser.uid)
    const snapshot = await getDoc(userRef)

    if (snapshot.exists()) {
      const data = snapshot.data() as FirestoreUserDoc
      return {
        uid: fbUser.uid,
        email: data.email ?? fbUser.email ?? '',
        displayName:
          data.displayName ?? fbUser.displayName ?? fallbackDisplayName ?? 'Pengguna UangKu',
        currency: 'IDR',
        onboardingCompleted: Boolean(data.onboardingCompleted),
        createdAt: toDate(data.createdAt),
      }
    }

    const displayName =
      fallbackDisplayName?.trim() ||
      fbUser.displayName?.trim() ||
      fbUser.email?.split('@')[0] ||
      'Pengguna UangKu'

    const profilePayload = {
      email: fbUser.email ?? '',
      displayName,
      currency: 'IDR' as const,
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }

    await setDoc(userRef, profilePayload, { merge: true })

    return {
      uid: fbUser.uid,
      email: profilePayload.email,
      displayName: profilePayload.displayName,
      currency: 'IDR',
      onboardingCompleted: false,
      createdAt: new Date(),
    }
  }

  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void {
    const auth = getFirebaseAuth()
    return firebaseOnAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        callback(null)
        return
      }
      try {
        const profile = await this.ensureUserProfile(fbUser)
        callback(profile)
      } catch {
        // Fallback minimal profile if Firestore read temporarily fails offline
        callback({
          uid: fbUser.uid,
          email: fbUser.email ?? '',
          displayName: fbUser.displayName ?? fbUser.email?.split('@')[0] ?? 'Pengguna UangKu',
          currency: 'IDR',
          onboardingCompleted: false,
          createdAt: new Date(),
        })
      }
    })
  }

  async loginWithEmail(creds: LoginCredentials): Promise<UserProfile> {
    try {
      const auth = getFirebaseAuth()
      const result = await signInWithEmailAndPassword(auth, creds.email.trim(), creds.password)
      return await this.ensureUserProfile(result.user)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async registerWithEmail(creds: RegisterCredentials): Promise<UserProfile> {
    try {
      const auth = getFirebaseAuth()
      const trimmedName = creds.displayName.trim()
      const result = await createUserWithEmailAndPassword(
        auth,
        creds.email.trim(),
        creds.password,
      )
      if (trimmedName) {
        await updateProfile(result.user, { displayName: trimmedName })
      }
      return await this.ensureUserProfile(result.user, trimmedName)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async loginWithGoogle(): Promise<UserProfile> {
    try {
      const auth = getFirebaseAuth()
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      const result = await signInWithPopup(auth, provider)
      return await this.ensureUserProfile(result.user)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async logout(): Promise<void> {
    try {
      const auth = getFirebaseAuth()
      await signOut(auth)
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }

  async markOnboardingCompleted(uid: string): Promise<void> {
    try {
      const db = getFirestoreDb()
      const userRef = doc(db, 'users', uid)
      await setDoc(
        userRef,
        {
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      )
    } catch (error) {
      throw mapFirebaseError(error)
    }
  }
}
