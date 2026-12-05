import type { SeedPropValue, SeedSignOff, StoredSeedState } from '@crw/cypher';
import type { ImportPlan } from './transform';

export type DriftKind =
  | 'node'
  | 'assertion'
  | 'evidence'
  | 'contradiction'
  | 'pair'
  | 'media'
  | 'excludedStub'
  | 'seedImport';

export interface DriftEntry {
  kind: DriftKind;
  id: string;
  field: string;
  stored: unknown;
  incoming: unknown;
}

/** A row imported without sign-off that a signed import would have written as confirmed etc. */
export interface PendingUpgrade {
  kind: DriftKind;
  id: string;
  field: string;
  stored: unknown;
  seed: unknown;
}

export interface DriftResult {
  drift: DriftEntry[];
  pendingUpgrades: PendingUpgrade[];
  /** Ids that exist in the incoming seed but not yet in the case (will be created). */
  newCounts: Record<string, number>;
  /** Ids to flag with seedDrift (never Evidence, ADR-005). */
  driftIds: {
    nodes: string[];
    assertions: string[];
    contradictions: string[];
    pairs: string[];
    media: string[];
  };
}

function norm(v: unknown): unknown {
  if (v === undefined) return null;
  if (Array.isArray(v)) return v.map(norm);
  if (typeof v === 'object' && v !== null && 'toNumber' in v) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return v;
}

/** Deep equality for stored Neo4j property values vs planned values (null == missing). Pure. */
export function sameValue(stored: unknown, incoming: SeedPropValue | unknown): boolean {
  const a = norm(stored);
  const b = norm(incoming);
  if (Array.isArray(a) || Array.isArray(b)) {
    const aa = Array.isArray(a) ? a : a === null ? [] : [a];
    const bb = Array.isArray(b) ? b : b === null ? [] : [b];
    return aa.length === bb.length && aa.every((x, i) => sameValue(x, bb[i]));
  }
  return a === b;
}

interface Comparable {
  id: string;
  compare: Record<string, SeedPropValue>;
  statusField?: { field: string; expected: string; pendingValue: string };
}

function diffRows(
  kind: DriftKind,
  rows: readonly Comparable[],
  stored: Map<string, Record<string, unknown>>,
  signedNow: boolean,
  drift: DriftEntry[],
  pending: PendingUpgrade[],
): { newCount: number; driftIds: string[] } {
  let newCount = 0;
  const driftIds = new Set<string>();
  for (const row of rows) {
    const s = stored.get(row.id);
    if (!s) {
      newCount++;
      continue;
    }
    for (const [field, incoming] of Object.entries(row.compare)) {
      if (!sameValue(s[field], incoming)) {
        drift.push({ kind, id: row.id, field, stored: norm(s[field]), incoming });
        driftIds.add(row.id);
      }
    }
    const sf = row.statusField;
    if (sf) {
      const cur = s[sf.field];
      if (cur === sf.expected) continue;
      const awaitingSignOff = s.signOffPending === true && cur === sf.pendingValue;
      if (awaitingSignOff) {
        // Never upgraded silently (ADR-002 §5); only listed when a sign-off is present now.
        if (signedNow)
          pending.push({ kind, id: row.id, field: sf.field, stored: cur, seed: sf.expected });
        continue;
      }
      drift.push({ kind, id: row.id, field: sf.field, stored: norm(cur), incoming: sf.expected });
      driftIds.add(row.id);
    }
  }
  return { newCount, driftIds: [...driftIds].sort() };
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return Date.parse(a) === Date.parse(b);
}

/**
 * Compare the incoming plan with what the case already holds. Status, state, confidence and all
 * Evidence fields are never overwritten; differences are reported here instead. Pure.
 */
export function computeDrift(
  plan: ImportPlan,
  stored: StoredSeedState,
  ctx: { signOff: SeedSignOff | null; importSource: string },
): DriftResult {
  const drift: DriftEntry[] = [];
  const pending: PendingUpgrade[] = [];
  const signed = ctx.signOff !== null;
  const nodes = diffRows('node', plan.nodes, stored.nodes, signed, drift, pending);
  const assertions = diffRows(
    'assertion',
    plan.assertions,
    stored.assertions,
    signed,
    drift,
    pending,
  );
  const evidence = diffRows('evidence', plan.evidence, stored.evidence, signed, drift, pending);
  const stubs = diffRows(
    'excludedStub',
    plan.excludedStubs,
    stored.evidence,
    signed,
    drift,
    pending,
  );
  const topics = diffRows('contradiction', plan.topics, stored.topics, signed, drift, pending);
  const pairs = diffRows('pair', plan.pairs, stored.pairs, signed, drift, pending);
  const media = diffRows('media', plan.media, stored.media, signed, drift, pending);

  // An existing stub must still be excluded; a usable row under a retired id is never accepted.
  for (const s of plan.excludedStubs) {
    const cur = stored.evidence.get(s.id);
    if (cur && cur.excluded !== true) {
      drift.push({
        kind: 'excludedStub',
        id: s.id,
        field: 'excluded',
        stored: cur.excluded ?? null,
        incoming: true,
      });
    }
  }
  if (ctx.signOff) {
    const existing = stored.seedImports.find((x) => x.importSource === ctx.importSource);
    if (existing) {
      if (existing.signedOffBy !== ctx.signOff.signedOffBy) {
        drift.push({
          kind: 'seedImport',
          id: ctx.importSource,
          field: 'signedOffBy',
          stored: existing.signedOffBy,
          incoming: ctx.signOff.signedOffBy,
        });
      }
      if (!sameInstant(existing.signedOffAt, ctx.signOff.signedOffAt)) {
        drift.push({
          kind: 'seedImport',
          id: ctx.importSource,
          field: 'signedOffAt',
          stored: existing.signedOffAt,
          incoming: ctx.signOff.signedOffAt,
        });
      }
    }
  }
  return {
    drift,
    pendingUpgrades: pending,
    newCounts: {
      nodes: nodes.newCount,
      assertions: assertions.newCount,
      evidence: evidence.newCount,
      excludedStubs: stubs.newCount,
      contradictions: topics.newCount,
      pairs: pairs.newCount,
      media: media.newCount,
    },
    driftIds: {
      nodes: nodes.driftIds,
      assertions: assertions.driftIds,
      contradictions: topics.driftIds,
      pairs: pairs.driftIds,
      media: media.driftIds,
    },
  };
}
