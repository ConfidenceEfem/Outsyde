import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./test/globalSetup.ts'],
    fileParallelism: false, // all test files share one test database
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});