# Architecture

Trip Split is a single-page app (React, TypeScript, Vite) that talks directly to Firebase. There is no custom server: authorisation is enforced by Firestore security rules, and everything that touches money is a pure function in the browser.

```
Browser
  ├── React app ─────────────────────────────── src/
  │     pages/        route-level screens (lazy loaded)
  │     components/   trip tabs, forms, charts, dialogs, UI kit
  │     shell/        live summaries of the user's trips (sidebar, home)
  │     lib/          pure logic + the one data-access file (db.ts)
  ├── Service worker ──────────────────────────── public/sw.js   (app shell offline)
  └── IndexedDB cache ─────────────────────────── Firestore persistent cache
        │
        ▼
Firebase:  Authentication  ·  Cloud Firestore (+ security rules)  ·  Hosting (+ headers)
```

## Layers and the rule that keeps them clean

1. **`src/lib/*.ts` (pure logic).** Money, splitting, eligibility, balances, settlement, timeline, breakdown, merge, payments, UPI, activity, explore, ordering, dates. No React, no Firebase imports (except `db.ts`, `profile.ts`, `demo.ts`). Every function takes data and returns data, so each can be tested exhaustively and reasoned about alone.
2. **`src/lib/db.ts` (data access).** The only file that reads and writes trip data. Components never import Firestore directly. This is why UI tests can replace one module to run without a network.
3. **`src/components`, `src/pages` (UI).** Read live data from React context (`TripCtx`, `MyTripsProvider`) and call `db.ts` functions. They never compute money themselves; they call `lib/`.

## Why money is safe

- Amounts are **integers in the smallest unit** (paise or cents) from input to storage to display. Text is parsed by regular expression, never by `parseFloat`.
- Shares are stored on each expense when it is saved, so later changes to membership cannot rewrite history.
- Balances are always recomputed from stored shares: `payer + amount`, `each person - their share`. They sum to zero by construction, and property tests check it on thousands of random trips.
- Settlement is an exact search (bitmask over zero-sum groups, up to 16 people), with a greedy fallback that is still correct. A test compares it to an independent brute force.
- No LLM and no external API ever touches an amount. The only network calls the UI makes are OpenStreetMap (place lookup, tiles), Wikipedia and Wikivoyage (stop information), all display-only.

## Concurrency model (two people editing at once)

- Reads are live (`onSnapshot`), so people see each other's changes immediately.
- Each expense and stop has a revision number. An edit runs in a transaction: if the revision is unchanged it is written; if someone saved first, the two edits are merged per field group (`lib/merge.ts`) and only a clash on the same field is refused.
- Stop order uses fractional positions (`lib/order.ts`), so inserting a stop touches exactly one document and two people inserting at the same time cannot overwrite each other.

## Loading strategy

- `firebase.ts` (auth only) is the first thing loaded. `firestore.ts` (the database and its cache) is loaded after sign-in, so the landing page does not pay for it.
- Each page is its own chunk. Charts, the map and the QR library are loaded only when their screen or panel opens.
- Hashed asset files are cached for a year (`immutable`). The service worker caches the app shell for offline use.

## Data model

```
trips/{tripId}                  name, origin, destination, dates, currency, status, joinCode, createdBy
trips/{tripId}/members/{id}     name, role, joinedAt, leftAt, uid (null if no account), photo?, upi?
trips/{tripId}/stops/{id}       name, order, arrival, departure, nights, notes, lat/lng, modeToNext, rev
trips/{tripId}/expenses/{id}    title, amount, category, date, paidBy, splitType, shares{memberId: minor}, fixed, overrides[], rev
trips/{tripId}/payments/{key}   settlement payments marked as paid
joinCodes/{code}                tripId, tripName
users/{uid}                     photo?, upi?
users/{uid}/trips/{tripId}      the user's list of trips
```

## Testing map

| What | Where | Run with |
|---|---|---|
| Pure logic, randomised properties, edge cases | `tests/*.test.ts` | `npm test` |
| UI components and screens with a fake data layer | `tests/*.test.tsx` | `npm test` |
| Security rules attacked in the emulator | `tests/rules.spec.ts` | `npm run test:rules` |
| Whole app in Chrome: flows, two users, offline, CSP headers, accessibility audit | `tests/e2e/*.e2e.ts` | `npm run test:e2e` |
