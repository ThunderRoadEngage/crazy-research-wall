import {
  AttachEvidenceInput,
  CreateEvidenceInput,
  EntityId,
  ReviseEvidenceInput,
  SupportTargetKind,
  type Evidence,
} from '@crw/shared';
import type { ManagedTransaction } from 'neo4j-driver';
import { z } from 'zod';
import { QueryError, isConstraintViolation, parseInput } from '../src/errors';
import { uuidv7 } from '../src/ids';
import { type Db, executeRead, executeWrite } from '../src/tx';
import { CaseScoped } from './common';
import { findExclusion, isRestrictedLocalPath } from './excluded';

/**
 * Evidence is append-only (ADR-005). There is deliberately no update query: rows are CREATEd
 * (never MERGEd, so an existing id fails instead of being overwritten) and superseded by a new
 * row linked with (:Evidence)-[:REVISION_OF {caseId, reason, createdAt}]->(:Evidence).
 */

const EVIDENCE_PROJECTION = `e {
  .id, .caseId, .claim, .sourceTitle, .sourceUrl, .sourceDate, .sourceType, .reliability,
  .sourceKey, .independenceGroup, .locatorDocumentId, .locatorPages, .locatorScanPages,
  .locatorRaw, .createdBy,
  excluded: coalesce(e.excluded, false),
  revisionOf: head(COLLECT { MATCH (e)-[:REVISION_OF {caseId: $caseId}]->(prev:Evidence {caseId: $caseId}) RETURN prev.id }),
  createdAt: toString(e.createdAt)
} AS e`;

const EVIDENCE_PROPS = `caseId: $caseId, id: $id, claim: $claim, sourceTitle: $sourceTitle,
  sourceUrl: $sourceUrl, sourceDate: $sourceDate, sourceType: $sourceType,
  reliability: $reliability, sourceKey: $sourceKey, independenceGroup: $independenceGroup,
  locatorDocumentId: $locatorDocumentId, locatorPages: $locatorPages,
  locatorScanPages: $locatorScanPages, locatorRaw: $locatorRaw,
  excluded: false, createdBy: $createdBy, createdAt: datetime()`;

export const EVIDENCE_CYPHER = {
  createEvidence:
    `
MATCH (c:Case {caseId: $caseId})
CREATE (e:Evidence {` +
    EVIDENCE_PROPS +
    `})
RETURN ` +
    EVIDENCE_PROJECTION,

  /** The earlier row is matched, never SET: it stays exactly as it was. */
  reviseEvidence:
    `
MATCH (old:Evidence {caseId: $caseId, id: $revisesId})
WHERE coalesce(old.excluded, false) = false
CREATE (e:Evidence {` +
    EVIDENCE_PROPS +
    `})
CREATE (e)-[:REVISION_OF {caseId: $caseId, reason: $reason, createdAt: datetime()}]->(old)
RETURN ` +
    EVIDENCE_PROJECTION,

  getEvidence:
    `
MATCH (e:Evidence {caseId: $caseId, id: $id})
RETURN ` + EVIDENCE_PROJECTION,

  /** Pre-check inside the attach transaction: target exists, evidence exists and is usable. */
  readAttachAssertion: `
OPTIONAL MATCH (a:Assertion {caseId: $caseId, id: $targetId})
OPTIONAL MATCH (e:Evidence {caseId: $caseId, id: $evidenceId})
RETURN a IS NOT NULL AS targetFound, e IS NOT NULL AS evidenceFound,
       coalesce(e.excluded, false) AS excluded`,

  readAttachNode: `
OPTIONAL MATCH (n:Node {caseId: $caseId, id: $targetId})
OPTIONAL MATCH (e:Evidence {caseId: $caseId, id: $evidenceId})
RETURN n IS NOT NULL AS targetFound, e IS NOT NULL AS evidenceFound,
       coalesce(e.excluded, false) AS excluded`,

  /** Relationship-level support (ADR-001). Never to an excluded stub (ADR-012). */
  attachToAssertion: `
MATCH (a:Assertion {caseId: $caseId, id: $targetId})
MATCH (e:Evidence {caseId: $caseId, id: $evidenceId})
WHERE coalesce(e.excluded, false) = false
MERGE (a)-[s:SUPPORTED_BY {caseId: $caseId}]->(e)
  ON CREATE SET s.createdAt = datetime(), s.createdBy = $createdBy
RETURN count(s) AS linked`,

  /** Entity-level support. Never to an excluded stub (ADR-012). */
  attachToNode: `
MATCH (n:Node {caseId: $caseId, id: $targetId})
MATCH (e:Evidence {caseId: $caseId, id: $evidenceId})
WHERE coalesce(e.excluded, false) = false
MERGE (n)-[s:SUPPORTED_BY {caseId: $caseId}]->(e)
  ON CREATE SET s.createdAt = datetime(), s.createdBy = $createdBy
RETURN count(s) AS linked`,

  /** Default evidence panel: excluded stubs are omitted (ADR-012). */
  listEvidenceForAssertion:
    `
MATCH (a:Assertion {caseId: $caseId, id: $targetId})-[:SUPPORTED_BY {caseId: $caseId}]->(e:Evidence {caseId: $caseId})
WHERE coalesce(e.excluded, false) = false
RETURN ` +
    EVIDENCE_PROJECTION +
    `
ORDER BY e.id`,

  listEvidenceForNode:
    `
MATCH (n:Node {caseId: $caseId, id: $targetId})-[:SUPPORTED_BY {caseId: $caseId}]->(e:Evidence {caseId: $caseId})
WHERE coalesce(e.excluded, false) = false
RETURN ` +
    EVIDENCE_PROJECTION +
    `
ORDER BY e.id`,
} as const;

export function toEvidence(raw: unknown): Evidence {
  const e = raw as Record<string, unknown>;
  const s = (k: string) => (e[k] as string | null | undefined) ?? null;
  return {
    id: e.id as string,
    caseId: e.caseId as string,
    claim: e.claim as string,
    sourceTitle: s('sourceTitle'),
    sourceUrl: s('sourceUrl'),
    sourceDate: s('sourceDate'),
    sourceType: s('sourceType') as Evidence['sourceType'],
    reliability: e.reliability as number,
    sourceKey: s('sourceKey'),
    independenceGroup: s('independenceGroup'),
    locatorDocumentId: s('locatorDocumentId'),
    locatorPages: (e.locatorPages as number[] | null | undefined) ?? null,
    locatorScanPages: (e.locatorScanPages as number[] | null | undefined) ?? null,
    locatorRaw: s('locatorRaw'),
    excluded: Boolean(e.excluded),
    revisionOf: s('revisionOf'),
    createdBy: s('createdBy'),
    createdAt: e.createdAt as string,
  };
}

/** Refuse excluded sources (ADR-012) and local `_raw/` paths (CLAUDE.md) before any write. */
export function assertUsableSource(v: {
  id?: string | null;
  sourceKey: string | null;
  independenceGroup: string | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
}): void {
  const hit = findExclusion(v);
  if (hit) {
    throw new QueryError('EXCLUDED_SOURCE', 'Evidence matches an excluded source (ADR-012)', {
      match: hit,
    });
  }
  if (isRestrictedLocalPath(v.sourceUrl)) {
    throw new QueryError('RESTRICTED_SOURCE', 'Evidence may not point at a local _raw/ path');
  }
}

function evidenceParams(v: z.output<typeof CreateEvidenceInput>, id: string) {
  return {
    caseId: v.caseId,
    id,
    claim: v.claim,
    sourceTitle: v.sourceTitle,
    sourceUrl: v.sourceUrl,
    sourceDate: v.sourceDate,
    sourceType: v.sourceType,
    reliability: v.reliability,
    sourceKey: v.sourceKey,
    independenceGroup: v.independenceGroup,
    locatorDocumentId: v.locatorDocumentId,
    locatorPages: v.locatorPages,
    locatorScanPages: v.locatorScanPages,
    locatorRaw: v.locatorRaw,
    createdBy: v.createdBy,
  };
}

function rethrowDuplicate(err: unknown, id: string): never {
  if (isConstraintViolation(err)) {
    throw new QueryError(
      'ALREADY_EXISTS',
      'Evidence id already exists; evidence is append-only, use reviseEvidence (ADR-005)',
      { id },
    );
  }
  throw err;
}

/** Record a new Evidence row. Never overwrites an existing row. */
export async function createEvidence(db: Db, input: CreateEvidenceInput): Promise<Evidence> {
  const v = parseInput(CreateEvidenceInput, input);
  const id = v.id ?? uuidv7();
  assertUsableSource({ ...v, id });
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(EVIDENCE_CYPHER.createEvidence, evidenceParams(v, id));
      const rec = res.records[0];
      if (!rec) throw new QueryError('NOT_FOUND', 'Case not found', { caseId: v.caseId });
      return toEvidence(rec.get('e'));
    });
  } catch (err) {
    rethrowDuplicate(err, id);
  }
}

/** Supersede an Evidence row with a new one linked by REVISION_OF. The old row is untouched. */
export async function reviseEvidence(db: Db, input: ReviseEvidenceInput): Promise<Evidence> {
  const v = parseInput(ReviseEvidenceInput, input);
  const id = v.id ?? uuidv7();
  if (id === v.revisesId) {
    throw new QueryError('VALIDATION_FAILED', 'A revision needs a new id (ADR-005)');
  }
  assertUsableSource({ ...v, id });
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(EVIDENCE_CYPHER.reviseEvidence, {
        ...evidenceParams(v, id),
        revisesId: v.revisesId,
        reason: v.reason,
      });
      const rec = res.records[0];
      if (!rec) {
        throw new QueryError('NOT_FOUND', 'Evidence to revise not found or is an excluded stub', {
          id: v.revisesId,
        });
      }
      return toEvidence(rec.get('e'));
    });
  } catch (err) {
    rethrowDuplicate(err, id);
  }
}

const GetEvidenceInput = CaseScoped.extend({ id: EntityId });

export async function getEvidence(
  db: Db,
  input: z.input<typeof GetEvidenceInput>,
): Promise<Evidence | null> {
  const v = parseInput(GetEvidenceInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(EVIDENCE_CYPHER.getEvidence, v);
    const rec = res.records[0];
    return rec ? toEvidence(rec.get('e')) : null;
  });
}

async function attachIn(
  tx: ManagedTransaction,
  v: z.output<typeof AttachEvidenceInput>,
): Promise<void> {
  const isAssertion = v.targetKind === 'Assertion';
  const params = {
    caseId: v.caseId,
    targetId: v.targetId,
    evidenceId: v.evidenceId,
    createdBy: v.createdBy,
  };
  const check = await tx.run(
    isAssertion ? EVIDENCE_CYPHER.readAttachAssertion : EVIDENCE_CYPHER.readAttachNode,
    params,
  );
  const row = check.records[0];
  if (!row?.get('targetFound')) {
    throw new QueryError('NOT_FOUND', v.targetKind + ' not found', { id: v.targetId });
  }
  if (!row.get('evidenceFound')) {
    throw new QueryError('NOT_FOUND', 'Evidence not found', { id: v.evidenceId });
  }
  if (row.get('excluded')) {
    throw new QueryError('EXCLUDED_STUB', 'Excluded stubs cannot support anything (ADR-012)', {
      id: v.evidenceId,
    });
  }
  await tx.run(
    isAssertion ? EVIDENCE_CYPHER.attachToAssertion : EVIDENCE_CYPHER.attachToNode,
    params,
  );
}

/**
 * Attach Evidence to a link (`Assertion`, ADR-001) or an entity (`Node`) with SUPPORTED_BY.
 * Idempotent: attaching twice keeps one edge.
 */
export async function attachEvidence(db: Db, input: AttachEvidenceInput): Promise<void> {
  const v = parseInput(AttachEvidenceInput, input);
  await executeWrite(db, (tx) => attachIn(tx, v));
}

const ListEvidenceForInput = CaseScoped.extend({
  targetKind: SupportTargetKind,
  targetId: EntityId,
});

export async function listEvidenceFor(
  db: Db,
  input: z.input<typeof ListEvidenceForInput>,
): Promise<Evidence[]> {
  const v = parseInput(ListEvidenceForInput, input);
  const cypher =
    v.targetKind === 'Assertion'
      ? EVIDENCE_CYPHER.listEvidenceForAssertion
      : EVIDENCE_CYPHER.listEvidenceForNode;
  return executeRead(db, async (tx) => {
    const res = await tx.run(cypher, { caseId: v.caseId, targetId: v.targetId });
    return res.records.map((r) => toEvidence(r.get('e')));
  });
}
