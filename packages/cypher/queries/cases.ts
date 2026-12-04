import { Case, CaseId, CreateCaseInput } from '@crw/shared';
import { z } from 'zod';
import { QueryError, isConstraintViolation, parseInput, requireCaseId } from '../src/errors';
import { type Db, executeRead, executeWrite } from '../src/tx';

const CASE_PROJECTION = `c {
  .caseId, .title, .status, .summary,
  createdAt: toString(c.createdAt), updatedAt: toString(c.updatedAt)
} AS c`;

export const CASE_CYPHER = {
  createCase:
    `
CREATE (c:Case {caseId: $caseId, title: $title, status: $status, summary: $summary,
                createdAt: datetime(), updatedAt: datetime()})
RETURN ` + CASE_PROJECTION,

  getCase:
    `
MATCH (c:Case {caseId: $caseId})
RETURN ` + CASE_PROJECTION,

  /**
   * listCases is the one case query that is not scoped to a single caseId: it returns case
   * headers only (no nodes, links or evidence), optionally restricted to $caseIds.
   */
  listCases:
    `
MATCH (c:Case)
WHERE $caseIds IS NULL OR c.caseId IN $caseIds
RETURN ` +
    CASE_PROJECTION +
    `
ORDER BY c.caseId`,
} as const;

function toCase(raw: unknown): Case {
  const c = raw as Record<string, unknown>;
  return {
    caseId: c.caseId as string,
    title: c.title as string,
    status: c.status as string,
    summary: (c.summary as string | null | undefined) ?? null,
    createdAt: c.createdAt as string,
    updatedAt: c.updatedAt as string,
  };
}

export async function createCase(db: Db, input: CreateCaseInput): Promise<Case> {
  const v = parseInput(CreateCaseInput, input);
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(CASE_CYPHER.createCase, v);
      return toCase(res.records[0]?.get('c'));
    });
  } catch (err) {
    if (isConstraintViolation(err)) {
      throw new QueryError('ALREADY_EXISTS', 'Case already exists', { caseId: v.caseId });
    }
    throw err;
  }
}

export async function getCase(db: Db, input: { caseId: string }): Promise<Case | null> {
  const caseId = requireCaseId(input?.caseId);
  return executeRead(db, async (tx) => {
    const res = await tx.run(CASE_CYPHER.getCase, { caseId });
    const rec = res.records[0];
    return rec ? toCase(rec.get('c')) : null;
  });
}

const ListCasesInput = z.object({ caseIds: z.array(CaseId).nullable().default(null) });

/** Case headers only. Pass `caseIds` to restrict to the cases a caller may see. */
export async function listCases(
  db: Db,
  input: z.input<typeof ListCasesInput> = {},
): Promise<Case[]> {
  const parsed = ListCasesInput.safeParse(input);
  if (!parsed.success) throw new QueryError('VALIDATION_FAILED', 'Invalid caseIds');
  return executeRead(db, async (tx) => {
    const res = await tx.run(CASE_CYPHER.listCases, parsed.data);
    return res.records.map((r) => toCase(r.get('c')));
  });
}
