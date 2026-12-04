import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';

/** Neo4j connection settings. Credentials only ever come from the environment. */
export const Neo4jEnv = z.object({
  NEO4J_URI: z.string().url(),
  NEO4J_USER: z.string().min(1),
  NEO4J_PASSWORD: z.string().min(1),
  NEO4J_DATABASE: z.string().min(1).default('neo4j'),
});
export type Neo4jEnv = z.infer<typeof Neo4jEnv>;

/**
 * Load the repo-root `.env` into `process.env` if it exists. Variables already set in the
 * environment win (Node's loadEnvFile does not override them).
 */
export function loadRootEnv(startDir: string = process.cwd()): void {
  let dir = startDir;
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      const file = join(dir, '.env');
      if (existsSync(file)) process.loadEnvFile(file);
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}
