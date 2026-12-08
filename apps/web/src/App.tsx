import {
  LINK_STATUSES,
  NODE_TYPES,
  type Case,
  type GraphPayload,
  type LinkDetail,
  type LinkStatus,
  type NodeDetail,
} from '@crw/shared';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  applyEdgeChanges,
  applyNodeChanges,
  getViewportForBounds,
  useReactFlow,
  useStoreApi,
  type EdgeChange,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
  type FitViewOptions,
  type Viewport,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type ContradictionsResponse } from './api';
import { sameViewport, visibleWallBounds, type Rect } from './wall/bounds';
import { ContradictionsPanel } from './panels/ContradictionsPanel';
import { LinkDetailView, NodeDetailView } from './panels/DetailPanel';
import {
  CardActionsContext,
  EntityNode,
  GroupNode,
  ZoneNode,
  type CardActions,
} from './wall/EntityNode';
import { findVictimFocus, readableFocusIds, type FocusTarget } from './wall/focus';
import { CARD_H, CARD_W, computeLayout, zoneKeyOf } from './wall/layout';
import {
  applyBundleView,
  applyEdgeView,
  applyGroupView,
  applyNodeView,
  buildFlowEdges,
  buildFlowNodes,
  countByType,
  defaultView,
  highlightForContradiction,
  matchesSearch,
  placementFor,
  positionsToSave,
  withLinkStatus,
  withNodeStatus,
  type BundleFlowEdge,
  type DisplayFlowEdge,
  type EntityFlowNode,
  type GroupFlowNode,
  type SavedPosition,
  type Selection,
  type WallFlowEdge,
  type WallFlowNode,
  type WallView,
} from './wall/mapping';
import { TypeGlyph } from './wall/TypeGlyph';
import { edgeVisual, typeStyle } from './wall/visual';
import { BundleEdge, WallEdge } from './wall/WallEdge';
import {
  ZONE_KEYS,
  browserStore,
  bundleLinks,
  effectiveCollapsed,
  expandZones,
  fitTargetsForView,
  loadCollapsedZones,
  saveCollapsedZones,
  toggleZone as toggleZoneIn,
  zoneOfGroupId,
  zonesForContradiction,
  zonesForSelection,
  zonesHolding,
  type CollapsedZones,
} from './wall/zones';

// Defined once at module level so React Flow never sees new type maps (perf).
const nodeTypes: NodeTypes = { entity: EntityNode, zone: ZoneNode, zoneGroup: GroupNode };
const edgeTypes: EdgeTypes = { wall: WallEdge, bundle: BundleEdge };
const NO_ZONES: ReadonlySet<string> = new Set();

/** Run after React has committed and React Flow has measured newly shown cards. */
function afterRender(fn: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
type FitPadding = NonNullable<FitViewOptions['padding']>;
const DEFAULT_CASE = 'atadero-1999';
const ACTOR_KEY = 'crw.actor';
const SAVE_DEBOUNCE_MS = 600;
/** Default view (ADR-018 §3): the victim and his direct neighbours, at a readable zoom. */
const VICTIM_FOCUS = { padding: 0.12, maxZoom: 1, minZoom: 0.6 } as const;
/**
 * Fit view / overview: every drawn card, group card and zone header (`visibleWallBounds`), with
 * a fixed screen margin. The bottom margin clears the status bar.
 */
const FIT_ALL = {
  padding: { top: '28px', right: '28px', bottom: '48px', left: '28px' } satisfies FitPadding,
} as const;
/** Selection and contradiction zooms (unchanged from React Flow's fitView options). */
const FOCUS_NODES = { padding: 0.35, maxZoom: 1.1 } as const;

interface CaseData {
  caseId: string;
  payload: GraphPayload;
  saved: Map<string, SavedPosition>;
  contradictions: ContradictionsResponse;
}

type Detail = { kind: 'node'; data: NodeDetail } | { kind: 'link'; data: LinkDetail } | null;

function initialCaseFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('case');
}

export function App() {
  return (
    <ReactFlowProvider>
      <WallPage />
    </ReactFlowProvider>
  );
}

function WallPage() {
  const rf = useReactFlow<WallFlowNode, DisplayFlowEdge>();
  const rfStore = useStoreApi<WallFlowNode, DisplayFlowEdge>();
  const [cases, setCases] = useState<Case[]>([]);
  const [caseId, setCaseId] = useState<string | null>(initialCaseFromUrl());
  // Collapsed zones, saved per browser and per case in localStorage (ADR-019); never sent to
  // the API. Kept with its caseId so a case switch never writes one case's state under another.
  const [collapse, setCollapse] = useState<{ caseId: string | null; keys: CollapsedZones }>(() => {
    const cid = initialCaseFromUrl();
    return { caseId: cid, keys: cid ? loadCollapsedZones(browserStore(), cid) : new Set() };
  });
  const [data, setData] = useState<CaseData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nodes, setNodes] = useState<WallFlowNode[]>([]);
  const [edges, setEdges] = useState<WallFlowEdge[]>([]);
  const [actor, setActor] = useState<string>(() => localStorage.getItem(ACTOR_KEY) ?? '');
  const [hiddenTypes, setHiddenTypes] = useState<ReadonlySet<string>>(new Set());
  const [visibleStatuses, setVisibleStatuses] = useState<ReadonlySet<LinkStatus>>(
    defaultView().visibleStatuses,
  );
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [detail, setDetail] = useState<Detail>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);
  const [saveState, setSaveState] = useState<string>('');

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const actorRef = useRef(actor);
  actorRef.current = actor;
  const caseRef = useRef(caseId);
  caseRef.current = caseId;
  const pending = useRef(new Map<string, { x: number; y: number }>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    localStorage.setItem(ACTOR_KEY, actor);
  }, [actor]);

  // Load the saved collapse state when the case changes; save it whenever it changes.
  useEffect(() => {
    if (!caseId) return;
    setCollapse((cur) =>
      cur.caseId === caseId ? cur : { caseId, keys: loadCollapsedZones(browserStore(), caseId) },
    );
  }, [caseId]);
  useEffect(() => {
    if (collapse.caseId) saveCollapsedZones(browserStore(), collapse.caseId, collapse.keys);
  }, [collapse]);
  const updateCollapsed = useCallback((fn: (cur: CollapsedZones) => CollapsedZones) => {
    setCollapse((cur) => {
      const keys = fn(cur.keys);
      return keys === cur.keys ? cur : { caseId: cur.caseId, keys };
    });
  }, []);

  // Debounced search.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 150);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Cases.
  useEffect(() => {
    const ac = new AbortController();
    api
      .listCases(ac.signal)
      .then(({ cases: list }) => {
        setCases(list);
        setCaseId((cur) => {
          if (cur && list.some((c) => c.caseId === cur)) return cur;
          return list.find((c) => c.caseId === DEFAULT_CASE)?.caseId ?? list[0]?.caseId ?? null;
        });
      })
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => ac.abort();
  }, []);

  // Case data.
  useEffect(() => {
    if (!caseId) return;
    const ac = new AbortController();
    setData(null);
    fitTarget.current = null;
    setSelection(null);
    setHighlightId(null);
    setDetail(null);
    setLoadError(null);
    pending.current.clear();
    const url = new URL(window.location.href);
    url.searchParams.set('case', caseId);
    window.history.replaceState(null, '', url);
    Promise.all([
      api.graph(caseId, ac.signal),
      api.layout(caseId, ac.signal),
      api.contradictions(caseId, ac.signal),
    ])
      .then(([payload, layout, contradictions]) => {
        const saved = new Map(
          layout.positions.map((p) => [p.nodeId, { x: p.x, y: p.y, pinned: p.pinned }]),
        );
        setData({ caseId, payload, saved, contradictions });
      })
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => ac.abort();
  }, [caseId]);

  const highlight = useMemo(() => {
    if (!data || !highlightId) return null;
    const c = data.contradictions.contradictions.find((x) => x.id === highlightId);
    return c ? highlightForContradiction(c, data.payload.edges) : null;
  }, [data, highlightId]);

  // Zones holding live search hits are drawn open without changing the saved state; Enter in
  // the search box commits that expansion. Keyed by a string so drags do not rebuild the view.
  const searchZoneKey = useMemo(() => {
    if (!search.trim()) return '';
    const zones = new Set<string>();
    for (const n of nodes) {
      if (n.type === 'entity' && matchesSearch((n as EntityFlowNode).data.entity, search)) {
        zones.add(zoneKeyOf((n as EntityFlowNode).data.entity.type));
      }
    }
    return ZONE_KEYS.filter((k) => zones.has(k)).join(',');
  }, [nodes, search]);
  const searchZones: ReadonlySet<string> = useMemo(
    () => (searchZoneKey ? new Set(searchZoneKey.split(',')) : NO_ZONES),
    [searchZoneKey],
  );
  const savedCollapsed = collapse.keys;
  const collapsed = useMemo(
    () => effectiveCollapsed(savedCollapsed, searchZones),
    [savedCollapsed, searchZones],
  );
  const forcedOpen = useMemo(
    () =>
      searchZones.size === 0
        ? NO_ZONES
        : new Set([...searchZones].filter((z) => savedCollapsed.has(z))),
    [savedCollapsed, searchZones],
  );

  const view: WallView = useMemo(
    () => ({ hiddenTypes, visibleStatuses, search, highlight, selection, collapsed, forcedOpen }),
    [hiddenTypes, visibleStatuses, search, highlight, selection, collapsed, forcedOpen],
  );
  const viewRef = useRef(view);
  viewRef.current = view;

  const zoneOfNode = useMemo(
    () =>
      new Map<string, string>(data ? data.payload.nodes.map((n) => [n.id, zoneKeyOf(n.type)]) : []),
    [data],
  );

  /**
   * The victim and the neighbours that fit at a readable zoom. Cards in collapsed zones count
   * (they are only hidden); cards hidden by a type filter do not.
   */
  const readableFocus = useCallback((focus: FocusTarget, current: readonly WallFlowNode[]) => {
    const pane = document.querySelector('.react-flow')?.getBoundingClientRect();
    const hiddenTypesNow = viewRef.current.hiddenTypes;
    const positions = new Map(
      current
        .filter(
          (x) => x.type === 'entity' && !hiddenTypesNow.has((x as EntityFlowNode).data.entity.type),
        )
        .map((x) => [x.id, x.position]),
    );
    return pane
      ? readableFocusIds(
          focus,
          positions,
          { width: pane.width, height: pane.height },
          {
            minZoom: VICTIM_FOCUS.minZoom,
            cardWidth: CARD_W,
            cardHeight: CARD_H,
            padding: VICTIM_FOCUS.padding,
          },
        )
      : focus.nodeIds;
  }, []);

  // ---- fitting (bounds from the drawn cards, not from React Flow's measured-only fitView) ----

  /**
   * The viewport set by the last fit-all ("Fit view", Collapse all, Expand all, Re-layout, or the
   * initial view when there is no victim), and until when its animation runs. While the wall is
   * still at that viewport, a collapse change refits; any other pan, zoom or focus clears it.
   */
  const fitTarget = useRef<{ viewport: Viewport; until: number } | null>(null);

  /** Move the viewport so `bounds` fits. Returns the viewport, or null if nothing to fit. */
  const fitToBounds = useCallback(
    (
      bounds: Rect | null,
      opts: { padding: FitPadding; minZoom?: number; maxZoom?: number; duration?: number },
    ): Viewport | null => {
      const { width, height, minZoom, maxZoom } = rfStore.getState();
      if (!bounds || !width || !height) return null;
      const viewport = getViewportForBounds(
        bounds,
        width,
        height,
        opts.minZoom ?? minZoom,
        opts.maxZoom ?? maxZoom,
        opts.padding,
      );
      void rf.setViewport(viewport, { duration: opts.duration });
      return viewport;
    },
    [rf, rfStore],
  );

  /** Fit the whole visible wall: drawn cards and group cards only, measured sizes if known. */
  const fitAll = useCallback(
    (duration?: number, current: readonly WallFlowNode[] = nodesRef.current) => {
      const viewport = fitToBounds(visibleWallBounds(current, viewRef.current.collapsed), {
        ...FIT_ALL,
        duration,
      });
      fitTarget.current = viewport
        ? { viewport, until: performance.now() + (duration ?? 0) + 100 }
        : null;
    },
    [fitToBounds],
  );

  /** Zoom to some cards (focus, selection, contradiction). Leaves fit-all mode. */
  const fitIds = useCallback(
    (
      ids: readonly string[],
      opts: { padding: FitPadding; minZoom?: number; maxZoom?: number; duration?: number },
      current: readonly WallFlowNode[] = nodesRef.current,
    ) => {
      if (ids.length === 0) return;
      fitTarget.current = null;
      fitToBounds(visibleWallBounds(current, viewRef.current.collapsed, new Set(ids)), opts);
    },
    [fitToBounds],
  );

  /** Fit all after React has committed and React Flow has measured (coalesced). */
  const fitQueued = useRef(false);
  const scheduleFitAll = useCallback(
    (duration = 300) => {
      if (fitQueued.current) return;
      fitQueued.current = true;
      afterRender(() => {
        fitQueued.current = false;
        fitAll(duration);
      });
    },
    [fitAll],
  );

  /** Is the wall still showing the last fit-all (or animating to it)? */
  const atFitView = useCallback(() => {
    const t = fitTarget.current;
    if (!t) return false;
    if (performance.now() <= t.until || sameViewport(rf.getViewport(), t.viewport)) return true;
    fitTarget.current = null;
    return false;
  }, [rf]);

  /**
   * Initial view: zoom to the victim focus; a card in a collapsed zone is stood in for by its
   * group card, so a saved collapse state survives a reload. Fit everything if no victim.
   */
  const fitFocus = useCallback(
    (focus: FocusTarget | null, current: readonly WallFlowNode[], duration?: number) => {
      if (!focus) return fitAll(duration, current);
      const ids = fitTargetsForView(
        readableFocus(focus, current),
        zoneOfNode,
        viewRef.current.collapsed,
      );
      fitIds(ids, { ...VICTIM_FOCUS, duration }, current);
    },
    [fitAll, fitIds, readableFocus, zoneOfNode],
  );

  // Build elements when case data arrives.
  useEffect(() => {
    if (!data) {
      setNodes([]);
      setEdges([]);
      return;
    }
    const layout = computeLayout(data.payload);
    const v = viewRef.current;
    const { internal } = bundleLinks(
      data.payload.edges,
      placementFor(data.payload.nodes, v),
      v.collapsed,
      v.visibleStatuses,
      v.highlight?.linkIds,
    );
    const n = applyGroupView(
      applyNodeView(buildFlowNodes(data.payload, layout, data.saved), v),
      v,
      internal,
    );
    const e = applyEdgeView(buildFlowEdges(data.payload), n, v);
    setNodes(n);
    setEdges(e);
    // No saved viewport exists yet, so the initial view is the victim and his neighbours
    // (ADR-018 §3); fit view is the fallback when no victim is found.
    const focus = findVictimFocus(data.payload, {
      visibleStatuses: viewRef.current.visibleStatuses,
    });
    let raf2 = 0;
    const raf = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => fitFocus(focus, nodesRef.current));
    });
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(raf2);
    };
  }, [data, fitFocus]);

  // Fold view changes into existing elements (identity preserved where unchanged).
  useEffect(() => {
    const viewNodes = applyNodeView(nodesRef.current, view);
    setNodes((prev) => applyNodeView(prev, view));
    setEdges((prev) => applyEdgeView(prev, viewNodes, view));
  }, [view]);

  // ---- collapsed zones: bundled edges and group cards (ADR-019) -----------------------------

  // A collapse change (toggle, Collapse all / Expand all, group card or bundle click, search or
  // contradiction auto-expand) refits only if the wall is still at a fit-all overview. A manual
  // pan or zoom, or a focus / selection / contradiction zoom, is left alone.
  const lastCollapsed = useRef(collapsed);
  useEffect(() => {
    if (lastCollapsed.current === collapsed) return;
    lastCollapsed.current = collapsed;
    if (atFitView()) scheduleFitAll(250);
  }, [collapsed, atFitView, scheduleFitAll]);

  const links = useMemo(() => edges.map((e) => (e.data as WallFlowEdge['data'])!.link), [edges]);
  const placement = useMemo(
    () => (data ? placementFor(data.payload.nodes, { hiddenTypes, highlight }) : new Map()),
    [data, hiddenTypes, highlight],
  );
  const bundled = useMemo(
    () => bundleLinks(links, placement, collapsed, visibleStatuses, highlight?.linkIds),
    [links, placement, collapsed, visibleStatuses, highlight],
  );
  const internalRef = useRef(bundled.internal);
  internalRef.current = bundled.internal;
  useEffect(() => {
    setNodes((prev) => applyGroupView(prev, view, bundled.internal));
  }, [view, bundled]);

  const hitIds = useMemo(
    () =>
      new Set(
        search.trim()
          ? nodes
              .filter((n) => n.type === 'entity' && (n as EntityFlowNode).data.searchHit)
              .map((n) => n.id)
          : [],
      ),
    [nodes, search],
  );
  const prevBundles = useRef<BundleFlowEdge[]>([]);
  const bundleEdges = useMemo(() => {
    const next = applyBundleView(prevBundles.current, bundled.bundles, view, {
      nodeIds: hitIds,
      zones: searchZones,
    });
    prevBundles.current = next;
    return next;
  }, [bundled, view, hitIds, searchZones]);
  const displayEdges: DisplayFlowEdge[] = useMemo(
    () => (bundleEdges.length ? [...edges, ...bundleEdges] : edges),
    [edges, bundleEdges],
  );

  const expandZonesFor = useCallback(
    (zones: Iterable<string>) => updateCollapsed((cur) => expandZones(cur, zones)),
    [updateCollapsed],
  );

  // Detail fetch.
  useEffect(() => {
    if (!caseId || !selection) {
      setDetail(null);
      return;
    }
    const ac = new AbortController();
    setDetailError(null);
    const p =
      selection.kind === 'node'
        ? api
            .nodeDetail(caseId, selection.id, ac.signal)
            .then((d) => setDetail({ kind: 'node', data: d }))
        : api
            .linkDetail(caseId, selection.id, ac.signal)
            .then((d) => setDetail({ kind: 'link', data: d }));
    p.catch((e: unknown) => {
      if (!ac.signal.aborted) setDetailError(e instanceof Error ? e.message : String(e));
    });
    return () => ac.abort();
  }, [caseId, selection, detailVersion]);

  // ---- layout persistence (debounced) -------------------------------------------------------

  const flush = useCallback(async () => {
    timer.current = null;
    const cid = caseRef.current;
    if (!cid || pending.current.size === 0) return;
    if (!actorRef.current.trim()) {
      setSaveState('Layout changed locally. Enter your name in “Acting as” to save it.');
      return;
    }
    const batch = [...pending.current.entries()].map(([nodeId, p]) => ({ nodeId, x: p.x, y: p.y }));
    pending.current.clear();
    setSaveState('Saving layout…');
    try {
      await api.savePositions(cid, actorRef.current.trim(), batch);
      setSaveState('Layout saved (' + batch.length + ')');
    } catch (e) {
      for (const b of batch) if (!pending.current.has(b.nodeId)) pending.current.set(b.nodeId, b);
      setSaveState('Layout not saved: ' + (e instanceof Error ? e.message : String(e)));
    }
  }, []);

  const queueSave = useCallback(
    (items: { id: string; x: number; y: number }[]) => {
      for (const i of items) pending.current.set(i.id, { x: i.x, y: i.y });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
    },
    [flush],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const cardActions: CardActions = useMemo(
    () => ({
      togglePin: (id: string) => {
        const node = nodesRef.current.find((n) => n.id === id) as EntityFlowNode | undefined;
        if (!node) return;
        const pinned = !node.data.pinned;
        setNodes((prev) =>
          prev.map((n) =>
            n.id === id && n.type === 'entity'
              ? ({ ...n, draggable: !pinned, data: { ...n.data, pinned } } satisfies EntityFlowNode)
              : n,
          ),
        );
        const cid = caseRef.current;
        const who = actorRef.current.trim();
        if (!cid) return;
        if (!who) {
          setSaveState('Pin changed locally. Enter your name in “Acting as” to save it.');
          return;
        }
        api
          .savePosition(
            cid,
            id,
            who,
            Math.round(node.position.x),
            Math.round(node.position.y),
            pinned,
          )
          .then(() => setSaveState(pinned ? 'Pinned ' + id : 'Unpinned ' + id))
          .catch((e: unknown) =>
            setSaveState('Pin not saved: ' + (e instanceof Error ? e.message : String(e))),
          );
      },
      toggleZone: (zoneKey: string) => updateCollapsed((cur) => toggleZoneIn(cur, zoneKey)),
    }),
    [updateCollapsed],
  );

  // ---- React Flow handlers (stable) ---------------------------------------------------------

  const onNodesChange = useCallback(
    (changes: NodeChange<WallFlowNode>[]) => setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  );
  // Bundle edges are derived, not stored: changes to them (none expected; they are not
  // selectable) are dropped here.
  const onEdgesChange = useCallback(
    (changes: EdgeChange<DisplayFlowEdge>[]) =>
      setEdges((eds) => applyEdgeChanges(changes as EdgeChange<WallFlowEdge>[], eds)),
    [],
  );
  const onNodeDragStop = useCallback(
    (_: unknown, _node: WallFlowNode, dragged: WallFlowNode[]) => {
      // Only real cards are persisted; group cards and zone headers are never sent to the API.
      queueSave(positionsToSave(dragged));
    },
    [queueSave],
  );
  const onNodeClick = useCallback(
    (_: unknown, node: WallFlowNode) => {
      if (node.type === 'entity') setSelection({ kind: 'node', id: node.id });
      else if (node.type === 'zoneGroup') expandZonesFor([(node as GroupFlowNode).data.zoneKey]);
    },
    [expandZonesFor],
  );
  const onEdgeClick = useCallback(
    (_: unknown, edge: DisplayFlowEdge) => {
      if (edge.type === 'bundle') {
        // A bundled edge expands the collapsed zone(s) at its ends.
        expandZonesFor(
          [zoneOfGroupId(edge.source), zoneOfGroupId(edge.target)].filter(
            (z): z is string => z !== null,
          ),
        );
        return;
      }
      setSelection({ kind: 'link', id: edge.id });
    },
    [expandZonesFor],
  );
  const onPaneClick = useCallback(() => setSelection(null), []);
  // A user pan or zoom (programmatic moves have no event) leaves fit-all mode.
  const onMoveStart = useCallback((event: MouseEvent | TouchEvent | null) => {
    if (event) fitTarget.current = null;
  }, []);

  const focusNodes = useCallback(
    (ids: string[]) => fitIds(ids, { ...FOCUS_NODES, duration: 450 }),
    [fitIds],
  );

  /** Select from the panels: expands the zone(s) holding the node or link ends, then zooms. */
  const selectEntity = useCallback(
    (kind: 'node' | 'link', id: string) => {
      setSelection({ kind, id });
      if (!data) return;
      // Leave fit-all mode first, so the collapse change below does not refit over this zoom.
      fitTarget.current = null;
      expandZonesFor(zonesForSelection({ kind, id }, data.payload.edges, zoneOfNode));
      if (kind === 'node') afterRender(() => focusNodes([id]));
      else {
        const e = data.payload.edges.find((x) => x.id === id);
        if (e) afterRender(() => focusNodes([e.source, e.target]));
      }
    },
    [data, focusNodes, expandZonesFor, zoneOfNode],
  );

  /**
   * Select a contradiction: expands every zone holding what it concerns (a normal, saved
   * expansion) so an unresolved contradiction is never hidden in a group card, then zooms.
   */
  const selectContradiction = useCallback(
    (id: string | null) => {
      setHighlightId(id);
      setPanelOpen(true);
      if (!id || !data) return;
      const c = data.contradictions.contradictions.find((x) => x.id === id);
      if (!c) return;
      const h = highlightForContradiction(c, data.payload.edges);
      fitTarget.current = null; // keep the contradiction zoom (see selectEntity)
      expandZonesFor(zonesForContradiction(h, zoneOfNode));
      afterRender(() => focusNodes([...h.nodeIds]));
    },
    [data, focusNodes, expandZonesFor, zoneOfNode],
  );

  // ---- edits --------------------------------------------------------------------------------

  const editCard = useCallback(
    async (nodeId: string, body: { label?: string; notes?: string }) => {
      if (!caseId) return;
      const res = await api.editCard(caseId, nodeId, { actor: actor.trim(), ...body });
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== nodeId || n.type !== 'entity') return n;
          return {
            ...n,
            data: { ...n.data, entity: { ...n.data.entity, label: res.label } },
          } satisfies EntityFlowNode;
        }),
      );
      setDetailVersion((v) => v + 1);
    },
    [caseId, actor],
  );

  const changeStatus = useCallback(
    async (linkId: string, from: LinkStatus, to: LinkStatus, reason: string | null) => {
      if (!caseId) return;
      const res = await api.changeLinkStatus(caseId, linkId, {
        actor: actor.trim(),
        to,
        expectedFrom: from,
        reason,
      });
      setEdges((prev) =>
        applyEdgeView(
          withLinkStatus(prev, linkId, res.relationship.status),
          nodesRef.current,
          viewRef.current,
        ),
      );
      setDetailVersion((v) => v + 1);
    },
    [caseId, actor],
  );

  const changeNodeStatus = useCallback(
    async (nodeId: string, from: LinkStatus, to: LinkStatus, reason: string | null) => {
      if (!caseId) return;
      const res = await api.changeNodeStatus(caseId, nodeId, {
        actor: actor.trim(),
        to,
        expectedFrom: from,
        reason,
      });
      setNodes((prev) => withNodeStatus(prev, nodeId, res.node.status));
      setDetailVersion((v) => v + 1);
    },
    [caseId, actor],
  );

  const victimFocus = useMemo(
    () => (data ? findVictimFocus(data.payload, { visibleStatuses }) : null),
    [data, visibleStatuses],
  );
  /** Focus victim: expands the zones holding the victim and the focus neighbours, then zooms. */
  const focusVictim = useCallback(() => {
    if (!victimFocus) return scheduleFitAll(400);
    const ids = readableFocus(victimFocus, nodesRef.current);
    fitTarget.current = null;
    expandZonesFor(zonesHolding(ids, zoneOfNode));
    afterRender(() => fitIds(ids, { ...VICTIM_FOCUS, duration: 400 }));
  }, [fitIds, scheduleFitAll, readableFocus, victimFocus, expandZonesFor, zoneOfNode]);

  const presentZones = useMemo(() => new Set(zoneOfNode.values()), [zoneOfNode]);
  const collapseAll = useCallback(() => {
    updateCollapsed(() => new Set(ZONE_KEYS.filter((k) => presentZones.has(k))));
    scheduleFitAll();
  }, [updateCollapsed, presentZones, scheduleFitAll]);
  const expandAll = useCallback(() => {
    updateCollapsed((cur) => (cur.size === 0 ? cur : new Set()));
    scheduleFitAll();
  }, [updateCollapsed, scheduleFitAll]);

  const relayout = useCallback(() => {
    if (!data) return;
    const layout = computeLayout(data.payload);
    const moved: { id: string; x: number; y: number }[] = [];
    setNodes((prev) =>
      applyGroupView(
        prev.map((n) => {
          if (n.type !== 'entity' || (n as EntityFlowNode).data.pinned) return n;
          const p = layout.positions.get(n.id);
          if (!p) return n;
          moved.push({ id: n.id, x: Math.round(p.x), y: Math.round(p.y) });
          return { ...n, position: p };
        }),
        viewRef.current,
        internalRef.current,
      ),
    );
    queueMicrotask(() => {
      queueSave(moved);
    });
    scheduleFitAll();
  }, [data, queueSave, scheduleFitAll]);

  // ---- render -------------------------------------------------------------------------------

  const typeCounts = useMemo(() => (data ? countByType(data.payload.nodes) : new Map()), [data]);
  const statusCounts = useMemo(() => {
    const m = new Map<LinkStatus, number>();
    for (const e of edges) {
      const s = e.data?.link.status;
      if (s) m.set(s, (m.get(s) ?? 0) + 1);
    }
    return m;
  }, [edges]);
  const visibleCount = useMemo(
    () => ({
      nodes: nodes.filter((n) => n.type === 'entity' && !n.hidden).length,
      groups: nodes.filter((n) => n.type === 'zoneGroup' && !n.hidden).length,
      edges: edges.filter((e) => !e.hidden).length,
      bundles: bundleEdges.length,
    }),
    [nodes, edges, bundleEdges],
  );
  const unresolvedCount =
    data?.contradictions.contradictions.filter((c) => c.state === 'unresolved').length ?? 0;

  const toggleType = (t: string) =>
    setHiddenTypes((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  const toggleStatus = (s: LinkStatus) =>
    setVisibleStatuses((cur) => {
      const n = new Set(cur);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });

  const searchHits = useMemo(
    () =>
      nodes
        .filter((n) => n.type === 'entity' && (n as EntityFlowNode).data.searchHit)
        .map((n) => n.id),
    [nodes],
  );

  return (
    <div className="crw-app">
      <header className="crw-top">
        <div className="crw-brand">
          <span className="crw-logo" aria-hidden="true">
            ◈
          </span>
          Crazy Research Wall
        </div>
        <label className="crw-field">
          Case
          <select
            value={caseId ?? ''}
            onChange={(e) => setCaseId(e.target.value || null)}
            aria-label="Case"
          >
            {cases.length === 0 && <option value="">no cases</option>}
            {cases.map((c) => (
              <option key={c.caseId} value={c.caseId}>
                {c.title} ({c.caseId})
              </option>
            ))}
          </select>
        </label>
        <label className="crw-field crw-search">
          <input
            type="search"
            placeholder="Search label, id or type…  (Enter to zoom)"
            value={searchInput}
            aria-label="Search"
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              // Enter keeps the zones opened for the hits open after the search is cleared.
              if (searchHits.length) fitTarget.current = null; // keep the zoom to the hits
              expandZonesFor(searchZones);
              afterRender(() => focusNodes(searchHits));
            }}
          />
          {search && <span className="crw-small">{searchHits.length} hits</span>}
        </label>
        <label className="crw-field crw-actor">
          Acting as
          <input
            value={actor}
            placeholder="your name (required to edit)"
            maxLength={200}
            aria-label="Acting as"
            onChange={(e) => setActor(e.target.value)}
          />
        </label>
      </header>

      <div className="crw-filters">
        <span className="crw-filter-label">Types</span>
        {NODE_TYPES.filter((t) => typeCounts.has(t)).map((t) => (
          <button
            key={t}
            type="button"
            className={'crw-filter' + (hiddenTypes.has(t) ? ' is-off' : '')}
            aria-pressed={!hiddenTypes.has(t)}
            onClick={() => toggleType(t)}
            style={{ borderColor: typeStyle(t).color }}
          >
            <TypeGlyph type={t} size={16} /> {t} <span>{typeCounts.get(t)}</span>
          </button>
        ))}
        <span className="crw-filter-label">Links</span>
        {LINK_STATUSES.map((s) => {
          const v = edgeVisual(s);
          return (
            <button
              key={s}
              type="button"
              className={'crw-filter' + (visibleStatuses.has(s) ? '' : ' is-off')}
              aria-pressed={visibleStatuses.has(s)}
              onClick={() => toggleStatus(s)}
              title={
                s === 'rejected'
                  ? 'Rejected links are hidden by default and kept for audit'
                  : undefined
              }
            >
              <svg width="26" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="25"
                  y2="4"
                  stroke={v.stroke}
                  strokeWidth={v.strokeWidth}
                  strokeDasharray={v.strokeDasharray}
                />
              </svg>
              {s} <span>{statusCounts.get(s) ?? 0}</span>
            </button>
          );
        })}
        <span className="crw-spacer" />
        <span className="crw-view-actions">
          <button
            type="button"
            className="crw-btn crw-btn-small"
            onClick={collapseAll}
            disabled={!data}
            title="Collapse every type zone into one group card (saved in this browser only)"
          >
            Collapse all
          </button>
          <button
            type="button"
            className="crw-btn crw-btn-small"
            onClick={expandAll}
            disabled={!data || savedCollapsed.size === 0}
            title="Expand every type zone"
          >
            Expand all
          </button>
          <button
            type="button"
            className="crw-btn crw-btn-small"
            onClick={focusVictim}
            disabled={!victimFocus}
            title={
              victimFocus
                ? 'Return to the default view: the victim and his direct neighbours'
                : 'No victim card found in this case'
            }
          >
            Focus victim
          </button>
          <button type="button" className="crw-btn crw-btn-small" onClick={() => fitAll(300)}>
            Fit view
          </button>
          <button
            type="button"
            className="crw-btn crw-btn-small"
            onClick={relayout}
            title="Re-run the deterministic layout for unpinned cards"
          >
            Re-layout
          </button>
        </span>
      </div>

      <div className="crw-main">
        {panelOpen ? (
          <aside className="crw-left">
            <button
              type="button"
              className="crw-collapse"
              onClick={() => setPanelOpen(false)}
              aria-label="Collapse contradictions panel"
            >
              ‹
            </button>
            {data && (
              <ContradictionsPanel
                contradictions={data.contradictions.contradictions}
                evidence={data.contradictions.evidence}
                selectedId={highlightId}
                onSelect={selectContradiction}
                onSelectEntity={selectEntity}
              />
            )}
          </aside>
        ) : (
          <button
            type="button"
            className="crw-rail"
            onClick={() => setPanelOpen(true)}
            aria-label="Open contradictions panel"
          >
            <span>Contradictions</span>
            <b>{unresolvedCount} unresolved</b>
          </button>
        )}

        <div className="crw-canvas">
          {loadError && <div className="crw-banner crw-error">Could not load: {loadError}</div>}
          {!data && !loadError && <div className="crw-banner">Loading wall…</div>}
          <CardActionsContext.Provider value={cardActions}>
            <ReactFlow
              nodes={nodes}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={onNodeClick}
              onEdgeClick={onEdgeClick}
              onPaneClick={onPaneClick}
              onMoveStart={onMoveStart}
              nodesConnectable={false}
              edgesFocusable
              elevateEdgesOnSelect
              onlyRenderVisibleElements
              minZoom={0.05}
              maxZoom={2.5}
              proOptions={{ hideAttribution: false }}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#cbd5e1" />
              {/* Its fit button runs React Flow's measured-only fitView; ours replaces it. */}
              <Controls showInteractive={false} onFitView={() => fitAll(200)} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) =>
                  n.type === 'entity'
                    ? typeStyle((n as EntityFlowNode).data.entity.type).color
                    : n.type === 'zoneGroup'
                      ? typeStyle((n as GroupFlowNode).data.types[0] ?? 'fallback').color
                      : 'transparent'
                }
                nodeStrokeWidth={0}
                maskColor="rgba(241,245,249,0.7)"
              />
              <Panel position="bottom-center" className="crw-status-bar">
                <i className="crw-badge crw-badge-unresolved">contested</i> unresolved{' '}
                <i className="crw-badge crw-badge-narrowed">contested</i> narrowed ·{' '}
                {visibleCount.nodes} cards · {visibleCount.edges} links shown
                {visibleCount.groups
                  ? ' · ' +
                    visibleCount.groups +
                    ' collapsed zones · ' +
                    visibleCount.bundles +
                    ' bundled edges'
                  : ''}
                {highlightId ? ' · highlighting ' + highlightId : ''}
                {saveState ? ' · ' + saveState : ''}
              </Panel>
            </ReactFlow>
          </CardActionsContext.Provider>
        </div>

        {selection && (
          <aside className="crw-right">
            <button
              type="button"
              className="crw-collapse"
              onClick={() => setSelection(null)}
              aria-label="Close details"
            >
              ×
            </button>
            {detailError && <p className="crw-error">{detailError}</p>}
            {!detail && !detailError && <p className="crw-small">Loading…</p>}
            {detail?.kind === 'node' && detail.data.node.id === selection.id && (
              <NodeDetailView
                detail={detail.data}
                actor={actor}
                onEdit={(body) => editCard(detail.data.node.id, body)}
                onChangeStatus={(to, reason) =>
                  changeNodeStatus(detail.data.node.id, detail.data.node.status, to, reason)
                }
                onSelectLink={(id) => selectEntity('link', id)}
                onSelectNode={(id) => selectEntity('node', id)}
                onSelectContradiction={(id) => selectContradiction(id)}
              />
            )}
            {detail?.kind === 'link' && detail.data.link.id === selection.id && (
              <LinkDetailView
                detail={detail.data}
                actor={actor}
                onChangeStatus={(to, reason) =>
                  changeStatus(detail.data.link.id, detail.data.link.status, to, reason)
                }
                onSelectNode={(id) => selectEntity('node', id)}
                onSelectContradiction={(id) => selectContradiction(id)}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
