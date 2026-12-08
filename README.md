# TripSplit

Collaborative group trip planner with multi-stop routes, live shared expenses, late-joiner/early-leaver handling, and a minimum-payments settlement.

Built for the GDG IIT Patna x Hack2Skill "TripSplit" problem statement (`TripSplit_PromptWarsPS_GDG.pdf`).

- **Live site:** `https://<your-project>.web.app` (fill in after deploying)
- **Repo:** `<your GitHub URL>`
- **Demo trip:** sign in (or "Continue as guest") and press **Load demo trip** on the home screen. It creates the problem statement's Rajasthan scenario, including Neha joining on Day 4.

## Screenshots

Landing page and mobile app screens:

| Landing (desktop) | Landing (mobile) |
|---|---|
| ![Landing desktop](docs/screenshots/00-landing-d.png) | ![Landing mobile](docs/screenshots/00-landing-m.png) |

Mobile (the primary target):

| Expenses | Add or edit expense | Route and map |
|---|---|---|
| ![Expenses](docs/screenshots/03-expenses-m.png) | ![Expense form](docs/screenshots/03b-expense-form-m.png) | ![Route](docs/screenshots/04-route-m.png) |

| Balances | People and invites | Closed trip summary |
|---|---|---|
| ![Balances](docs/screenshots/05-balances-m.png) | ![People](docs/screenshots/06-people-m.png) | ![Summary](docs/screenshots/07-summary-m.png) |

| Profile |
|---|
| ![Profile](docs/screenshots/08-profile-m.png) |

Desktop:

| Sign in | Balances | Summary |
|---|---|---|
| ![Sign in](docs/screenshots/01-login-d.png) | ![Balances](docs/screenshots/05-balances-d.png) | ![Summary](docs/screenshots/07-summary-d.png) |

## Features

### Core (Section 4 of the problem statement)

- **Landing page:** signed-out visitors see a product page (hero with a sample trip, features, late-joiner and debt-simplification examples, how it works, FAQ). Sign-in is on its own page, `/login`, and `/login?mode=up` opens sign-up.
- **Trips and groups:** create a trip (name, origin, destination, dates, base currency). Invite by link or 6-character join code. Join time is recorded. Members can be marked as left from a chosen day. Roles: Admin and Member. Several admins are allowed, and the last admin cannot be demoted or removed.
- **Profile:** tap your avatar in the header to change your display name (it updates in every trip you are in), see how you are signed in, and sign out. Guests can link a Google or email account from there and keep all their trips, since the user id does not change.
- **Real-time sync:** all data is read through Firestore listeners, so a change by one person shows up on everyone's screen within a moment, no refresh needed.
- **Route planning:** origin, destination and any number of intermediate stops. Add a stop at any position (including between two existing stops), edit, delete, and reorder with up/down. Each journey between consecutive stops has its own travel mode (car/cab, bus, train, flight, bike/two-wheeler, walking). Each stop has planned arrival/departure, nights of stay, and notes.
- **Expenses:** title, amount, category (stay, food, transport, activities, shopping, other), date, one payer, and the people it is split among. Split types: equal and exact amounts. Fixed/pre-booked costs can be entered up front and flagged.
- **Late joiner / early leaver rule** (see below), with an admin override.
- **Rounding:** all money is integer minor units (paise/cents). Shares always add up to the total exactly.
- **Live balances:** each person's running net balance, plus the settlement you would get if the trip ended now.
- **End-of-trip analysis** (Summary tab, final once the admin closes the trip): total and per-person spend, category pie chart, day-wise bar chart, paid vs. consumed per person, and the settlement plan.
- **Frontend:** mobile-first responsive layout with a bottom tab bar on phones and top tabs on desktop, one consistent design system (colour tokens, Inter typeface, Lucide icons, no emoji), loading skeletons, empty states, error banners, toasts, and in-app confirmation dialogs for destructive actions.

### Extras

1. **Exact minimum-transaction settlement** (bitmask DP, not just greedy). Circular debts cancel out entirely.
2. **Route map** (Leaflet + OpenStreetMap, no API key). Stops are geocoded with the free Nominatim service. If it fails, the app keeps working without a map pin.
3. **Estimated travel distance and time** between stops for the chosen mode (straight-line distance with a detour factor, labelled as an estimate).
4. **Conflict protection for concurrent edits.** Expense and stop edits carry a revision number checked in a transaction. If two people edit the same item, the second save is rejected with a clear message instead of silently overwriting. Stop order uses fractional indexes, so two people inserting or moving stops at the same time never clobber each other.
5. **Demo trip loader** that recreates the sample scenario in one tap.
6. **Share and export:** copy or WhatsApp the settlement, export all expenses as CSV, print or save as PDF.
7. **Invite management:** copy link, WhatsApp share, admin can reset the invite code.
8. **Add people without accounts** (admin adds a name and join date).
9. **Offline banner** when the connection drops.
10. **Guest sign-in** so evaluators can try it without creating an account.
11. **Installable on phones (PWA).** Web manifest, app icons and a service worker. "Add to Home Screen" gives a full-screen app, and the app shell opens offline. See "Install on a phone" below.

No LLM is used. All money logic is deterministic code covered by unit tests.

## How the logic works

### Late joiner / early leaver

Eligibility is evaluated by **calendar day** (`src/lib/eligibility.ts`). A member is eligible for an expense dated `D` when:

- their join day is on or before `D`, and
- they have not left, or their last day is on or after `D`.

People who join on or before the trip's first day count as present from the beginning, so pre-trip bookings (hotels, tickets) include them.

In the expense form, the "split among" list is pre-selected with eligible people for the chosen date. Changing the date re-selects. Ineligible people are shown with a "joined 4 Dec" / "left 3 Dec" chip and are locked for ordinary members. **Admins can tick them anyway**, which is the explicit-include override (stored in the expense's `overrides`).

Example from the problem statement: Neha joins Day 4. The Jaipur hotel and the Day 2 dinner are dated earlier, so she is not in their split. The Day 4 scooter rental includes her. A unit test covers this scenario.

### Splitting and rounding

- Everything is an integer in minor units. Input like `2,400.50` is parsed as text into `240050`. There are no floats in money paths.
- **Equal:** each person gets `floor(total / n)`. The leftover units (`total mod n`) go one each to different people. The starting person rotates by a hash of the title and date, so the extra paisa does not always land on the same person. The shares always sum to the total.
- **Exact:** amounts must add up to the total; the form shows the running sum and offers "Fill equally".
- Shares are stored on each expense when saved, so later changes to members never rewrite history.

### Balances

For each expense, the payer is credited the full amount and every person in the split is debited their share. A payer who is also in the split is therefore only owed the others' shares. Net balances always sum to zero.

### Settlement (debt simplification)

Minimising payments is the same as splitting the people with non-zero balances into as many groups as possible where each group sums to zero. A group of `k` people needs `k - 1` payments, so total payments = people - groups. `src/lib/settle.ts` finds the best grouping exactly with a bitmask DP (up to 16 people with non-zero balance), then settles each group greedily (largest debtor pays largest creditor). Above 16 such people it falls back to plain greedy, which is always correct but not always minimal. Circular debts (A to B to C to A) net to zero and produce no payments.

## Tech stack

- React 18, TypeScript, Vite, React Router
- Firebase Authentication (Google, email/password, anonymous) and Cloud Firestore (real-time database)
- Recharts for charts, Leaflet + OpenStreetMap for the map, Lucide icons, Inter typeface (`@fontsource-variable/inter`)
- Vitest for unit tests, Firebase emulator for security-rules tests
- Hosting: Firebase Hosting (a `vercel.json` is also included)

Open-source libraries are used as declared above. No boilerplate template was used.

## Data model

```
trips/{tripId}                  name, origin, destination, dates, currency, status, joinCode, createdBy
trips/{tripId}/members/{id}     name, role, joinedAt, leftAt, uid (null if no account)
trips/{tripId}/stops/{id}       name, order (fractional), arrival, departure, nights, notes, lat/lng, modeToNext, rev
trips/{tripId}/expenses/{id}    title, amount, category, date, paidBy, splitType, shares{memberId: minor}, fixed, overrides[], rev
joinCodes/{code}                tripId, tripName   (readable by key only, never listable)
users/{uid}/trips/{tripId}      the user's list of trips
```

`firestore.rules` enforces: only members read a trip; members may edit only their own `name` and `leftAt` on their member record; joining needs a valid code; only admins change trip settings, close the trip, or manage members; members write stops and expenses only while the trip is open; amounts must be positive integers.

## Install on a phone

TripSplit is a progressive web app, so there is nothing to download from a store:

- **Android (Chrome):** open the live URL, menu, **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open the live URL, Share, **Add to Home Screen**.

The service worker (`public/sw.js`) caches only the app's own files. Trip data always comes live from Firestore, and Firebase traffic is never cached.

A native Android or iOS build is possible by wrapping `dist/` with Capacitor (`npx cap add android`). Google sign-in inside a native WebView needs the `@capacitor-firebase/authentication` plugin. Email and guest sign-in work unchanged. This is not set up in this repo.

## Local setup

Requirements: Node 20+ (tested on 22).

```bash
npm install
cp .env.example .env      # then fill in values (see "Firebase setup")
npm run dev               # http://localhost:5173
```

Commands:

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm test` | Unit tests for splitting, eligibility, balances, settlement |
| `npm run test:rules` | Security-rules tests against the Firestore emulator (needs Java) |
| `npm run emulators` | Local Auth and Firestore emulators |

### Try it without a Firebase project (emulators)

```bash
npm run emulators                       # terminal 1 (needs Java 11+)
VITE_USE_EMULATORS=true npm run dev     # terminal 2
```

Use "Continue as guest" to sign in. Data lives only in the emulator.

## Environment variables

Copy `.env.example` to `.env`. All are from your Firebase web app config.

| Variable | Where to find it |
|---|---|
| `VITE_FIREBASE_API_KEY` | Project settings > Your apps > Web app > `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |
| `VITE_USE_EMULATORS` | Optional. `true` to use local emulators |

A Firebase web `apiKey` identifies the project and is not a secret. Real access control comes from the security rules in `firestore.rules` and the authorised-domains list. `.env` is git-ignored. Nothing secret is committed.

---

## Deployment guide (Firebase, step by step)

### 1. Create the Firebase project

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Add project**, name it (for example `tripsplit-yourname`). Google Analytics can be off.

### 2. Register the web app and copy the config

1. In the project, click the **`</>` Web** icon on the overview page.
2. Give it a nickname, tick **Also set up Firebase Hosting** (optional here), and register.
3. Copy the `firebaseConfig` values into your local `.env` using the table above.

### 3. Enable the database

1. **Build > Firestore Database > Create database**.
2. Choose **Standard edition** (Enterprise is not needed). Choose a location close to your users (for India, `asia-south1` Mumbai) and **production mode**. The rules are deployed in step 6.

### 4. Enable authentication

**Build > Authentication > Get started > Sign-in method.** Enable:

| Provider | Steps |
|---|---|
| **Google** | Click Google, toggle Enable, choose a public-facing project name and a support email, Save. |
| **Email/Password** | Click Email/Password, enable the first toggle (not "Email link"), Save. |
| **Anonymous** | Click Anonymous, Enable, Save. This powers "Continue as guest" for evaluators. |

### 5. Authorise your domains

**Authentication > Settings > Authorized domains.** `localhost` and `<project>.firebaseapp.com` / `<project>.web.app` are already there. If you deploy anywhere else (Vercel, Netlify, a custom domain), click **Add domain** and add it. Without this, Google sign-in fails with `auth/unauthorized-domain`.

### 6. Deploy Firestore rules and the site

```bash
npm install -g firebase-tools     # or use: npx firebase
firebase login
cp .firebaserc.example .firebaserc   # edit: put your project id
npm run build
firebase deploy --only firestore:rules,hosting
```

The CLI prints the live URL (`https://<project>.web.app`). Open it, press **Continue as guest**, and then **Load demo trip** to confirm everything works.

Always deploy the rules (`firestore:rules`). Without them the database is either locked or, in test mode, open to everyone.

### Alternative: host on Vercel or Netlify

Firestore and Auth still live in Firebase (steps 1 to 5 and `firebase deploy --only firestore:rules`). For the front-end:

1. Push the repo to GitHub.
2. Import it in Vercel (or Netlify). Framework: Vite. Build command `npm run build`, output `dist`.
3. Add the six `VITE_FIREBASE_*` variables in the project's Environment Variables settings.
4. Add the Vercel domain to Firebase **Authorized domains** (step 5).

`vercel.json` already contains the single-page-app rewrite.

### Push to GitHub

```bash
git add -A
git commit -m "TripSplit"
git branch -M main
git remote add origin https://github.com/<you>/tripsplit.git
git push -u origin main
```

Check that `.env` is not staged (`git status`). It is listed in `.gitignore`.

### Before the evaluators arrive

- Keep the Firebase project active until the evaluation end date. The free Spark plan is enough for this app.
- Open the live URL in a private window and walk through: sign in, load demo trip, add an expense, add a stop, close the trip.
- Optionally create your own demo trip with the sample scenario and keep it open.
- Record the 2-minute demo: create trip, invite someone (second browser), add a stop mid-route, late joiner, expenses, close trip, settlement.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Firebase is not configured" screen | `.env` is missing or you did not restart `npm run dev` after editing it. |
| `auth/operation-not-allowed` | Enable that provider in Authentication > Sign-in method. |
| `auth/unauthorized-domain` | Add the domain in Authentication > Settings > Authorized domains. |
| "Missing or insufficient permissions" | Deploy the rules: `firebase deploy --only firestore:rules`. |
| Google popup blocked | Allow popups for the site. |
| Map has no pins | Place lookup (Nominatim) failed or rate-limited. Edit the stop and save again later. The rest of the app is unaffected. |

## Limits and design notes

- Eligibility is per day, not per hour. A person joining at 3 pm on Day 4 is charged for all Day 4 expenses.
- Join codes are 6 characters from a 32-letter alphabet. Anyone with the code can join an open trip. Admins can reset the code. Close the trip or reset the code if a link leaks.
- Guest (anonymous) accounts are tied to one browser. Clearing site data loses access to that identity.
- Single base currency per trip. No exchange rates.
- Settlement is a plan. The app does not move money or record payments.
- Not tested live: Google sign-in (needs your Firebase project and domain). Guest sign-in, the security rules, the demo trip and all tabs were verified against the local emulators. Email sign-in was not exercised.

## Project layout

```
src/lib/        pure logic: money, split, eligibility, settle, analysis, order, dates, geocode
src/lib/db.ts   Firestore reads/writes and conflict checks
src/components/ tabs (Expenses, Route, Balances, People, Summary), map, UI kit
src/pages/      Login, Home, Join, Trip
tests/          unit tests and security-rules tests
public/         manifest, service worker, icons
firestore.rules security rules
```
