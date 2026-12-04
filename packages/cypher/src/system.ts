import type { Driver } from 'neo4j-driver';

export interface DatabaseInfo {
  neo4jVersion: string;
  neo4jEdition: string;
  gdsVersion: string;
}

/**
 * checkDatabase: server and GDS version for health checks.
 *
 * This is the one deliberate exception to "every query filters by caseId": it is read-only,
 * takes no parameters or user input, and touches no case data. Case queries arrive in step 3.
 * `gds.version()` is available in GDS Community.
 */
export async function checkDatabase(driver: Driver, database: string): Promise<DatabaseInfo> {
  const { records } = await driver.executeQuery(
    `CALL dbms.components() YIELD name, versions, edition
     WHERE name = 'Neo4j Kernel'
     RETURN versions[0] AS neo4jVersion, edition AS neo4jEdition, gds.version() AS gdsVersion`,
    {},
    { database, routing: 'READ' },
  );
  const record = records[0];
  if (!record) throw new Error('dbms.components() returned no Neo4j Kernel row');
  return {
    neo4jVersion: record.get('neo4jVersion') as string,
    neo4jEdition: record.get('neo4jEdition') as string,
    gdsVersion: record.get('gdsVersion') as string,
  };
}
