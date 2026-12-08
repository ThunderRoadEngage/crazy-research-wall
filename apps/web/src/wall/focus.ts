import type { GraphPayload, LinkStatus } from '@crw/shared';

/**
 * Default view target (ADR-018 §3): the victim and his direct neighbours.
 *
 * The graph payload is unchanged (ADR-014) and carries no `role`, so the victim is found from what
 * it does carry, in order of confidence:
 *   1. the known victim id for the case (`P001` in the Atadero seed, whose seed role is `victim`),
 *      if it is a Person whose label names him;
 *   2. otherwise any Person whose label matches the victim's name (case-insensitive);
 *   3. otherwise the known id if it exists as a Person at all.
 * If nothing matches, the caller falls back to fit view. Pure; no I/O.
 */
export interface VictimHint {
  id: string;
  /** Matched against labels, whole words, case-insensitive. */
  namePattern: RegExp;
}

/** Atadero seed: P001 "Jaryd J. Atadero", seed `role=victim` (seed/atadero/entities.csv). */
export const ATADERO_VICTIM: VictimHint = { id: 'P001', namePattern: /\bjaryd\b/i };

export interface FocusTarget {
  victimId: string;
  /** Victim first, then direct neighbours sorted by id; no duplicates. */
  nodeIds: string[];
}

export function findVictimFocus(
  payload: Pick<GraphPayload, 'nodes' | 'edges'>,
  options: {
    hint?: VictimHint;
    /** Only links with these statuses count as neighbours (e.g. rejected hidden by default). */
    visibleStatuses?: ReadonlySet<LinkStatus>;
  } = {},
): FocusTarget | null {
  const hint = options.hint ?? ATADERO_VICTIM;
  const people = payload.nodes.filter((n) => n.type === 'Person');
  const byId = people.find((n) => n.id === hint.id);
  const victim =
    (byId && hint.namePattern.test(byId.label) ? byId : undefined) ??
    people
      .filter((n) => hint.namePattern.test(n.label))
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))[0] ??
    byId;
  if (!victim) return null;

  const present = new Set(payload.nodes.map((n) => n.id));
  const neighbours = new Set<string>();
  for (const e of payload.edges) {
    if (options.visibleStatuses && !options.visibleStatuses.has(e.status)) continue;
    const other = e.source === victim.id ? e.target : e.target === victim.id ? e.source : null;
    if (other && other !== victim.id && present.has(other)) neighbours.add(other);
  }
  return {
    victimId: victim.id,
    nodeIds: [
      victim.id,
      ...[...neighbours].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    ],
  };
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The victim's neighbours sit in different type zones (people, events, items, ...), so fitting all
 * of them would show nearly the whole wall. This picks the victim plus his nearest neighbours
 * (by card distance) whose bounding box still fits the canvas at `minZoom`, so the default view
 * stays readable. The victim is always included. Pure; positions are card top-left corners.
 */
export function readableFocusIds(
  target: FocusTarget,
  positions: ReadonlyMap<string, Point>,
  canvas: { width: number; height: number },
  options: { minZoom?: number; cardWidth?: number; cardHeight?: number; padding?: number } = {},
): string[] {
  const { minZoom = 0.6, cardWidth = 184, cardHeight = 62, padding = 0.12 } = options;
  const v = positions.get(target.victimId);
  if (!v) return [target.victimId];
  // Usable world-space size at minZoom, after React Flow's fractional padding.
  const maxW = (canvas.width * (1 - 2 * padding)) / minZoom;
  const maxH = (canvas.height * (1 - 2 * padding)) / minZoom;
  const box = { minX: v.x, minY: v.y, maxX: v.x + cardWidth, maxY: v.y + cardHeight };
  const chosen = [target.victimId];
  const candidates = target.nodeIds
    .filter((id) => id !== target.victimId && positions.has(id))
    .map((id) => {
      const p = positions.get(id) as Point;
      return { id, p, d: Math.hypot(p.x - v.x, p.y - v.y) };
    })
    .sort((a, b) => a.d - b.d || a.id.localeCompare(b.id, 'en', { numeric: true }));
  for (const c of candidates) {
    const next = {
      minX: Math.min(box.minX, c.p.x),
      minY: Math.min(box.minY, c.p.y),
      maxX: Math.max(box.maxX, c.p.x + cardWidth),
      maxY: Math.max(box.maxY, c.p.y + cardHeight),
    };
    if (next.maxX - next.minX <= maxW && next.maxY - next.minY <= maxH) {
      Object.assign(box, next);
      chosen.push(c.id);
    }
  }
  return chosen;
}
