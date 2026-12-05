import type { ManagedTransaction } from 'neo4j-driver';
import { z } from 'zod';
import { QueryError, parseInput, requireCaseId } from '../src/errors';
import { type Db, executeRead } from '../src/tx';
import { CaseScoped } from './common';
import { EXCLUDED_SOURCES } from './excluded';

/**
 * Seed import (CLAUDE.md "Start here" step 8; seed-mapping.md §1, §3, §4.1, §5.2, §6, §8).
 *
 * Every write is CREATE-if-absent or an idempotent MERGE of an edge, so a second identical import
 * writes nothing. Existing rows are never SET: status, confidence, contradiction state and all
 * Evidence fields are write-once (ADR-002 §5, ADR-005). The only property written on an existing
 * row is the `seedDrift` flag on a Node, Assertion, Contradiction, Media or CONTRADICTS pair whose
 * stored values differ from the incoming seed (ADR-002 §5). Evidence is never touched after
 * create, not even to flag drift (ADR-005 §4).
 *
 * Fail closed (ADR-002 §4): rows that would be written as `confirmed` (or a contradiction topic or
 * pair as `resolved` / `narrowed`) require $signedOffBy and $signedOffAt; the TypeScript guard
 * throws before any statement runs and each create statement filters them out again.
 * `rejected` is never written by the importer.
 *
 * Relationship types cannot be parameterized, so each varying type (RESOLVES / NARROWS,
 * DEPICTS / PUBLISHED_IN / CREDITED_TO, SUPPORTED_BY to Assertion / Node) is its own named query.
 * Neo4j 5.26 Community, no APOC.
 */

/** Primitive property values the importer may write. */
export type SeedPropValue = string | number | boolean | null | string[] | number[];
export type SeedProps = Record<string, SeedPropValue>;

export interface SeedRow {
  id: string;
  props: SeedProps;
}

export interface SeedAssertionRow extends SeedRow {
  fromId: string;
  toId: string;
  /** Properties copied onto the synced RELATED_TO edge (ADR-001). */
  edgeProps: SeedProps;
}

export interface SeedPairRow extends SeedRow {
  contradictionId: string;
  /** Lower evidence id (pairs are stored lower id -> higher id, ADR-006 §2). */
  a: string;
  b: string;
}

export interface SeedLink {
  sourceId: string;
  targetId: string;
}

export interface SeedCitation {
  evidenceId: string;
  documentId: string;
  role: 'primary' | 'section';
  pages: number[] | null;
  scanPages: number[] | null;
}

export interface SeedSettle {
  contradictionId: string;
  sourceId: string;
  sourceKind: 'Evidence' | 'Document';
  /** RESOLVES for resolved topics, NARROWS otherwise (seed-mapping §5.2). */
  relation: 'RESOLVES' | 'NARROWS';
}

export interface SeedMediaLink {
  mediaId: string;
  targetId: string;
  relation: 'DEPICTS' | 'PUBLISHED_IN' | 'CREDITED_TO';
}

export interface SeedSignOff {
  signedOffBy: string;
  /** Full ISO-8601 datetime. */
  signedOffAt: string;
  note: string | null;
}

export interface SeedImportWriteInput {
  caseId: string;
  importSource: string;
  caseTitle: string;
  caseSummary: string | null;
  signOff: SeedSignOff | null;
  /** Deterministic AuditEvent id for this importSource (sign-off or unsigned run). */
  auditId: string;
  /** Short key naming the SeedImport in the AuditEvent (`targetId`). */
  auditTargetId: string;
  nodes: SeedRow[];
  excludedStubs: SeedRow[];
  evidence: SeedRow[];
  assertions: SeedAssertionRow[];
  supportsAssertion: SeedLink[];
  supportsNode: SeedLink[];
  citations: SeedCitation[];
  topics: SeedRow[];
  concernsNode: SeedLink[];
  concernsAssertion: SeedLink[];
  settles: SeedSettle[];
  pairs: SeedPairRow[];
  media: SeedRow[];
  mediaLinks: SeedMediaLink[];
  /** Ids whose stored values drifted from the incoming seed; only `seedDrift` is set on them. */
  driftIds: {
    nodes: string[];
    assertions: string[];
    contradictions: string[];
    pairs: string[];
    media: string[];
  };
}

/** Neo4j update counters summed over every statement of the import. */
export interface WriteCounters {
  nodesCreated: number;
  relationshipsCreated: number;
  propertiesSet: number;
  labelsAdded: number;
  nodesDeleted: number;
  relationshipsDeleted: number;
}

export interface SeedImportWriteResult {
  created: {
    nodes: number;
    excludedStubs: number;
    evidence: number;
    assertions: number;
    topics: number;
    pairs: number;
    media: number;
  };
  seedImportCreated: boolean;
  counters: WriteCounters;
}

const STATUS_GUARD =
  "row.props.status <> 'rejected' AND (row.props.status <> 'confirmed' OR ($signedOffBy IS NOT NULL AND $signedOffAt IS NOT NULL))";

export const SEED_IMPORT_CYPHER = {
  mergeCase: `
MERGE (c:Case {caseId: $caseId})
  ON CREATE SET c.title = $title, c.status = 'open', c.summary = $summary,
                c.importSource = $importSource, c.createdAt = datetime(), c.updatedAt = datetime()
RETURN c.caseId AS caseId`,

  readSeedImports: `
MATCH (c:Case {caseId: $caseId})-[:SIGNED_OFF {caseId: $caseId}]->(s:SeedImport {caseId: $caseId})
RETURN s.importSource AS importSource, s.signedOffBy AS signedOffBy,
       toString(s.signedOffAt) AS signedOffAt
ORDER BY importSource`,

  /**
   * recordSeedSignOff (ADR-002 §4, seed-mapping §1). The SeedImport, the Case denormalization and
   * the AuditEvent are written only when the SeedImport is new, so a re-run writes nothing. An
   * existing SeedImport is never changed; a differing signer is reported as drift by the caller.
   */
  recordSeedSignOff: `
MATCH (c:Case {caseId: $caseId})
MERGE (s:SeedImport {caseId: $caseId, importSource: $importSource})
  ON CREATE SET s.signedOffBy = $signedOffBy, s.signedOffAt = datetime($signedOffAt),
                s.importedAt = datetime(), s.note = $note, s.auditId = $auditId
MERGE (c)-[:SIGNED_OFF {caseId: $caseId}]->(s)
WITH c, s, s.auditId = $auditId AND NOT EXISTS {
  MATCH (:AuditEvent {caseId: $caseId, id: $auditId})
} AS createdNow
FOREACH (_ IN CASE WHEN createdNow THEN [1] ELSE [] END |
  SET c.signedOffBy = $signedOffBy, c.signedOffAt = datetime($signedOffAt)
  CREATE (s)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(:AuditEvent {caseId: $caseId, id: $auditId,
          action: 'seed.sign_off', targetKind: 'SeedImport', targetId: $auditTargetId,
          actorKind: 'human', actorId: $signedOffBy, from: null, to: null, reason: $note,
          importSource: $importSource, at: datetime()})
)
RETURN createdNow`,

  /** Audit trail for an import run with --without-signoff (ADR-016). Written once per importSource. */
  recordUnsignedImport: `
MATCH (c:Case {caseId: $caseId})
MERGE (au:AuditEvent {caseId: $caseId, id: $auditId})
  ON CREATE SET au.action = 'seed.import_unsigned', au.targetKind = 'Case', au.targetId = $caseId,
                au.actorKind = 'human', au.actorId = 'seed-importer-cli', au.from = null,
                au.to = null, au.reason = $reason, au.importSource = $importSource,
                au.at = datetime()
MERGE (c)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(au)
RETURN au.id AS id`,

  createNodes:
    `
UNWIND $rows AS row
OPTIONAL MATCH (x:Node {caseId: $caseId, id: row.id})
WITH row, x WHERE x IS NULL AND ` +
    STATUS_GUARD +
    `
CREATE (n:Node {caseId: $caseId, id: row.id})
SET n += row.props, n.caseId = $caseId, n.id = row.id, n.createdBy = 'investigator',
    n.importSource = $importSource, n.createdAt = datetime(), n.updatedAt = datetime()
RETURN count(n) AS created`,

  /** importExcludedStubs (ADR-012 §3): endpoints for withdrawn pairs only; never SUPPORTED_BY. */
  createExcludedStubs: `
UNWIND $rows AS row
OPTIONAL MATCH (x:Evidence {caseId: $caseId, id: row.id})
WITH row, x WHERE x IS NULL
CREATE (ev:Evidence {caseId: $caseId, id: row.id})
SET ev += row.props, ev.caseId = $caseId, ev.id = row.id, ev.excluded = true,
    ev.reliability = 0, ev.importSource = $importSource, ev.createdBy = 'investigator',
    ev.createdAt = datetime()
RETURN count(ev) AS created`,

  /** Append-only (ADR-005): only ids not yet in the case are created; existing rows are untouched. */
  createEvidence: `
UNWIND $rows AS row
OPTIONAL MATCH (x:Evidence {caseId: $caseId, id: row.id})
WITH row, x WHERE x IS NULL
CREATE (ev:Evidence {caseId: $caseId, id: row.id})
SET ev += row.props, ev.caseId = $caseId, ev.id = row.id, ev.excluded = false,
    ev.importSource = $importSource, ev.createdBy = 'investigator', ev.createdAt = datetime()
RETURN count(ev) AS created`,

  /** ADR-001: Assertion, LINK_FROM, LINK_TO and the synced RELATED_TO in one statement. */
  createAssertions:
    `
UNWIND $rows AS row
MATCH (s:Node {caseId: $caseId, id: row.fromId})
MATCH (t:Node {caseId: $caseId, id: row.toId})
OPTIONAL MATCH (x:Assertion {caseId: $caseId, id: row.id})
WITH row, s, t, x WHERE x IS NULL AND ` +
    STATUS_GUARD +
    `
CREATE (a:Assertion {caseId: $caseId, id: row.id})
SET a += row.props, a.caseId = $caseId, a.id = row.id, a.createdBy = 'investigator',
    a.importSource = $importSource, a.createdAt = datetime(), a.updatedAt = datetime()
CREATE (s)-[:LINK_FROM {caseId: $caseId}]->(a)
CREATE (a)-[:LINK_TO {caseId: $caseId}]->(t)
CREATE (s)-[r:RELATED_TO {caseId: $caseId, id: row.id}]->(t)
SET r += row.edgeProps, r.caseId = $caseId, r.id = row.id, r.createdBy = 'investigator',
    r.importSource = $importSource, r.createdAt = a.createdAt
RETURN count(a) AS created`,

  supportAssertions: `
UNWIND $rows AS row
MATCH (a:Assertion {caseId: $caseId, id: row.targetId})
MATCH (ev:Evidence {caseId: $caseId, id: row.sourceId})
WHERE coalesce(ev.excluded, false) = false
MERGE (a)-[s:SUPPORTED_BY {caseId: $caseId}]->(ev)
  ON CREATE SET s.createdAt = datetime(), s.createdBy = 'investigator', s.importSource = $importSource
RETURN count(s) AS linked`,

  supportNodes: `
UNWIND $rows AS row
MATCH (n:Node {caseId: $caseId, id: row.targetId})
MATCH (ev:Evidence {caseId: $caseId, id: row.sourceId})
WHERE coalesce(ev.excluded, false) = false
MERGE (n)-[s:SUPPORTED_BY {caseId: $caseId}]->(ev)
  ON CREATE SET s.createdAt = datetime(), s.createdBy = 'investigator', s.importSource = $importSource
RETURN count(s) AS linked`,

  /** ADR-007 §3: locator fields were set when the Evidence was created; only edges here. */
  citeDocuments: `
UNWIND $rows AS row
MATCH (ev:Evidence {caseId: $caseId, id: row.evidenceId})
MATCH (d:Node {caseId: $caseId, id: row.documentId, type: 'Document'})
MERGE (ev)-[c:CITES_DOCUMENT {caseId: $caseId, role: row.role}]->(d)
  ON CREATE SET c.pages = row.pages, c.scanPages = row.scanPages, c.importSource = $importSource
RETURN count(c) AS linked`,

  createTopics: `
UNWIND $rows AS row
OPTIONAL MATCH (x:Contradiction {caseId: $caseId, id: row.id})
WITH row, x WHERE x IS NULL
  AND (NOT row.props.state IN ['resolved', 'narrowed'] OR ($signedOffBy IS NOT NULL AND $signedOffAt IS NOT NULL))
CREATE (k:Contradiction {caseId: $caseId, id: row.id})
SET k += row.props, k.caseId = $caseId, k.id = row.id, k.createdBy = 'investigator',
    k.importSource = $importSource, k.createdAt = datetime()
RETURN count(k) AS created`,

  concernNodes: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.sourceId})
MATCH (n:Node {caseId: $caseId, id: row.targetId})
MERGE (k)-[c:CONCERNS {caseId: $caseId}]->(n)
  ON CREATE SET c.importSource = $importSource
RETURN count(c) AS linked`,

  concernAssertions: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.sourceId})
MATCH (a:Assertion {caseId: $caseId, id: row.targetId})
MERGE (k)-[c:CONCERNS {caseId: $caseId}]->(a)
  ON CREATE SET c.importSource = $importSource
RETURN count(c) AS linked`,

  /** Settling references are skipped while a topic awaits sign-off (signOffPending). */
  resolvesFromEvidence: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
WHERE coalesce(k.signOffPending, false) = false AND k.state = 'resolved'
MATCH (ev:Evidence {caseId: $caseId, id: row.sourceId})
WHERE coalesce(ev.excluded, false) = false
MERGE (ev)-[r:RESOLVES {caseId: $caseId}]->(k)
  ON CREATE SET r.importSource = $importSource
RETURN count(r) AS linked`,

  resolvesFromDocument: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
WHERE coalesce(k.signOffPending, false) = false AND k.state = 'resolved'
MATCH (d:Node {caseId: $caseId, id: row.sourceId, type: 'Document'})
MERGE (d)-[r:RESOLVES {caseId: $caseId}]->(k)
  ON CREATE SET r.importSource = $importSource
RETURN count(r) AS linked`,

  narrowsFromEvidence: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
WHERE coalesce(k.signOffPending, false) = false AND k.state IN ['narrowed', 'unresolved']
MATCH (ev:Evidence {caseId: $caseId, id: row.sourceId})
WHERE coalesce(ev.excluded, false) = false
MERGE (ev)-[r:NARROWS {caseId: $caseId}]->(k)
  ON CREATE SET r.importSource = $importSource
RETURN count(r) AS linked`,

  narrowsFromDocument: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
WHERE coalesce(k.signOffPending, false) = false AND k.state IN ['narrowed', 'unresolved']
MATCH (d:Node {caseId: $caseId, id: row.sourceId, type: 'Document'})
MERGE (d)-[r:NARROWS {caseId: $caseId}]->(k)
  ON CREATE SET r.importSource = $importSource
RETURN count(r) AS linked`,

  /** importContradictionPairs (seed-mapping §5.2), keyed by the seed pair id (CP###). */
  createPairs: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
MATCH (ea:Evidence {caseId: $caseId, id: row.a})
MATCH (eb:Evidence {caseId: $caseId, id: row.b})
OPTIONAL MATCH ()-[x0:CONTRADICTS {caseId: $caseId, id: row.id}]->()
WITH row, ea, eb, x0 WHERE x0 IS NULL
  AND (NOT row.props.pairState IN ['resolved', 'narrowed'] OR ($signedOffBy IS NOT NULL AND $signedOffAt IS NOT NULL))
CREATE (ea)-[x:CONTRADICTS {caseId: $caseId, id: row.id}]->(eb)
SET x += row.props, x.caseId = $caseId, x.id = row.id, x.contradictionId = row.contradictionId,
    x.createdBy = 'investigator', x.importSource = $importSource, x.createdAt = datetime()
RETURN count(x) AS created`,

  positionIn: `
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.targetId})
MATCH (ev:Evidence {caseId: $caseId, id: row.sourceId})
MERGE (ev)-[p:POSITION_IN {caseId: $caseId}]->(k)
RETURN count(p) AS linked`,

  createMedia: `
UNWIND $rows AS row
OPTIONAL MATCH (x:Media {caseId: $caseId, id: row.id})
WITH row, x WHERE x IS NULL
CREATE (m:Media {caseId: $caseId, id: row.id})
SET m += row.props, m.caseId = $caseId, m.id = row.id, m.importSource = $importSource,
    m.createdAt = datetime()
RETURN count(m) AS created`,

  mediaDepicts: `
UNWIND $rows AS row
MATCH (m:Media {caseId: $caseId, id: row.mediaId})
MATCH (n:Node {caseId: $caseId, id: row.targetId})
MERGE (m)-[r:DEPICTS {caseId: $caseId}]->(n)
RETURN count(r) AS linked`,

  mediaPublishedIn: `
UNWIND $rows AS row
MATCH (m:Media {caseId: $caseId, id: row.mediaId})
MATCH (n:Node {caseId: $caseId, id: row.targetId, type: 'Document'})
MERGE (m)-[r:PUBLISHED_IN {caseId: $caseId}]->(n)
RETURN count(r) AS linked`,

  /** ADR-008 §5: O001 / O005 on media rows are photo credits. */
  mediaCreditedTo: `
UNWIND $rows AS row
MATCH (m:Media {caseId: $caseId, id: row.mediaId})
MATCH (n:Node {caseId: $caseId, id: row.targetId})
MERGE (m)-[r:CREDITED_TO {caseId: $caseId}]->(n)
RETURN count(r) AS linked`,

  markNodeDrift: `
UNWIND $ids AS id
MATCH (n:Node {caseId: $caseId, id: id})
WHERE coalesce(n.seedDrift, false) = false
SET n.seedDrift = true, n.seedDriftAt = datetime()
RETURN count(n) AS flagged`,

  markAssertionDrift: `
UNWIND $ids AS id
MATCH (a:Assertion {caseId: $caseId, id: id})
WHERE coalesce(a.seedDrift, false) = false
SET a.seedDrift = true, a.seedDriftAt = datetime()
RETURN count(a) AS flagged`,

  markContradictionDrift: `
UNWIND $ids AS id
MATCH (k:Contradiction {caseId: $caseId, id: id})
WHERE coalesce(k.seedDrift, false) = false
SET k.seedDrift = true, k.seedDriftAt = datetime()
RETURN count(k) AS flagged`,

  markPairDrift: `
UNWIND $ids AS id
MATCH ()-[x:CONTRADICTS {caseId: $caseId, id: id}]->()
WHERE coalesce(x.seedDrift, false) = false
SET x.seedDrift = true, x.seedDriftAt = datetime()
RETURN count(x) AS flagged`,

  markMediaDrift: `
UNWIND $ids AS id
MATCH (m:Media {caseId: $caseId, id: id})
WHERE coalesce(m.seedDrift, false) = false
SET m.seedDrift = true, m.seedDriftAt = datetime()
RETURN count(m) AS flagged`,

  // ---- reads used for the drift report (run inside the import transaction) ----

  readNodes: `
MATCH (n:Node {caseId: $caseId})
RETURN n.id AS id, properties(n) AS v`,

  readAssertions: `
MATCH (a:Assertion {caseId: $caseId})
OPTIONAL MATCH (s:Node {caseId: $caseId})-[:LINK_FROM {caseId: $caseId}]->(a)
OPTIONAL MATCH (a)-[:LINK_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
RETURN a.id AS id, a {.*, fromId: s.id, toId: t.id} AS v`,

  readEvidence: `
MATCH (ev:Evidence {caseId: $caseId})
RETURN ev.id AS id, properties(ev) AS v`,

  readTopics: `
MATCH (k:Contradiction {caseId: $caseId})
RETURN k.id AS id, properties(k) AS v`,

  readPairs: `
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
RETURN x.id AS id, x {.*, a: ea.id, b: eb.id} AS v`,

  readMedia: `
MATCH (m:Media {caseId: $caseId})
RETURN m.id AS id, properties(m) AS v`,

  // ---- post-import checks ----

  caseCounts: `
MATCH (c:Case {caseId: $caseId})
RETURN COUNT { (n:Node {caseId: $caseId}) } AS nodes,
       COUNT { (a:Assertion {caseId: $caseId}) } AS assertions,
       COUNT { ()-[r:RELATED_TO {caseId: $caseId}]->() } AS relatedTo,
       COUNT { (ev:Evidence {caseId: $caseId}) WHERE coalesce(ev.excluded, false) = false } AS evidence,
       COUNT { (ev:Evidence {caseId: $caseId}) WHERE ev.excluded = true } AS excludedStubs,
       COUNT { (k:Contradiction {caseId: $caseId}) } AS contradictions,
       COUNT { ()-[x:CONTRADICTS {caseId: $caseId}]->() } AS pairs,
       COUNT { ()-[x:CONTRADICTS {caseId: $caseId}]->() WHERE x.pairState = 'withdrawn' } AS withdrawnPairs,
       COUNT { (m:Media {caseId: $caseId}) } AS media,
       COUNT { (:Assertion {caseId: $caseId})-[s:SUPPORTED_BY {caseId: $caseId}]->(:Evidence {caseId: $caseId}) } AS assertionSupports,
       COUNT { (:Node {caseId: $caseId})-[s:SUPPORTED_BY {caseId: $caseId}]->(:Evidence {caseId: $caseId}) } AS nodeSupports,
       COUNT { (:SeedImport {caseId: $caseId}) } AS seedImports,
       COLLECT { MATCH (n:Node {caseId: $caseId}) RETURN n.status } AS nodeStatuses,
       COLLECT { MATCH (a:Assertion {caseId: $caseId}) RETURN a.status } AS assertionStatuses,
       COLLECT { MATCH (k:Contradiction {caseId: $caseId}) RETURN k.state } AS topicStates`,

  /** seed-mapping §4.1. Must return 0 rows. */
  checkNoExcludedSources: `
MATCH (ev:Evidence {caseId: $caseId})
WHERE coalesce(ev.excluded, false) = false
  AND (toLower(coalesce(ev.sourceKey, '')) IN $excludedKeys
       OR toLower(coalesce(ev.independenceGroup, '')) IN $excludedKeys
       OR ev.id IN $retiredIds)
RETURN ev.id AS id, 'usable_evidence_from_excluded_source' AS problem
UNION
MATCH (n:Node {caseId: $caseId})
WHERE n.id IN $retiredIds
RETURN n.id AS id, 'retired_id_imported_as_node' AS problem
UNION
MATCH (a:Assertion {caseId: $caseId})
WHERE a.id IN $retiredIds
RETURN a.id AS id, 'retired_id_imported_as_assertion' AS problem
UNION
MATCH (x {caseId: $caseId})-[:SUPPORTED_BY {caseId: $caseId}]->(ev:Evidence {caseId: $caseId})
WHERE ev.excluded = true OR ev.id IN $retiredIds
RETURN x.id AS id, 'supported_by_excluded_stub' AS problem`,

  /** seed-mapping §5.2. Must return 0 rows. */
  checkContradictionIntegrity: `
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
WHERE NOT EXISTS { MATCH (:Contradiction {caseId: $caseId, id: x.contradictionId}) } OR ea.id >= eb.id
RETURN x.id AS id, 'pair_without_topic_or_bad_order' AS problem
UNION
MATCH (k:Contradiction {caseId: $caseId})
WHERE NOT k.state IN ['unresolved', 'narrowed', 'resolved', 'withdrawn']
RETURN k.id AS id, 'bad_state' AS problem
UNION
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
WHERE x.pairState = 'withdrawn' AND coalesce(ea.excluded, false) = false AND coalesce(eb.excluded, false) = false
  AND (ea.id IN $retiredIds OR eb.id IN $retiredIds)
RETURN x.id AS id, 'withdrawn_pair_missing_excluded_stub' AS problem
UNION
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
WHERE x.pairState <> 'withdrawn' AND (ea.excluded = true OR eb.excluded = true)
RETURN x.id AS id, 'active_pair_on_excluded_stub' AS problem`,
} as const;

// ---------------------------------------------------------------------------------------------
// Guards (pure)
// ---------------------------------------------------------------------------------------------

const RESERVED_PROP_KEYS = ['caseId', 'id', 'createdAt', 'createdBy', 'importSource'];

/** Refuse rows whose props try to set identity or provenance keys the query owns. Pure. */
export function assertSafeProps(kind: string, rows: readonly { id: string; props: SeedProps }[]) {
  for (const row of rows) {
    for (const key of RESERVED_PROP_KEYS) {
      if (key in row.props) {
        throw new QueryError('VALIDATION_FAILED', kind + ' row props may not set ' + key, {
          id: row.id,
        });
      }
    }
  }
}

/**
 * ADR-002 §4: fail closed if any row would be written as `confirmed` (nodes, assertions) or a
 * topic / pair as `resolved` / `narrowed` without a recorded sign-off; `rejected` is never
 * written by an import. Pure; runs before any statement.
 */
export function assertSignOffGuard(input: {
  signOff: SeedSignOff | null;
  nodes: readonly SeedRow[];
  assertions: readonly SeedRow[];
  topics: readonly SeedRow[];
  pairs: readonly SeedRow[];
}): void {
  const rejected = [...input.nodes, ...input.assertions]
    .filter((r) => r.props.status === 'rejected')
    .map((r) => r.id);
  if (rejected.length > 0) {
    throw new QueryError('REJECTED_NOT_ALLOWED', 'The importer never writes rejected (ADR-002)', {
      ids: rejected,
    });
  }
  const signed =
    input.signOff !== null &&
    input.signOff.signedOffBy.trim() !== '' &&
    input.signOff.signedOffAt.trim() !== '';
  if (signed) return;
  const needing = [
    ...[...input.nodes, ...input.assertions].filter((r) => r.props.status === 'confirmed'),
    ...input.topics.filter((r) => r.props.state === 'resolved' || r.props.state === 'narrowed'),
    ...input.pairs.filter(
      (r) => r.props.pairState === 'resolved' || r.props.pairState === 'narrowed',
    ),
  ].map((r) => r.id);
  if (needing.length > 0) {
    throw new QueryError(
      'SIGN_OFF_REQUIRED',
      'Rows would be written as confirmed / resolved / narrowed without a recorded sign-off (ADR-002)',
      { count: needing.length, sample: needing.slice(0, 10) },
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Transaction functions
// ---------------------------------------------------------------------------------------------

const BATCH = 1000;

function emptyCounters(): WriteCounters {
  return {
    nodesCreated: 0,
    relationshipsCreated: 0,
    propertiesSet: 0,
    labelsAdded: 0,
    nodesDeleted: 0,
    relationshipsDeleted: 0,
  };
}

async function runCounted(
  tx: ManagedTransaction,
  counters: WriteCounters,
  cypher: string,
  params: Record<string, unknown>,
): Promise<number> {
  const res = await tx.run(cypher, params);
  const u = res.summary.counters.updates();
  counters.nodesCreated += u.nodesCreated;
  counters.relationshipsCreated += u.relationshipsCreated;
  counters.propertiesSet += u.propertiesSet;
  counters.labelsAdded += u.labelsAdded;
  counters.nodesDeleted += u.nodesDeleted;
  counters.relationshipsDeleted += u.relationshipsDeleted;
  const first = res.records[0];
  if (!first || first.keys.length === 0) return 0;
  const v = first.get(0) as unknown;
  return typeof v === 'number' ? v : Number(v ?? 0);
}

async function runBatched(
  tx: ManagedTransaction,
  counters: WriteCounters,
  cypher: string,
  base: Record<string, unknown>,
  rows: readonly unknown[],
  key: 'rows' | 'ids' = 'rows',
): Promise<number> {
  let total = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    total += await runCounted(tx, counters, cypher, { ...base, [key]: rows.slice(i, i + BATCH) });
  }
  return total;
}

export interface StoredSeedState {
  nodes: Map<string, Record<string, unknown>>;
  assertions: Map<string, Record<string, unknown>>;
  evidence: Map<string, Record<string, unknown>>;
  topics: Map<string, Record<string, unknown>>;
  pairs: Map<string, Record<string, unknown>>;
  media: Map<string, Record<string, unknown>>;
  seedImports: { importSource: string; signedOffBy: string | null; signedOffAt: string | null }[];
}

/** Read everything the drift report compares against. Read-only; usable in a read or write tx. */
export async function readSeedState(
  tx: ManagedTransaction,
  caseIdInput: string,
): Promise<StoredSeedState> {
  const caseId = requireCaseId(caseIdInput);
  const read = async (cypher: string) => {
    const res = await tx.run(cypher, { caseId });
    return new Map(
      res.records.map((r) => [r.get('id') as string, r.get('v') as Record<string, unknown>]),
    );
  };
  const imports = await tx.run(SEED_IMPORT_CYPHER.readSeedImports, { caseId });
  return {
    nodes: await read(SEED_IMPORT_CYPHER.readNodes),
    assertions: await read(SEED_IMPORT_CYPHER.readAssertions),
    evidence: await read(SEED_IMPORT_CYPHER.readEvidence),
    topics: await read(SEED_IMPORT_CYPHER.readTopics),
    pairs: await read(SEED_IMPORT_CYPHER.readPairs),
    media: await read(SEED_IMPORT_CYPHER.readMedia),
    seedImports: imports.records.map((r) => ({
      importSource: r.get('importSource') as string,
      signedOffBy: (r.get('signedOffBy') as string | null) ?? null,
      signedOffAt: (r.get('signedOffAt') as string | null) ?? null,
    })),
  };
}

/**
 * Write a planned seed import inside the caller's transaction (use `executeWrite`). When a
 * sign-off is given it is recorded first, in the same transaction as the confirmed rows
 * (ADR-002 §4). Throws (rolling the whole transaction back) if the sign-off guard fails or a
 * planned row could not be written.
 */
export async function writeSeedImport(
  tx: ManagedTransaction,
  input: SeedImportWriteInput,
): Promise<SeedImportWriteResult> {
  const caseId = requireCaseId(input.caseId);
  assertSignOffGuard(input);
  assertSafeProps('node', input.nodes);
  assertSafeProps('evidence', input.evidence);
  assertSafeProps('stub', input.excludedStubs);
  assertSafeProps('assertion', input.assertions);
  assertSafeProps('topic', input.topics);
  assertSafeProps('pair', input.pairs);
  assertSafeProps('media', input.media);

  const counters = emptyCounters();
  const base = {
    caseId,
    importSource: input.importSource,
    signedOffBy: input.signOff?.signedOffBy ?? null,
    signedOffAt: input.signOff?.signedOffAt ?? null,
  };

  await runCounted(tx, counters, SEED_IMPORT_CYPHER.mergeCase, {
    ...base,
    title: input.caseTitle,
    summary: input.caseSummary,
  });

  let seedImportCreated = false;
  if (input.signOff) {
    const res = await tx.run(SEED_IMPORT_CYPHER.recordSeedSignOff, {
      ...base,
      note: input.signOff.note,
      auditId: input.auditId,
      auditTargetId: input.auditTargetId,
    });
    const u = res.summary.counters.updates();
    counters.nodesCreated += u.nodesCreated;
    counters.relationshipsCreated += u.relationshipsCreated;
    counters.propertiesSet += u.propertiesSet;
    counters.labelsAdded += u.labelsAdded;
    seedImportCreated = Boolean(res.records[0]?.get('createdNow'));
  } else {
    await runCounted(tx, counters, SEED_IMPORT_CYPHER.recordUnsignedImport, {
      ...base,
      auditId: input.auditId,
      reason: 'imported with --without-signoff; confirmed rows downgraded to suggested',
    });
  }

  const C = SEED_IMPORT_CYPHER;
  const created = {
    nodes: await runBatched(tx, counters, C.createNodes, base, input.nodes),
    excludedStubs: await runBatched(tx, counters, C.createExcludedStubs, base, input.excludedStubs),
    evidence: await runBatched(tx, counters, C.createEvidence, base, input.evidence),
    assertions: await runBatched(tx, counters, C.createAssertions, base, input.assertions),
    topics: 0,
    pairs: 0,
    media: 0,
  };
  await runBatched(tx, counters, C.supportAssertions, base, input.supportsAssertion);
  await runBatched(tx, counters, C.supportNodes, base, input.supportsNode);
  await runBatched(tx, counters, C.citeDocuments, base, input.citations);
  created.topics = await runBatched(tx, counters, C.createTopics, base, input.topics);
  await runBatched(tx, counters, C.concernNodes, base, input.concernsNode);
  await runBatched(tx, counters, C.concernAssertions, base, input.concernsAssertion);
  const settle = (relation: SeedSettle['relation'], kind: SeedSettle['sourceKind']) =>
    input.settles.filter((s) => s.relation === relation && s.sourceKind === kind);
  await runBatched(tx, counters, C.resolvesFromEvidence, base, settle('RESOLVES', 'Evidence'));
  await runBatched(tx, counters, C.resolvesFromDocument, base, settle('RESOLVES', 'Document'));
  await runBatched(tx, counters, C.narrowsFromEvidence, base, settle('NARROWS', 'Evidence'));
  await runBatched(tx, counters, C.narrowsFromDocument, base, settle('NARROWS', 'Document'));
  created.pairs = await runBatched(tx, counters, C.createPairs, base, input.pairs);
  const positions: SeedLink[] = [];
  for (const p of input.pairs) {
    positions.push({ sourceId: p.a, targetId: p.contradictionId });
    positions.push({ sourceId: p.b, targetId: p.contradictionId });
  }
  await runBatched(tx, counters, C.positionIn, base, positions);
  created.media = await runBatched(tx, counters, C.createMedia, base, input.media);
  const media = (relation: SeedMediaLink['relation']) =>
    input.mediaLinks.filter((m) => m.relation === relation);
  await runBatched(tx, counters, C.mediaDepicts, base, media('DEPICTS'));
  await runBatched(tx, counters, C.mediaPublishedIn, base, media('PUBLISHED_IN'));
  await runBatched(tx, counters, C.mediaCreditedTo, base, media('CREDITED_TO'));

  const d = input.driftIds;
  await runBatched(tx, counters, C.markNodeDrift, base, d.nodes, 'ids');
  await runBatched(tx, counters, C.markAssertionDrift, base, d.assertions, 'ids');
  await runBatched(tx, counters, C.markContradictionDrift, base, d.contradictions, 'ids');
  await runBatched(tx, counters, C.markPairDrift, base, d.pairs, 'ids');
  await runBatched(tx, counters, C.markMediaDrift, base, d.media, 'ids');

  return { created, seedImportCreated, counters };
}

// ---------------------------------------------------------------------------------------------
// Post-import checks
// ---------------------------------------------------------------------------------------------

export interface SeedCaseCounts {
  nodes: number;
  assertions: number;
  relatedTo: number;
  evidence: number;
  excludedStubs: number;
  contradictions: number;
  pairs: number;
  withdrawnPairs: number;
  media: number;
  assertionSupports: number;
  nodeSupports: number;
  seedImports: number;
  nodeStatuses: Record<string, number>;
  assertionStatuses: Record<string, number>;
  topicStates: Record<string, number>;
}

function tally(values: unknown[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[String(v)] = (out[String(v)] ?? 0) + 1;
  return out;
}

export async function seedCaseCounts(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<SeedCaseCounts | null> {
  const v = parseInput(CaseScoped, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(SEED_IMPORT_CYPHER.caseCounts, v);
    const r = res.records[0];
    if (!r) return null;
    const n = (k: string) => Number(r.get(k));
    return {
      nodes: n('nodes'),
      assertions: n('assertions'),
      relatedTo: n('relatedTo'),
      evidence: n('evidence'),
      excludedStubs: n('excludedStubs'),
      contradictions: n('contradictions'),
      pairs: n('pairs'),
      withdrawnPairs: n('withdrawnPairs'),
      media: n('media'),
      assertionSupports: n('assertionSupports'),
      nodeSupports: n('nodeSupports'),
      seedImports: n('seedImports'),
      nodeStatuses: tally(r.get('nodeStatuses') as unknown[]),
      assertionStatuses: tally(r.get('assertionStatuses') as unknown[]),
      topicStates: tally(r.get('topicStates') as unknown[]),
    };
  });
}

export interface IntegrityProblem {
  id: string;
  problem: string;
}

async function runCheck(db: Db, cypher: string, caseId: string): Promise<IntegrityProblem[]> {
  return executeRead(db, async (tx) => {
    const res = await tx.run(cypher, {
      caseId,
      excludedKeys: [...EXCLUDED_SOURCES.keys],
      retiredIds: [...EXCLUDED_SOURCES.retiredIds],
    });
    return res.records.map((r) => ({
      id: r.get('id') as string,
      problem: r.get('problem') as string,
    }));
  });
}

/** ADR-012 check: no usable row backed by an excluded source. Empty means clean. */
export async function checkNoExcludedSources(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<IntegrityProblem[]> {
  const v = parseInput(CaseScoped, input);
  return runCheck(db, SEED_IMPORT_CYPHER.checkNoExcludedSources, v.caseId);
}

/** ADR-006 / ADR-013 check: pairs have topics, are ordered, and withdrawn pairs use stubs. */
export async function checkContradictionIntegrity(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<IntegrityProblem[]> {
  const v = parseInput(CaseScoped, input);
  return runCheck(db, SEED_IMPORT_CYPHER.checkContradictionIntegrity, v.caseId);
}
