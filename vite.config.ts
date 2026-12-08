import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Every browser we support (and every phone that can install the app) understands modern JavaScript, so skip the old-browser transforms.
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    // Component tests need a browser-like DOM; pure logic tests run fine in it too.
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/components/**', 'src/pages/NotFound.tsx'],
      // Code that only talks to the live database or the browser camera is exercised by the browser tests instead.
      exclude: ['src/lib/db.ts', 'src/lib/demo.ts', 'src/lib/profile.ts', 'src/lib/image.ts'],
      reporter: ['text-summary', 'text'],
      thresholds: { 'src/lib/**': { lines: 90, functions: 85, branches: 80, statements: 90 } },
    },
  },
})
