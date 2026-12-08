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
  useReactFlow,
  type EdgeChange,
  type EdgeTypes,
  type NodeChange,
  type NodeTypes,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type ContradictionsResponse } from './api';
import { ContradictionsPanel } from './panels/ContradictionsPanel';
import { LinkDetailView, NodeDetailView } from './panels/DetailPanel';
import { CardActionsContext, EntityNode, ZoneNode, type CardActions } from './wall/EntityNode';
import { findVictimFocus, readableFocusIds, type FocusTarget } from './wall/focus';
import { CARD_H, CARD_W, computeLayout } from './wall/layout';
import {
  applyEdgeView,
  applyNodeView,
  buildFlowEdges,
  buildFlowNodes,
  countByType,
  defaultView,
  highlightForContradiction,
  withLinkStatus,
  withNodeStatus,
  type EntityFlowNode,
  type SavedPosition,
  type Selection,
  type WallFlowEdge,
  type WallFlowNode,
  type WallView,
} from './wall/mapping';
import { TypeGlyph } from './wall/TypeGlyph';
import { edgeVisual, typeStyle } from './wall/visual';
import { WallEdge } from './wall/WallEdge';

// Defined once at module level so React Flow never sees new type maps (perf).
const nodeTypes: NodeTypes = { entity: EntityNode, zone: ZoneNode };
const edgeTypes: EdgeTypes = { wall: WallEdge };
const DEFAULT_CASE = 'atadero-1999';
const ACTOR_KEY = 'crw.actor';
const SAVE_DEBOUNCE_MS = 600;
/** Default view (ADR-018 §3): the victim and his direct neighbours, at a readable zoom. */
const VICTIM_FOCUS = { padding: 0.12, maxZoom: 1, minZoom: 0.6 } as const;
const FIT_ALL = { padding: 0.04 } as const;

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
  const rf = useReactFlow<WallFlowNode, WallFlowEdge>();
  const [cases, setCases] = useState<Case[]>([]);
  const [caseId, setCaseId] = useState<string | null>(initialCaseFromUrl());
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

  const view: WallView = useMemo(
    () => ({ hiddenTypes, visibleStatuses, search, highlight, selection }),
    [hiddenTypes, visibleStatuses, search, highlight, selection],
  );
  const viewRef = useRef(view);
  viewRef.current = view;

  /** Zoom to the victim and the neighbours that fit at a readable zoom; else fit everything. */
  const fitFocus = useCallback(
    (focus: FocusTarget | null, current: readonly WallFlowNode[], duration?: number) => {
      if (!focus) return rf.fitView({ ...FIT_ALL, duration });
      const pane = document.querySelector('.react-flow')?.getBoundingClientRect();
      const positions = new Map(
        current.filter((x) => x.type === 'entity' && !x.hidden).map((x) => [x.id, x.position]),
      );
      const ids = pane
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
      return rf.fitView({ nodes: ids.map((id) => ({ id })), ...VICTIM_FOCUS, duration });
    },
    [rf],
  );

  // Build elements when case data arrives.
  useEffect(() => {
    if (!data) {
      setNodes([]);
      setEdges([]);
      return;
    }
    const layout = computeLayout(data.payload);
    const n = applyNodeView(buildFlowNodes(data.payload, layout, data.saved), viewRef.current);
    const e = applyEdgeView(buildFlowEdges(data.payload), n, viewRef.current);
    setNodes(n);
    setEdges(e);
    // No saved viewport exists yet, so the initial view is the victim and his neighbours
    // (ADR-018 §3); fit view is the fallback when no victim is found.
    const focus = findVictimFocus(data.payload, {
      visibleStatuses: viewRef.current.visibleStatuses,
    });
    let raf2 = 0;
    const raf = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => void fitFocus(focus, n));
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
    }),
    [],
  );

  // ---- React Flow handlers (stable) ---------------------------------------------------------

  const onNodesChange = useCallback(
    (changes: NodeChange<WallFlowNode>[]) => setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<WallFlowEdge>[]) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    [],
  );
  const onNodeDragStop = useCallback(
    (_: unknown, _node: WallFlowNode, dragged: WallFlowNode[]) => {
      queueSave(
        dragged
          .filter((n) => n.type === 'entity')
          .map((n) => ({ id: n.id, x: Math.round(n.position.x), y: Math.round(n.position.y) })),
      );
    },
    [queueSave],
  );
  const onNodeClick = useCallback((_: unknown, node: WallFlowNode) => {
    if (node.type === 'entity') setSelection({ kind: 'node', id: node.id });
  }, []);
  const onEdgeClick = useCallback((_: unknown, edge: WallFlowEdge) => {
    setSelection({ kind: 'link', id: edge.id });
  }, []);
  const onPaneClick = useCallback(() => setSelection(null), []);

  const focusNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      void rf.fitView({
        nodes: ids.map((id) => ({ id })),
        padding: 0.35,
        maxZoom: 1.1,
        duration: 450,
      });
    },
    [rf],
  );

  const selectEntity = useCallback(
    (kind: 'node' | 'link', id: string) => {
      setSelection({ kind, id });
      if (kind === 'node') focusNodes([id]);
      else {
        const e = data?.payload.edges.find((x) => x.id === id);
        if (e) focusNodes([e.source, e.target]);
      }
    },
    [data, focusNodes],
  );

  const selectContradiction = useCallback(
    (id: string | null) => {
      setHighlightId(id);
      setPanelOpen(true);
      if (!id || !data) return;
      const c = data.contradictions.contradictions.find((x) => x.id === id);
      if (c) focusNodes([...highlightForContradiction(c, data.payload.edges).nodeIds]);
    },
    [data, focusNodes],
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
  const focusVictim = useCallback(() => {
    void fitFocus(victimFocus, nodesRef.current, 400);
  }, [fitFocus, victimFocus]);

  const relayout = useCallback(() => {
    if (!data) return;
    const layout = computeLayout(data.payload);
    const moved: { id: string; x: number; y: number }[] = [];
    setNodes((prev) =>
      prev.map((n) => {
        if (n.type !== 'entity' || (n as EntityFlowNode).data.pinned) return n;
        const p = layout.positions.get(n.id);
        if (!p) return n;
        moved.push({ id: n.id, x: Math.round(p.x), y: Math.round(p.y) });
        return { ...n, position: p };
      }),
    );
    queueMicrotask(() => {
      queueSave(moved);
      void rf.fitView({ ...FIT_ALL, duration: 300 });
    });
  }, [data, queueSave, rf]);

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
      edges: edges.filter((e) => !e.hidden).length,
    }),
    [nodes, edges],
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
              if (e.key === 'Enter') focusNodes(searchHits);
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
          <button
            type="button"
            className="crw-btn crw-btn-small"
            onClick={() => void rf.fitView({ ...FIT_ALL, duration: 300 })}
          >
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
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeDragStop={onNodeDragStop}
              onNodeClick={onNodeClick}
              onEdgeClick={onEdgeClick}
              onPaneClick={onPaneClick}
              nodesConnectable={false}
              edgesFocusable
              elevateEdgesOnSelect
              onlyRenderVisibleElements
              minZoom={0.05}
              maxZoom={2.5}
              proOptions={{ hideAttribution: false }}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#cbd5e1" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) =>
                  n.type === 'entity'
                    ? typeStyle((n as EntityFlowNode).data.entity.type).color
                    : 'transparent'
                }
                nodeStrokeWidth={0}
                maskColor="rgba(241,245,249,0.7)"
              />
              <Panel position="bottom-center" className="crw-status-bar">
                <i className="crw-badge crw-badge-unresolved">contested</i> unresolved{' '}
                <i className="crw-badge crw-badge-narrowed">contested</i> narrowed ·{' '}
                {visibleCount.nodes} cards · {visibleCount.edges} links shown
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
