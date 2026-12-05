// pnpm migrate — apply packages/cypher/migrations/*.cypher in numeric order (idempotent).
import { createDriver, loadRootEnv, Neo4jEnv, runMigrations } from '../index';

loadRootEnv();
const env = Neo4jEnv.parse(process.env);
const driver = createDriver(env);
try {
  const result = await runMigrations(driver, {
    database: env.NEO4J_DATABASE,
    log: (m) => console.log(m),
  });
  console.log(
    'migrations: ' +
      result.applied.length +
      ' applied, ' +
      result.skipped.length +
      ' already applied',
  );
} catch (err) {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await driver.close();
}
