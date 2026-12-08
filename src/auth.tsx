import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, linkWithCredential, linkWithPopup,
  onAuthStateChanged, sendPasswordResetEmail, signInAnonymously, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'

interface AuthCtx {
  user: User | null
  loading: boolean
  name: string
  setName: (n: string) => void
  /** The user's own profile picture (small JPEG data URL), or null. */
  photo: string | null
  /** Save (or clear with null) the profile picture on the user's own profile document. */
  savePhoto: (dataUrl: string | null) => Promise<void>
  /** The user's own UPI ID (name@bank) used for "Pay via UPI" links, or null. */
  upi: string | null
  saveUpi: (upi: string | null) => Promise<void>
  google: () => Promise<void>
  guest: (name: string) => Promise<void>
  emailSignIn: (email: string, pw: string) => Promise<void>
  emailSignUp: (name: string, email: string, pw: string) => Promise<void>
  /** Emails a link to set a new password. For an account made with Google, it lets the person add a password. */
  resetPassword: (email: string) => Promise<void>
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
  // Tagged with the uid it belongs to, so a different (or signed-out) user never sees a stale profile.
  const [profile, setProfile] = useState<{ uid: string; photo: string | null; upi: string | null } | null>(null)
  const [, bump] = useState(0) // re-render after the User object is mutated in place

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setLoading(false)
      }),
    [],
  )

  useEffect(() => {
    if (!user) return
    // The database code is downloaded only after sign-in, so the landing page stays light.
    let live = true
    let stop: (() => void) | undefined
    import('./lib/profile').then((m) => {
      if (!live) return
      stop = m.watchProfile(user.uid, (p) => setProfile({ uid: user.uid, ...p }))
    })
    return () => {
      live = false
      stop?.()
    }
  }, [user])

  const setName = (n: string) => {
    setNameState(n)
    localStorage.setItem('ts-name', n)
  }

  const mine = user && profile?.uid === user.uid ? profile : null
  const photo = mine?.photo ?? null
  const upi = mine?.upi ?? null

  const value: AuthCtx = {
    user,
    loading,
    name: name || user?.displayName || '',
    photo,
    savePhoto: async (dataUrl) => {
      if (!auth.currentUser) return
      await (await import('./lib/profile')).saveProfile(auth.currentUser.uid, { photo: dataUrl })
    },
    upi,
    saveUpi: async (value) => {
      if (!auth.currentUser) return
      await (await import('./lib/profile')).saveProfile(auth.currentUser.uid, { upi: value })
    },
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
    resetPassword: async (email) => {
      try {
        await sendPasswordResetEmail(auth, email.trim())
      } catch (e) {
        // Never reveal whether an email has an account: treat "no such user" like success.
        if ((e as { code?: string }).code !== 'auth/user-not-found') throw e
      }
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
    'auth/invalid-credential': 'Wrong email or password. If you signed up with Google, use "Continue with Google", or choose "Forgot password?" to add a password.',
    'auth/wrong-password': 'Wrong email or password. If you signed up with Google, use "Continue with Google", or choose "Forgot password?" to add a password.',
    'auth/user-not-found': 'No account with that email. Choose "Create one" to make an account.',
    'auth/email-already-in-use': 'That email already has an account, possibly through Google. Sign in, use "Continue with Google", or choose "Forgot password?".',
    'auth/missing-email': 'Enter your email address first.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/admin-restricted-operation': 'This sign-in method is turned off for this project. Enable it in Firebase Authentication.',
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
