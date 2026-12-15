import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Sirf hamare adapter tests; scripts/*.test.mjs node:test use karte hain.
    include: ['api/**/*.test.ts'],
    environment: 'node',
  },
});
