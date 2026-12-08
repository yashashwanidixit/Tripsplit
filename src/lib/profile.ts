import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from '../firestore'

export interface Profile {
  photo: string | null
  upi: string | null
}

/** Live copy of the signed-in user's own profile document. Optional data: errors resolve to an empty profile. */
export function watchProfile(uid: string, cb: (p: Profile) => void) {
  return onSnapshot(
    doc(db, 'users', uid),
    (s) => cb({ photo: (s.data()?.photo as string | null | undefined) ?? null, upi: (s.data()?.upi as string | null | undefined) ?? null }),
    () => cb({ photo: null, upi: null }),
  )
}

/** Merge one or more fields into the profile document without touching the others. */
export const saveProfile = (uid: string, patch: Partial<Profile>) => setDoc(doc(db, 'users', uid), patch, { merge: true })
