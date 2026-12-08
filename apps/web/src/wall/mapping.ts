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
import type { LayoutResult } from './layout';
import { STATUS_COLOR } from './visual';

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
  title: string;
  count: number;
  width: number;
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
export type WallFlowNode = EntityFlowNode | ZoneFlowNode;
export type WallFlowEdge = Edge<WallEdgeData, 'wall'>;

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
}

/** Default view: every type, every status except `rejected` (hidden until toggled on). */
export function defaultView(): WallView {
  return {
    hiddenTypes: new Set(),
    visibleStatuses: new Set<LinkStatus>(['suggested', 'confirmed', 'disputed']),
    search: '',
    highlight: null,
    selection: null,
  };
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
    data: { title: z.title, count: z.count, width: z.width },
    draggable: false,
    selectable: false,
    focusable: false,
    zIndex: -1,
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
  return [...zones, ...entities];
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
    if (node.type === 'zone') return node;
    const n = node as EntityFlowNode;
    const id = n.id;
    const forced = view.highlight?.nodeIds.has(id) ?? false;
    const hidden = view.hiddenTypes.has(n.data.entity.type) && !forced;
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
      !forced &&
      (!view.visibleStatuses.has(d.link.status) ||
        hiddenNodes.has(e.source) ||
        hiddenNodes.has(e.target));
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
