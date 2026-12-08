import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  attachEvidence,
  changeLinkStatus,
  checkAssertionSync,
  createCase,
  createContradiction,
  createEvidence,
  createNode,
  createRelationship,
  getEvidence,
  getGraph,
  getNode,
  getRelationship,
  listContradictions,
  listNodes,
  reviseEvidence,
  runMigrations,
  type Db,
} from '../src/index';
import { cleanupCases, connectTestDb, randomCaseId } from './int-helpers';

const db: Db | null = await connectTestDb();
const created: string[] = [];

async function newCase(): Promise<string> {
  const caseId = randomCaseId();
  created.push(caseId);
  await createCase(db as Db, { caseId, title: 'Integration test ' + caseId });
  return caseId;
}

async function count(cypher: string, params: Record<string, unknown>): Promise<number> {
  const session = (db as Db).driver.session({ database: (db as Db).database });
  try {
    const res = await session.run(cypher, params);
    return Number(res.records[0]?.get('n') ?? 0);
  } finally {
    await session.close();
  }
}

describe.skipIf(!db)('integration (Neo4j)', () => {
  const d = db as Db;

  beforeAll(async () => {
    // Idempotent; in CI `pnpm migrate` has already run, so this applies nothing.
    await runMigrations(d.driver, { database: d.database });
  });

  afterAll(async () => {
    if (!db) return;
    await cleanupCases(db, created);
    await db.driver.close();
  });

  describe('migration runner', () => {
    it('is idempotent and records every migration', async () => {
      const second = await runMigrations(d.driver, { database: d.database });
      expect(second.applied).toEqual([]);
      expect(second.skipped).toEqual([
        '001_constraints.cypher',
        '002_indexes.cypher',
        '003_wall_layout.cypher',
      ]);
      expect(
        await count(
          "MATCH (m:Migration) WHERE m.id IN ['001', '002'] AND m.checksum IS NOT NULL AND m.appliedAt IS NOT NULL RETURN count(m) AS n",
          {},
        ),
      ).toBe(2);
      expect(
        await count(
          "SHOW CONSTRAINTS YIELD name WHERE name IN ['node_case_id', 'related_to_case_id'] RETURN count(*) AS n",
          {},
        ),
      ).toBe(2);
    });
  });

  describe('caseId isolation', () => {
    it('keeps same-id entities in different cases apart', async () => {
      const a = await newCase();
      const b = await newCase();
      await createNode(d, { caseId: a, id: 'P001', type: 'Person', label: 'A person' });
      await createNode(d, { caseId: a, id: 'L001', type: 'Location', label: 'A place' });
      await createNode(d, { caseId: b, id: 'P001', type: 'Person', label: 'B person' });
      await createRelationship(d, {
        caseId: a,
        id: 'R001',
        fromId: 'P001',
        toId: 'L001',
        type: 'SEEN_AT',
        createdBy: 'investigator',
        status: 'confirmed',
      });

      expect((await listNodes(d, { caseId: b })).map((n) => n.label)).toEqual(['B person']);
      expect(await getNode(d, { caseId: b, id: 'L001' })).toBeNull();
      expect(await getRelationship(d, { caseId: b, id: 'R001' })).toBeNull();

      const graphB = await getGraph(d, { caseId: b });
      expect(graphB.nodes.map((n) => n.id)).toEqual(['P001']);
      expect(graphB.edges).toEqual([]);

      // A link in B cannot reach A's node L001.
      await expect(
        createRelationship(d, {
          caseId: b,
          fromId: 'P001',
          toId: 'L001',
          type: 'SEEN_AT',
          createdBy: 'investigator',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      // Evidence in A cannot support B's node.
      const ev = await createEvidence(d, {
        caseId: a,
        claim: 'c',
        reliability: 0.5,
        createdBy: 'm',
      });
      await expect(
        attachEvidence(d, {
          caseId: b,
          evidenceId: ev.id,
          targetKind: 'Node',
          targetId: 'P001',
          createdBy: 'm',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });

      // No edge anywhere joins the two cases.
      expect(
        await count(
          'MATCH (x)-[r]-(y) WHERE x.caseId = $a AND y.caseId = $b RETURN count(r) AS n',
          { a, b },
        ),
      ).toBe(0);
    });
  });

  describe('ADR-001 Assertion + RELATED_TO', () => {
    it('writes both in one transaction with the same id, or neither', async () => {
      const c = await newCase();
      await createNode(d, { caseId: c, id: 'P1', type: 'Person', label: 'p' });
      await createNode(d, { caseId: c, id: 'E1', type: 'Event', label: 'e' });
      const rel = await createRelationship(d, {
        caseId: c,
        fromId: 'P1',
        toId: 'E1',
        type: 'PARTICIPATED_IN',
        qualifier: 'searcher',
        confidence: 0.8,
        createdBy: 'investigator',
      });
      expect(rel.status).toBe('suggested');
      expect(
        await count(
          'MATCH (:Node {caseId: $c, id: "P1"})-[r:RELATED_TO {caseId: $c, id: $id}]->(:Node {caseId: $c, id: "E1"}) RETURN count(r) AS n',
          { c, id: rel.id },
        ),
      ).toBe(1);
      expect(await checkAssertionSync(d, { caseId: c })).toEqual([]);

      // Missing endpoint: nothing written at all.
      await expect(
        createRelationship(d, {
          caseId: c,
          id: 'R-missing',
          fromId: 'P1',
          toId: 'NOPE',
          type: 'NEAR',
          createdBy: 'investigator',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(
        await count('MATCH (a:Assertion {caseId: $c, id: "R-missing"}) RETURN count(a) AS n', {
          c,
        }),
      ).toBe(0);

      // Duplicate id: the RELATED_TO constraint aborts the transaction; no half-written link.
      await expect(
        createRelationship(d, {
          caseId: c,
          id: rel.id,
          fromId: 'E1',
          toId: 'P1',
          type: 'NEAR',
          createdBy: 'investigator',
        }),
      ).rejects.toMatchObject({ code: 'ALREADY_EXISTS' });
      expect(await count('MATCH (a:Assertion {caseId: $c}) RETURN count(a) AS n', { c })).toBe(1);
      expect(await checkAssertionSync(d, { caseId: c })).toEqual([]);
    });
  });

  describe('no auto-confirm for ai/analytics suggestions', () => {
    it.each(['ai', 'analytics'] as const)(
      '%s suggestion needs a human to confirm',
      async (kind) => {
        const c = await newCase();
        await createNode(d, { caseId: c, id: 'P1', type: 'Person', label: 'p' });
        await createNode(d, { caseId: c, id: 'P2', type: 'Person', label: 'q' });
        const provenance =
          kind === 'ai'
            ? {
                model: 'test-model',
                promptVersion: 'v1',
                score: 0.6,
                suggestedAt: '2026-12-04T00:00:00Z',
              }
            : {
                algorithm: 'adamicAdar',
                runId: 'run-1',
                parameters: { topK: 5 },
                score: 0.4,
                suggestedAt: '2026-12-04T00:00:00Z',
              };
        const rel = await createRelationship(d, {
          caseId: c,
          fromId: 'P1',
          toId: 'P2',
          type: 'ASSOCIATED_WITH',
          createdBy: kind,
          provenance,
        });
        expect(rel.provenance?.score).toBe(provenance.score);

        await expect(
          changeLinkStatus(d, {
            caseId: c,
            id: rel.id,
            to: 'confirmed',
            actor: { kind, id: 'bot' },
          }),
        ).rejects.toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
        expect((await getRelationship(d, { caseId: c, id: rel.id }))?.status).toBe('suggested');
        expect(await count('MATCH (ev:AuditEvent {caseId: $c}) RETURN count(ev) AS n', { c })).toBe(
          0,
        );

        const out = await changeLinkStatus(d, {
          caseId: c,
          id: rel.id,
          to: 'confirmed',
          actor: { kind: 'human', id: 'mystic' },
          expectedFrom: 'suggested',
          reason: 'reviewed',
        });
        expect(out.relationship.status).toBe('confirmed');
        expect(out.unsourced).toBe(true);
        expect(out.audit).toMatchObject({
          action: 'link.status_change',
          actorKind: 'human',
          actorId: 'mystic',
          from: 'suggested',
          to: 'confirmed',
        });
        expect(
          await count(
            'MATCH (:Assertion {caseId: $c, id: $id})-[:HAS_AUDIT_EVENT {caseId: $c}]->(ev:AuditEvent {caseId: $c}) RETURN count(ev) AS n',
            { c, id: rel.id },
          ),
        ).toBe(1);
        expect(await checkAssertionSync(d, { caseId: c })).toEqual([]);

        // Confirmed without evidence is surfaced as unsourced until evidence is attached.
        let edge = (await getGraph(d, { caseId: c })).edges[0];
        expect(edge).toMatchObject({ status: 'confirmed', unsourced: true, evidenceCount: 0 });
        const ev = await createEvidence(d, {
          caseId: c,
          claim: 'c',
          reliability: 0.7,
          createdBy: 'm',
        });
        await attachEvidence(d, {
          caseId: c,
          evidenceId: ev.id,
          targetKind: 'Assertion',
          targetId: rel.id,
          createdBy: 'mystic',
        });
        edge = (await getGraph(d, { caseId: c })).edges[0];
        expect(edge).toMatchObject({ unsourced: false, evidenceCount: 1 });

        // Stale optimistic check.
        await expect(
          changeLinkStatus(d, {
            caseId: c,
            id: rel.id,
            to: 'disputed',
            actor: { kind: 'human', id: 'mystic' },
            expectedFrom: 'suggested',
            // ADR-018 §2: disputing needs a reason, so the stale check is what fails here.
            reason: 'stale check',
          }),
        ).rejects.toMatchObject({ code: 'STALE_STATUS' });
      },
    );
  });

  describe('evidence is append-only (ADR-005)', () => {
    it('refuses overwrites and links revisions without touching the original', async () => {
      const c = await newCase();
      const original = await createEvidence(d, {
        caseId: c,
        id: 'EV001',
        claim: 'original claim',
        reliability: 0.6,
        sourceKey: 'COL19',
        createdBy: 'm',
      });
      await expect(
        createEvidence(d, {
          caseId: c,
          id: 'EV001',
          claim: 'clobber',
          reliability: 0.1,
          createdBy: 'm',
        }),
      ).rejects.toMatchObject({ code: 'ALREADY_EXISTS' });

      const rev = await reviseEvidence(d, {
        caseId: c,
        id: 'EV002',
        revisesId: 'EV001',
        reason: 'new primary source',
        claim: 'revised claim',
        reliability: 0.9,
        createdBy: 'm',
      });
      expect(rev.revisionOf).toBe('EV001');
      expect(await getEvidence(d, { caseId: c, id: 'EV001' })).toEqual(original);
    });

    it('never lets an excluded stub support anything (ADR-012)', async () => {
      const c = await newCase();
      await createNode(d, { caseId: c, id: 'P1', type: 'Person', label: 'p' });
      const session = d.driver.session({ database: d.database });
      try {
        await session.run(
          "CREATE (:Evidence {caseId: $c, id: 'EV041', excluded: true, exclusionReason: 'CANAM', claim: 'stub', reliability: 0, createdAt: datetime()})",
          { c },
        );
      } finally {
        await session.close();
      }
      await expect(
        attachEvidence(d, {
          caseId: c,
          evidenceId: 'EV041',
          targetKind: 'Node',
          targetId: 'P1',
          createdBy: 'm',
        }),
      ).rejects.toMatchObject({ code: 'EXCLUDED_STUB' });
    });
  });

  describe('contradictions (ADR-006, ADR-013)', () => {
    it('lists every state, unresolved first and withdrawn last, and badges only active ones', async () => {
      const c = await newCase();
      await createNode(d, { caseId: c, id: 'P1', type: 'Person', label: 'p' });
      await createNode(d, { caseId: c, id: 'P2', type: 'Person', label: 'q' });
      const fresh = await createContradiction(d, {
        caseId: c,
        id: 'C40',
        title: 'new',
        createdBy: 'm',
      });
      expect(fresh.state).toBe('unresolved');

      // Other states are only reachable by signed-off import or audited transitions (not in this
      // step), so the fixture writes them directly.
      const session = d.driver.session({ database: d.database });
      try {
        await session.run(
          `UNWIND $rows AS row
           CREATE (k:Contradiction {caseId: $c, id: row.id, title: row.id, state: row.state, createdAt: datetime()})
           WITH k, row
           MATCH (n:Node {caseId: $c, id: row.concerns})
           CREATE (k)-[:CONCERNS {caseId: $c}]->(n)`,
          {
            c,
            rows: [
              { id: 'C25', state: 'withdrawn', concerns: 'P2' },
              { id: 'C02', state: 'resolved', concerns: 'P2' },
              { id: 'C10', state: 'narrowed', concerns: 'P1' },
              { id: 'C01', state: 'narrowed', concerns: 'P2' },
              { id: 'C06', state: 'unresolved', concerns: 'P1' },
            ],
          },
        );
      } finally {
        await session.close();
      }

      const list = await listContradictions(d, { caseId: c });
      expect(list.map((k) => k.id + ':' + k.state)).toEqual([
        'C06:unresolved',
        'C40:unresolved',
        'C01:narrowed',
        'C10:narrowed',
        'C02:resolved',
        'C25:withdrawn',
      ]);

      const graph = await getGraph(d, { caseId: c });
      const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n.contested]));
      expect(byId.P1).toEqual({ state: 'unresolved', contradictionIds: ['C06', 'C10'] });
      expect(byId.P2).toEqual({ state: 'narrowed', contradictionIds: ['C01'] });
    });
  });
});
