import type { GraphPayload } from '@crw/shared';
import { describe, expect, it } from 'vitest';
import {
  ZONE_HEADER_H,
  isDrawn,
  nodeSize,
  sameViewport,
  visibleWallBounds,
} from '../src/wall/bounds';
import { CARD_H, CARD_W, computeLayout } from '../src/wall/layout';
import {
  GROUP_H,
  GROUP_W,
  applyGroupView,
  applyNodeView,
  buildFlowNodes,
  defaultView,
  type EntityFlowNode,
  type GroupFlowNode,
  type WallFlowNode,
  type WallView,
  type ZoneFlowNode,
} from '../src/wall/mapping';
import { groupId } from '../src/wall/zones';
import { node } from './fixtures';

function card(
  id: string,
  type: string,
  x: number,
  y: number,
  over: Partial<EntityFlowNode> = {},
): EntityFlowNode {
  return {
    id,
    type: 'entity',
    position: { x, y },
    data: {
      entity: node(id, { type: type as never }),
      pinned: false,
      dimmed: false,
      highlighted: false,
      searchHit: false,
    },
    ...over,
  };
}

function group(zoneKey: string, x: number, y: number, hidden: boolean): GroupFlowNode {
  return {
    id: groupId(zoneKey),
    type: 'zoneGroup',
    position: { x, y },
    hidden,
    data: {
      zoneKey,
      title: zoneKey,
      types: [],
      summary: {} as GroupFlowNode['data']['summary'],
      highlighted: false,
      dimmed: false,
    },
  };
}

function header(zoneKey: string, x: number, y: number, width: number): ZoneFlowNode {
  return {
    id: 'zone:' + zoneKey,
    type: 'zone',
    position: { x, y },
    data: { zoneKey, title: zoneKey, count: 1, width, collapsed: false, forcedOpen: false },
  };
}

describe('nodeSize', () => {
  it('prefers the measured size, then the declared size, then the known card size', () => {
    expect(nodeSize(card('O1', 'Organization', 0, 0))).toEqual({ width: CARD_W, height: CARD_H });
    expect(
      nodeSize(card('O1', 'Organization', 0, 0, { measured: { width: 200, height: 80 } })),
    ).toEqual({ width: 200, height: 80 });
    expect(nodeSize(card('O1', 'Organization', 0, 0, { width: 190, height: 70 }))).toEqual({
      width: 190,
      height: 70,
    });
    expect(nodeSize(group('person', 0, 0, false))).toEqual({ width: GROUP_W, height: GROUP_H });
    expect(nodeSize(header('org', 0, 0, 400))).toEqual({ width: 400, height: ZONE_HEADER_H });
  });

  it('ignores a zero measured size (not yet measured)', () => {
    expect(
      nodeSize(card('O1', 'Organization', 0, 0, { measured: { width: 0, height: 0 } })),
    ).toEqual({ width: CARD_W, height: CARD_H });
  });
});

describe('visibleWallBounds', () => {
  it('returns null for an empty wall, or when nothing is drawn', () => {
    expect(visibleWallBounds([], new Set())).toBeNull();
    expect(visibleWallBounds([card('P1', 'Person', 0, 0, { hidden: true })], new Set())).toBeNull();
    expect(visibleWallBounds([card('P1', 'Person', 0, 0)], new Set(['person']))).toBeNull();
  });

  it('covers every drawn card, including unmeasured ones (far-left column included)', () => {
    const nodes: WallFlowNode[] = [
      card('O1', 'Organization', -900, 100), // never rendered: no measured size
      card('E1', 'Event', 0, 0, { measured: { width: 184, height: 70 } }),
      card('L1', 'Location', 600, 800, { measured: { width: 184, height: 62 } }),
    ];
    expect(visibleWallBounds(nodes, new Set())).toEqual({
      x: -900,
      y: 0,
      width: 600 + 184 + 900,
      height: 862,
    });
  });

  it('uses the group card in place of a collapsed zone and drops its cards, even if stale', () => {
    const nodes: WallFlowNode[] = [
      header('org', -900, -64, 400),
      card('O1', 'Organization', -900, 0),
      header('person', -400, -64, 600),
      // Stale: hidden flag still false although People is collapsed.
      card('P1', 'Person', -400, -500, { hidden: false }),
      card('P2', 'Person', 100, 2000, { hidden: true }),
      group('person', -250, 700, false),
      // Stale: group card of an expanded zone carrying hidden: false.
      group('event', 5000, 5000, false),
      card('E1', 'Event', 300, 100),
    ];
    const b = visibleWallBounds(nodes, new Set(['person']))!;
    expect(b.x).toBe(-900);
    expect(b.y).toBe(-64);
    expect(b.x + b.width).toBe(300 + CARD_W);
    expect(b.y + b.height).toBe(700 + GROUP_H);
  });

  it('skips hidden group cards and cards hidden by a type filter', () => {
    const nodes: WallFlowNode[] = [
      card('O1', 'Organization', 0, 0),
      card('D1', 'Document', 3000, 3000, { hidden: true }), // type-filtered
      group('doc', 3000, 3000, true), // collapsed zone with no members left
    ];
    expect(visibleWallBounds(nodes, new Set(['doc']))).toEqual({
      x: 0,
      y: 0,
      width: CARD_W,
      height: CARD_H,
    });
  });

  it('limits to the given ids when asked (victim focus), still only drawn ones', () => {
    const nodes: WallFlowNode[] = [
      card('P1', 'Person', 0, 0),
      card('L1', 'Location', 500, 300),
      card('O1', 'Organization', -900, 0),
      group('event', 200, 900, true),
    ];
    expect(visibleWallBounds(nodes, new Set(), new Set(['P1', 'L1', groupId('event')]))).toEqual({
      x: 0,
      y: 0,
      width: 500 + CARD_W,
      height: 300 + CARD_H,
    });
  });

  it('on a real layout with People, Items and Documents collapsed, keeps Organizations in', () => {
    const payload: GraphPayload = {
      caseId: 'test-case',
      nodes: [
        node('O1', { type: 'Organization' }),
        node('O2', { type: 'Organization' }),
        node('P1'),
        node('P2'),
        node('E1', { type: 'Event' }),
        node('L1', { type: 'Location' }),
        node('X1', { type: 'Item' }),
        node('D1', { type: 'Document' }),
      ],
      edges: [],
    };
    const view: WallView = { ...defaultView(), collapsed: new Set(['person', 'item', 'doc']) };
    const nodes = applyGroupView(
      applyNodeView(buildFlowNodes(payload, computeLayout(payload), new Map()), view),
      view,
      new Map(),
    );
    const b = visibleWallBounds(nodes, view.collapsed)!;
    const drawn = nodes.filter((n) => isDrawn(n, view.collapsed));
    for (const id of ['O1', 'O2', 'E1', 'L1', groupId('person'), groupId('item'), groupId('doc')]) {
      expect(drawn.map((n) => n.id)).toContain(id);
    }
    for (const id of ['P1', 'P2', 'X1', 'D1']) expect(drawn.map((n) => n.id)).not.toContain(id);
    const minX = Math.min(...drawn.map((n) => n.position.x));
    const org = nodes.find((n) => n.id === 'O1')!;
    expect(b.x).toBe(minX);
    expect(b.x).toBeLessThanOrEqual(org.position.x);
    for (const n of drawn) {
      const s = nodeSize(n);
      expect(n.position.x + s.width).toBeLessThanOrEqual(b.x + b.width);
      expect(n.position.y + s.height).toBeLessThanOrEqual(b.y + b.height);
      expect(n.position.y).toBeGreaterThanOrEqual(b.y);
    }
    // Expand all: every card is drawn again and no group card is.
    const open: WallView = { ...view, collapsed: new Set() };
    const expanded = applyGroupView(applyNodeView(nodes, open), open, new Map());
    const drawnOpen = expanded.filter((n) => isDrawn(n, open.collapsed)).map((n) => n.id);
    expect(drawnOpen).toEqual(expect.arrayContaining(['P1', 'P2', 'X1', 'D1', 'O1']));
    expect(drawnOpen.some((id) => id.startsWith('group:'))).toBe(false);
  });
});

describe('sameViewport', () => {
  it('treats sub-pixel differences as the same viewport', () => {
    expect(sameViewport({ x: 10, y: 20, zoom: 0.5 }, { x: 10.4, y: 19.7, zoom: 0.5004 })).toBe(
      true,
    );
    expect(sameViewport({ x: 10, y: 20, zoom: 0.5 }, { x: 40, y: 20, zoom: 0.5 })).toBe(false);
    expect(sameViewport({ x: 10, y: 20, zoom: 0.5 }, { x: 10, y: 20, zoom: 0.6 })).toBe(false);
  });
});
