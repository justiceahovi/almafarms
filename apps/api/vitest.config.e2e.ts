import { type TestSpecification, BaseSequencer } from 'vitest/node';
import { defineConfig } from 'vitest/config';

/** The accounts tests need an empty database, so the files always run by name. */
class ByName extends BaseSequencer {
  override sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return Promise.resolve([...files].sort((a, b) => a.moduleId.localeCompare(b.moduleId)));
  }
}

// Needs Postgres and Redis: pnpm services:up
export default defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/env.ts'],
    // The files share one database.
    fileParallelism: false,
    sequence: { sequencer: ByName },
  },
});
