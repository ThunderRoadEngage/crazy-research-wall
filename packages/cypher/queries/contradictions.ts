import {
  CreateContradictionInput,
  sortContradictions,
  type Contradiction,
  type ContradictionConcern,
  type ContradictionPair,
} from '@crw/shared';
import type { z } from 'zod';
import { QueryError, isConstraintViolation, parseInput } from '../src/errors';
import { uuidv7 } from '../src/ids';
import { type Db, executeRead, executeWrite } from '../src/tx';
import { CaseScoped } from './common';

/**
 * Contradictions (ADR-006, ADR-013). Topics are never hidden: the default list returns every
 * state, ordered unresolved, narrowed, resolved, withdrawn (via `sortContradictions`).
 * State transitions (human-only, audited with :StateChange) are not part of this step.
 */

const TOPIC_PROJECTION = `k {
  .id, .caseId, .title, .state, .seedStatusLabel, .resolutionNote, .gaps,
  .withdrawnReason, .withdrawnLabel,
  createdAt: toString(k.createdAt),
  concerns: COLLECT {
    MATCH (k)-[:CONCERNS {caseId: $caseId}]->(t)
    WHERE t.caseId = $caseId
    RETURN {id: t.id, kind: head(labels(t)),
            label: CASE WHEN t.privacy = 'private_witness' THEN coalesce(t.displayName, t.label)
                        ELSE coalesce(t.label, t.type) END}
  },
  pairs: COLLECT {
    MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId, contradictionId: k.id}]->(eb:Evidence {caseId: $caseId})
    RETURN {id: x.id, a: ea.id, b: eb.id, aspect: x.aspect, pairState: x.pairState,
            withdrawnReason: x.withdrawnReason,
            aExcluded: coalesce(ea.excluded, false), bExcluded: coalesce(eb.excluded, false)}
  },
  settledBy: COLLECT {
    MATCH (r)-[:RESOLVES|NARROWS {caseId: $caseId}]->(k)
    WHERE r.caseId = $caseId
    RETURN r.id
  }
} AS k`;

export const CONTRADICTION_CYPHER = {
  createContradiction:
    `
MATCH (c:Case {caseId: $caseId})
CREATE (k:Contradiction {caseId: $caseId, id: $id, title: $title, state: 'unresolved',
                         gaps: $gaps, createdBy: $createdBy, createdAt: datetime()})
RETURN ` + TOPIC_PROJECTION,

  /** listAllContradictions (seed-mapping §5.2): all four states; ordering applied in TS. */
  listContradictions:
    `
MATCH (k:Contradiction {caseId: $caseId})
RETURN ` + TOPIC_PROJECTION,
} as const;

export function toContradiction(raw: unknown): Contradiction {
  const k = raw as Record<string, unknown>;
  const s = (key: string) => (k[key] as string | null | undefined) ?? null;
  const pairs = ((k.pairs as Record<string, unknown>[] | undefined) ?? []).map(
    (p): ContradictionPair => ({
      id: p.id as string,
      a: p.a as string,
      b: p.b as string,
      aspect: (p.aspect as string | null) ?? null,
      pairState: p.pairState as ContradictionPair['pairState'],
      withdrawnReason: (p.withdrawnReason as string | null) ?? null,
      aExcluded: Boolean(p.aExcluded),
      bExcluded: Boolean(p.bExcluded),
    }),
  );
  pairs.sort((x, y) => x.id.localeCompare(y.id));
  return {
    id: k.id as string,
    caseId: k.caseId as string,
    title: k.title as string,
    state: k.state as Contradiction['state'],
    seedStatusLabel: s('seedStatusLabel'),
    resolutionNote: s('resolutionNote'),
    gaps: s('gaps'),
    withdrawnReason: s('withdrawnReason'),
    withdrawnLabel: s('withdrawnLabel'),
    createdAt: s('createdAt'),
    concerns: ((k.concerns as ContradictionConcern[] | undefined) ?? []).map((c) => ({
      id: c.id,
      kind: c.kind,
      label: c.label ?? null,
    })),
    pairs,
    settledBy: ((k.settledBy as string[] | undefined) ?? []).slice().sort(),
  };
}

/** Record a new topic. It starts `unresolved`; other states need an audited transition. */
export async function createContradiction(
  db: Db,
  input: CreateContradictionInput,
): Promise<Contradiction> {
  const v = parseInput(CreateContradictionInput, input);
  const id = v.id ?? uuidv7();
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(CONTRADICTION_CYPHER.createContradiction, { ...v, id });
      const rec = res.records[0];
      if (!rec) throw new QueryError('NOT_FOUND', 'Case not found', { caseId: v.caseId });
      return toContradiction(rec.get('k'));
    });
  } catch (err) {
    if (isConstraintViolation(err)) {
      throw new QueryError('ALREADY_EXISTS', 'Contradiction id already exists in this case', {
        id,
      });
    }
    throw err;
  }
}

/** Default contradictions panel: every topic, unresolved first and withdrawn last. */
export async function listContradictions(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<Contradiction[]> {
  const v = parseInput(CaseScoped, input);
  const rows = await executeRead(db, async (tx) => {
    const res = await tx.run(CONTRADICTION_CYPHER.listContradictions, v);
    return res.records.map((r) => toContradiction(r.get('k')));
  });
  return sortContradictions(rows);
}
