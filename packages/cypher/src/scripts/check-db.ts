// pnpm db:check — confirm Neo4j is reachable and the GDS plugin is loaded.
import { checkDatabase, createDriver, loadRootEnv, Neo4jEnv } from '../index';

loadRootEnv();
const env = Neo4jEnv.parse(process.env);
const driver = createDriver(env);
try {
  const info = await checkDatabase(driver, env.NEO4J_DATABASE);
  console.log(`Neo4j ${info.neo4jVersion} (${info.neo4jEdition}), GDS ${info.gdsVersion}`);
} catch (err) {
  console.error('Database check failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await driver.close();
}
