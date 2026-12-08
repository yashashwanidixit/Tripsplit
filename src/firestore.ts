import { connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { app, useEmulators } from './firebase'

/**
 * Trip data is cached in the browser (IndexedDB), shared across tabs. A trip you opened before still opens
 * when you are offline or on a weak connection, and repeat visits read less from the server.
 * If the browser blocks IndexedDB (private mode, old browser) it falls back to the default in-memory cache.
 *
 * This module is kept separate from firebase.ts so the landing page, which needs no database, never downloads it.
 */
function createDb() {
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  } catch {
    return getFirestore(app)
  }
}

export const db = createDb()

if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080)
