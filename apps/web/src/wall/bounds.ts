import { CARD_H, CARD_W, zoneKeyOf } from './layout';
import {
  GROUP_H,
  GROUP_W,
  type EntityFlowNode,
  type GroupFlowNode,
  type WallFlowNode,
  type ZoneFlowNode,
} from './mapping';
import type { CollapsedZones } from './zones';

/**
 * Bounds of what the wall currently shows, for "Fit view" and the initial view. Pure; unit-tested
 * in test/bounds.test.ts.
 *
 * React Flow's own `fitView` only counts nodes it has measured, and the wall renders only cards
 * inside the viewport (`onlyRenderVisibleElements`). Cards that were never on screen (for
 * example the far-left Organizations column after the victim-focused start) have no measured
 * size and were silently left out of the fit, so they ended up cut off. This computes the bounds
 * from the node list instead, using measured sizes where React Flow has them and the known card
 * sizes otherwise.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Fallback height of a zone header (title row, see `.crw-zone`). */
export const ZONE_HEADER_H = 40;

type SizedNode = WallFlowNode & {
  measured?: { width?: number; height?: number };
  width?: number;
  height?: number;
};

/** Measured size if React Flow has one, else the declared size, else the known card size. */
export function nodeSize(n: WallFlowNode): { width: number; height: number } {
  const s = n as SizedNode;
  const fallback =
    n.type === 'entity'
      ? { width: CARD_W, height: CARD_H }
      : n.type === 'zoneGroup'
        ? { width: GROUP_W, height: GROUP_H }
        : { width: (n as ZoneFlowNode).data.width, height: ZONE_HEADER_H };
  const width = s.measured?.width || s.width || fallback.width;
  const height = s.measured?.height || s.height || fallback.height;
  return { width, height };
}

/**
 * Whether a node is drawn under the current collapse state. Hidden nodes are out. A card in a
 * collapsed zone is out even if its `hidden` flag is stale, and a group card is out unless its
 * zone is collapsed (it may still carry an old `hidden: false`). Zone headers stay in: they are
 * drawn for collapsed and expanded zones alike.
 */
export function isDrawn(n: WallFlowNode, collapsed: CollapsedZones): boolean {
  if (n.hidden) return false;
  if (n.type === 'entity') {
    return !collapsed.has(zoneKeyOf((n as EntityFlowNode).data.entity.type));
  }
  if (n.type === 'zoneGroup') return collapsed.has((n as GroupFlowNode).data.zoneKey);
  return true;
}

/**
 * The box around every drawn card, group card and zone header, or `null` for an empty wall.
 * With `only`, just those node ids are considered (still only if drawn), e.g. the victim focus.
 */
export function visibleWallBounds(
  nodes: readonly WallFlowNode[],
  collapsed: CollapsedZones,
  only?: ReadonlySet<string>,
): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (only && !only.has(n.id)) continue;
    if (!isDrawn(n, collapsed)) continue;
    const { width, height } = nodeSize(n);
    minX = Math.min(minX, n.position.x);
    minY = Math.min(minY, n.position.y);
    maxX = Math.max(maxX, n.position.x + width);
    maxY = Math.max(maxY, n.position.y + height);
  }
  if (minX === Infinity) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export interface ViewportLike {
  x: number;
  y: number;
  zoom: number;
}

/** Same viewport within rounding (used to tell whether the wall is still at a fit/overview). */
export function sameViewport(a: ViewportLike, b: ViewportLike): boolean {
  return Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.zoom - b.zoom) < 1e-3;
}
