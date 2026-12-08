// Runs the browser tests against a PRODUCTION build served by the Firebase Hosting emulator, so the real
// security headers (CSP etc.) from firebase.json are applied, with Auth and Firestore emulators behind it.
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, ...env } })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

const cfg = JSON.parse(readFileSync('firebase.json', 'utf8'))
cfg.hosting.public = 'dist-e2e'

// Same policy as production, plus the local emulator endpoints the test build talks to.
const EMU = 'http://127.0.0.1:8080 http://127.0.0.1:9099 http://localhost:8080 http://localhost:9099'
let patched = false
for (const rule of cfg.hosting.headers ?? []) {
  for (const h of rule.headers) {
    if (h.key === 'Content-Security-Policy') {
      h.value = h.value.replace('connect-src', `connect-src ${EMU}`)
      patched = true
    }
  }
}
if (!patched) throw new Error('No Content-Security-Policy header found in firebase.json')

cfg.emulators = { auth: { port: 9099 }, firestore: { port: 8080 }, hosting: { port: 5000 }, ui: { enabled: false } }
writeFileSync('.firebase-e2e.json', JSON.stringify(cfg, null, 2))

run('npx', ['vite', 'build', '--outDir', 'dist-e2e', '--emptyOutDir'], { VITE_USE_EMULATORS: 'true' })
run('npx', [
  'firebase', 'emulators:exec', '--config', '.firebase-e2e.json', '--only', 'auth,firestore,hosting',
  '--project', 'demo-tripsplit', process.env.E2E_CMD ?? 'npx vitest run --config vitest.e2e.config.ts',
])
