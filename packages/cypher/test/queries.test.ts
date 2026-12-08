import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Driver } from 'neo4j-driver';
import { describe, expect, it } from 'vitest';
import {
  ALL_CYPHER,
  EXCLUDED_SOURCES,
  QueryError,
  attachEvidence,
  buildBadgeMaps,
  changeLinkStatus,
  changeNodeStatus,
  createCase,
  createEvidence,
  createNode,
  createRelationship,
  findExclusion,
  getCase,
  getGraph,
  getNode,
  isRestrictedLocalPath,
  listContradictions,
  listNodes,
  requireCaseId,
  reviseEvidence,
  updateNode,
  uuidv7,
  type Db,
} from '../src/index';

const queriesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'queries');

// Labels and relationship types that hold case data. Each pattern using them must carry caseId.
const CASE_LABELS =
  'Case|Node|Assertion|Evidence|Contradiction|AuditEvent|Media|SeedImport|WallLayout';
const NODE_PATTERN = new RegExp('\\(\\s*\\w*\\s*:\\s*(' + CASE_LABELS + ')\\b([^)]*)', 'g');
const REL_PATTERN = /\[\s*\w*\s*:\s*([A-Z_|]+)\s*([^\]]*)\]/g;

/** listCases returns case headers across cases on purpose (documented exception). */
const NOT_SINGLE_CASE = new Set(['cases.listCases']);

describe('named Cypher queries (static checks)', () => {
  const entries = Object.entries(ALL_CYPHER);

  it('exist', () => {
    expect(entries.length).toBeGreaterThan(15);
  });

  it.each(entries.filter(([k]) => !NOT_SINGLE_CASE.has(k)))('%s is scoped by $caseId', (_k, q) => {
    expect(q).toContain('$caseId');
  });

  it.each(entries.filter(([k]) => !NOT_SINGLE_CASE.has(k)))(
    '%s puts caseId on every case-data node and relationship pattern',
    (_k, q) => {
      for (const m of q.matchAll(NODE_PATTERN)) {
        expect(m[2], m[0]).toMatch(/\{\s*caseId: \$caseId\b/);
      }
      for (const m of q.matchAll(REL_PATTERN)) {
        expect(m[2], m[0]).toMatch(/\{\s*caseId: \$caseId\b/);
      }
    },
  );

  it('include the entity status queries (ADR-018) in the static checks', () => {
    expect(Object.keys(ALL_CYPHER)).toEqual(
      expect.arrayContaining(['nodes.readNodeForStatusChange', 'nodes.applyNodeStatusChange']),
    );
  });

  it('entity status change writes only status / updatedAt / updatedBy, never seed fields', () => {
    const q = ALL_CYPHER['nodes.applyNodeStatusChange'] ?? '';
    const sets = [...q.matchAll(/\bn\.(\w+)\s*=/g)].map((m) => m[1]);
    expect(new Set(sets)).toEqual(new Set(['status', 'updatedAt', 'updatedBy']));
    expect(q).not.toMatch(/seed\w*\s*=|statusRule\s*=|n\.label\s*=|n\.notes\s*=/);
  });

  it('contain no JS interpolation leftovers', () => {
    for (const [k, q] of entries) {
      expect(q, k).not.toMatch(/\$\{|undefined|\[object Object\]/);
    }
  });

  it('never write :Evidence with SET or MERGE (append-only, ADR-005)', () => {
    for (const [k, q] of entries) {
      expect(q, k).not.toMatch(/MERGE\s*\(\w*:Evidence/);
      expect(q, k).not.toMatch(/SET\s+(e|old|prev)\./);
      expect(q, k).not.toMatch(/\bDELETE\b/);
    }
  });

  it('query source files never use template interpolation', () => {
    for (const file of readdirSync(queriesDir).filter((f) => f.endsWith('.ts'))) {
      const src = readFileSync(join(queriesDir, file), 'utf8');
      expect(src, file).not.toContain('${');
    }
  });
});

/** A driver that fails the test if any session is opened. */
const noDb: Db = {
  driver: {
    session: () => {
      throw new Error('database must not be touched');
    },
  } as unknown as Driver,
  database: 'neo4j',
};

describe('fail closed on missing caseId', () => {
  const calls: [string, () => Promise<unknown>][] = [
    ['createCase', () => createCase(noDb, { caseId: '', title: 't' })],
    ['getCase', () => getCase(noDb, { caseId: undefined as unknown as string })],
    ['createNode', () => createNode(noDb, { type: 'Item', label: 'x' } as never)],
    ['getNode', () => getNode(noDb, { caseId: ' ', id: 'P001' })],
    ['listNodes', () => listNodes(noDb, {} as never)],
    ['updateNode', () => updateNode(noDb, { caseId: '', id: 'P001', label: 'x' })],
    [
      'createRelationship',
      () =>
        createRelationship(noDb, {
          fromId: 'a',
          toId: 'b',
          type: 'NEAR',
          createdBy: 'investigator',
        } as never),
    ],
    [
      'changeLinkStatus',
      () =>
        changeLinkStatus(noDb, {
          id: 'R1',
          to: 'confirmed',
          actor: { kind: 'human', id: 'm' },
        } as never),
    ],
    [
      'changeNodeStatus',
      () =>
        changeNodeStatus(noDb, {
          id: 'P1',
          to: 'confirmed',
          actor: { kind: 'human', id: 'm' },
        } as never),
    ],
    [
      'createEvidence',
      () => createEvidence(noDb, { claim: 'c', reliability: 0.5, createdBy: 'm' } as never),
    ],
    [
      'attachEvidence',
      () =>
        attachEvidence(noDb, {
          evidenceId: 'E',
          targetKind: 'Node',
          targetId: 'N',
          createdBy: 'm',
        } as never),
    ],
    ['listContradictions', () => listContradictions(noDb, { caseId: 'x;DROP' })],
    ['getGraph', () => getGraph(noDb, { caseId: '' })],
  ];

  it.each(calls)('%s throws CASE_ID_REQUIRED without touching the database', async (_n, call) => {
    await expect(call()).rejects.toMatchObject({ name: 'QueryError', code: 'CASE_ID_REQUIRED' });
  });

  it('requireCaseId returns valid ids', () => {
    expect(requireCaseId('atadero-1999')).toBe('atadero-1999');
    expect(() => requireCaseId(null)).toThrow(QueryError);
  });
});

describe('excluded sources (ADR-012) and _raw paths', () => {
  it('matches CanAm keys, groups, hosts, titles and retired ids case-insensitively', () => {
    expect(findExclusion({ sourceKey: 'CANAM' })).toBe('source_key');
    expect(findExclusion({ independenceGroup: 'Missing411' })).toBe('independence_group');
    expect(findExclusion({ sourceUrl: 'https://www.CanAmMissing.com/x' })).toBe('url');
    expect(findExclusion({ sourceTitle: 'Missing 411: Western US' })).toBe('title');
    expect(findExclusion({ id: 'ev041' })).toBe('retired_id');
    for (const id of EXCLUDED_SOURCES.retiredIds) expect(findExclusion({ id })).toBe('retired_id');
  });

  it('does not flag ordinary sources', () => {
    expect(
      findExclusion({
        id: 'EV001',
        sourceKey: 'COL19',
        independenceGroup: 'COL19',
        sourceUrl: 'https://example.org/canam-not-really',
        sourceTitle: 'Coloradoan, 1999',
      }),
    ).toBeNull();
  });

  it('refuses local _raw/ paths', () => {
    expect(isRestrictedLocalPath('file:_raw/sheriff_report_1.pdf')).toBe(true);
    expect(isRestrictedLocalPath('seed/atadero/_raw/x')).toBe(true);
    expect(isRestrictedLocalPath('C:\\seed\\atadero\\_raw\\x')).toBe(true);
    expect(isRestrictedLocalPath('https://example.org/raw/x')).toBe(false);
    expect(isRestrictedLocalPath(null)).toBe(false);
  });

  it('createEvidence refuses excluded and _raw sources before touching the database', async () => {
    const base = { caseId: 'c-1', claim: 'c', reliability: 0.5, createdBy: 'm' };
    await expect(createEvidence(noDb, { ...base, sourceKey: 'CanAm' })).rejects.toMatchObject({
      code: 'EXCLUDED_SOURCE',
    });
    await expect(createEvidence(noDb, { ...base, id: 'EV041' })).rejects.toMatchObject({
      code: 'EXCLUDED_SOURCE',
    });
    await expect(
      createEvidence(noDb, { ...base, sourceUrl: 'file:_raw/sheriff_report_a.pdf' }),
    ).rejects.toMatchObject({ code: 'RESTRICTED_SOURCE' });
    await expect(
      reviseEvidence(noDb, { ...base, id: 'EV9', revisesId: 'EV9', reason: 'r' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

/** Fake driver: one canned result per tx.run call, records every query run. */
function fakeDb(results: Record<string, unknown>[][]) {
  const ran: string[] = [];
  const tx = {
    run: async (q: string) => {
      ran.push(q);
      const rows = results.shift() ?? [];
      return { records: rows.map((row) => ({ get: (k: string) => row[k] })) };
    },
  };
  const session = {
    executeWrite: (fn: (t: typeof tx) => unknown) => fn(tx),
    executeRead: (fn: (t: typeof tx) => unknown) => fn(tx),
    close: async () => {},
  };
  const db: Db = { driver: { session: () => session } as unknown as Driver, database: 'neo4j' };
  return { db, ran };
}

describe('changeLinkStatus (no auto-confirm)', () => {
  it.each(['ai', 'analytics'] as const)(
    'refuses %s actors confirming a suggestion and writes nothing',
    async (kind) => {
      const { db, ran } = fakeDb([[{ status: 'suggested', createdBy: kind }]]);
      await expect(
        changeLinkStatus(db, {
          caseId: 'c-1',
          id: 'R1',
          to: 'confirmed',
          actor: { kind, id: 'bot' },
        }),
      ).rejects.toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
      expect(ran).toHaveLength(1);
      expect(ran[0]).toMatch(/RETURN a\.status AS status/);
    },
  );

  it('refuses invalid transitions without writing', async () => {
    const { db, ran } = fakeDb([[{ status: 'rejected', createdBy: 'investigator' }]]);
    await expect(
      changeLinkStatus(db, {
        caseId: 'c-1',
        id: 'R1',
        to: 'confirmed',
        actor: { kind: 'human', id: 'mystic' },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect(ran).toHaveLength(1);
  });

  it('writes status and audit together for a human', async () => {
    const audit = { id: 'a1', action: 'link.status_change', from: 'suggested', to: 'confirmed' };
    const rel = {
      id: 'R1',
      caseId: 'c-1',
      fromId: 'P1',
      toId: 'L1',
      type: 'SEEN_AT',
      status: 'confirmed',
      createdBy: 'ai',
      model: 'm',
      evidenceCount: 0,
    };
    const { db, ran } = fakeDb([
      [{ status: 'suggested', createdBy: 'ai' }],
      [{ audit }],
      [{ rel }],
    ]);
    const out = await changeLinkStatus(db, {
      caseId: 'c-1',
      id: 'R1',
      to: 'confirmed',
      actor: { kind: 'human', id: 'mystic' },
    });
    expect(ran[1]).toMatch(/SET a\.status = \$to, r\.status = \$to/);
    expect(ran[1]).toMatch(/CREATE \(a\)-\[:HAS_AUDIT_EVENT/);
    expect(out.audit).toEqual(audit);
    expect(out.unsourced).toBe(true);
    expect(out.relationship.provenance?.model).toBe('m');
  });
});

describe('reason required for rejected / disputed (ADR-018 §2)', () => {
  it.each(['rejected', 'disputed'] as const)(
    'changeLinkStatus and changeNodeStatus refuse %s without a reason before touching the database',
    async (to) => {
      const actor = { kind: 'human', id: 'mystic' } as const;
      await expect(
        changeLinkStatus(noDb, { caseId: 'c-1', id: 'R1', to, actor }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        changeNodeStatus(noDb, { caseId: 'c-1', id: 'P1', to, actor, reason: '  ' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    },
  );
});

describe('changeNodeStatus (human-only entity review, ADR-018)', () => {
  it.each(['ai', 'analytics'] as const)('refuses %s actors and writes nothing', async (kind) => {
    const { db, ran } = fakeDb([[{ status: 'suggested', createdBy: 'investigator' }]]);
    await expect(
      changeNodeStatus(db, {
        caseId: 'c-1',
        id: 'P1',
        to: 'confirmed',
        actor: { kind, id: 'bot' },
      }),
    ).rejects.toMatchObject({ code: 'HUMAN_ACTOR_REQUIRED' });
    expect(ran).toHaveLength(1);
    expect(ran[0]).toMatch(/RETURN n\.status AS status/);
  });

  it('keeps rejected terminal without writing', async () => {
    const { db, ran } = fakeDb([[{ status: 'rejected', createdBy: 'investigator' }]]);
    await expect(
      changeNodeStatus(db, {
        caseId: 'c-1',
        id: 'P1',
        to: 'confirmed',
        actor: { kind: 'human', id: 'mystic' },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect(ran).toHaveLength(1);
  });

  it('404s an unknown node', async () => {
    const { db } = fakeDb([[]]);
    await expect(
      changeNodeStatus(db, {
        caseId: 'c-1',
        id: 'P9',
        to: 'confirmed',
        actor: { kind: 'human', id: 'mystic' },
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('writes status and audit in the same transaction for a human, with the reason', async () => {
    const audit = { id: 'a1', action: 'node.status_change', from: 'suggested', to: 'disputed' };
    const n = {
      id: 'P1',
      caseId: 'c-1',
      type: 'Person',
      label: 'x',
      status: 'disputed',
      properties: '{}',
      createdAt: 't',
      updatedAt: 't',
    };
    const { db, ran } = fakeDb([
      [{ status: 'suggested', createdBy: 'investigator' }],
      [{ audit }],
      [{ n }],
    ]);
    const out = await changeNodeStatus(db, {
      caseId: 'c-1',
      id: 'P1',
      to: 'disputed',
      actor: { kind: 'human', id: 'mystic' },
      reason: ' EV012 ',
    });
    expect(ran[1]).toMatch(/SET n\.status = \$to/);
    expect(ran[1]).toMatch(/CREATE \(n\)-\[:HAS_AUDIT_EVENT/);
    expect(ran[1]).toMatch(/action: 'node\.status_change', targetKind: 'Node'/);
    expect(out.audit).toEqual(audit);
    expect(out.node.status).toBe('disputed');
  });
});

describe('buildBadgeMaps', () => {
  it('splits node and link badges and ignores non-badging states', () => {
    const { nodes, links } = buildBadgeMaps([
      { id: 'P1', kind: 'Node', ids: ['C2', 'C1'], states: ['narrowed', 'unresolved'] },
      { id: 'R1', kind: 'Assertion', ids: ['C3'], states: ['narrowed'] },
      { id: 'P2', kind: 'Node', ids: ['C4'], states: ['resolved'] },
    ]);
    expect(nodes.get('P1')).toEqual({ state: 'unresolved', contradictionIds: ['C1', 'C2'] });
    expect(links.get('R1')).toEqual({ state: 'narrowed', contradictionIds: ['C3'] });
    expect(nodes.has('P2')).toBe(false);
  });
});

describe('uuidv7', () => {
  it('produces RFC 9562 version 7 ids that sort by time', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(uuidv7()).not.toBe(uuidv7());
  });
});
