import { QueryError } from '@crw/cypher';
import type { Case, GraphPayload } from '@crw/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import type { WallService } from '../src/wall-service';

const info = { neo4jVersion: '5.26.0', neo4jEdition: 'community', gdsVersion: '2.13.0' };
const atadero: Case = {
  caseId: 'atadero-1999',
  title: 'Jaryd Atadero (1999)',
  status: 'open',
  summary: null,
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
};
const graph: GraphPayload = { caseId: 'atadero-1999', nodes: [], edges: [] };

function fakeWall(overrides: Partial<WallService> = {}): WallService {
  const fail = () => Promise.reject(new Error('not expected in this test'));
  return {
    listCases: async () => [atadero],
    getCase: async (caseId) => (caseId === 'atadero-1999' ? atadero : null),
    getGraph: async () => graph,
    getLayout: async (caseId) => ({ caseId, positions: [] }),
    savePositions: async (input) => ({ saved: input.positions.length }),
    listContradictions: async () => [],
    listEvidenceSummaries: async () => [],
    getNodeDetail: async () => null,
    getLinkDetail: async () => null,
    editNodeCard: fail,
    changeLinkStatus: fail,
    changeNodeStatus: fail,
    ...overrides,
  };
}

function app(wall: WallService = fakeWall()) {
  return buildApp({ checkDatabase: async () => info, wall, logLevel: 'silent' });
}

describe('read routes', () => {
  it('GET /cases lists case headers', async () => {
    const res = await app().inject({ method: 'GET', url: '/cases' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ cases: [atadero] });
  });

  it('rejects a malformed caseId with a structured 400 before touching the service', async () => {
    const getCase = vi.fn();
    const res = await app(fakeWall({ getCase })).inject({
      method: 'GET',
      url: '/cases/Bad%20Case/graph',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { issues: [{ path: 'caseId' }] },
    });
    expect(getCase).not.toHaveBeenCalled();
  });

  it('returns 404 CASE_NOT_FOUND for an unknown case', async () => {
    const res = await app().inject({ method: 'GET', url: '/cases/nope-1/graph' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ code: 'CASE_NOT_FOUND' });
  });

  it('GET graph returns the unchanged payload and validates the statuses filter', async () => {
    const getGraph = vi.fn(async () => graph);
    const a = app(fakeWall({ getGraph }));
    const ok = await a.inject({ method: 'GET', url: '/cases/atadero-1999/graph' });
    expect(ok.json()).toEqual(graph);
    expect(getGraph).toHaveBeenLastCalledWith('atadero-1999', undefined);
    await a.inject({ method: 'GET', url: '/cases/atadero-1999/graph?statuses=confirmed,disputed' });
    expect(getGraph).toHaveBeenLastCalledWith('atadero-1999', ['confirmed', 'disputed']);
    const bad = await a.inject({ method: 'GET', url: '/cases/atadero-1999/graph?statuses=maybe' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('node and link detail 404 when missing; bad ids are 400', async () => {
    const a = app();
    expect(
      (await a.inject({ method: 'GET', url: '/cases/atadero-1999/nodes/P999' })).statusCode,
    ).toBe(404);
    expect(
      (await a.inject({ method: 'GET', url: '/cases/atadero-1999/links/R999' })).statusCode,
    ).toBe(404);
    const bad = await a.inject({ method: 'GET', url: '/cases/atadero-1999/nodes/%24bad' });
    expect(bad.statusCode).toBe(400);
  });

  it('contradictions include evidence summaries for every pair side', async () => {
    const listEvidenceSummaries = vi.fn(async () => []);
    const a = app(
      fakeWall({
        listEvidenceSummaries,
        listContradictions: async () => [
          {
            id: 'C01',
            caseId: 'atadero-1999',
            title: 't',
            state: 'unresolved',
            seedStatusLabel: null,
            resolutionNote: null,
            gaps: null,
            withdrawnReason: null,
            withdrawnLabel: null,
            createdAt: null,
            concerns: [],
            pairs: [
              {
                id: 'CP1',
                a: 'EV1',
                b: 'EV2',
                aspect: null,
                pairState: 'unresolved',
                withdrawnReason: null,
                aExcluded: false,
                bExcluded: false,
              },
            ],
            settledBy: [],
          },
        ],
      }),
    );
    const res = await a.inject({ method: 'GET', url: '/cases/atadero-1999/contradictions' });
    expect(res.statusCode).toBe(200);
    expect(listEvidenceSummaries).toHaveBeenCalledWith('atadero-1999', ['EV1', 'EV2']);
  });
});

describe('write routes require an explicit actor', () => {
  const writes: { method: 'PUT' | 'PATCH' | 'POST'; url: string; body: Record<string, unknown> }[] =
    [
      {
        method: 'PUT',
        url: '/cases/atadero-1999/layout',
        body: { positions: [{ nodeId: 'P001', x: 1, y: 2 }] },
      },
      { method: 'PATCH', url: '/cases/atadero-1999/nodes/P001/layout', body: { x: 1, y: 2 } },
      { method: 'PATCH', url: '/cases/atadero-1999/nodes/P001', body: { label: 'x' } },
      { method: 'POST', url: '/cases/atadero-1999/links/R001/status', body: { to: 'confirmed' } },
      { method: 'POST', url: '/cases/atadero-1999/nodes/P001/status', body: { to: 'confirmed' } },
    ];

  it.each(writes)('$method $url without actor is a 400', async ({ method, url, body }) => {
    const res = await app().inject({ method, url, payload: body });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { issues: [{ path: 'actor' }] },
    });
  });

  it.each(writes)('$method $url with a blank actor is a 400', async ({ method, url, body }) => {
    const res = await app().inject({ method, url, payload: { ...body, actor: '   ' } });
    expect(res.statusCode).toBe(400);
  });
});

describe('layout', () => {
  it('saves positions for the case in the path', async () => {
    const savePositions = vi.fn(async () => ({ saved: 1 }));
    const res = await app(fakeWall({ savePositions })).inject({
      method: 'PUT',
      url: '/cases/atadero-1999/layout',
      payload: { actor: 'mystic', positions: [{ nodeId: 'P001', x: 10.5, y: -3, pinned: true }] },
    });
    expect(res.statusCode).toBe(200);
    expect(savePositions).toHaveBeenCalledWith({
      caseId: 'atadero-1999',
      actor: 'mystic',
      positions: [{ nodeId: 'P001', x: 10.5, y: -3, pinned: true }],
    });
  });

  it('rejects out-of-range coordinates and empty batches', async () => {
    const a = app();
    const far = await a.inject({
      method: 'PUT',
      url: '/cases/atadero-1999/layout',
      payload: { actor: 'm', positions: [{ nodeId: 'P001', x: 1e12, y: 0 }] },
    });
    expect(far.statusCode).toBe(400);
    const empty = await a.inject({
      method: 'PUT',
      url: '/cases/atadero-1999/layout',
      payload: { actor: 'm', positions: [] },
    });
    expect(empty.statusCode).toBe(400);
  });

  it('maps an unknown node id to 404', async () => {
    const res = await app(
      fakeWall({
        savePositions: () =>
          Promise.reject(
            new QueryError('NOT_FOUND', 'Node not found in this case', { ids: ['X'] }),
          ),
      }),
    ).inject({
      method: 'PATCH',
      url: '/cases/atadero-1999/nodes/X/layout',
      payload: { actor: 'm', x: 0, y: 0, pinned: true },
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      code: 'NOT_FOUND',
      message: 'Node not found in this case',
      details: { ids: ['X'] },
    });
  });
});

describe('card edits', () => {
  it('needs label or notes and refuses unknown fields (no seed* or status edits)', async () => {
    const a = app();
    const url = '/cases/atadero-1999/nodes/P001';
    expect((await a.inject({ method: 'PATCH', url, payload: { actor: 'm' } })).statusCode).toBe(
      400,
    );
    for (const extra of [{ seedName: 'x' }, { status: 'confirmed' }, { legalName: 'x' }]) {
      const res = await a.inject({
        method: 'PATCH',
        url,
        payload: { actor: 'm', label: 'ok', ...extra },
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it('passes the actor through to the audited edit', async () => {
    const editNodeCard = vi.fn(async () => ({
      audit: {} as never,
      label: 'New',
      investigatorNotes: null,
    }));
    const res = await app(fakeWall({ editNodeCard })).inject({
      method: 'PATCH',
      url: '/cases/atadero-1999/nodes/P001',
      payload: { actor: 'mystic', label: 'New' },
    });
    expect(res.statusCode).toBe(200);
    expect(editNodeCard).toHaveBeenCalledWith({
      caseId: 'atadero-1999',
      id: 'P001',
      actor: 'mystic',
      label: 'New',
      notes: undefined,
      reason: null,
    });
  });
});

describe('link status (no auto-confirm)', () => {
  const url = '/cases/atadero-1999/links/R001/status';

  it('sends a human actor to changeLinkStatus', async () => {
    const changeLinkStatus = vi.fn(async () => ({}) as never);
    const res = await app(fakeWall({ changeLinkStatus })).inject({
      method: 'POST',
      url,
      payload: { actor: 'mystic', to: 'confirmed', expectedFrom: 'suggested', reason: 'EV001' },
    });
    expect(res.statusCode).toBe(200);
    expect(changeLinkStatus).toHaveBeenCalledWith({
      caseId: 'atadero-1999',
      id: 'R001',
      to: 'confirmed',
      actor: { kind: 'human', id: 'mystic' },
      expectedFrom: 'suggested',
      reason: 'EV001',
    });
  });

  it.each(['ai', 'analytics'])(
    'refuses %s actors (confirm or reject) without calling the service',
    async (actorKind) => {
      const changeLinkStatus = vi.fn();
      const a = app(fakeWall({ changeLinkStatus }));
      for (const to of ['confirmed', 'rejected']) {
        const res = await a.inject({
          method: 'POST',
          url,
          payload: { actor: 'model-x', actorKind, to },
        });
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
      }
      expect(changeLinkStatus).not.toHaveBeenCalled();
    },
  );

  it('rejects unknown statuses and extra fields', async () => {
    const a = app();
    expect(
      (await a.inject({ method: 'POST', url, payload: { actor: 'm', to: 'approved' } })).statusCode,
    ).toBe(400);
    expect(
      (
        await a.inject({
          method: 'POST',
          url,
          payload: { actor: 'm', to: 'confirmed', actorObj: { kind: 'ai' } },
        })
      ).statusCode,
    ).toBe(400);
  });

  it.each([
    ['INVALID_TRANSITION', 409],
    ['NO_OP_TRANSITION', 409],
    ['STALE_STATUS', 409],
    ['HUMAN_ACTOR_REQUIRED', 403],
    ['NOT_FOUND', 404],
  ] as const)('maps %s from the status machine to %i', async (code, status) => {
    const res = await app(
      fakeWall({ changeLinkStatus: () => Promise.reject(new QueryError(code, 'nope')) }),
    ).inject({ method: 'POST', url, payload: { actor: 'm', to: 'confirmed' } });
    expect(res.statusCode).toBe(status);
    expect(res.json()).toMatchObject({ code, message: 'nope' });
  });

  it('malformed JSON is a structured 4xx', async () => {
    const res = await app().inject({
      method: 'POST',
      url,
      headers: { 'content-type': 'application/json' },
      payload: '{nope',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toHaveProperty('code');
  });
});

describe('reason required for rejected and disputed (ADR-018 §2)', () => {
  const routes = [
    { kind: 'link', url: '/cases/atadero-1999/links/R001/status', fn: 'changeLinkStatus' },
    { kind: 'node', url: '/cases/atadero-1999/nodes/P001/status', fn: 'changeNodeStatus' },
  ] as const;

  for (const r of routes) {
    it.each(['rejected', 'disputed'])(
      r.kind + ': %s without a reason (missing, null, blank) is a 400 before the service',
      async (to) => {
        const svc = vi.fn();
        const a = app(fakeWall({ [r.fn]: svc }));
        for (const reason of [undefined, null, '', '   \n ']) {
          const res = await a.inject({
            method: 'POST',
            url: r.url,
            payload: { actor: 'mystic', to, ...(reason === undefined ? {} : { reason }) },
          });
          expect(res.statusCode).toBe(400);
          expect(res.json()).toMatchObject({
            code: 'VALIDATION_FAILED',
            details: { issues: [{ path: 'reason' }] },
          });
        }
        expect(svc).not.toHaveBeenCalled();
      },
    );

    it(r.kind + ': a reason over 1000 characters is a 400', async () => {
      const res = await app().inject({
        method: 'POST',
        url: r.url,
        payload: { actor: 'mystic', to: 'rejected', reason: 'x'.repeat(1001) },
      });
      expect(res.statusCode).toBe(400);
    });

    it(r.kind + ': passes a trimmed reason through; confirm may omit it', async () => {
      const svc = vi.fn(async () => ({}) as never);
      const a = app(fakeWall({ [r.fn]: svc }));
      const rej = await a.inject({
        method: 'POST',
        url: r.url,
        payload: { actor: 'mystic', to: 'disputed', reason: '  EV012 says otherwise  ' },
      });
      expect(rej.statusCode).toBe(200);
      expect(svc).toHaveBeenLastCalledWith(
        expect.objectContaining({ to: 'disputed', reason: 'EV012 says otherwise' }),
      );
      const ok = await a.inject({
        method: 'POST',
        url: r.url,
        payload: { actor: 'm', to: 'confirmed' },
      });
      expect(ok.statusCode).toBe(200);
      expect(svc).toHaveBeenLastCalledWith(
        expect.objectContaining({ to: 'confirmed', reason: null }),
      );
    });
  }
});

describe('node status (human-only entity review, ADR-018)', () => {
  const url = '/cases/atadero-1999/nodes/P001/status';

  it('sends a human actor to changeNodeStatus', async () => {
    const changeNodeStatus = vi.fn(async () => ({}) as never);
    const res = await app(fakeWall({ changeNodeStatus })).inject({
      method: 'POST',
      url,
      payload: { actor: 'mystic', to: 'confirmed', expectedFrom: 'suggested', reason: 'EV001' },
    });
    expect(res.statusCode).toBe(200);
    expect(changeNodeStatus).toHaveBeenCalledWith({
      caseId: 'atadero-1999',
      id: 'P001',
      to: 'confirmed',
      actor: { kind: 'human', id: 'mystic' },
      expectedFrom: 'suggested',
      reason: 'EV001',
    });
  });

  it.each(['ai', 'analytics'])(
    'refuses %s actors with 403 before the query layer, even with a reason or no reason',
    async (actorKind) => {
      const changeNodeStatus = vi.fn();
      const a = app(fakeWall({ changeNodeStatus }));
      for (const payload of [
        { actor: 'model-x', actorKind, to: 'confirmed' },
        { actor: 'model-x', actorKind, to: 'rejected' },
        { actor: 'model-x', actorKind, to: 'disputed', reason: 'model says so' },
      ]) {
        const res = await a.inject({ method: 'POST', url, payload });
        expect(res.statusCode).toBe(403);
        expect(res.json()).toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
      }
      expect(changeNodeStatus).not.toHaveBeenCalled();
    },
  );

  it('rejects unknown statuses, extra fields and seed edits', async () => {
    const a = app();
    for (const payload of [
      { actor: 'm', to: 'approved' },
      { actor: 'm', to: 'confirmed', seedStatus: 'confirmed' },
      { actor: 'm', to: 'confirmed', label: 'x' },
    ]) {
      expect((await a.inject({ method: 'POST', url, payload })).statusCode).toBe(400);
    }
  });

  it.each([
    ['INVALID_TRANSITION', 409],
    ['NO_OP_TRANSITION', 409],
    ['STALE_STATUS', 409],
    ['HUMAN_ACTOR_REQUIRED', 403],
    ['NOT_FOUND', 404],
  ] as const)('maps %s from the status machine to %i', async (code, status) => {
    const res = await app(
      fakeWall({ changeNodeStatus: () => Promise.reject(new QueryError(code, 'nope')) }),
    ).inject({ method: 'POST', url, payload: { actor: 'm', to: 'confirmed' } });
    expect(res.statusCode).toBe(status);
    expect(res.json()).toMatchObject({ code, message: 'nope' });
  });

  it('unknown case is a 404 and never calls the service', async () => {
    const changeNodeStatus = vi.fn();
    const res = await app(fakeWall({ changeNodeStatus })).inject({
      method: 'POST',
      url: '/cases/other-case/nodes/P001/status',
      payload: { actor: 'm', to: 'confirmed' },
    });
    expect(res.statusCode).toBe(404);
    expect(changeNodeStatus).not.toHaveBeenCalled();
  });
});

describe('without a wall service', () => {
  it('only the health routes exist', async () => {
    const a = buildApp({ checkDatabase: async () => info, logLevel: 'silent' });
    expect((await a.inject({ method: 'GET', url: '/cases' })).statusCode).toBe(404);
  });
});
