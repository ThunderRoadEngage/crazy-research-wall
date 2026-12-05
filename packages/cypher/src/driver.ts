import neo4j, { type Driver } from 'neo4j-driver';
import type { Neo4jEnv } from './env';

export function createDriver(env: Neo4jEnv): Driver {
  return neo4j.driver(env.NEO4J_URI, neo4j.auth.basic(env.NEO4J_USER, env.NEO4J_PASSWORD), {
    // Counts and page numbers are small; return plain JS numbers instead of neo4j Integer.
    disableLosslessIntegers: true,
  });
}
