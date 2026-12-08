# Trip Split

Plan a multi-stop group trip together, track shared expenses as it happens, and settle up with the **fewest possible payments**. Late joiners and early leavers are only charged for the days they were actually there.

Built for the GDG IIT Patna x Hack2Skill "TripSplit" problem statement (`TripSplit_PromptWarsPS_GDG.pdf`). The app itself is branded **Trip Split**.

- **Live site:** https://tripsplit-yashashwani.web.app
- **Try it in one click (no sign-up):** https://tripsplit-yashashwani.web.app/demo. It signs you in as a guest and builds your own private copy of the problem statement's Rajasthan trip, including Neha joining on Day 4, with expenses, a route and a settlement ready to explore.
- **Source:** `<your GitHub URL>`

## Screenshots

**Desktop**

| Home | Expenses |
|---|---|
| ![Home](docs/screenshots/02-home-d.png) | ![Expenses](docs/screenshots/03-expenses-d.png) |

| Route and map | Settlement, UPI and charts |
|---|---|
| ![Route](docs/screenshots/04-route-d.png) | ![Summary](docs/screenshots/07-summary-d.png) |

**Phone** (installable as an app)

| Landing | Expenses | Route | Summary |
|---|---|---|---|
| ![Landing](docs/screenshots/00-landing-m.png) | ![Expenses](docs/screenshots/03-expenses-m.png) | ![Route](docs/screenshots/04-route-m.png) | ![Summary](docs/screenshots/07-summary-m.png) |

## How it scores against the judging criteria

| Criterion | What is in this repo, and how to check it |
|---|---|
| **Problem statement alignment** | Every requirement in sections 4.1 to 4.7, every edge case in section 5 (each has its own automated test, named after the table row) and the section 9 sample scenario, plus the section 6 extras: places to visit and local food per stop, route on a map, travel-time estimates. See [Requirement coverage](#requirement-coverage). |
| **Code quality** | Strict TypeScript, ESLint with React Hooks and accessibility rules (zero findings), all money and split logic in small pure modules under `src/lib/`, one data-access file (`db.ts`) that components never bypass, forms split into their own files, an error boundary, route-level code splitting, an `.editorconfig`, Dependabot, and CI that runs every check on every push. `npm run check` runs typecheck, lint, tests and build. Layering and design are written up in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). |
| **Security** | Firestore rules that check the shape of every write (types, lengths, allowed values, amount limits), join codes that cannot be listed, role checks, and an enforced Content-Security-Policy with the other standard security headers. 17 rule tests attack the rules from the outside, `npm audit --omit=dev` reports **0 vulnerabilities**, and [`SECURITY.md`](SECURITY.md) gives the threat model including what is deliberately *not* protected. |
| **Efficiency** | Lighthouse on the production build behind Firebase Hosting's real headers: **Performance 90, Accessibility 100, Best Practices 100, SEO 100**. The landing page downloads about 324 KB of JavaScript (about 100 KB gzipped) and nothing for the database. Charts, map, QR and the database are separate chunks loaded only when needed. Trip data is cached on the device. See [Performance](#performance). |
| **Testing** | 126 unit, property and component tests (including a brute-force check that the settlement is provably minimal), 17 security-rules tests, and 70 browser tests that drive the production build with two simultaneous users. The pure logic folder has **98.7% line coverage**. See [Testing](#testing). |
| **Accessibility** | Every screen and dialog, on desktop and phone, is audited with the axe engine against WCAG 2.2 AA and passes with zero violations, and Lighthouse scores 100. Skip link, landmarks, focus trap in dialogs, labelled charts, keyboard operation, reduced-motion support. See [Accessibility](#accessibility). |

## Requirement coverage

### Core (section 4)

| Requirement | Where it is implemented |
|---|---|
| 4.1 Create a trip: name, origin, destination, dates, base currency | New trip dialog |
| 4.1 Invite by link or join code; join time recorded | People tab: code, link, WhatsApp share. The join time is stored on the member. |
| 4.1 Join any time; mark people as left from a given point | Joining records `joinedAt`; "Mark as left" takes a last day. |
| 4.1 Roles: Trip Admin and Member | Admins manage members, close and reopen the trip, reset the invite code. Enforced in the UI and in the security rules. |
| 4.1 Everyone sees the same data | Live listeners: a change appears on other devices without a refresh (real-time, not just refresh-based). |
| 4.2 Route with any number of stops; add, remove, edit, reorder, insert mid-route | Route tab. New stops get a position between their neighbours without touching any other stop. |
| 4.2 Travel mode per journey (car/cab, bus, train, flight, bike, walking) | One selector per leg, saved immediately. |
| 4.2 Per stop: arrival/departure date and time, duration of stay, notes | Stop dialog. |
| 4.3 Expense: title, amount, category, date, one payer, who it is split among | Expense form. Equal and exact splits. |
| 4.3 Late joiner rule; admin can include them explicitly; same for leavers | Details below. |
| 4.3 Fixed costs entered up front with the list of people who pay | "Fixed or pre-booked cost" flag on an expense. |
| 4.3 Rounding always adds up | Integer paise everywhere. Details below. |
| 4.4 Live balances | Balances tab, the trip header ("You get ₹7,870.91") and the side panel. |
| 4.5 Total cost and per-person spend | Summary tab. |
| 4.5 Category-wise breakdown with charts | Donut chart plus a list with percentages. |
| 4.5 Day-wise spending trend | Bar chart, plus a cumulative line. |
| 4.5 Who paid vs. who consumed | Table and chart, and every row opens to show the exact expenses behind it. |
| 4.5 Minimised settlement | Settlement plan (see below). |
| 4.6 Responsive, mobile-first, loading, empty and error states, quick entry | Phone layout with a bottom tab bar, skeletons, empty states, plain-language errors. |
| 4.7 Live deployment and public code | Firebase Hosting, this repository. |

### Edge cases (section 5): each has an automated test

| Scenario | Behaviour | Test |
|---|---|---|
| Person joins mid-trip | Not charged for earlier expenses unless an admin includes them | `tests/scenarios.test.ts`, `tests/e2e/scenarios.e2e.ts` |
| Person leaves early | Not charged after their last day | same |
| Expense split among only some people | Only those people are affected | same |
| Same person pays and is in the split | Their own share is not counted as owed to themselves | same |
| Amounts that do not divide evenly | Shares always add up exactly | `tests/properties.test.ts` (500 random cases) |
| Circular debts A to B to C to A | Cancelled completely | `tests/scenarios.test.ts`, `tests/e2e/scenarios.e2e.ts` |
| Two people editing at the same time | Real-time sync. Changes to different fields are both kept. A change to the same field is refused instead of overwriting | `tests/e2e/scenarios.e2e.ts` (two browsers at once) |
| New stop added between two stops | Order updates for everyone | `tests/e2e/scenarios.e2e.ts` |
| Travel mode changed between two stops | Saved, shown for that journey only, survives a reload | `tests/e2e/scenarios.e2e.ts` |

### Extra features

1. **One-click demo for evaluators** at `/demo`: guest sign-in plus a private copy of the sample trip, no sign-up.
2. **QR-code invites.** The People tab shows a QR code (drawn in the browser) that opens the join link, next to the code, copy button and WhatsApp share.
3. **Settlement tracking.** Each planned payment can be marked paid (and undone) by anyone in the trip, with a progress bar and who marked it. This is tracking only. Balances and the plan always come from the expenses.
4. **UPI pay links.** On INR trips, each payment to someone who saved a UPI ID has a **Pay via UPI** button that opens a `upi://pay` link in the phone's UPI app with payee, exact amount and note filled in. The amount is formatted from integer paise.
5. **Explore each stop.** Places to visit, nearby landmarks and local food from Wikipedia and Wikivoyage. No API key, no AI. Results are cached on the device, and a failure only shows a message.
6. **Route map and travel times.** Leaflet and OpenStreetMap, with estimated distance and time per leg for the chosen mode.
7. **Activity feed.** Joins, leaves, expenses, payments and closing, newest first. Built from timestamps already stored, so it writes nothing extra.
8. **Merge of simultaneous edits.** If two people edit one expense at once, the edits are merged field by field. Only a clash on the same field is refused, naming the field.
9. **Balance over time and spending over time charts.** Each person's running balance day by day, and cumulative spend.
10. **Expense search and category filter**, and a line on every expense saying what you owe or lent.
11. **Installable app (PWA) that works offline.** Add to Home Screen on Android and iPhone. A trip you have opened before opens with no connection, and an expense added offline syncs when you are back.
12. **Profile**: photo (shrunk to a few KB on your device before saving), display name that updates in every trip, UPI ID, and upgrading a guest account to Google or email without losing trips.
13. **Dashboard layout** with a trips sidebar, a home page with stats and recent activity, and a side panel on each trip with live balances, stats and the invite code.
14. **Exports:** CSV (safe against spreadsheet formula injection), WhatsApp share, print or save as PDF.
15. **Demo trip loader** that recreates the sample scenario in one click.

No LLM is used anywhere. All money logic is deterministic code.

## How the logic works

### Late joiner and early leaver

Eligibility is evaluated by **calendar day** (`src/lib/eligibility.ts`). A member is eligible for an expense dated `D` when their join day is on or before `D`, and they have not left or their last day is on or after `D`. People who join on or before the trip's first day count from the start, so pre-trip bookings include them, and the person who creates the trip counts from day one.

In the expense form the "split between" list is pre-selected with the eligible people for the chosen date, and changing the date re-selects. Ineligible people show a chip ("Joined 5 Dec", "Left 3 Dec") and are locked for ordinary members. **Admins can tick them anyway.** That is the explicit include.

### Splitting and rounding

- Money is an integer number of paise or cents. Input such as `2,400.50` is parsed as text. There are no floats in money paths.
- **Equal:** each person gets `floor(total / n)`. The leftover units go one each to different people, starting from a position derived from a hash of the title and date, so the extra paisa is not always charged to the same person. Shares always sum to the total, and differ by at most one unit.
- **Exact:** amounts must add up to the total. The form shows the running sum and can fill equally.
- Shares are stored on each expense when it is saved, so later changes to members never rewrite history.

### Balances and settlement

The payer is credited the full amount and each person in the split is debited their share, so a payer in the split is only owed the others' shares. Balances always sum to zero.

Minimising payments is the same as splitting the people with a non-zero balance into the largest number of groups that each sum to zero (a group of `k` people needs `k - 1` payments). `src/lib/settle.ts` finds that best grouping **exactly** with a bitmask search (up to 16 such people), then settles each group greedily. Above 16 it falls back to greedy, which is always correct and never needs more than `people - 1` payments. A property test checks the result against an independent brute-force search over all groupings.

### Concurrent edits

Each expense and stop carries a revision number. Saving runs in a transaction. If nobody saved in between, the edit is written. If someone did, the two edits are merged per field group (`src/lib/merge.ts`): a group changed by only one person is taken from that person, and a group changed by both to different values is refused with the field name. Amount, split type, shares and overrides are one group, because the shares must add up to the amount.

## Architecture

```
src/
  lib/            pure, tested logic: money, split, eligibility, settle, analysis, timeline, breakdown,
                  merge, payments, upi, activity, explore, order, dates, geocode, image
  lib/db.ts       all Firestore reads and writes (the only file that talks to the database)
  firebase.ts     app and sign-in setup (small, loaded first)
  firestore.ts    database setup with an on-device cache (loaded after sign-in)
  shell/          live summaries of the user's trips (sidebar and home)
  components/     app shell, trip tabs, charts, dialogs, UI kit
  pages/          Landing, Login, Home, Join, Trip, NotFound
tests/            unit and property tests, security-rules tests, browser tests (tests/e2e)
public/           web manifest, service worker, icons
```

Data model:

```
trips/{tripId}                  name, origin, destination, dates, currency, status, joinCode, createdBy
trips/{tripId}/members/{id}     name, role, joinedAt, leftAt, uid (null if no account), photo?, upi?
trips/{tripId}/stops/{id}       name, order (fractional), arrival, departure, nights, notes, lat/lng, modeToNext, rev
trips/{tripId}/expenses/{id}    title, amount, category, date, paidBy, splitType, shares{memberId: minor}, fixed, overrides[], rev
trips/{tripId}/payments/{key}   settlement payments marked as paid
joinCodes/{code}                tripId, tripName (readable by key only, never listable)
users/{uid}                     the user's own profile: photo?, upi?
users/{uid}/trips/{tripId}      the user's list of trips
```

## Security

See [`SECURITY.md`](SECURITY.md) for the threat model and the known limits. In short:

- **Authentication:** Google, email and password (with password reset), or guest. Rules deny everything to signed-out users.
- **Authorisation (`firestore.rules`):** only members can read a trip. Joining needs a valid join code, and join codes cannot be listed. Only admins change trip settings, close the trip, or manage members. Members can edit only their own name, photo, UPI ID and leave date on their member record. Stops and expenses are writable only while the trip is open.
- **Validation in the rules:** every document is shape-checked, not just permission-checked. Titles and names have length limits, amounts must be positive integers up to a maximum, categories, split types, currencies and travel modes must be from the allowed lists, dates must be real `YYYY-MM-DD` strings, the payer must be a member, profile photos must be small JPEG data URLs and UPI IDs must look like `name@bank`. A modified client cannot store oversized or malformed data.
- **Security headers** (`firebase.json`, mirrored in `vercel.json`): an enforced Content-Security-Policy that allows only this site, Firebase, OpenStreetMap and Wikipedia, plus `X-Content-Type-Options`, `X-Frame-Options: DENY` with `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy` and HSTS. The browser tests check these headers and fail if any content-security-policy violation occurs during a full session.
- **Dependencies:** `npm audit --omit=dev` reports no vulnerabilities, and Dependabot proposes updates weekly.
- **Other:** user input is rendered by React (escaped), CSV exports neutralise formula injection, external links use `rel="noreferrer"`, and no secret is in the repository. The Firebase web config is identifying information, not a secret. Access control comes from the rules.

## Performance

- **Measured (Lighthouse, production build behind Firebase Hosting's real headers, simulated mid-range phone on a slow connection):** Performance 90, Accessibility 100, Best Practices 100, SEO 100. First Contentful Paint 1.6 s, Total Blocking Time 30 ms.
- **Small first load:** about 324 KB of JavaScript (about 100 KB gzipped) for the landing page, which ships in the first download so it needs no second request. The database code, the charts, the map and the QR library load only when they are needed.
- **Fewer reads:** Firestore runs with an on-device cache shared between tabs, so repeat visits are served from the device first. The trip list and each trip share their listeners.
- **Fast interactions:** list filtering, balances and settlement are computed in memory, and unchanged chunks are cached for a year (immutable, hashed file names).
- **Works on weak connections:** a service worker keeps the app shell available, and a write made offline is queued and synced later.

## Accessibility

- **Audited:** `tests/e2e/a11y.e2e.ts` runs the axe engine (WCAG 2.0, 2.1 and 2.2 A and AA, plus best practices) on every page and dialog, on desktop and phone. It currently reports no violations, and CI fails if one is introduced. (The embedded Leaflet map is a third-party widget and is excluded from the scan.)
- **Keyboard:** a skip link to the main content, visible focus rings, dialogs that trap focus and return it on close, and every control reachable and operable without a mouse.
- **Screen readers:** one `main` landmark per page, a correct heading order, labelled form fields, names on icon-only buttons, status messages announced politely, and a text description for each chart (the data is also in a table or list next to it).
- **Colour and motion:** text meets 4.5:1 contrast, information is never carried by colour alone (balances also say "owes" or "is owed"), and animations are switched off for people who ask for reduced motion.
- **Touch:** targets are at least 34 px, with 16 px form text so phones do not zoom on focus.

## Testing

| Layer | Command | What it proves |
|---|---|---|
| Unit, property and component tests | `npm test` (`npm run test:coverage` for the coverage report) | Split, rounding, eligibility, balances, settlement, timeline, UPI, activity, merge, explore parsing, plus the UI primitives, dialogs (focus trap, Escape, focus return), the settlement screen, the expense form's late-joiner rule and the error boundary, rendered in a real DOM. The pure logic folder has 98.7% line and 97.4% statement coverage. Randomised cases (seeded, so reproducible) check that shares sum exactly, balances sum to zero, settlements clear every balance, and that the number of payments equals a brute-force minimum. |
| Security rules | `npm run test:rules` | Runs the real rules in the Firestore emulator and tries to break them: outsiders, privilege escalation, malformed and oversized data, closed trips. |
| Browser tests | `npm run test:e2e` | Builds the production app, serves it with the real security headers, and drives it in Chrome against the emulators: sign-in, the demo trip, every section 5 scenario, two people editing at once, offline use, the content-security-policy, and the accessibility audit. |
| Static checks | `npm run typecheck`, `npm run lint` | Strict TypeScript, ESLint with React Hooks and accessibility rules. |

`npm run check` runs typecheck, lint, unit tests and the build. CI (`.github/workflows/ci.yml`) runs all of the above, plus the rules and browser tests, on every push, and keeps screenshots of any failing browser test. A mutation check backs the claim that the tests can fail: swapping the exact settlement for the greedy one makes the brute-force test fail.

## Tech stack

React 18, TypeScript, Vite, React Router, Firebase Authentication and Cloud Firestore, Recharts, Leaflet with OpenStreetMap, Lucide icons, the Inter typeface (self-hosted), Vitest, the Firebase emulators, puppeteer-core and axe-core for the browser tests. Wikipedia and Wikivoyage (CC BY-SA) provide the stop information, and OpenStreetMap provides map tiles and place lookup. No boilerplate template and no LLM were used.

## Install on a phone

Trip Split is a progressive web app, so there is nothing to download from a store:

- **Android (Chrome):** open the live URL, menu, **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open the live URL, Share, **Add to Home Screen**.

The service worker (`public/sw.js`) caches only the app's own files. Trip data is cached separately by Firestore on the device, and Firebase network traffic is never touched by the service worker.

## Local setup

Requirements: Node 20 or newer (tested on 22). Java 11 or newer is needed only for the emulators.

```bash
npm install
cp .env.example .env      # then fill in your Firebase values (see below)
npm run dev               # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck and production build into `dist/` |
| `npm test` | Unit and property tests |
| `npm run test:rules` | Security-rules tests in the Firestore emulator |
| `npm run test:e2e` | Browser tests against a production build (needs Chrome; set `CHROME_PATH` if it is not at the usual place) |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript |
| `npm run check` | Typecheck, lint, tests and build |
| `npm run emulators` | Local Auth and Firestore emulators |

### Try it without a Firebase project (emulators)

```bash
npm run emulators                       # terminal 1
VITE_USE_EMULATORS=true npm run dev     # terminal 2
```

Use "Continue as guest" to sign in. Data lives only in the emulator.

## Environment variables

Copy `.env.example` to `.env`. All values come from your Firebase web app config.

| Variable | Where to find it |
|---|---|
| `VITE_FIREBASE_API_KEY` | Project settings > Your apps > Web app > `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |
| `VITE_USE_EMULATORS` | Optional. `true` to use the local emulators |

A Firebase web `apiKey` identifies the project and is not a secret. Access control comes from `firestore.rules` and the authorised-domains list. `.env` is git-ignored.

---

## Deployment guide (Firebase, step by step)

### 1. Create the Firebase project

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Add project**, name it (for example `tripsplit-yourname`). Google Analytics can be off.

### 2. Register the web app and copy the config

1. In the project, click the **`</>` Web** icon on the overview page.
2. Give it a nickname, tick **Also set up Firebase Hosting**, and register.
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

**Authentication > Settings > Authorized domains.** `localhost`, `<project>.firebaseapp.com` and `<project>.web.app` are already there. If you deploy anywhere else (Vercel, Netlify, a custom domain), click **Add domain**. Without this, Google sign-in fails with `auth/unauthorized-domain`.

### 6. Deploy the rules and the site

```bash
npm install -g firebase-tools     # or use: npx firebase
firebase login
cp .firebaserc.example .firebaserc   # edit: put your project id
npm run build
firebase deploy --only firestore:rules,hosting
```

The CLI prints the live URL (`https://<project>.web.app`). Open it, press **Continue as guest**, then **Load demo trip** to confirm everything works. Always deploy the rules. Without them the database is either locked or open to everyone.

After deploying, check these once in the browser: Google sign-in works, **Load demo trip** works, and the browser console shows no "Refused to ..." messages (these would mean the content-security-policy blocked something).

### Alternative: host on Vercel or Netlify

Firestore and Auth still live in Firebase (steps 1 to 5 and `firebase deploy --only firestore:rules`). For the front end: push to GitHub, import the repo in Vercel (framework Vite, build `npm run build`, output `dist`), add the six `VITE_FIREBASE_*` variables, and add the Vercel domain to Firebase **Authorized domains**. `vercel.json` contains the single-page-app rewrite and the same security headers.

### Push to GitHub

```bash
git add -A
git commit -m "Trip Split"
git remote add origin https://github.com/<you>/tripsplit.git
git push -u origin main
```

Check that `.env` is not staged (`git status`). It is in `.gitignore`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Firebase is not configured" screen | `.env` is missing, or you did not restart `npm run dev` after editing it. |
| `auth/operation-not-allowed` | Enable that provider in Authentication > Sign-in method. |
| `auth/unauthorized-domain` | Add the domain in Authentication > Settings > Authorized domains. |
| "Missing or insufficient permissions" | Deploy the rules: `firebase deploy --only firestore:rules`. |
| Google popup blocked | Allow popups for the site. |
| "Wrong email or password" for an account made with Google | A Google account has no password. Use **Continue with Google**, or choose **Forgot password?** to receive a link that adds one. |
| Map has no pins, or Explore says nothing found | OpenStreetMap or Wikipedia was unreachable or rate-limited. Try again later. The rest of the app is unaffected. |

## Limits and design notes

- Eligibility is per day, not per hour. A person joining at 3 pm on Day 4 is charged for all of Day 4.
- Join codes are 6 characters from a 32-letter alphabet. Anyone with the code can join an open trip. Admins can reset the code, or close the trip, if a link leaks.
- Guest accounts are tied to one browser. A guest can link a Google or email account from their profile to keep their trips.
- One base currency per trip, with no exchange rates. "Pay via UPI" appears only on INR trips.
- Trip Split works out who pays whom. It does not move money, and marking a payment as paid is a record kept by the group.
- Editing an existing expense, stop or member needs a connection (it runs as a transaction). Adding, deleting and marking payments work offline and sync later.
- Verified here against the local emulators and a production build: all tests above. **Not verifiable without your live project:** the Google sign-in popup (it relies on the standard Firebase domains that the content-security-policy allows), and opening a `upi://` link in a real UPI app.
