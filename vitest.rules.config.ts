import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['tests/rules.spec.ts'], environment: 'node', fileParallelism: false } })
