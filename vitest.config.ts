import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Some tests play out a whole boss fight, which takes seconds on a busy machine.
    testTimeout: 30_000,
  },
});
