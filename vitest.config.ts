import { configDefaults, defineConfig } from 'vitest/config';

/**
 * Files that play whole levels from end to end, some of them dozens of times:
 * minutes, not seconds. `npm run test:quick` leaves them out while you work;
 * `npm test` runs everything, and must pass before a commit.
 */
const LONG = [
  'tests/unit/balance*.test.ts',
  'tests/unit/fence-levels.test.ts',
  'tests/unit/level-skyscraper.test.ts',
  'tests/unit/level-trains.test.ts',
];

export default defineConfig(({ mode }) => ({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    exclude: [...configDefaults.exclude, ...(mode === 'quick' ? LONG : [])],
    environment: 'node',
    // Some tests play out a whole boss fight, which takes seconds on a busy machine.
    testTimeout: 30_000,
  },
}));
