import { defineConfig } from 'vitest/config';

/**
 * Component tests (jsdom + Testing Library). Shared package TS source se aata
 * hai, isliye Vite usse inline process karta hai — koi extra alias nahi chahiye.
 */
export default defineConfig({
  // Next ka tsconfig `jsx: preserve` rakhta hai; Vitest khud transform karta
  // hai, isliye yahan automatic runtime explicitly on karna padta hai.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['components/**/*.test.tsx', 'lib/**/*.test.ts'],
    restoreMocks: true,
  },
});
