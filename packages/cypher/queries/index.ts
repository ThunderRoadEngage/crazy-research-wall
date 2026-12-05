import { CASE_CYPHER } from './cases';
import { CONTRADICTION_CYPHER } from './contradictions';
import { EVIDENCE_CYPHER } from './evidence';
import { GRAPH_CYPHER } from './graph';
import { NODE_CYPHER } from './nodes';
import { RELATIONSHIP_CYPHER } from './relationships';
import { SEED_IMPORT_CYPHER } from './seed-import';
import { WALL_CYPHER } from './wall';

export * from './cases';
export * from './common';
export * from './contradictions';
export * from './evidence';
export * from './excluded';
export * from './graph';
export * from './nodes';
export * from './relationships';
export * from './seed-import';
export * from './wall';

/** Every named query's Cypher text, for static checks in tests. */
export const ALL_CYPHER: Readonly<Record<string, string>> = {
  ...prefix('cases', CASE_CYPHER),
  ...prefix('nodes', NODE_CYPHER),
  ...prefix('relationships', RELATIONSHIP_CYPHER),
  ...prefix('evidence', EVIDENCE_CYPHER),
  ...prefix('contradictions', CONTRADICTION_CYPHER),
  ...prefix('graph', GRAPH_CYPHER),
  ...prefix('seedImport', SEED_IMPORT_CYPHER),
  ...prefix('wall', WALL_CYPHER),
};

function prefix(ns: string, queries: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(queries).map(([k, q]) => [ns + '.' + k, q]));
}
