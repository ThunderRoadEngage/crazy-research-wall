import { randomBytes } from 'node:crypto';
import neo4j, { type Driver } from 'neo4j-driver';
import type { Db } from '../src/tx';

/**
 * Connect to the Neo4j named by NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD (env only; the repo
 * .env is not loaded, so a researcher's database is never used by accident). Returns null when
 * the env is unset or the database is unreachable, so integration suites can skip cleanly.
 * With CRW_REQUIRE_DB=1 (CI) an unreachable database throws instead of skipping.
 */
export async function connectTestDb(): Promise<Db | null> {
  const { NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD } = process.env;
  const required = process.env.CRW_REQUIRE_DB === '1';
  if (!NEO4J_URI || !NEO4J_USER || !NEO4J_PASSWORD) {
    if (required) throw new Error('CRW_REQUIRE_DB=1 but NEO4J_URI/USER/PASSWORD are not set');
    return null;
  }
  const driver: Driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD), {
    disableLosslessIntegers: true,
    connectionTimeout: 3000,
    maxConnectionPoolSize: 5,
  });
  try {
    await driver.verifyConnectivity();
  } catch (err) {
    await driver.close();
    if (required) throw err;
    return null;
  }
  return { driver, database: process.env.NEO4J_DATABASE || 'neo4j' };
}

/** Unique per-test case id, so tests never touch anyone else's data. */
export function randomCaseId(): string {
  return 'int-' + randomBytes(6).toString('hex');
}

const CASE_DATA_LABELS = [
  'Node',
  'Assertion',
  'Evidence',
  'Contradiction',
  'Media',
  'AuditEvent',
  'SeedImport',
  'StateChange',
  'WallLayout',
  'Case',
];

/** Delete only the nodes (and their edges) belonging to the given test case ids. */
export async function cleanupCases(db: Db, caseIds: readonly string[]): Promise<void> {
  if (caseIds.length === 0) return;
  const session = db.driver.session({ database: db.database });
  try {
    for (const label of CASE_DATA_LABELS) {
      // Label is from the fixed list above, never user input; caseIds are parameters.
      await session.run('MATCH (x:' + label + ') WHERE x.caseId IN $caseIds DETACH DELETE x', {
        caseIds,
      });
    }
  } finally {
    await session.close();
  }
}
