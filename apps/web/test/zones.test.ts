import type { GraphPayload, LinkStatus } from '@crw/shared';
import { describe, expect, it } from 'vitest';
import { findVictimFocus } from '../src/wall/focus';
import { computeLayout, zoneKeyOf } from '../src/wall/layout';
import {
  applyBundleView,
  applyEdgeView,
  applyGroupView,
  applyNodeView,
  buildFlowEdges,
  buildFlowNodes,
  defaultView,
  highlightForContradiction,
  placementFor,
  positionsToSave,
  type EntityFlowNode,
  type GroupFlowNode,
  type WallView,
  type ZoneFlowNode,
} from '../src/wall/mapping';
import {
  COLLAPSE_STORAGE_PREFIX,
  bundleLabel,
  bundleLinks,
  bundleTitle,
  effectiveCollapsed,
  expandZones,
  fitTargetsForView,
  groupId,
  loadCollapsedZones,
  saveCollapsedZones,
  strongestStatus,
  summarizeZone,
  toggleZone,
  zonesForContradiction,
  zonesForSelection,
  zonesHolding,
  type KeyValueStore,
} from '../src/wall/zones';
import { edge, node, topic } from './fixtures';

/**
 * Small case with every zone kind: People P1–P4 (P3 a private witness), Locations L1–L2,
 * Events E1, Items X1 and Vehicle V1 (same zone), Documents D1.
 */
const wall: GraphPayload = {
  caseId: 'test-case',
  nodes: [
    node('P1', {
      label: 'Jaryd Atadero',
      contested: { state: 'unresolved', contradictionIds: ['C1'] },
    }),
    node('P2', { status: 'confirmed', contested: { state: 'narrowed', contradictionIds: ['C2'] } }),
    node('P3', { label: 'Private Person Name', privacy: 'private_witness', status: 'disputed' }),
    node('P4', { status: 'rejected' }),
    node('L1', { type: 'Location', label: 'Trailhead' }),
    node('L2', { type: 'Location', label: 'Creek' }),
    node('E1', { type: 'Event', label: 'Disappearance' }),
    node('X1', { type: 'Item', label: 'Jacket' }),
    node('V1', { type: 'Vehicle', label: 'Van' }),
    node('D1', { type: 'Document', label: 'Report' }),
  ],
  edges: [
    edge('R1', 'P1', 'L1', { status: 'confirmed' }),
    edge('R2', 'P2', 'L1', { status: 'suggested' }),
    edge('R3', 'P3', 'L1', {
      status: 'disputed',
      contested: { state: 'unresolved', contradictionIds: ['C1'] },
    }),
    edge('R4', 'P4', 'L1', { status: 'rejected' }),
    edge('R5', 'P1', 'P2', { status: 'confirmed' }), // inside People
    edge('R6', 'P2', 'P3', {
      status: 'suggested',
      contested: { state: 'narrowed', contradictionIds: ['C2'] },
    }), // inside People
    edge('R7', 'P1', 'E1', { status: 'suggested' }),
    edge('R8', 'X1', 'P1', { status: 'suggested' }), // Items ↔ People
    edge('R9', 'V1', 'P2', { status: 'confirmed' }), // Items ↔ People
    edge('R10', 'D1', 'L2', { status: 'confirmed' }),
    edge('R11', 'X1', 'V1', { status: 'rejected' }), // inside Items (rejected)
  ],
};

const placement = (view: Partial<WallView> = {}) =>
  placementFor(wall.nodes, { ...defaultView(), ...view });
const DEFAULT_STATUSES = defaultView().visibleStatuses;
const ALL_STATUSES = new Set<LinkStatus>(['suggested', 'confirmed', 'disputed', 'rejected']);
const zoneOfNode = new Map(wall.nodes.map((n) => [n.id, zoneKeyOf(n.type)]));

describe('bundleLinks (collapsed-zone aggregation)', () => {
  it('does nothing when no zone is collapsed', () => {
    const r = bundleLinks(wall.edges, placement(), new Set(), DEFAULT_STATUSES);
    expect(r.bundles).toEqual([]);
    expect(r.internal.size).toBe(0);
  });

  it('bundles one edge per (collapsed zone, visible card) with counts and the strongest status', () => {
    const { bundles } = bundleLinks(wall.edges, placement(), new Set(['person']), DEFAULT_STATUSES);
    const byId = new Map(bundles.map((b) => [b.id, b]));
    // People → L1: R1 confirmed, R2 suggested, R3 disputed (R4 rejected is hidden by default).
    const toL1 = byId.get('bundle:L1|group:person');
    expect(toL1).toMatchObject({
      source: 'L1',
      target: 'group:person',
      count: 3,
      status: 'disputed',
      byStatus: { suggested: 1, confirmed: 1, disputed: 1, rejected: 0 },
      contested: 'unresolved',
      contestedCount: 1,
      linkIds: ['R1', 'R2', 'R3'],
    });
    expect(byId.get('bundle:E1|group:person')).toMatchObject({ count: 1, status: 'suggested' });
    // X1 and V1 are separate visible cards, so separate bundles.
    expect(byId.get('bundle:X1|group:person')?.count).toBe(1);
    expect(byId.get('bundle:V1|group:person')).toMatchObject({ count: 1, status: 'confirmed' });
    // Links between visible cards are not bundled.
    expect(bundles.some((b) => b.linkIds.includes('R10'))).toBe(false);
    expect(bundles).toHaveLength(4);
  });

  it('drops links inside a collapsed zone from the canvas and counts them per zone', () => {
    const { bundles, internal } = bundleLinks(
      wall.edges,
      placement(),
      new Set(['person']),
      DEFAULT_STATUSES,
    );
    expect(bundles.some((b) => b.linkIds.includes('R5') || b.linkIds.includes('R6'))).toBe(false);
    expect(internal.get('person')).toEqual({ count: 2, contested: 1, contestedState: 'narrowed' });
  });

  it('makes one bundle per pair of collapsed zones', () => {
    const { bundles } = bundleLinks(
      wall.edges,
      placement(),
      new Set(['person', 'item']),
      DEFAULT_STATUSES,
    );
    const pair = bundles.find((b) => b.id === 'bundle:group:item|group:person');
    // R8 suggested + R9 confirmed → confirmed wins over suggested.
    expect(pair).toMatchObject({ count: 2, status: 'confirmed', linkIds: ['R8', 'R9'] });
    expect(bundles.filter((b) => b.id.includes('group:item'))).toHaveLength(1);
  });

  it('leaves rejected links out unless the rejected filter is on', () => {
    const off = bundleLinks(wall.edges, placement(), new Set(['person', 'item']), DEFAULT_STATUSES);
    expect(off.bundles.find((b) => b.id === 'bundle:L1|group:person')?.count).toBe(3);
    expect(off.internal.get('item')).toBeUndefined();
    const on = bundleLinks(wall.edges, placement(), new Set(['person', 'item']), ALL_STATUSES);
    const toL1 = on.bundles.find((b) => b.id === 'bundle:L1|group:person');
    expect(toL1).toMatchObject({ count: 4, status: 'disputed' });
    expect(toL1?.byStatus.rejected).toBe(1);
    expect(on.internal.get('item')?.count).toBe(1);
  });

  it('a bundle of only rejected links is styled rejected', () => {
    const { bundles } = bundleLinks(
      [edge('Z1', 'P4', 'L2', { status: 'rejected' })],
      placement(),
      new Set(['person']),
      ALL_STATUSES,
    );
    expect(bundles[0]?.status).toBe('rejected');
  });

  it('skips links whose other end is hidden by a type filter', () => {
    const { bundles } = bundleLinks(
      wall.edges,
      placement({ hiddenTypes: new Set(['Location']) }),
      new Set(['person']),
      DEFAULT_STATUSES,
    );
    expect(bundles.find((b) => b.id === 'bundle:L1|group:person')).toBeUndefined();
  });

  it('flags a bundle contested with the worst state among its links', () => {
    const links = [
      edge('A', 'P1', 'L1', { contested: { state: 'narrowed', contradictionIds: ['C9'] } }),
      edge('B', 'P2', 'L1', { contested: { state: 'unresolved', contradictionIds: ['C8'] } }),
      edge('C', 'P3', 'L2'),
    ];
    const { bundles } = bundleLinks(links, placement(), new Set(['person']), DEFAULT_STATUSES);
    expect(bundles.find((b) => b.target === 'group:person' && b.source === 'L1')).toMatchObject({
      contested: 'unresolved',
      contestedCount: 2,
    });
    expect(bundles.find((b) => b.source === 'L2')?.contested).toBeNull();
  });

  it('strongest status priority is disputed > confirmed > suggested > rejected', () => {
    expect(strongestStatus(['rejected', 'suggested'])).toBe('suggested');
    expect(strongestStatus(['suggested', 'confirmed', 'rejected'])).toBe('confirmed');
    expect(strongestStatus(['confirmed', 'disputed', 'suggested'])).toBe('disputed');
    expect(strongestStatus([])).toBeNull();
  });

  it('labels and tooltips give counts only', () => {
    expect(bundleLabel(1)).toBe('1 link');
    expect(bundleLabel(12)).toBe('12 links');
    const t = bundleTitle({
      count: 3,
      byStatus: { suggested: 1, confirmed: 1, disputed: 1, rejected: 0 },
      contestedCount: 1,
      contested: 'unresolved',
    });
    expect(t).toBe(
      '3 links: 1 disputed, 1 confirmed, 1 suggested; 1 contested (unresolved). Click to expand.',
    );
  });
});

describe('summarizeZone (group card counts)', () => {
  const people = wall.nodes.filter((n) => n.type === 'Person');

  it('counts members by entity status and contested state, plus links inside', () => {
    const s = summarizeZone(people, {
      isFiltered: () => false,
      internal: { count: 2, contested: 1, contestedState: 'narrowed' },
    });
    expect(s).toMatchObject({
      members: 4,
      byStatus: { suggested: 1, confirmed: 1, disputed: 1, rejected: 1 },
      contestedUnresolved: 1,
      contestedNarrowed: 1,
      internalLinks: 2,
      internalContested: 1,
      contested: 'unresolved',
    });
  });

  it('shows the narrowed badge when only narrowed items are contested, none when nothing is', () => {
    expect(summarizeZone([people[1]!], { isFiltered: () => false }).contested).toBe('narrowed');
    expect(
      summarizeZone([people[2]!, people[3]!], { isFiltered: () => false }).contested,
    ).toBeNull();
    expect(
      summarizeZone([people[3]!], {
        isFiltered: () => false,
        internal: { count: 1, contested: 1, contestedState: 'unresolved' },
      }).contested,
    ).toBe('unresolved');
  });

  it('does not count members hidden by a type filter', () => {
    const items = wall.nodes.filter((n) => zoneKeyOf(n.type) === 'item');
    const s = summarizeZone(items, { isFiltered: (n) => n.type === 'Vehicle' });
    expect(s.members).toBe(1);
    expect(s.filtered).toBe(1);
  });
});

describe('auto-expand rules', () => {
  it('selecting a contradiction expands every zone holding its concerned nodes and link ends', () => {
    const c = topic('C7', 'unresolved', {
      concerns: [
        { id: 'R10', kind: 'Assertion', label: null }, // D1 ↔ L2
        { id: 'X1', kind: 'Node', label: null },
      ],
    });
    const h = highlightForContradiction(c, wall.edges);
    const zones = zonesForContradiction(h, zoneOfNode);
    expect([...zones].sort()).toEqual(['doc', 'item', 'place']);
    const collapsed = new Set(['person', 'doc', 'item', 'place', 'event']);
    expect([...expandZones(collapsed, zones)].sort()).toEqual(['event', 'person']);
  });

  it('expandZones returns the same object when nothing changes; toggleZone flips one zone', () => {
    const c = new Set(['person']);
    expect(expandZones(c, ['doc'])).toBe(c);
    expect(toggleZone(c, 'person').has('person')).toBe(false);
    expect(toggleZone(c, 'doc').has('doc')).toBe(true);
    expect(c.has('person')).toBe(true); // input not mutated
  });

  it('search hits open their zones without changing the saved state', () => {
    const saved = new Set(['person', 'doc']);
    const hitZones = zonesHolding(['P3', 'L1'], zoneOfNode);
    const drawn = effectiveCollapsed(saved, hitZones);
    expect([...drawn]).toEqual(['doc']);
    expect([...saved].sort()).toEqual(['doc', 'person']);
    expect(effectiveCollapsed(saved, new Set())).toBe(saved);
  });

  it('Focus victim expands the zones holding the victim and his focus neighbours', () => {
    const focus = findVictimFocus(wall, { visibleStatuses: DEFAULT_STATUSES });
    expect(focus?.victimId).toBe('P1');
    const zones = zonesHolding(focus!.nodeIds, zoneOfNode);
    expect([...zones].sort()).toEqual(['event', 'item', 'person', 'place']);
    const collapsed = new Set(['person', 'doc', 'item', 'place', 'event', 'org']);
    expect([...expandZones(collapsed, zones)].sort()).toEqual(['doc', 'org']);
  });

  it('the initial view fits group cards in place of cards in collapsed zones', () => {
    expect(fitTargetsForView(['P1', 'L1', 'P2', 'E1'], zoneOfNode, new Set(['person']))).toEqual([
      'group:person',
      'L1',
      'E1',
    ]);
  });

  it('selecting a node or link from a panel expands the zones of the node or link ends', () => {
    expect([...zonesForSelection({ kind: 'node', id: 'D1' }, wall.edges, zoneOfNode)]).toEqual([
      'doc',
    ]);
    expect(
      [...zonesForSelection({ kind: 'link', id: 'R9' }, wall.edges, zoneOfNode)].sort(),
    ).toEqual(['item', 'person']);
    expect(zonesForSelection({ kind: 'link', id: 'nope' }, wall.edges, zoneOfNode).size).toBe(0);
  });
});

describe('collapse persistence (localStorage, per case)', () => {
  function memoryStore(
    init: Record<string, string> = {},
  ): KeyValueStore & { data: Record<string, string> } {
    const data = { ...init };
    return {
      data,
      getItem: (k) => (k in data ? data[k]! : null),
      setItem: (k, v) => {
        data[k] = v;
      },
    };
  }

  it('writes and reads per case', () => {
    const store = memoryStore();
    saveCollapsedZones(store, 'case-a', new Set(['doc', 'person']));
    saveCollapsedZones(store, 'case-b', new Set(['org']));
    expect(store.data[COLLAPSE_STORAGE_PREFIX + 'case-a']).toBe('["person","doc"]');
    expect([...loadCollapsedZones(store, 'case-a')]).toEqual(['person', 'doc']);
    expect([...loadCollapsedZones(store, 'case-b')]).toEqual(['org']);
    expect(loadCollapsedZones(store, 'case-c').size).toBe(0);
  });

  it('falls back to all expanded on corrupt or unexpected values', () => {
    const k = COLLAPSE_STORAGE_PREFIX + 'x';
    expect(loadCollapsedZones(memoryStore({ [k]: '{not json' }), 'x').size).toBe(0);
    expect(loadCollapsedZones(memoryStore({ [k]: '{"person":true}' }), 'x').size).toBe(0);
    expect([...loadCollapsedZones(memoryStore({ [k]: '["person",7,"bogus"]' }), 'x')]).toEqual([
      'person',
    ]);
    expect(loadCollapsedZones(null, 'x').size).toBe(0);
    const throwing: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadCollapsedZones(throwing, 'x').size).toBe(0);
    expect(() => saveCollapsedZones(throwing, 'x', new Set(['doc']))).not.toThrow();
  });

  it('uses window.localStorage in the browser', () => {
    localStorage.clear();
    saveCollapsedZones(localStorage, 'atadero-1999', new Set(['item']));
    expect(localStorage.getItem(COLLAPSE_STORAGE_PREFIX + 'atadero-1999')).toBe('["item"]');
    expect([...loadCollapsedZones(localStorage, 'atadero-1999')]).toEqual(['item']);
  });
});

describe('collapse in the React Flow mapping', () => {
  const saved = new Map([['P2', { x: 4321, y: 987, pinned: false }]]);
  function build(view: WallView) {
    const layout = computeLayout(wall);
    const { internal } = bundleLinks(
      wall.edges,
      placementFor(wall.nodes, view),
      view.collapsed,
      view.visibleStatuses,
    );
    const nodes = applyGroupView(
      applyNodeView(buildFlowNodes(wall, layout, saved), view),
      view,
      internal,
    );
    const edges = applyEdgeView(buildFlowEdges(wall), nodes, view);
    return { nodes, edges, layout };
  }
  const collapsedView = (keys: string[]): WallView => ({
    ...defaultView(),
    collapsed: new Set(keys),
  });

  it('hides member cards and their links, and shows one group card per collapsed zone', () => {
    const { nodes, edges } = build(collapsedView(['person']));
    const people = nodes.filter(
      (n) => n.type === 'entity' && (n as EntityFlowNode).data.entity.type === 'Person',
    );
    expect(people.every((n) => n.hidden)).toBe(true);
    const group = nodes.find((n) => n.id === groupId('person')) as GroupFlowNode;
    expect(group.hidden).toBe(false);
    expect(group.draggable).toBe(false);
    expect(group.data.summary).toMatchObject({
      members: 4,
      internalLinks: 2,
      contested: 'unresolved',
    });
    expect(nodes.filter((n) => n.type === 'zoneGroup' && !n.hidden)).toHaveLength(1);
    for (const id of ['R1', 'R5', 'R7', 'R8']) {
      expect(edges.find((e) => e.id === id)?.hidden, id).toBe(true);
    }
    expect(edges.find((e) => e.id === 'R10')?.hidden).toBe(false);
    const header = nodes.find((n) => n.id === 'zone:person') as ZoneFlowNode;
    expect(header.data.collapsed).toBe(true);
  });

  it('a contradiction highlight does not draw a link into a collapsed zone (bundled instead)', () => {
    const c = topic('C1', 'unresolved', {
      concerns: [{ id: 'R1', kind: 'Assertion', label: null }],
    });
    const view = {
      ...collapsedView(['person']),
      highlight: highlightForContradiction(c, wall.edges),
    };
    const { nodes, edges } = build(view);
    expect(edges.find((e) => e.id === 'R1')?.hidden).toBe(true);
    const group = nodes.find((n) => n.id === groupId('person')) as GroupFlowNode;
    expect(group.data.highlighted).toBe(true);
    const bundles = applyBundleView(
      [],
      bundleLinks(wall.edges, placementFor(wall.nodes, view), view.collapsed, view.visibleStatuses)
        .bundles,
      view,
      { nodeIds: new Set(), zones: new Set() },
    );
    expect(bundles.find((b) => b.id === 'bundle:L1|group:person')?.data?.highlighted).toBe(true);
    expect(bundles.find((b) => b.id === 'bundle:E1|group:person')?.data?.dimmed).toBe(true);
  });

  it('expanding restores the saved and computed card positions exactly', () => {
    const open = build(defaultView());
    const shut = build(collapsedView(['person', 'item', 'doc']));
    const pos = (ns: typeof open.nodes) =>
      ns.filter((n) => n.type === 'entity').map((n) => [n.id, n.position.x, n.position.y]);
    expect(pos(shut.nodes)).toEqual(pos(open.nodes));
    const reopened = applyGroupView(
      applyNodeView(shut.nodes, defaultView()),
      defaultView(),
      new Map(),
    );
    expect(pos(reopened)).toEqual(pos(open.nodes));
    expect(reopened.find((n) => n.id === 'P2')?.position).toEqual({ x: 4321, y: 987 });
    expect(reopened.filter((n) => n.type === 'entity').every((n) => !n.hidden)).toBe(true);
    expect(reopened.filter((n) => n.type === 'zoneGroup').every((n) => n.hidden)).toBe(true);
  });

  it('places the group card under its zone header, centred on the members', () => {
    const { nodes } = build(collapsedView(['doc']));
    const header = nodes.find((n) => n.id === 'zone:doc') as ZoneFlowNode;
    const group = nodes.find((n) => n.id === groupId('doc')) as GroupFlowNode;
    expect(group.position.x + 300 / 2).toBeCloseTo(header.position.x + header.data.width / 2);
  });

  it('hides the group card when every member is hidden by a type filter', () => {
    const { nodes } = build({ ...collapsedView(['doc']), hiddenTypes: new Set(['Document']) });
    expect(nodes.find((n) => n.id === groupId('doc'))?.hidden).toBe(true);
  });

  it('reuses unchanged objects when only the collapse state changes', () => {
    const { nodes, edges } = build(defaultView());
    const view = collapsedView(['doc']);
    const next = applyNodeView(nodes, view);
    expect(next.find((n) => n.id === 'P1')).toBe(nodes.find((n) => n.id === 'P1'));
    expect(next.find((n) => n.id === 'D1')).not.toBe(nodes.find((n) => n.id === 'D1'));
    const nextEdges = applyEdgeView(edges, next, view);
    expect(nextEdges.find((e) => e.id === 'R1')).toBe(edges.find((e) => e.id === 'R1'));
    // applyGroupView returns the same array when nothing changed.
    const g = applyGroupView(next, view, new Map());
    expect(applyGroupView(g, view, new Map())).toBe(g);
    // applyBundleView reuses bundle edges whose content and view are unchanged.
    const r = bundleLinks(
      wall.edges,
      placementFor(wall.nodes, view),
      view.collapsed,
      view.visibleStatuses,
    );
    const hits = { nodeIds: new Set<string>(), zones: new Set<string>() };
    const b1 = applyBundleView([], r.bundles, view, hits);
    const r2 = bundleLinks(
      wall.edges,
      placementFor(wall.nodes, view),
      view.collapsed,
      view.visibleStatuses,
    );
    const b2 = applyBundleView(b1, r2.bundles, view, hits);
    b2.forEach((e, i) => expect(e).toBe(b1[i]));
  });

  it('search dims bundles that touch no hit; a group holding hits is highlighted', () => {
    const view = { ...collapsedView(['doc', 'person']), search: 'report' };
    const { nodes } = build(view);
    const doc = nodes.find((n) => n.id === groupId('doc')) as GroupFlowNode;
    expect(doc.data.summary.hits).toBe(1);
    expect(doc.data.highlighted).toBe(true);
    expect((nodes.find((n) => n.id === groupId('person')) as GroupFlowNode).data.dimmed).toBe(true);
    const r = bundleLinks(
      wall.edges,
      placementFor(wall.nodes, view),
      view.collapsed,
      view.visibleStatuses,
    );
    const b = applyBundleView([], r.bundles, view, {
      nodeIds: new Set(['D1']),
      zones: new Set(['doc']),
    });
    expect(b.find((e) => e.id === 'bundle:L2|group:doc')?.data?.dimmed).toBe(false);
    expect(b.find((e) => e.id === 'bundle:L1|group:person')?.data?.dimmed).toBe(true);
  });

  it('bundle edges are not selectable (never sent anywhere) and carry no position', () => {
    const view = collapsedView(['person']);
    const r = bundleLinks(
      wall.edges,
      placementFor(wall.nodes, view),
      view.collapsed,
      view.visibleStatuses,
    );
    const b = applyBundleView([], r.bundles, view, { nodeIds: new Set(), zones: new Set() });
    expect(b.every((e) => e.type === 'bundle' && e.selectable === false)).toBe(true);
  });

  it('a drag persists only real cards, never group cards or zone headers', () => {
    const { nodes } = build(collapsedView(['person']));
    const group = nodes.find((n) => n.id === groupId('person'))!;
    const header = nodes.find((n) => n.id === 'zone:person')!;
    const card = { ...nodes.find((n) => n.id === 'L1')!, position: { x: 10.4, y: 20.6 } };
    expect(positionsToSave([group, header, card])).toEqual([{ id: 'L1', x: 10, y: 21 }]);
  });
});
