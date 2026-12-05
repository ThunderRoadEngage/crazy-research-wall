import { describe, expect, it } from 'vitest';
import { CARD_H, CARD_W, computeLayout } from '../src/wall/layout';
import {
  applyEdgeView,
  applyNodeView,
  buildFlowEdges,
  buildFlowNodes,
  defaultView,
  highlightForContradiction,
  withLinkStatus,
  type EntityFlowNode,
  type WallEdgeData,
} from '../src/wall/mapping';
import { STATUS_COLOR, edgeVisual, linkLabel } from '../src/wall/visual';
import { edge, node, payload, topic } from './fixtures';

function build(view = defaultView()) {
  const layout = computeLayout(payload);
  const nodes = applyNodeView(buildFlowNodes(payload, layout, new Map()), view);
  const edges = applyEdgeView(buildFlowEdges(payload), nodes, view);
  return { nodes, edges };
}

describe('edge styling by status', () => {
  it('suggested is dashed, confirmed solid, disputed thick amber, rejected dotted red', () => {
    const s = edgeVisual('suggested');
    const c = edgeVisual('confirmed');
    const d = edgeVisual('disputed');
    const r = edgeVisual('rejected');
    expect(s.strokeDasharray).toBeTruthy();
    expect(c.strokeDasharray).toBeUndefined();
    expect(d.strokeDasharray).toBeUndefined();
    expect(d.stroke).toBe(STATUS_COLOR.disputed);
    expect(d.strokeWidth).toBeGreaterThan(c.strokeWidth);
    expect(r.strokeDasharray).toBe('2 4');
    expect(r.stroke).toBe(STATUS_COLOR.rejected);
    expect(new Set([s.stroke, c.stroke, d.stroke, r.stroke]).size).toBe(4);
  });

  it('highlight thickens and dimming fades without changing the status encoding', () => {
    expect(edgeVisual('suggested', { highlighted: true }).strokeWidth).toBeGreaterThan(
      edgeVisual('suggested').strokeWidth,
    );
    expect(edgeVisual('suggested', { dimmed: true })).toMatchObject({
      opacity: 0.08,
      strokeDasharray: '6 4',
    });
  });

  it('labels show the wall type plus qualifier', () => {
    expect(linkLabel('SEEN_AT', null)).toBe('seen at');
    expect(linkLabel('MEMBER_OF', 'search_team')).toBe('member of · search team');
  });
});

describe('payload → React Flow mapping', () => {
  it('maps every node and edge 1:1 and adds zone labels', () => {
    const { nodes, edges } = build();
    const entities = nodes.filter((n) => n.type === 'entity');
    expect(entities.map((n) => n.id).sort()).toEqual(payload.nodes.map((n) => n.id).sort());
    expect(nodes.filter((n) => n.type === 'zone').length).toBeGreaterThan(0);
    expect(edges.map((e) => [e.id, e.source, e.target])).toEqual(
      payload.edges.map((e) => [e.id, e.source, e.target]),
    );
  });

  it('hides rejected links by default and shows them when toggled on', () => {
    const { edges } = build();
    expect(edges.find((e) => e.id === 'R4')?.hidden).toBe(true);
    expect(edges.filter((e) => e.id !== 'R4').every((e) => !e.hidden)).toBe(true);
    const view = {
      ...defaultView(),
      visibleStatuses: new Set(['suggested', 'confirmed', 'disputed', 'rejected'] as const),
    };
    expect(build(view).edges.find((e) => e.id === 'R4')?.hidden).toBe(false);
  });

  it('hides links whose endpoint type is filtered out', () => {
    const view = { ...defaultView(), hiddenTypes: new Set(['Location']) };
    const { nodes, edges } = build(view);
    expect(nodes.find((n) => n.id === 'L001')?.hidden).toBe(true);
    expect(edges.find((e) => e.id === 'R1')?.hidden).toBe(true);
  });

  it('a contradiction highlight forces its elements visible and dims the rest', () => {
    const c = topic('C02', 'narrowed', {
      concerns: [
        { id: 'R4', kind: 'Assertion', label: null },
        { id: 'D002', kind: 'Node', label: null },
      ],
    });
    const highlight = highlightForContradiction(c, payload.edges);
    expect([...highlight.nodeIds].sort()).toEqual(['D002', 'E001']);
    const view = { ...defaultView(), hiddenTypes: new Set(['Document']), highlight };
    const { nodes, edges } = build(view);
    const d002 = nodes.find((n) => n.id === 'D002') as EntityFlowNode;
    expect(d002.hidden).toBe(false);
    expect(d002.data.highlighted).toBe(true);
    expect((nodes.find((n) => n.id === 'P001') as EntityFlowNode).data.dimmed).toBe(true);
    const r4 = edges.find((e) => e.id === 'R4');
    expect(r4?.hidden).toBe(false);
    expect((r4?.data as WallEdgeData).highlighted).toBe(true);
    expect((edges.find((e) => e.id === 'R1')?.data as WallEdgeData).dimmed).toBe(true);
  });

  it('carries the contested badge only on what the payload marks contested', () => {
    const { nodes, edges } = build();
    const contested = nodes
      .filter((n) => n.type === 'entity' && (n as EntityFlowNode).data.entity.contested)
      .map((n) => n.id);
    expect(contested).toEqual(['P001']);
    expect(edges.filter((e) => (e.data as WallEdgeData).link.contested).map((e) => e.id)).toEqual([
      'R3',
    ]);
  });

  it('keeps object identity for elements whose view did not change (memo-friendly)', () => {
    const { nodes, edges } = build();
    const again = applyNodeView(nodes, defaultView());
    again.forEach((n, i) => expect(n).toBe(nodes[i]));
    const view = { ...defaultView(), selection: { kind: 'node' as const, id: 'P029' } };
    const sel = applyNodeView(nodes, view);
    expect(sel.find((n) => n.id === 'L001')).toBe(nodes.find((n) => n.id === 'L001'));
    expect(sel.find((n) => n.id === 'P029')).not.toBe(nodes.find((n) => n.id === 'P029'));
    const selEdges = applyEdgeView(edges, sel, view);
    expect((selEdges.find((e) => e.id === 'R2')?.data as WallEdgeData).emphasized).toBe(true);
  });

  it('search marks hits and dims the rest', () => {
    const view = { ...defaultView(), search: 'trail' };
    const { nodes } = build(view);
    const l = nodes.find((n) => n.id === 'L001') as EntityFlowNode;
    expect(l.data.searchHit).toBe(true);
    expect((nodes.find((n) => n.id === 'E001') as EntityFlowNode).data.dimmed).toBe(true);
  });

  it('uses saved positions and pins over the computed layout', () => {
    const layout = computeLayout(payload);
    const nodes = buildFlowNodes(
      payload,
      layout,
      new Map([['P001', { x: 5, y: 6, pinned: true }]]),
    );
    const p = nodes.find((n) => n.id === 'P001') as EntityFlowNode;
    expect(p.position).toEqual({ x: 5, y: 6 });
    expect(p.draggable).toBe(false);
    expect(p.data.pinned).toBe(true);
  });

  it('withLinkStatus updates one edge only', () => {
    const { edges } = build();
    const next = withLinkStatus(edges, 'R2', 'confirmed');
    expect((next.find((e) => e.id === 'R2')?.data as WallEdgeData).link.status).toBe('confirmed');
    expect(next.find((e) => e.id === 'R1')).toBe(edges.find((e) => e.id === 'R1'));
  });
});

describe('deterministic layout', () => {
  const big = {
    nodes: Array.from({ length: 238 }, (_, i) =>
      node('N' + i, {
        type: (
          ['Person', 'Event', 'Document', 'Location', 'Organization', 'Item', 'Vehicle'] as const
        )[i % 7],
      }),
    ),
    edges: Array.from({ length: 355 }, (_, i) =>
      edge('R' + i, 'N' + ((i * 7) % 238), 'N' + ((i * 13 + 5) % 238)),
    ),
  };

  it('is deterministic and places every node without overlaps', () => {
    const a = computeLayout(big);
    const b = computeLayout(big);
    expect([...a.positions.entries()]).toEqual([...b.positions.entries()]);
    expect(a.positions.size).toBe(238);
    const pts = [...a.positions.values()];
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const p = pts[i]!;
        const q = pts[j]!;
        const overlap = Math.abs(p.x - q.x) < CARD_W && Math.abs(p.y - q.y) < CARD_H;
        expect(overlap, i + ' vs ' + j).toBe(false);
      }
    }
  });

  it('is fast enough for a few hundred nodes', () => {
    const t = performance.now();
    computeLayout(big);
    expect(performance.now() - t).toBeLessThan(200);
  });
});
