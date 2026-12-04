import type { Driver, ManagedTransaction } from 'neo4j-driver';

/** Database handle passed to every named query. */
export interface Db {
  driver: Driver;
  database: string;
}

/**
 * Run `work` in a managed write transaction. Everything inside commits or rolls back together,
 * so paired writes (Assertion + RELATED_TO, change + AuditEvent) are atomic. The driver may
 * retry `work` on transient errors, so it must not have side effects outside the transaction.
 */
export async function executeWrite<T>(
  db: Db,
  work: (tx: ManagedTransaction) => Promise<T>,
): Promise<T> {
  const session = db.driver.session({ database: db.database, defaultAccessMode: 'WRITE' });
  try {
    return await session.executeWrite(work);
  } finally {
    await session.close();
  }
}

/** Run `work` in a managed read transaction. */
export async function executeRead<T>(
  db: Db,
  work: (tx: ManagedTransaction) => Promise<T>,
): Promise<T> {
  const session = db.driver.session({ database: db.database, defaultAccessMode: 'READ' });
  try {
    return await session.executeRead(work);
  } finally {
    await session.close();
  }
}
