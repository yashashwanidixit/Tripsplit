import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, linkWithCredential, linkWithPopup,
  onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'

interface AuthCtx {
  user: User | null
  loading: boolean
  name: string
  setName: (n: string) => void
  google: () => Promise<void>
  guest: (name: string) => Promise<void>
  emailSignIn: (email: string, pw: string) => Promise<void>
  emailSignUp: (name: string, email: string, pw: string) => Promise<void>
  logout: () => Promise<void>
  /** Change the display name on the auth profile. */
  rename: (name: string) => Promise<void>
  /** Turn a guest account into a real one, keeping the same user id (so trips stay). */
  linkGoogle: () => Promise<void>
  linkEmail: (email: string, pw: string) => Promise<void>
}

const Ctx = createContext<AuthCtx>(null as never)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [name, setNameState] = useState(localStorage.getItem('ts-name') ?? '')
  const [, bump] = useState(0) // re-render after the User object is mutated in place

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setLoading(false)
      }),
    [],
  )

  const setName = (n: string) => {
    setNameState(n)
    localStorage.setItem('ts-name', n)
  }

  const value: AuthCtx = {
    user,
    loading,
    name: name || user?.displayName || '',
    setName,
    google: async () => {
      await signInWithPopup(auth, new GoogleAuthProvider())
    },
    guest: async (n) => {
      setName(n)
      const cred = await signInAnonymously(auth)
      await updateProfile(cred.user, { displayName: n })
    },
    emailSignIn: async (email, pw) => {
      await signInWithEmailAndPassword(auth, email, pw)
    },
    emailSignUp: async (n, email, pw) => {
      setName(n)
      const cred = await createUserWithEmailAndPassword(auth, email, pw)
      await updateProfile(cred.user, { displayName: n })
    },
    logout: () => signOut(auth),
    rename: async (n) => {
      if (!auth.currentUser) return
      await updateProfile(auth.currentUser, { displayName: n })
      setName(n)
      bump((x) => x + 1)
    },
    linkGoogle: async () => {
      if (!auth.currentUser) return
      await linkWithPopup(auth.currentUser, new GoogleAuthProvider())
      await auth.currentUser.reload()
      bump((x) => x + 1)
    },
    linkEmail: async (email, pw) => {
      if (!auth.currentUser) return
      await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, pw))
      await auth.currentUser.reload()
      bump((x) => x + 1)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email.',
    'auth/email-already-in-use': 'That email already has an account. Try signing in.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/invalid-email': 'That email address is not valid.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/cancelled-popup-request': 'Sign-in was cancelled.',
    'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and retry.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase yet.',
    'auth/unauthorized-domain': 'This domain is not authorised in Firebase Auth settings.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/too-many-requests': 'Too many attempts. Wait a moment and retry.',
    'auth/credential-already-in-use': 'That account is already used by someone else. Sign out and sign in with it instead.',
    'auth/provider-already-linked': 'This account is already linked.',
    'auth/requires-recent-login': 'Please sign in again and retry.',
  }
  return map[code] ?? (e as Error)?.message ?? 'Something went wrong.'
}
