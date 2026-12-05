import type { StoredSeedState } from '@crw/cypher';
import { describe, expect, it } from 'vitest';
import { buildPlan, computeDrift, findRepoRoot, loadSeedInputs, sameValue } from '../src/index';

const inputs = loadSeedInputs(findRepoRoot());
const signOff = { signedOffBy: 'r', signedOffAt: '2026-12-04T00:00:00.000Z', note: null };
const importSource = 'seed/atadero@test';

/** Simulate what the database holds after importing `plan`. */
function storedFrom(mode: 'signed' | 'without-signoff'): StoredSeedState {
  const { plan } = buildPlan(inputs, mode);
  const map = <T extends { id: string; props: Record<string, unknown> }>(
    rows: T[],
    extra: (r: T) => Record<string, unknown> = () => ({}),
  ) => new Map(rows.map((r) => [r.id, structuredClone({ ...r.props, ...extra(r) })]));
  return {
    nodes: map(plan.nodes),
    assertions: map(plan.assertions, (a) => ({ fromId: a.fromId, toId: a.toId })),
    evidence: new Map([
      ...map(plan.evidence),
      ...map(plan.excludedStubs, () => ({ excluded: true })),
    ]),
    topics: map(plan.topics),
    pairs: map(plan.pairs, (p) => ({ contradictionId: p.contradictionId, a: p.a, b: p.b })),
    media: map(plan.media),
    seedImports:
      mode === 'signed'
        ? [{ importSource, signedOffBy: 'r', signedOffAt: '2026-12-04T00:00:00Z' }]
        : [],
  };
}

describe('drift', () => {
  const { plan } = buildPlan(inputs, 'signed');

  it('compares values with null == missing and arrays element-wise', () => {
    expect(sameValue(undefined, null)).toBe(true);
    expect(sameValue([1, 2], [1, 2])).toBe(true);
    expect(sameValue([], null)).toBe(true);
    expect(sameValue('a', 'b')).toBe(false);
  });

  it('an empty case has no drift and everything is new', () => {
    const empty: StoredSeedState = {
      nodes: new Map(),
      assertions: new Map(),
      evidence: new Map(),
      topics: new Map(),
      pairs: new Map(),
      media: new Map(),
      seedImports: [],
    };
    const d = computeDrift(plan, empty, { signOff, importSource });
    expect(d.drift).toEqual([]);
    expect(d.newCounts).toMatchObject({
      nodes: 238,
      assertions: 355,
      evidence: 129,
      contradictions: 40,
      pairs: 187,
    });
  });

  it('an identical re-import reports zero drift and nothing new', () => {
    const d = computeDrift(plan, storedFrom('signed'), { signOff, importSource });
    expect(d.drift).toEqual([]);
    expect(d.pendingUpgrades).toEqual([]);
    expect(Object.values(d.newCounts).every((n) => n === 0)).toBe(true);
  });

  it('reports a human status change as drift and never as an overwrite', () => {
    const stored = storedFrom('signed');
    (stored.assertions.get('R001') as Record<string, unknown>).status = 'disputed';
    (stored.assertions.get('R002') as Record<string, unknown>).confidence = 0.1;
    const d = computeDrift(plan, stored, { signOff, importSource });
    expect(d.drift).toEqual(
      expect.arrayContaining([
        {
          kind: 'assertion',
          id: 'R001',
          field: 'status',
          stored: 'disputed',
          incoming: 'confirmed',
        },
        { kind: 'assertion', id: 'R002', field: 'confidence', stored: 0.1, incoming: 0.95 },
      ]),
    );
    expect(d.driftIds.assertions).toEqual(['R001', 'R002']);
  });

  it('reports a changed Evidence claim (append-only: never applied, not flagged)', () => {
    const stored = storedFrom('signed');
    (stored.evidence.get('EV001') as Record<string, unknown>).claim = 'edited';
    const d = computeDrift(plan, stored, { signOff, importSource });
    expect(d.drift.map((x) => x.kind + ':' + x.id + ':' + x.field)).toEqual([
      'evidence:EV001:claim',
    ]);
    expect(Object.values(d.driftIds).flat()).toEqual([]);
  });

  it('a signed re-import over an unsigned one lists pending upgrades, not drift', () => {
    const stored = storedFrom('without-signoff');
    const d = computeDrift(plan, stored, { signOff, importSource });
    expect(d.drift).toEqual([]);
    const byKind = (k: string) => d.pendingUpgrades.filter((p) => p.kind === k).length;
    expect(byKind('assertion')).toBe(314);
    expect(byKind('contradiction')).toBe(22);
    expect(byKind('pair')).toBe(108);
    const unsigned = computeDrift(buildPlan(inputs, 'without-signoff').plan, stored, {
      signOff: null,
      importSource,
    });
    expect(unsigned.drift).toEqual([]);
    expect(unsigned.pendingUpgrades).toEqual([]);
  });

  it('reports a different signer for the same importSource', () => {
    const d = computeDrift(plan, storedFrom('signed'), {
      signOff: { ...signOff, signedOffBy: 'someone-else' },
      importSource,
    });
    expect(d.drift).toEqual([
      {
        kind: 'seedImport',
        id: importSource,
        field: 'signedOffBy',
        stored: 'r',
        incoming: 'someone-else',
      },
    ]);
  });
});
