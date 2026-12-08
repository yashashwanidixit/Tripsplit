# Security

This document describes what Trip Split protects, how, what it deliberately does not protect against, and how to report a problem.

## Reporting a vulnerability

Please open a private security advisory on the repository (Security tab, "Report a vulnerability") or email the maintainer. Do not post details in a public issue. This is a hackathon project, so there is no bug bounty, but reports are welcome and will be acted on.

## What is protected, and how

| Asset | Threat | Control |
|---|---|---|
| A trip's data (members, route, expenses) | Someone who is not in the trip reads it | Firestore rules allow reads only to members. Tested by outsiders attacking the rules in `tests/rules.spec.ts`. |
| Who is an admin | A member promotes themselves, or a stranger joins as admin | Rules: a joiner must have `role == 'member'` and a valid code. Only admins can change roles. A member can change only `name`, `photo`, `upi` and `leftAt` on their own record. |
| Join codes | Listing or guessing codes | Codes cannot be listed (`allow list: if false`). A code works only for the one trip it names. Admins can rotate it. |
| Stored data quality | A modified client stores oversized, malformed or abusive data | Every write is shape-checked in `firestore.rules`: types, lengths, allowed values, positive integer amounts up to a maximum, real dates, payer must be a member, photo must be a small JPEG data URL, UPI ID must look like `name@bank`. |
| A closed trip | Edits after settlement | Writes to stops and expenses require `status == 'open'`. |
| The page itself (XSS, clickjacking) | Injected script, framing, MIME sniffing | React escapes all user text and there is no raw HTML or `eval` anywhere in `src/`. An enforced Content-Security-Policy (`script-src 'self' https://apis.google.com`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. A browser test fails if any CSP violation occurs. |
| Spreadsheet users | CSV formula injection from a hostile expense title | Cells starting with `=`, `+`, `-`, `@` are prefixed with an apostrophe on export. |
| Outbound links | Leaking the page URL to other sites | Every external link uses `rel="noreferrer"`. |
| Dependencies | Known vulnerabilities | `npm audit --omit=dev` reports 0. The one transitive advisory (`@grpc/grpc-js`, a Node-only library pulled in by Firebase tooling) is pinned to a patched version with an `overrides` entry, and none of it is in the browser bundle. Dependabot opens update pull requests weekly. |
| Secrets | Keys in the repository | No secret exists in the repo. The Firebase web config is identifying, not secret (access control is the rules). `.env` is git-ignored and `.env.example` documents the names only. |

## Known limits (what this does not do)

Being honest about these is part of the design:

- **Money totals are validated by the client, not by the rules.** Firestore rules cannot sum a map, so they cannot check that an expense's shares add up to its amount. A member who writes their own requests could store an inconsistent expense in a trip they already belong to. They cannot reach any other trip, and the app recomputes every balance from the stored shares, so the numbers shown always agree with each other. The honest fix is a Cloud Function, which is outside the free plan.
- **No rate limiting beyond Firebase's own quotas.** Firebase App Check (not enabled) would restrict requests to the real app. Join codes are 6 characters from a 32-letter alphabet (about a billion values), so guessing one is impractical but not impossible for a determined, signed-in attacker.
- **Anyone with a valid join code can join an open trip.** That is the invite model. Admins can reset the code or close the trip.
- **Guest accounts are anonymous Firebase accounts.** They have the same rights as any member of the trips they join.
- **Profile photos and names are visible to the members of the same trip.** Nothing is public.
- **The Google sign-in popup depends on Firebase's standard domains** (`apis.google.com`, `*.firebaseapp.com`), which the CSP allows.

## Verifying the claims

```bash
npm run test:rules     # attacks the security rules in the Firestore emulator
npm run test:e2e       # production build with the real headers; fails on any CSP violation
npm audit --omit=dev   # dependency advisories
```
