import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    // Each test file gets its own in-memory SQLite DB, so files can run in parallel.
    env: { NODE_ENV: 'test', DATABASE_PATH: ':memory:', JWT_SECRET: 'test-secret-test-secret-test-secret', OFFER_TIMEOUT_SECONDS: '30' },
  },
});
