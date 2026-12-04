import { defineConfig } from 'vitest/config';

// Integration tests against the Neo4j in NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD.
// They skip cleanly when the env is unset or the database is unreachable, unless
// CRW_REQUIRE_DB=1 (set in CI), in which case an unreachable database fails the run.
export default defineConfig({
  test: {
    include: ['test/**/*.int.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Tests share one database; run files one at a time.
    fileParallelism: false,
  },
});
