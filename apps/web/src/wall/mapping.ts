import {
  REL_TYPE_ATTRIBUTES,
  type Contradiction,
  type GraphEdge,
  type GraphNode,
  type GraphPayload,
  type LinkStatus,
  type NodeType,
} from '@crw/shared';
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { CARD_H, zoneKeyOf, type LayoutResult } from './layout';
import { STATUS_COLOR } from './visual';
import {
  emptySummary,
  groupId,
  sameBundle,
  sameSummary,
  summarizeZone,
  zoneOfGroupId,
  type CollapsedZones,
  type InternalLinks,
  type LinkBundle,
  type NodePlacement,
  type ZoneSummary,
} from './zones';

/**
 * The one place where the library-agnostic API payload ({nodes, edges}, ADR-014) becomes React
 * Flow nodes and edges. Pure functions only; unit-tested in test/mapping.test.ts.
 *
 * `build*` creates the base elements once per payload. `apply*View` folds the current view
 * (filters, search, highlight, selection) into them and returns the *same object* for every
 * element whose view did not change, so memoised node and edge components do not re-render.
 */

export interface EntityNodeData extends Record<string, unknown> {
  entity: GraphNode;
  pinned: boolean;
  dimmed: boolean;
  highlighted: boolean;
  searchHit: boolean;
}

export interface ZoneNodeData extends Record<string, unknown> {
  zoneKey: string;
  title: string;
  count: number;
  width: number;
  /** Drawn collapsed (as a group card). */
  collapsed: boolean;
  /** Saved as collapsed but shown expanded because it holds live search hits. */
  forcedOpen: boolean;
}

/** One compact card standing in for a collapsed zone (ADR-019). Counts only, never labels. */
export interface GroupNodeData extends Record<string, unknown> {
  zoneKey: string;
  title: string;
  types: readonly string[];
  summary: ZoneSummary;
  highlighted: boolean;
  dimmed: boolean;
}

export interface BundleEdgeData extends Record<string, unknown> {
  bundle: LinkBundle;
  dimmed: boolean;
  highlighted: boolean;
  emphasized: boolean;
}

export interface WallEdgeData extends Record<string, unknown> {
  link: GraphEdge;
  dimmed: boolean;
  highlighted: boolean;
  /** Show the label even when zoomed out (selected, highlighted or touching the selection). */
  emphasized: boolean;
}

export type EntityFlowNode = Node<EntityNodeData, 'entity'>;
export type ZoneFlowNode = Node<ZoneNodeData, 'zone'>;
export type GroupFlowNode = Node<GroupNodeData, 'zoneGroup'>;
export type WallFlowNode = EntityFlowNode | ZoneFlowNode | GroupFlowNode;
export type WallFlowEdge = Edge<WallEdgeData, 'wall'>;
export type BundleFlowEdge = Edge<BundleEdgeData, 'bundle'>;
/** What React Flow draws: real links plus bundled aggregate edges. */
export type DisplayFlowEdge = WallFlowEdge | BundleFlowEdge;

/** Group card size (fixed so bundled edges meet its border predictably). */
export const GROUP_W = 300;
export const GROUP_H = 150;

export interface SavedPosition {
  x: number;
  y: number;
  pinned: boolean;
}

export interface Highlight {
  /** The contradiction (or other source) that produced the highlight. */
  key: string;
  nodeIds: ReadonlySet<string>;
  linkIds: ReadonlySet<string>;
}

export type Selection = { kind: 'node' | 'link'; id: string } | null;

export interface WallView {
  hiddenTypes: ReadonlySet<string>;
  visibleStatuses: ReadonlySet<LinkStatus>;
  search: string;
  highlight: Highlight | null;
  selection: Selection;
  /** Zones drawn collapsed (saved state minus zones opened for search hits). */
  collapsed: CollapsedZones;
  /** Zones saved as collapsed but shown open for live search hits (header display only). */
  forcedOpen: ReadonlySet<string>;
}

/**
 * Default view: every type, every status except `rejected` (hidden until toggled on), every
 * zone expanded.
 */
export function defaultView(): WallView {
  return {
    hiddenTypes: new Set(),
    visibleStatuses: new Set<LinkStatus>(['suggested', 'confirmed', 'disputed']),
    search: '',
    highlight: null,
    selection: null,
    collapsed: new Set(),
    forcedOpen: new Set(),
  };
}

/** Hidden by a type filter (a contradiction highlight forces its nodes visible). */
export function isFilteredOut(
  n: Pick<GraphNode, 'id' | 'type'>,
  view: Pick<WallView, 'hiddenTypes' | 'highlight'>,
): boolean {
  return view.hiddenTypes.has(n.type) && !(view.highlight?.nodeIds.has(n.id) ?? false);
}

/** Zone and filter state per node, the input to `bundleLinks`. */
export function placementFor(
  nodes: readonly Pick<GraphNode, 'id' | 'type'>[],
  view: Pick<WallView, 'hiddenTypes' | 'highlight'>,
): Map<string, NodePlacement> {
  return new Map(
    nodes.map((n) => [n.id, { zone: zoneKeyOf(n.type), filtered: isFilteredOut(n, view) }]),
  );
}

export function buildFlowNodes(
  payload: Pick<GraphPayload, 'nodes'>,
  layout: LayoutResult,
  saved: ReadonlyMap<string, SavedPosition>,
): WallFlowNode[] {
  const zones: ZoneFlowNode[] = layout.zones.map((z) => ({
    id: 'zone:' + z.key,
    type: 'zone',
    position: { x: z.x, y: z.y - 64 },
    data: {
      zoneKey: z.key,
      title: z.title,
      count: z.count,
      width: z.width,
      collapsed: false,
      forcedOpen: false,
    },
    draggable: false,
    selectable: false,
    focusable: false,
    zIndex: -1,
  }));
  // One group card per zone, hidden until the zone is collapsed. Kept in the node list (not
  // added and removed) so React Flow keeps its measured size across collapse/expand. Never
  // draggable and never persisted: positions are derived from the members (`applyGroupView`).
  const groups: GroupFlowNode[] = layout.zones.map((z) => ({
    id: groupId(z.key),
    type: 'zoneGroup',
    position: { x: z.x + (z.width - GROUP_W) / 2, y: z.y },
    hidden: true,
    draggable: false,
    selectable: false,
    focusable: false,
    data: {
      zoneKey: z.key,
      title: z.title,
      types: z.types,
      summary: emptySummary(),
      highlighted: false,
      dimmed: false,
    },
  }));
  const entities: EntityFlowNode[] = payload.nodes.map((n) => {
    const s = saved.get(n.id);
    const position = s ? { x: s.x, y: s.y } : (layout.positions.get(n.id) ?? { x: 0, y: 0 });
    const pinned = s?.pinned ?? false;
    return {
      id: n.id,
      type: 'entity',
      position,
      draggable: !pinned,
      data: { entity: n, pinned, dimmed: false, highlighted: false, searchHit: false },
    };
  });
  return [...zones, ...groups, ...entities];
}

export function buildFlowEdges(payload: Pick<GraphPayload, 'edges'>): WallFlowEdge[] {
  return payload.edges.map((e) => {
    const attrs = REL_TYPE_ATTRIBUTES[e.type as keyof typeof REL_TYPE_ATTRIBUTES];
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'wall',
      hidden: false,
      markerEnd: attrs?.symmetric
        ? undefined
        : { type: MarkerType.ArrowClosed, color: STATUS_COLOR[e.status], width: 14, height: 14 },
      data: { link: e, dimmed: false, highlighted: false, emphasized: false },
    };
  });
}

/**
 * What a drag persists through the API (ADR-017): real entity cards only, rounded. Group cards
 * and zone headers are never draggable and never persisted, even if they show up in a drag.
 */
export function positionsToSave(
  dragged: readonly Pick<WallFlowNode, 'id' | 'type' | 'position'>[],
): { id: string; x: number; y: number }[] {
  return dragged
    .filter((n) => n.type === 'entity')
    .map((n) => ({ id: n.id, x: Math.round(n.position.x), y: Math.round(n.position.y) }));
}

/** Case-insensitive match on label, id and type. */
export function matchesSearch(n: GraphNode, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return false;
  return (
    n.label.toLowerCase().includes(q) || n.id.toLowerCase() === q || n.type.toLowerCase() === q
  );
}

export function applyNodeView(nodes: WallFlowNode[], view: WallView): WallFlowNode[] {
  const searching = view.search.trim() !== '';
  return nodes.map((node) => {
    if (node.type === 'zoneGroup') return node; // see applyGroupView
    if (node.type === 'zone') {
      const z = node as ZoneFlowNode;
      const collapsed = view.collapsed.has(z.data.zoneKey);
      const forcedOpen = view.forcedOpen.has(z.data.zoneKey);
      if (z.data.collapsed === collapsed && z.data.forcedOpen === forcedOpen) return z;
      return { ...z, data: { ...z.data, collapsed, forcedOpen } };
    }
    const n = node as EntityFlowNode;
    const id = n.id;
    const forced = view.highlight?.nodeIds.has(id) ?? false;
    // Collapse hides the card only; its position is untouched, so expanding restores it exactly.
    const hidden =
      (view.hiddenTypes.has(n.data.entity.type) && !forced) ||
      view.collapsed.has(zoneKeyOf(n.data.entity.type));
    const searchHit = searching && matchesSearch(n.data.entity, view.search);
    const isSelected = view.selection?.kind === 'node' && view.selection.id === id;
    const highlighted = forced || isSelected || searchHit;
    // The selected card and search hits are never dimmed, even under a contradiction highlight.
    const dimmed =
      !isSelected && !searchHit && (view.highlight ? !forced : searching ? !searchHit : false);
    const d = n.data;
    if (
      (n.hidden ?? false) === hidden &&
      d.searchHit === searchHit &&
      d.highlighted === highlighted &&
      d.dimmed === dimmed
    ) {
      return n;
    }
    return { ...n, hidden, data: { ...d, searchHit, highlighted, dimmed } };
  });
}

export function applyEdgeView(
  edges: WallFlowEdge[],
  nodes: readonly WallFlowNode[],
  view: WallView,
): WallFlowEdge[] {
  const hiddenNodes = new Set(nodes.filter((n) => n.hidden).map((n) => n.id));
  // Cards inside a collapsed zone: their links are replaced by bundles, even when forced.
  const collapsedNodes = new Set(
    view.collapsed.size === 0
      ? []
      : nodes
          .filter(
            (n) =>
              n.type === 'entity' &&
              view.collapsed.has(zoneKeyOf((n as EntityFlowNode).data.entity.type)),
          )
          .map((n) => n.id),
  );
  const hits = new Set(
    nodes
      .filter((n) => n.type === 'entity' && (n as EntityFlowNode).data.searchHit)
      .map((n) => n.id),
  );
  const searching = view.search.trim() !== '';
  const sel = view.selection;
  return edges.map((e) => {
    const d = e.data as WallEdgeData;
    const forced = view.highlight?.linkIds.has(e.id) ?? false;
    const hidden =
      collapsedNodes.has(e.source) ||
      collapsedNodes.has(e.target) ||
      (!forced &&
        (!view.visibleStatuses.has(d.link.status) ||
          hiddenNodes.has(e.source) ||
          hiddenNodes.has(e.target)));
    const touchesSelection = sel?.kind === 'node' && (e.source === sel.id || e.target === sel.id);
    const selected = sel?.kind === 'link' && sel.id === e.id;
    const highlighted = forced || selected;
    const dimmed = view.highlight
      ? !forced && !touchesSelection && !selected
      : searching
        ? !(hits.has(e.source) || hits.has(e.target))
        : sel?.kind === 'node'
          ? !touchesSelection
          : false;
    const emphasized = highlighted || touchesSelection;
    if (
      (e.hidden ?? false) === hidden &&
      d.highlighted === highlighted &&
      d.dimmed === dimmed &&
      d.emphasized === emphasized
    ) {
      return e;
    }
    return { ...e, hidden, data: { ...d, highlighted, dimmed, emphasized } };
  });
}

/**
 * Replace one link's status in place (after a human status change). Keeps every other edge
 * object identical.
 */
export function withLinkStatus(
  edges: WallFlowEdge[],
  linkId: string,
  status: LinkStatus,
): WallFlowEdge[] {
  return edges.map((e) => {
    if (e.id !== linkId) return e;
    const d = e.data as WallEdgeData;
    return {
      ...e,
      markerEnd: e.markerEnd
        ? { type: MarkerType.ArrowClosed, color: STATUS_COLOR[status], width: 14, height: 14 }
        : undefined,
      data: { ...d, link: { ...d.link, status } },
    };
  });
}

/**
 * Replace one entity's status in place (after a human entity review, ADR-018). Keeps every other
 * node object identical.
 */
export function withNodeStatus(
  nodes: WallFlowNode[],
  nodeId: string,
  status: LinkStatus,
): WallFlowNode[] {
  return nodes.map((n) => {
    if (n.id !== nodeId || n.type !== 'entity') return n;
    const en = n as EntityFlowNode;
    return { ...en, data: { ...en.data, entity: { ...en.data.entity, status } } };
  });
}

/**
 * What a contradiction highlights: the nodes and links it CONCERNS (ADR-006 §4), plus the
 * endpoints of concerned links so the link is visible in context.
 */
export function highlightForContradiction(
  c: Pick<Contradiction, 'id' | 'concerns'>,
  edges: readonly Pick<GraphEdge, 'id' | 'source' | 'target'>[],
): Highlight {
  const nodeIds = new Set<string>();
  const linkIds = new Set<string>();
  const byId = new Map(edges.map((e) => [e.id, e]));
  for (const t of c.concerns) {
    if (t.kind === 'Assertion') {
      linkIds.add(t.id);
      const e = byId.get(t.id);
      if (e) {
        nodeIds.add(e.source);
        nodeIds.add(e.target);
      }
    } else nodeIds.add(t.id);
  }
  return { key: c.id, nodeIds, linkIds };
}

export function countByType(nodes: readonly GraphNode[]): Map<NodeType, number> {
  const m = new Map<NodeType, number>();
  for (const n of nodes) m.set(n.type, (m.get(n.type) ?? 0) + 1);
  return m;
}

// ---- collapsed zones (ADR-019) ---------------------------------------------------------------

/**
 * Fold the collapse state into the group cards: show a zone's card only while the zone is
 * collapsed and has members left after type filters, place it in the middle of its members'
 * (unchanged) positions, and refresh its counts. `internal` comes from `bundleLinks`. Returns the
 * same array when nothing changed, and the same object for every unchanged node.
 */
export function applyGroupView(
  nodes: WallFlowNode[],
  view: WallView,
  internal: ReadonlyMap<string, InternalLinks>,
): WallFlowNode[] {
  const zoneBox = new Map<string, { x: number; width: number }>();
  const members = new Map<string, EntityFlowNode[]>();
  for (const n of nodes) {
    if (n.type === 'zone') {
      const z = n as ZoneFlowNode;
      zoneBox.set(z.data.zoneKey, { x: z.position.x, width: z.data.width });
    } else if (n.type === 'entity') {
      const en = n as EntityFlowNode;
      const k = zoneKeyOf(en.data.entity.type);
      const list = members.get(k);
      if (list) list.push(en);
      else members.set(k, [en]);
    }
  }
  const searching = view.search.trim() !== '';
  let changed = false;
  const out = nodes.map((node) => {
    if (node.type !== 'zoneGroup') return node;
    const g = node as GroupFlowNode;
    const key = g.data.zoneKey;
    const list = members.get(key) ?? [];
    const isCollapsed = view.collapsed.has(key);
    const summary = isCollapsed
      ? summarizeZone(
          list.map((m) => m.data.entity),
          {
            isFiltered: (e) => isFilteredOut(e, view),
            isHit: (e) => searching && matchesSearch(e, view.search),
            isHighlighted: (e) => view.highlight?.nodeIds.has(e.id) ?? false,
            internal: internal.get(key),
          },
        )
      : g.data.summary;
    const hidden = !isCollapsed || summary.members === 0;
    const highlighted = !hidden && (summary.highlighted > 0 || summary.hits > 0);
    const dimmed = !hidden && !highlighted && (view.highlight !== null || searching);
    let position = g.position;
    if (!hidden && list.length > 0) {
      let minY = Infinity;
      let maxY = -Infinity;
      for (const m of list) {
        minY = Math.min(minY, m.position.y);
        maxY = Math.max(maxY, m.position.y);
      }
      const box = zoneBox.get(key);
      const x = box ? box.x + (box.width - GROUP_W) / 2 : list[0]!.position.x;
      const y = Math.round((minY + maxY + CARD_H) / 2 - GROUP_H / 2);
      if (x !== position.x || y !== position.y) position = { x, y };
    }
    const d = g.data;
    if (
      (g.hidden ?? false) === hidden &&
      position === g.position &&
      d.highlighted === highlighted &&
      d.dimmed === dimmed &&
      (summary === d.summary || sameSummary(summary, d.summary))
    ) {
      return g;
    }
    changed = true;
    return {
      ...g,
      hidden,
      position,
      data: {
        ...d,
        summary: summary === d.summary || sameSummary(summary, d.summary) ? d.summary : summary,
        highlighted,
        dimmed,
      },
    } satisfies GroupFlowNode;
  });
  return changed ? out : nodes;
}

/**
 * Bundles → React Flow edges, folding in the view (highlight, search, selection). Reuses the
 * previous edge object for every bundle whose content and view are unchanged.
 */
export function applyBundleView(
  prev: readonly BundleFlowEdge[],
  bundles: readonly LinkBundle[],
  view: WallView,
  hits: { nodeIds: ReadonlySet<string>; zones: ReadonlySet<string> },
): BundleFlowEdge[] {
  const before = new Map(prev.map((e) => [e.id, e]));
  const searching = view.search.trim() !== '';
  const sel = view.selection;
  const isHitEnd = (id: string) => {
    const z = zoneOfGroupId(id);
    return z ? hits.zones.has(z) : hits.nodeIds.has(id);
  };
  return bundles.map((b) => {
    const forced = view.highlight ? b.linkIds.some((id) => view.highlight!.linkIds.has(id)) : false;
    const touchesSelection = sel?.kind === 'node' && (b.source === sel.id || b.target === sel.id);
    const highlighted = forced;
    const dimmed = view.highlight
      ? !forced && !touchesSelection
      : searching
        ? !(isHitEnd(b.source) || isHitEnd(b.target))
        : sel?.kind === 'node'
          ? !touchesSelection
          : false;
    const emphasized = highlighted || touchesSelection;
    const old = before.get(b.id);
    if (old) {
      const d = old.data as BundleEdgeData;
      const sameContent = d.bundle === b || sameBundle(d.bundle, b);
      if (
        sameContent &&
        d.highlighted === highlighted &&
        d.dimmed === dimmed &&
        d.emphasized === emphasized
      ) {
        return old;
      }
      return {
        ...old,
        data: { bundle: sameContent ? d.bundle : b, highlighted, dimmed, emphasized },
      };
    }
    return {
      id: b.id,
      source: b.source,
      target: b.target,
      type: 'bundle',
      selectable: false,
      focusable: false,
      data: { bundle: b, highlighted, dimmed, emphasized },
    } satisfies BundleFlowEdge;
  });
}
