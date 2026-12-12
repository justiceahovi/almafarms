import { defineConfig } from 'vitest/config';

// Needs Postgres and Redis: pnpm services:up
export default defineConfig({
  test: { include: ['test/**/*.e2e-spec.ts'], setupFiles: ['dotenv/config'] },
});
