import { defineConfig } from 'vitest/config';

/** Integration tests share one database, so files run one after another. */
export default defineConfig({
  test: {
    include: ['test/integration/**/*.int.test.ts'],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
