import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/**/*.vitest.ts'],
    environment: 'node',
    passWithNoTests: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary'],
      include: ['packages/vite-plugin-chrome-extension/index.ts', 'packages/vite-plugin-chrome-extension/dev.ts', 'packages/vite-plugin-chrome-extension/doctor.ts', 'packages/vite-plugin-chrome-extension/client.ts', 'packages/vite-plugin-chrome-extension/content-hmr.ts', 'tests/acceptance/acceptance-core.mjs'],
      exclude: ['**/dist/**', '**/test/**', '**/*.d.ts'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 85,
      },
    },
  },
})
