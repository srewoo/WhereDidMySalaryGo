import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/domain/**', 'src/storage/**'],
      thresholds: {
        // Domain logic is the safety-critical core — hold it high (CLAUDE.md §9).
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
    },
  },
});
