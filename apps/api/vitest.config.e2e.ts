import { defineConfig } from 'vitest/config';

// Needs Postgres and Redis: pnpm services:up
export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/env.ts'],
    // The files share one database.
    fileParallelism: false,
  },
});
