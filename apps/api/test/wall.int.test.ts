import {
  QueryError,
  changeLinkStatus,
  changeNodeStatus,
  createRelationship,
  type Db,
} from '@crw/cypher';
import { findRepoRoot, loadSeedInputs, runImport, type SignOffResolution } from '@crw/importer';
import type {
  Contradiction,
  EvidenceSummary,
  GraphPayload,
  LinkDetail,
  NodeDetail,
  WallLayout,
} from '@crw/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cleanupCases,
  connectTestDb,
  randomCaseId,
} from '../../../packages/cypher/test/int-helpers';
import { buildApp } from '../src/app';
import { createWallService } from '../src/wall-service';

/**
 * API integration tests against a real Neo4j (NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD). The
 * Atadero seed is imported into two random cases with a test-only sign-off, so the researcher's
 * own cases are never touched. Skips when the env is unset or the database is unreachable,
 * unless CRW_REQUIRE_DB=1.
 */
const db: Db | null = await connectTestDb();
const caseA = randomCaseId();
const caseB = randomCaseId();
const signed: SignOffResolution = {
  mode: 'signed',
  signOff: { signedOffBy: 'int-test-signoff', signedOffAt: '2026-12-04T00:00:00.000Z', note: null },
};

async function scalar(cypher: string, params: Record<string, unknown>): Promise<unknown> {
  const session = (db as Db).driver.session({ database: (db as Db).database });
  try {
    const res = await session.run(cypher, params);
    return res.records[0]?.get(0);
  } finally {
    await session.close();
  }
}

describe.skipIf(!db)('wall API (Neo4j)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const d = db as Db;
    const inputs = loadSeedInputs(findRepoRoot());
    for (const caseId of [caseA, caseB]) {
      const report = await runImport({
        caseId,
        signOff: signed,
        db: d,
        inputs,
        importSource: 'seed/atadero@api-int-test',
      });
      expect(report.status, report.message).toBe('imported');
    }
    app = buildApp({
      checkDatabase: async () => ({ neo4jVersion: 'x', neo4jEdition: 'x', gdsVersion: 'x' }),
      wall: createWallService(d),
      logLevel: 'silent',
    });
  });

  afterAll(async () => {
    if (!db) return;
    await app?.close();
    await cleanupCases(db, [caseA, caseB]);
    await db.driver.close();
  });

  async function get<T>(url: string): Promise<T> {
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode, url + ' ' + res.body).toBe(200);
    return res.json() as T;
  }

  it('lists the imported cases', async () => {
    const { cases } = await get<{ cases: { caseId: string }[] }>('/cases');
    const ids = cases.map((c) => c.caseId);
    expect(ids).toContain(caseA);
    expect(ids).toContain(caseB);
  });

  it('serves the unchanged {nodes, edges} wall payload with the frozen counts', async () => {
    const g = await get<GraphPayload>('/cases/' + caseA + '/graph');
    expect(g.caseId).toBe(caseA);
    expect(g.nodes).toHaveLength(238);
    expect(g.edges).toHaveLength(355);
    expect(Object.keys(g).sort()).toEqual(['caseId', 'edges', 'nodes']);
    expect(Object.keys(g.nodes[0] ?? {}).sort()).toEqual(
      ['contested', 'evidenceCount', 'id', 'label', 'privacy', 'status', 'type'].sort(),
    );
    // ADR-009: no legal names in the default payload; P029 is role-first.
    expect(JSON.stringify(g)).not.toMatch(/legalName|seedNameSha256/);
    expect(g.nodes.find((n) => n.id === 'P029')?.label).toMatch(/^Witness/);
    // ADR-006 §6 / ADR-013 §4: only unresolved or narrowed badges.
    const badged = [...g.nodes, ...g.edges].filter((x) => x.contested);
    expect(badged.length).toBeGreaterThan(0);
    for (const x of badged) expect(['unresolved', 'narrowed']).toContain(x.contested?.state);
    const filtered = await get<GraphPayload>('/cases/' + caseA + '/graph?statuses=disputed');
    expect(filtered.edges.every((e) => e.status === 'disputed')).toBe(true);
    expect(filtered.edges.length).toBe(11);
  });

  it('lists contradictions unresolved first and withdrawn last, with pair evidence summaries', async () => {
    const body = await get<{ contradictions: Contradiction[]; evidence: EvidenceSummary[] }>(
      '/cases/' + caseA + '/contradictions',
    );
    const rank = ['unresolved', 'narrowed', 'resolved', 'withdrawn'];
    const states = body.contradictions.map((c) => c.state);
    expect(states).toHaveLength(40);
    expect(states[0]).toBe('unresolved');
    for (let i = 1; i < states.length; i++) {
      expect(rank.indexOf(states[i] as string)).toBeGreaterThanOrEqual(
        rank.indexOf(states[i - 1] as string),
      );
    }
    expect(body.contradictions.slice(-4).map((c) => c.id)).toEqual(['C21', 'C25', 'C26', 'C36']);
    expect(body.contradictions.find((c) => c.id === 'C21')?.withdrawnLabel).toBe(
      'withdrawn - CanAm only',
    );
    const stub = body.evidence.find((e) => e.id === 'EV041');
    expect(stub).toMatchObject({
      excluded: true,
      claim: null,
      exclusionLabel: 'withdrawn - CanAm only',
    });
    expect(body.evidence.filter((e) => !e.excluded).length).toBeGreaterThan(50);
  });

  it('shows P029 (private witness) by role and never returns a legal or hashed name', async () => {
    const res = await app.inject({ method: 'GET', url: '/cases/' + caseA + '/nodes/P029' });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toMatch(/legalName|seedNameSha256|seedName"/);
    const d = res.json() as NodeDetail;
    expect(d.node.privacy).toBe('private_witness');
    expect(d.node.label).toMatch(/^Witness/);
    expect(d.evidence.length).toBeGreaterThan(0);
    expect(d.corroboration.independentSources).toBeGreaterThan(0);
  });

  it('shows P039 (official) by recorded name (ADR-016 §7)', async () => {
    const d = await get<NodeDetail>('/cases/' + caseA + '/nodes/P039');
    expect(d.node.privacy).toBeNull();
    expect(d.node.privacyBasis).toBe('official_or_responder_public');
    expect(d.node.label).toBe(d.node.seed.seedName);
    expect(d.node.label).not.toMatch(/^Witness/);
  });

  it('returns evidence with locators, sections and independence groups, and no _raw paths', async () => {
    const d = await get<NodeDetail>('/cases/' + caseA + '/nodes/P016');
    const sr = d.evidence.find((e) => e.sourceKey === 'SR');
    expect(sr).toBeDefined();
    expect(sr).toMatchObject({
      sourceRef: 'D002',
      sourceAccess: 'restricted_local',
      sourceUrl: null,
    });
    expect(sr?.document?.id).toBe('D002');
    expect(sr?.locatorRaw).toMatch(/^D002 pp?\./);
    expect(sr?.independenceGroup).toBe('SR');
    expect(d.documents.map((x) => x.id)).toContain('D002');
    expect(JSON.stringify(d)).not.toMatch(/_raw\//);
  });

  it('flags sensitive media hidden by default with no thumbnail or file path (ADR-008)', async () => {
    const nodeId = (await scalar(
      'MATCH (m:Media {caseId: $caseId})-[:DEPICTS {caseId: $caseId}]->(n:Node {caseId: $caseId}) WHERE m.sensitive = true RETURN n.id ORDER BY n.id LIMIT 1',
      { caseId: caseA },
    )) as string;
    expect(nodeId).toBeTruthy();
    const res = await app.inject({ method: 'GET', url: '/cases/' + caseA + '/nodes/' + nodeId });
    const d = res.json() as NodeDetail;
    const sensitive = d.media.filter((m) => m.sensitive);
    expect(sensitive.length).toBeGreaterThan(0);
    for (const m of sensitive) {
      expect(m).toMatchObject({ displayDefault: 'hidden', thumbnailUrl: null });
    }
    expect(res.body).not.toMatch(/mediaPath|seed\/atadero\/media/);
  });

  it('changes a link status by a human, audited; ai/analytics can neither confirm nor reject', async () => {
    const g = await get<GraphPayload>('/cases/' + caseA + '/graph?statuses=suggested');
    const [first, second] = g.edges;
    expect(first && second).toBeTruthy();
    const url = (id: string) => '/cases/' + caseA + '/links/' + id + '/status';

    const ok = await app.inject({
      method: 'POST',
      url: url(first!.id),
      payload: {
        actor: 'int-test-human',
        to: 'rejected',
        expectedFrom: 'suggested',
        reason: 'test',
      },
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({
      relationship: { id: first!.id, status: 'rejected' },
      audit: { actorKind: 'human', actorId: 'int-test-human', from: 'suggested', to: 'rejected' },
    });
    const detail = await get<LinkDetail>('/cases/' + caseA + '/links/' + first!.id);
    expect(detail.link.status).toBe('rejected');
    expect(detail.audit[0]).toMatchObject({ actorId: 'int-test-human', to: 'rejected' });

    // rejected is terminal (ADR-001 §4)
    const revive = await app.inject({
      method: 'POST',
      url: url(first!.id),
      payload: { actor: 'int-test-human', to: 'confirmed' },
    });
    expect(revive.statusCode).toBe(409);
    expect(revive.json()).toMatchObject({ code: 'INVALID_TRANSITION' });

    for (const to of ['rejected', 'confirmed']) {
      const res = await app.inject({
        method: 'POST',
        url: url(second!.id),
        payload: { actor: 'model-x', actorKind: 'ai', to },
      });
      expect(res.statusCode).toBe(403);
    }
    // The query layer refuses on its own as well (defence in depth).
    await expect(
      changeLinkStatus(db as Db, {
        caseId: caseA,
        id: second!.id,
        to: 'rejected',
        actor: { kind: 'analytics', id: 'run-1' },
        // ADR-018 §2: with a reason, so the human-actor rule is what refuses it.
        reason: 'analytics run',
      }),
    ).rejects.toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' } satisfies Partial<QueryError>);
    const still = await get<LinkDetail>('/cases/' + caseA + '/links/' + second!.id);
    expect(still.link.status).toBe('suggested');
    expect(still.audit).toEqual([]);
  });

  it('never auto-confirms an AI suggestion; a named human must confirm it', async () => {
    const ai = await createRelationship(db as Db, {
      caseId: caseA,
      fromId: 'P001',
      toId: 'L001',
      type: 'SEEN_AT',
      createdBy: 'ai',
      provenance: {
        model: 'test-model',
        promptVersion: 'v0',
        score: 0.4,
        suggestedAt: '2026-12-05T00:00:00Z',
      },
    });
    expect(ai.status).toBe('suggested');
    const url = '/cases/' + caseA + '/links/' + ai.id + '/status';
    const auto = await app.inject({
      method: 'POST',
      url,
      payload: { actor: 'test-model', actorKind: 'ai', to: 'confirmed' },
    });
    expect(auto.statusCode).toBe(403);
    const human = await app.inject({
      method: 'POST',
      url,
      payload: { actor: 'int-test-human', to: 'confirmed' },
    });
    expect(human.statusCode).toBe(200);
    // Confirmed without evidence: the gap is reported, not hidden.
    expect(human.json()).toMatchObject({ unsourced: true });
  });

  it('persists card positions and pins per case, and fails closed on unknown nodes', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/cases/' + caseA + '/layout',
      payload: {
        actor: 'int-test-human',
        positions: [
          { nodeId: 'P001', x: 100.5, y: -20 },
          { nodeId: 'L001', x: 300, y: 40, pinned: true },
        ],
      },
    });
    expect(put.statusCode, put.body).toBe(200);
    expect(put.json()).toEqual({ saved: 2 });
    const pin = await app.inject({
      method: 'PATCH',
      url: '/cases/' + caseA + '/nodes/P001/layout',
      payload: { actor: 'int-test-human', x: 110, y: -25, pinned: true },
    });
    expect(pin.statusCode).toBe(200);
    // A later save without `pinned` keeps the stored pin.
    await app.inject({
      method: 'PUT',
      url: '/cases/' + caseA + '/layout',
      payload: { actor: 'int-test-human', positions: [{ nodeId: 'L001', x: 310, y: 45 }] },
    });
    const layout = await get<WallLayout>('/cases/' + caseA + '/layout');
    expect(
      layout.positions.map(({ nodeId, x, y, pinned, updatedBy }) => ({
        nodeId,
        x,
        y,
        pinned,
        updatedBy,
      })),
    ).toEqual([
      { nodeId: 'L001', x: 310, y: 45, pinned: true, updatedBy: 'int-test-human' },
      { nodeId: 'P001', x: 110, y: -25, pinned: true, updatedBy: 'int-test-human' },
    ]);

    const bad = await app.inject({
      method: 'PUT',
      url: '/cases/' + caseA + '/layout',
      payload: {
        actor: 'int-test-human',
        positions: [
          { nodeId: 'P002', x: 1, y: 1 },
          { nodeId: 'NOPE1', x: 1, y: 1 },
        ],
      },
    });
    expect(bad.statusCode).toBe(404);
    expect(bad.json()).toMatchObject({ code: 'NOT_FOUND', details: { ids: ['NOPE1'] } });
    const after = await get<WallLayout>('/cases/' + caseA + '/layout');
    expect(after.positions.map((p) => p.nodeId)).toEqual(['L001', 'P001']);
    // Layout never touches the entity itself.
    const n = await get<NodeDetail>('/cases/' + caseA + '/nodes/P001');
    expect(n.node.updatedBy).toBeNull();
  });

  it('edits a card label and notes with an audit event, keeping seed fields and the original label', async () => {
    const before = await get<NodeDetail>('/cases/' + caseA + '/nodes/L002');
    const res = await app.inject({
      method: 'PATCH',
      url: '/cases/' + caseA + '/nodes/L002',
      payload: { actor: 'int-test-human', label: 'Edited label', notes: 'check D002 p.4' },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      label: 'Edited label',
      investigatorNotes: 'check D002 p.4',
      audit: {
        action: 'node.card_edit',
        actorKind: 'human',
        actorId: 'int-test-human',
        to: 'Edited label',
      },
    });
    const after = await get<NodeDetail>('/cases/' + caseA + '/nodes/L002');
    expect(after.node.label).toBe('Edited label');
    expect(after.node.originalLabel).toBe(before.node.label);
    expect(after.node.seed).toEqual(before.node.seed);
    expect(after.node.seedNotes).toBe(before.node.seedNotes);
    expect(after.node.updatedBy).toBe('int-test-human');
    // A second edit keeps the first original label.
    await app.inject({
      method: 'PATCH',
      url: '/cases/' + caseA + '/nodes/L002',
      payload: { actor: 'int-test-human', label: 'Edited again' },
    });
    expect((await get<NodeDetail>('/cases/' + caseA + '/nodes/L002')).node.originalLabel).toBe(
      before.node.label,
    );
    expect(
      await scalar(
        "MATCH (:Node {caseId: $caseId, id: 'L002'})-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId}) RETURN count(ev)",
        { caseId: caseA },
      ),
    ).toBe(2);
    // The wall payload carries the new label.
    const g = await get<GraphPayload>('/cases/' + caseA + '/graph');
    expect(g.nodes.find((x) => x.id === 'L002')?.label).toBe('Edited again');
  });

  it('refuses a link reject or dispute without a reason (400) and stores the reason when given', async () => {
    const g = await get<GraphPayload>('/cases/' + caseA + '/graph?statuses=suggested');
    // edges[0] is the link the earlier test refused for ai / analytics; take the next one.
    const id = g.edges[1]?.id as string;
    expect(id).toBeTruthy();
    const url = '/cases/' + caseA + '/links/' + id + '/status';
    for (const to of ['rejected', 'disputed']) {
      for (const payload of [
        { actor: 'int-test-human', to },
        { actor: 'int-test-human', to, reason: '   ' },
      ]) {
        const res = await app.inject({ method: 'POST', url, payload });
        expect(res.statusCode, res.body).toBe(400);
        expect(res.json()).toMatchObject({ details: { issues: [{ path: 'reason' }] } });
      }
    }
    expect((await get<LinkDetail>('/cases/' + caseA + '/links/' + id)).audit).toEqual([]);
    const ok = await app.inject({
      method: 'POST',
      url,
      payload: { actor: 'int-test-human', to: 'disputed', reason: '  EV012 places him elsewhere ' },
    });
    expect(ok.statusCode, ok.body).toBe(200);
    const d = await get<LinkDetail>('/cases/' + caseA + '/links/' + id);
    expect(d.link.status).toBe('disputed');
    expect(d.audit[0]).toMatchObject({
      action: 'link.status_change',
      from: 'suggested',
      to: 'disputed',
      reason: 'EV012 places him elsewhere',
    });
  });

  it('confirms an entity by a human with an audit event in the same transaction; seed fields untouched', async () => {
    const before = await get<NodeDetail>('/cases/' + caseA + '/nodes/P002');
    expect(before.node.status).toBe('suggested');
    expect(before.audit).toEqual([]);
    const seedProps = await scalar(
      "MATCH (n:Node {caseId: $caseId, id: 'P002'}) RETURN [k IN keys(n) WHERE k STARTS WITH 'seed' OR k IN ['statusRule', 'notes', 'label', 'importSource'] | [k, toString(n[k])]]",
      { caseId: caseA },
    );
    const url = '/cases/' + caseA + '/nodes/P002/status';
    const res = await app.inject({
      method: 'POST',
      url,
      payload: { actor: 'int-test-human', to: 'confirmed', expectedFrom: 'suggested' },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      node: { id: 'P002', status: 'confirmed' },
      audit: {
        action: 'node.status_change',
        targetKind: 'Node',
        targetId: 'P002',
        actorKind: 'human',
        actorId: 'int-test-human',
        from: 'suggested',
        to: 'confirmed',
        reason: null,
      },
    });
    const after = await get<NodeDetail>('/cases/' + caseA + '/nodes/P002');
    expect(after.node.status).toBe('confirmed');
    expect(after.node.seed).toEqual(before.node.seed);
    expect(after.node.seedNotes).toBe(before.node.seedNotes);
    expect(after.node.label).toBe(before.node.label);
    expect(after.node.updatedBy).toBe('int-test-human');
    expect(after.audit).toHaveLength(1);
    expect(after.audit[0]).toMatchObject({ action: 'node.status_change', to: 'confirmed' });
    expect(
      await scalar(
        "MATCH (n:Node {caseId: $caseId, id: 'P002'}) RETURN [k IN keys(n) WHERE k STARTS WITH 'seed' OR k IN ['statusRule', 'notes', 'label', 'importSource'] | [k, toString(n[k])]]",
        { caseId: caseA },
      ),
    ).toEqual(seedProps);
    // The status and its audit event commit together: the audit's `at` equals the node's updatedAt.
    expect(
      await scalar(
        "MATCH (n:Node {caseId: $caseId, id: 'P002'})-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId, action: 'node.status_change'}) RETURN ev.at = n.updatedAt",
        { caseId: caseA },
      ),
    ).toBe(true);
    // The wall payload carries the new entity status.
    const g = await get<GraphPayload>('/cases/' + caseA + '/graph');
    expect(g.nodes.find((x) => x.id === 'P002')?.status).toBe('confirmed');
  });

  it('entity reject / dispute needs a reason; ai / analytics get 403; rejected is terminal (409)', async () => {
    const url = (id: string) => '/cases/' + caseA + '/nodes/' + id + '/status';
    for (const to of ['rejected', 'disputed']) {
      const res = await app.inject({
        method: 'POST',
        url: url('L003'),
        payload: { actor: 'int-test-human', to },
      });
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json()).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: { issues: [{ path: 'reason' }] },
      });
    }
    for (const actorKind of ['ai', 'analytics']) {
      for (const to of ['confirmed', 'rejected']) {
        const res = await app.inject({
          method: 'POST',
          url: url('L003'),
          payload: { actor: 'model-x', actorKind, to, reason: 'model' },
        });
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
      }
    }
    // Defence in depth: the query layer refuses on its own.
    await expect(
      changeNodeStatus(db as Db, {
        caseId: caseA,
        id: 'L003',
        to: 'confirmed',
        actor: { kind: 'ai', id: 'model-x' },
      }),
    ).rejects.toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' } satisfies Partial<QueryError>);
    expect((await get<NodeDetail>('/cases/' + caseA + '/nodes/L003')).audit).toEqual([]);

    const dispute = await app.inject({
      method: 'POST',
      url: url('L003'),
      payload: { actor: 'int-test-human', to: 'disputed', reason: 'location name differs in D002' },
    });
    expect(dispute.statusCode, dispute.body).toBe(200);
    const reject = await app.inject({
      method: 'POST',
      url: url('L003'),
      payload: { actor: 'int-test-human', to: 'rejected', reason: 'duplicate of L001' },
    });
    expect(reject.statusCode, reject.body).toBe(200);
    const d = await get<NodeDetail>('/cases/' + caseA + '/nodes/L003');
    expect(d.node.status).toBe('rejected');
    expect(d.audit.map((a) => [a.from, a.to, a.reason])).toEqual([
      ['disputed', 'rejected', 'duplicate of L001'],
      ['suggested', 'disputed', 'location name differs in D002'],
    ]);
    for (const to of ['confirmed', 'disputed', 'suggested']) {
      const revive = await app.inject({
        method: 'POST',
        url: url('L003'),
        payload: { actor: 'int-test-human', to, reason: 'revive' },
      });
      expect(revive.statusCode).toBe(409);
      expect(revive.json()).toMatchObject({ code: 'INVALID_TRANSITION' });
    }
    const unknown = await app.inject({
      method: 'POST',
      url: url('NOPE9'),
      payload: { actor: 'int-test-human', to: 'confirmed' },
    });
    expect(unknown.statusCode).toBe(404);
  });

  it('keeps cases isolated: edits, layout and status changes in one case never show in another', async () => {
    const a = await get<GraphPayload>('/cases/' + caseA + '/graph');
    const b = await get<GraphPayload>('/cases/' + caseB + '/graph');
    expect(b.nodes).toHaveLength(238);
    expect(b.nodes.find((x) => x.id === 'L002')?.label).not.toBe('Edited again');
    const rejectedInA = a.edges.filter((e) => e.status === 'rejected').map((e) => e.id);
    expect(rejectedInA.length).toBe(1);
    expect(b.edges.filter((e) => e.status === 'rejected')).toEqual([]);
    expect(b.edges).toHaveLength(355);
    expect((await get<WallLayout>('/cases/' + caseB + '/layout')).positions).toEqual([]);
    // The AI suggestion created in case A does not exist in case B.
    expect(a.edges).toHaveLength(356);
    const aiId = a.edges.find((e) => e.createdBy === 'ai')?.id as string;
    const miss = await app.inject({ method: 'GET', url: '/cases/' + caseB + '/links/' + aiId });
    expect(miss.statusCode).toBe(404);
    const missStatus = await app.inject({
      method: 'POST',
      url: '/cases/' + caseB + '/links/' + aiId + '/status',
      payload: { actor: 'int-test-human', to: 'disputed', reason: 'isolation check' },
    });
    expect(missStatus.statusCode).toBe(404);
    // Entity reviews in case A do not show in case B.
    expect(b.nodes.find((x) => x.id === 'P002')?.status).toBe('suggested');
    expect(b.nodes.find((x) => x.id === 'L003')?.status).toBe('suggested');
    expect((await get<NodeDetail>('/cases/' + caseB + '/nodes/P002')).audit).toEqual([]);
    const missNode = await app.inject({
      method: 'POST',
      url: '/cases/no-such-case-zz/nodes/P002/status',
      payload: { actor: 'int-test-human', to: 'confirmed' },
    });
    expect(missNode.statusCode).toBe(404);
    const unknownCase = await app.inject({ method: 'GET', url: '/cases/no-such-case-zz/graph' });
    expect(unknownCase.statusCode).toBe(404);
  });
});
