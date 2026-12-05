import {
  ChangeLinkStatusInput,
  CreateRelationshipInput,
  EntityId,
  LinkStatus,
  evaluateLinkStatusTransition,
  type AuditEvent,
  type CreatedBy,
  type Provenance,
  type Relationship,
} from '@crw/shared';
import { z } from 'zod';
import { QueryError, isConstraintViolation, parseInput } from '../src/errors';
import { uuidv7 } from '../src/ids';
import { type Db, executeRead, executeWrite } from '../src/tx';
import { CaseScoped, usableEvidenceCount } from './common';

/**
 * Links follow ADR-001: the :Assertion is the system of record,
 *   (:Node)-[:LINK_FROM]->(:Assertion)-[:LINK_TO]->(:Node)
 * and :RELATED_TO is a synced copy with the same id. Only the queries in this file write either,
 * and always both in one transaction. Endpoints are immutable; nothing here deletes a link.
 */

const REL_PROJECTION =
  `a {
  .id, .caseId, .type, .qualifier, .status, .confidence, .createdBy,
  .model, .promptVersion, .algorithm, .runId, .parameters, .score,
  fromId: s.id, toId: t.id,
  suggestedAt: toString(a.suggestedAt),
  createdAt: toString(a.createdAt), updatedAt: toString(a.updatedAt),
  evidenceCount: ` +
  usableEvidenceCount('a') +
  `
} AS rel`;

const MATCH_LINK = `
MATCH (s:Node {caseId: $caseId})-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId, id: $id})
      -[:LINK_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})`;

export const RELATIONSHIP_CYPHER = {
  /**
   * One statement, one transaction: the Assertion, its LINK_FROM / LINK_TO edges and the
   * RELATED_TO copy are created together or not at all. Missing endpoints give 0 rows and
   * write nothing.
   */
  createRelationship:
    `
MATCH (s:Node {caseId: $caseId, id: $fromId})
MATCH (t:Node {caseId: $caseId, id: $toId})
CREATE (a:Assertion {caseId: $caseId, id: $id, type: $type, qualifier: $qualifier,
                     status: $status, confidence: $confidence, createdBy: $createdBy,
                     model: $model, promptVersion: $promptVersion, algorithm: $algorithm,
                     runId: $runId, parameters: $parameters, score: $score,
                     suggestedAt: CASE WHEN $suggestedAt IS NULL THEN null ELSE datetime($suggestedAt) END,
                     createdAt: datetime(), updatedAt: datetime()})
CREATE (s)-[:LINK_FROM {caseId: $caseId}]->(a)
CREATE (a)-[:LINK_TO {caseId: $caseId}]->(t)
CREATE (s)-[r:RELATED_TO {caseId: $caseId, id: $id, type: $type, qualifier: $qualifier,
                          status: $status, confidence: $confidence, createdBy: $createdBy,
                          createdAt: a.createdAt}]->(t)
RETURN ` + REL_PROJECTION,

  getRelationship:
    MATCH_LINK +
    `
RETURN ` +
    REL_PROJECTION,

  listRelationships:
    `
MATCH (s:Node {caseId: $caseId})-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId})
      -[:LINK_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
WHERE $status IS NULL OR a.status = $status
RETURN ` +
    REL_PROJECTION +
    `
ORDER BY a.id`,

  /** Read current status and creator inside the write transaction, before deciding. */
  readLinkForStatusChange: `
MATCH (a:Assertion {caseId: $caseId, id: $id})
RETURN a.status AS status, a.createdBy AS createdBy`,

  /**
   * Update the Assertion and its RELATED_TO copy and write the AuditEvent, all in the same
   * transaction. `WHERE a.status = $from` makes a concurrent change return 0 rows.
   */
  applyLinkStatusChange: `
MATCH (a:Assertion {caseId: $caseId, id: $id})
WHERE a.status = $from
MATCH ()-[r:RELATED_TO {caseId: $caseId, id: $id}]->()
SET a.status = $to, r.status = $to, a.updatedAt = datetime(), a.updatedBy = $actorId
CREATE (a)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId, id: $auditId,
        action: 'link.status_change', targetKind: 'Assertion', targetId: $id,
        actorKind: $actorKind, actorId: $actorId, from: $from, to: $to, reason: $reason,
        at: datetime()})
RETURN ev {.id, .caseId, .action, .targetKind, .targetId, .actorKind, .actorId, .from, .to, .reason,
           at: toString(ev.at)} AS audit`,

  /** ADR-001 §3: must return 0 rows in CI and after every import. */
  checkAssertionSync: `
MATCH (s:Node {caseId: $caseId})-[r:RELATED_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
OPTIONAL MATCH (s)-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId, id: r.id})-[:LINK_TO {caseId: $caseId}]->(t)
WITH r, a
WHERE a IS NULL OR a.status <> r.status OR a.type <> r.type
   OR coalesce(a.qualifier, '') <> coalesce(r.qualifier, '')
   OR coalesce(a.confidence, -1.0) <> coalesce(r.confidence, -1.0)
   OR a.createdBy <> r.createdBy
RETURN r.id AS id, 'edge_without_matching_assertion_or_mismatch' AS problem
UNION
MATCH (a:Assertion {caseId: $caseId})
WHERE COUNT { (a)<-[:LINK_FROM {caseId: $caseId}]-(:Node {caseId: $caseId}) } <> 1
   OR COUNT { (a)-[:LINK_TO {caseId: $caseId}]->(:Node {caseId: $caseId}) } <> 1
   OR COUNT { ()-[:RELATED_TO {caseId: $caseId, id: a.id}]->() } <> 1
RETURN a.id AS id, 'assertion_orphan_or_bad_arity' AS problem`,
} as const;

function parseJson(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function toRelationship(raw: unknown): Relationship {
  const r = raw as Record<string, unknown>;
  const createdBy = r.createdBy as CreatedBy;
  const provenance: Provenance = {
    model: (r.model as string | null) ?? null,
    promptVersion: (r.promptVersion as string | null) ?? null,
    algorithm: (r.algorithm as string | null) ?? null,
    runId: (r.runId as string | null) ?? null,
    parameters: parseJson(r.parameters),
    score: (r.score as number | null) ?? null,
    suggestedAt: (r.suggestedAt as string | null) ?? null,
  };
  const hasProvenance = Object.values(provenance).some((x) => x !== null);
  return {
    id: r.id as string,
    caseId: r.caseId as string,
    fromId: r.fromId as string,
    toId: r.toId as string,
    type: r.type as Relationship['type'],
    qualifier: (r.qualifier as string | null) ?? null,
    status: r.status as Relationship['status'],
    confidence: (r.confidence as number | null) ?? null,
    createdBy,
    createdAt: r.createdAt as string,
    updatedAt: r.updatedAt as string,
    provenance: hasProvenance ? provenance : null,
    evidenceCount: Number(r.evidenceCount ?? 0),
  };
}

export async function createRelationship(
  db: Db,
  input: CreateRelationshipInput,
): Promise<Relationship> {
  const v = parseInput(CreateRelationshipInput, input);
  const p = v.provenance;
  const params = {
    caseId: v.caseId,
    id: v.id ?? uuidv7(),
    fromId: v.fromId,
    toId: v.toId,
    type: v.type,
    qualifier: v.qualifier,
    status: v.status,
    confidence: v.confidence,
    createdBy: v.createdBy,
    model: p?.model ?? null,
    promptVersion: p?.promptVersion ?? null,
    algorithm: p?.algorithm ?? null,
    runId: p?.runId ?? null,
    parameters: p?.parameters ? JSON.stringify(p.parameters) : null,
    score: p?.score ?? null,
    suggestedAt: p?.suggestedAt ?? null,
  };
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(RELATIONSHIP_CYPHER.createRelationship, params);
      const rec = res.records[0];
      if (!rec) {
        throw new QueryError('NOT_FOUND', 'Endpoint node not found in this case', {
          fromId: v.fromId,
          toId: v.toId,
        });
      }
      return toRelationship(rec.get('rel'));
    });
  } catch (err) {
    if (isConstraintViolation(err)) {
      throw new QueryError('ALREADY_EXISTS', 'Link id already exists in this case', {
        id: params.id,
      });
    }
    throw err;
  }
}

const GetRelationshipInput = CaseScoped.extend({ id: EntityId });

export async function getRelationship(
  db: Db,
  input: z.input<typeof GetRelationshipInput>,
): Promise<Relationship | null> {
  const v = parseInput(GetRelationshipInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(RELATIONSHIP_CYPHER.getRelationship, v);
    const rec = res.records[0];
    return rec ? toRelationship(rec.get('rel')) : null;
  });
}

const ListRelationshipsInput = CaseScoped.extend({
  status: LinkStatus.nullable().default(null),
});

export async function listRelationships(
  db: Db,
  input: z.input<typeof ListRelationshipsInput>,
): Promise<Relationship[]> {
  const v = parseInput(ListRelationshipsInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(RELATIONSHIP_CYPHER.listRelationships, v);
    return res.records.map((r) => toRelationship(r.get('rel')));
  });
}

export interface LinkStatusChangeResult {
  relationship: Relationship;
  audit: AuditEvent;
  /** True when the link is now confirmed with no usable Evidence: the UI must show the gap. */
  unsourced: boolean;
}

/**
 * Change a link's status (human review). Enforces the status machine in
 * `evaluateLinkStatusTransition` (packages/shared): only a human actor with an id may change a
 * status, so ai/analytics suggestions are never confirmed automatically. The Assertion, its
 * RELATED_TO copy and an (:AuditEvent) are written in one transaction.
 */
export async function changeLinkStatus(
  db: Db,
  input: ChangeLinkStatusInput,
): Promise<LinkStatusChangeResult> {
  const v = parseInput(ChangeLinkStatusInput, input);
  return executeWrite(db, async (tx) => {
    const cur = await tx.run(RELATIONSHIP_CYPHER.readLinkForStatusChange, {
      caseId: v.caseId,
      id: v.id,
    });
    const row = cur.records[0];
    if (!row) throw new QueryError('NOT_FOUND', 'Link not found', { id: v.id });
    const from = row.get('status') as LinkStatus;
    const createdBy = row.get('createdBy') as CreatedBy;

    const decision = evaluateLinkStatusTransition({
      from,
      to: v.to,
      createdBy,
      actor: v.actor,
      expectedFrom: v.expectedFrom,
    });
    if (!decision.ok) {
      throw new QueryError(decision.code, decision.message, { id: v.id, from, to: v.to });
    }

    const applied = await tx.run(RELATIONSHIP_CYPHER.applyLinkStatusChange, {
      caseId: v.caseId,
      id: v.id,
      from,
      to: v.to,
      actorKind: v.actor.kind,
      actorId: v.actor.id,
      reason: v.reason,
      auditId: uuidv7(),
    });
    const auditRec = applied.records[0];
    if (!auditRec) {
      throw new QueryError(
        'STALE_STATUS',
        'Link status changed concurrently or link is out of sync',
        {
          id: v.id,
        },
      );
    }
    const relRes = await tx.run(RELATIONSHIP_CYPHER.getRelationship, {
      caseId: v.caseId,
      id: v.id,
    });
    const relationship = toRelationship(relRes.records[0]?.get('rel'));
    return {
      relationship,
      audit: auditRec.get('audit') as AuditEvent,
      unsourced: relationship.status === 'confirmed' && relationship.evidenceCount === 0,
    };
  });
}

export interface SyncProblem {
  id: string;
  problem: string;
}

/** ADR-001: Assertion / RELATED_TO drift for one case. Empty means in sync. */
export async function checkAssertionSync(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<SyncProblem[]> {
  const v = parseInput(CaseScoped, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(RELATIONSHIP_CYPHER.checkAssertionSync, v);
    return res.records.map((r) => ({
      id: r.get('id') as string,
      problem: r.get('problem') as string,
    }));
  });
}
