import type { ContestedBadge, GraphEdge, GraphNode, LinkStatus } from '@crw/shared';
import { OTHER_ZONE, ZONES } from './layout';

/**
 * Collapsible type zones (ADR-019, web layer only). Pure functions, unit-tested in
 * test/zones.test.ts. Nothing here touches the API payload, the API or stored card positions:
 * collapsing only hides cards in the view and replaces them with one group card per zone.
 *
 * - `bundleLinks` turns the links touching a collapsed zone into one aggregate edge per
 *   (collapsed zone, visible card) and per (collapsed zone, collapsed zone) pair, and counts the
 *   links inside a collapsed zone for its group card.
 * - `summarizeZone` computes a group card's counts (members, entity status, contested members).
 *   Counts only: no labels, so a private witness's name can never leak through an aggregate.
 * - `zonesHolding` / `expandZones` / `effectiveCollapsed` implement the auto-expand rules
 *   (contradiction selection, search, Focus victim, detail-panel navigation).
 * - `loadCollapsedZones` / `saveCollapsedZones` persist the collapse state per browser and per
 *   case in localStorage. It is never sent to the API (ADR-017's shared layout is positions only).
 */

export type CollapsedZones = ReadonlySet<string>;

/** Every zone key the layout can produce, in display order. */
export const ZONE_KEYS: readonly string[] = [...ZONES.map((z) => z.key), OTHER_ZONE.key];

/** React Flow id of a zone's group card. Never a valid entity id (entity ids have no colon). */
export function groupId(zoneKey: string): string {
  return 'group:' + zoneKey;
}
export function isGroupId(id: string): boolean {
  return id.startsWith('group:');
}
export function zoneOfGroupId(id: string): string | null {
  return isGroupId(id) ? id.slice('group:'.length) : null;
}

// ---- expansion rules ------------------------------------------------------------------------

/** The zones that hold any of `ids` (unknown ids are ignored). */
export function zonesHolding(
  ids: Iterable<string>,
  zoneOfNode: ReadonlyMap<string, string>,
): Set<string> {
  const out = new Set<string>();
  for (const id of ids) {
    const z = zoneOfNode.get(id);
    if (z) out.add(z);
  }
  return out;
}

/** `collapsed` minus `keys`. Returns the same object when nothing changes (cheap re-renders). */
export function expandZones(collapsed: CollapsedZones, keys: Iterable<string>): CollapsedZones {
  let next: Set<string> | null = null;
  for (const k of keys) {
    if (!collapsed.has(k)) continue;
    next ??= new Set(collapsed);
    next.delete(k);
  }
  return next ?? collapsed;
}

/** Collapse or expand one zone. */
export function toggleZone(collapsed: CollapsedZones, key: string): CollapsedZones {
  const next = new Set(collapsed);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/**
 * Zones to expand when a contradiction is selected: every zone holding a concerned node or an
 * endpoint of a concerned link (`highlightForContradiction` already adds those endpoints), so an
 * unresolved contradiction is never hidden inside a group card (ADR-006 §8).
 */
export function zonesForContradiction(
  highlight: { nodeIds: ReadonlySet<string> },
  zoneOfNode: ReadonlyMap<string, string>,
): Set<string> {
  return zonesHolding(highlight.nodeIds, zoneOfNode);
}

/** Zones to expand for a selected node, or for both endpoints of a selected link. */
export function zonesForSelection(
  sel: { kind: 'node' | 'link'; id: string },
  edges: readonly Pick<GraphEdge, 'id' | 'source' | 'target'>[],
  zoneOfNode: ReadonlyMap<string, string>,
): Set<string> {
  if (sel.kind === 'node') return zonesHolding([sel.id], zoneOfNode);
  const e = edges.find((x) => x.id === sel.id);
  return e ? zonesHolding([e.source, e.target], zoneOfNode) : new Set();
}

/**
 * The collapse state actually drawn. Zones in `forcedOpen` (zones holding live search hits) are
 * shown expanded without changing the saved state, so typing a query never rewrites the user's
 * collapse choices; pressing Enter in search commits the expansion.
 */
export function effectiveCollapsed(
  collapsed: CollapsedZones,
  forcedOpen: ReadonlySet<string>,
): CollapsedZones {
  return forcedOpen.size === 0 ? collapsed : expandZones(collapsed, forcedOpen);
}

/**
 * Fit targets for a set of cards under a collapse state: a card in a collapsed zone is replaced
 * by its zone's group card (deduplicated, order kept). Used by the initial victim-focused view so
 * a saved collapse state is respected on reload instead of being undone.
 */
export function fitTargetsForView(
  ids: readonly string[],
  zoneOfNode: ReadonlyMap<string, string>,
  collapsed: CollapsedZones,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const z = zoneOfNode.get(id);
    const t = z && collapsed.has(z) ? groupId(z) : id;
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

// ---- persistence ----------------------------------------------------------------------------

export const COLLAPSE_STORAGE_PREFIX = 'crw.wall.collapsedZones.v1:';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Saved collapsed zones for a case. Missing, corrupt or unreadable values fall back to "all
 * expanded" (the default); unknown zone keys are dropped.
 */
export function loadCollapsedZones(store: KeyValueStore | null, caseId: string): Set<string> {
  if (!store) return new Set();
  try {
    const raw = store.getItem(COLLAPSE_STORAGE_PREFIX + caseId);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((k): k is string => typeof k === 'string' && ZONE_KEYS.includes(k)),
    );
  } catch {
    return new Set();
  }
}

/** Persist the collapsed zones for a case (sorted, so the stored value is stable). */
export function saveCollapsedZones(
  store: KeyValueStore | null,
  caseId: string,
  collapsed: CollapsedZones,
): void {
  if (!store) return;
  try {
    store.setItem(
      COLLAPSE_STORAGE_PREFIX + caseId,
      JSON.stringify(ZONE_KEYS.filter((k) => collapsed.has(k))),
    );
  } catch {
    // Storage full or blocked (private mode): collapse still works for this session.
  }
}

/** `window.localStorage` when usable, else null. */
export function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

// ---- aggregation ----------------------------------------------------------------------------

/** Strongest status of a bundle: disputed > confirmed > suggested > rejected. */
export const STATUS_PRIORITY: Record<LinkStatus, number> = {
  disputed: 3,
  confirmed: 2,
  suggested: 1,
  rejected: 0,
};

export function strongestStatus(statuses: Iterable<LinkStatus>): LinkStatus | null {
  let best: LinkStatus | null = null;
  for (const s of statuses)
    if (best === null || STATUS_PRIORITY[s] > STATUS_PRIORITY[best]) best = s;
  return best;
}

function worstContested(
  a: ContestedBadge['state'] | null,
  b: ContestedBadge['state'] | null | undefined,
): ContestedBadge['state'] | null {
  if (a === 'unresolved' || b === 'unresolved') return 'unresolved';
  if (a === 'narrowed' || b === 'narrowed') return 'narrowed';
  return null;
}

/** Where a node sits for aggregation: its zone and whether a type filter hides it. */
export interface NodePlacement {
  zone: string;
  filtered: boolean;
}

export interface LinkBundle {
  /** `bundle:<a>|<b>` with the two ends sorted, so the id is stable across rebuilds. */
  id: string;
  source: string;
  target: string;
  count: number;
  status: LinkStatus;
  byStatus: Record<LinkStatus, number>;
  /** Worst live contradiction state among the bundled links (unresolved > narrowed). */
  contested: ContestedBadge['state'] | null;
  contestedCount: number;
  /** Bundled link ids, sorted. */
  linkIds: string[];
}

export interface InternalLinks {
  count: number;
  contested: number;
  contestedState: ContestedBadge['state'] | null;
}

export interface BundleResult {
  bundles: LinkBundle[];
  /** Links with both ends in the same collapsed zone (dropped from the canvas), per zone. */
  internal: Map<string, InternalLinks>;
}

function emptyByStatus(): Record<LinkStatus, number> {
  return { suggested: 0, confirmed: 0, disputed: 0, rejected: 0 };
}

/**
 * Aggregate the links that touch a collapsed zone.
 *
 * A link is counted only if its status is visible (so rejected links stay out unless the
 * "rejected" filter is on) or it is forced by the active contradiction highlight, and neither
 * end is hidden by a type filter. Links between two visible cards are not touched (the caller
 * draws them as usual). Self-loops are ignored, as on the wall.
 */
export function bundleLinks(
  links: readonly GraphEdge[],
  placement: ReadonlyMap<string, NodePlacement>,
  collapsed: CollapsedZones,
  visibleStatuses: ReadonlySet<LinkStatus>,
  forcedLinkIds: ReadonlySet<string> = new Set(),
): BundleResult {
  const internal = new Map<string, InternalLinks>();
  if (collapsed.size === 0) return { bundles: [], internal };
  const acc = new Map<string, LinkBundle>();
  for (const l of links) {
    if (l.source === l.target) continue;
    if (!visibleStatuses.has(l.status) && !forcedLinkIds.has(l.id)) continue;
    const ps = placement.get(l.source);
    const pt = placement.get(l.target);
    if (!ps || !pt || ps.filtered || pt.filtered) continue;
    const cs = collapsed.has(ps.zone);
    const ct = collapsed.has(pt.zone);
    if (!cs && !ct) continue;
    if (cs && ct && ps.zone === pt.zone) {
      const cur = internal.get(ps.zone) ?? { count: 0, contested: 0, contestedState: null };
      cur.count++;
      if (l.contested) {
        cur.contested++;
        cur.contestedState = worstContested(cur.contestedState, l.contested.state);
      }
      internal.set(ps.zone, cur);
      continue;
    }
    const a = cs ? groupId(ps.zone) : l.source;
    const b = ct ? groupId(pt.zone) : l.target;
    const [source, target] = a < b ? [a, b] : [b, a];
    const id = 'bundle:' + source + '|' + target;
    let bundle = acc.get(id);
    if (!bundle) {
      bundle = {
        id,
        source,
        target,
        count: 0,
        status: l.status,
        byStatus: emptyByStatus(),
        contested: null,
        contestedCount: 0,
        linkIds: [],
      };
      acc.set(id, bundle);
    }
    bundle.count++;
    bundle.byStatus[l.status]++;
    if (STATUS_PRIORITY[l.status] > STATUS_PRIORITY[bundle.status]) bundle.status = l.status;
    if (l.contested) {
      bundle.contestedCount++;
      bundle.contested = worstContested(bundle.contested, l.contested.state);
    }
    bundle.linkIds.push(l.id);
  }
  const bundles = [...acc.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  for (const b of bundles) b.linkIds.sort();
  return { bundles, internal };
}

export function sameBundle(a: LinkBundle, b: LinkBundle): boolean {
  return (
    a.id === b.id &&
    a.count === b.count &&
    a.status === b.status &&
    a.contested === b.contested &&
    a.contestedCount === b.contestedCount &&
    a.byStatus.suggested === b.byStatus.suggested &&
    a.byStatus.confirmed === b.byStatus.confirmed &&
    a.byStatus.disputed === b.byStatus.disputed &&
    a.byStatus.rejected === b.byStatus.rejected &&
    a.linkIds.length === b.linkIds.length &&
    a.linkIds.every((id, i) => id === b.linkIds[i])
  );
}

/** "1 link", "12 links". */
export function bundleLabel(count: number): string {
  return count + (count === 1 ? ' link' : ' links');
}

/** Tooltip text for a bundle: counts by status and contested links. No labels or names. */
export function bundleTitle(
  b: Pick<LinkBundle, 'count' | 'byStatus' | 'contestedCount' | 'contested'>,
): string {
  const parts = (['disputed', 'confirmed', 'suggested', 'rejected'] as const)
    .filter((s) => b.byStatus[s] > 0)
    .map((s) => b.byStatus[s] + ' ' + s);
  return (
    bundleLabel(b.count) +
    ': ' +
    parts.join(', ') +
    (b.contestedCount ? '; ' + b.contestedCount + ' contested (' + b.contested + ')' : '') +
    '. Click to expand.'
  );
}

// ---- group card summary ---------------------------------------------------------------------

export interface ZoneSummary {
  /** Members the group card stands for (not hidden by a type filter). */
  members: number;
  /** Members hidden by a type filter (not represented). */
  filtered: number;
  /** Entity review status counts over `members`. */
  byStatus: Record<LinkStatus, number>;
  /** Members a live contradiction concerns (ADR-006 §6), split by state. */
  contestedUnresolved: number;
  contestedNarrowed: number;
  /** Links inside the zone (both ends in it), dropped from the canvas while collapsed. */
  internalLinks: number;
  internalContested: number;
  /** Badge state: worst of contested members and contested internal links. */
  contested: ContestedBadge['state'] | null;
  /** Search hits among members. */
  hits: number;
  /** Members forced by the active contradiction highlight. */
  highlighted: number;
}

export function emptySummary(): ZoneSummary {
  return {
    members: 0,
    filtered: 0,
    byStatus: emptyByStatus(),
    contestedUnresolved: 0,
    contestedNarrowed: 0,
    internalLinks: 0,
    internalContested: 0,
    contested: null,
    hits: 0,
    highlighted: 0,
  };
}

export function summarizeZone(
  members: readonly GraphNode[],
  opts: {
    isFiltered: (n: GraphNode) => boolean;
    isHit?: (n: GraphNode) => boolean;
    isHighlighted?: (n: GraphNode) => boolean;
    internal?: InternalLinks;
  },
): ZoneSummary {
  const s = emptySummary();
  for (const n of members) {
    if (opts.isFiltered(n)) {
      s.filtered++;
      continue;
    }
    s.members++;
    s.byStatus[n.status]++;
    if (n.contested?.state === 'unresolved') s.contestedUnresolved++;
    else if (n.contested?.state === 'narrowed') s.contestedNarrowed++;
    if (opts.isHit?.(n)) s.hits++;
    if (opts.isHighlighted?.(n)) s.highlighted++;
  }
  if (opts.internal) {
    s.internalLinks = opts.internal.count;
    s.internalContested = opts.internal.contested;
  }
  s.contested =
    s.contestedUnresolved > 0
      ? 'unresolved'
      : worstContested(s.contestedNarrowed > 0 ? 'narrowed' : null, opts.internal?.contestedState);
  return s;
}

export function sameSummary(a: ZoneSummary, b: ZoneSummary): boolean {
  return (
    a.members === b.members &&
    a.filtered === b.filtered &&
    a.byStatus.suggested === b.byStatus.suggested &&
    a.byStatus.confirmed === b.byStatus.confirmed &&
    a.byStatus.disputed === b.byStatus.disputed &&
    a.byStatus.rejected === b.byStatus.rejected &&
    a.contestedUnresolved === b.contestedUnresolved &&
    a.contestedNarrowed === b.contestedNarrowed &&
    a.internalLinks === b.internalLinks &&
    a.internalContested === b.internalContested &&
    a.contested === b.contested &&
    a.hits === b.hits &&
    a.highlighted === b.highlighted
  );
}
