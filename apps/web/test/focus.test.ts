import { describe, expect, it } from 'vitest';
import { defaultView } from '../src/wall/mapping';
import { ATADERO_VICTIM, findVictimFocus, readableFocusIds } from '../src/wall/focus';
import { edge, node, payload } from './fixtures';

const victim = node('P001', { label: 'Jaryd J. Atadero' });

describe('findVictimFocus (ADR-018 §3)', () => {
  it('finds P001 by id when its label names the victim, plus direct neighbours', () => {
    const p = {
      nodes: [
        victim,
        node('P002'),
        node('L001', { type: 'Location' }),
        node('X009', { type: 'Item' }),
      ],
      edges: [
        edge('R1', 'P001', 'L001'),
        edge('R2', 'P002', 'P001'),
        edge('R3', 'P002', 'X009'), // two hops away: not included
        edge('R4', 'P001', 'L001'), // duplicate neighbour
      ],
    };
    expect(findVictimFocus(p)).toEqual({ victimId: 'P001', nodeIds: ['P001', 'L001', 'P002'] });
  });

  it('skips links whose status is hidden (rejected by default)', () => {
    const p = {
      nodes: [victim, node('P002'), node('P003')],
      edges: [edge('R1', 'P001', 'P002'), edge('R2', 'P001', 'P003', { status: 'rejected' })],
    };
    expect(findVictimFocus(p, { visibleStatuses: defaultView().visibleStatuses })?.nodeIds).toEqual(
      ['P001', 'P002'],
    );
    expect(findVictimFocus(p)?.nodeIds).toEqual(['P001', 'P002', 'P003']);
  });

  it('falls back to a Person whose label matches the name when the id differs', () => {
    const p = {
      nodes: [node('P001', { label: 'Someone else' }), node('P077', { label: 'jaryd atadero' })],
      edges: [],
    };
    expect(findVictimFocus(p)?.victimId).toBe('P077');
  });

  it('uses the known id when no label matches, and ignores non-Person nodes', () => {
    expect(findVictimFocus({ nodes: [node('P001')], edges: [] })?.victimId).toBe('P001');
    expect(
      findVictimFocus({
        nodes: [node('P001', { type: 'Document', label: 'Jaryd report' })],
        edges: [],
      }),
    ).toBeNull();
  });

  it('returns null (caller fits the whole view) when there is no victim', () => {
    expect(findVictimFocus({ nodes: [node('P002')], edges: [] })).toBeNull();
    expect(findVictimFocus({ nodes: [], edges: [] })).toBeNull();
  });

  it('accepts another case hint and works on the shared fixture', () => {
    expect(
      findVictimFocus(payload, { hint: { id: 'P029', namePattern: /^Witness/ } })?.nodeIds,
    ).toEqual(['P029', 'L001']);
    expect(ATADERO_VICTIM.id).toBe('P001');
  });
});

describe('readableFocusIds (ADR-018 §3)', () => {
  const target = { victimId: 'P001', nodeIds: ['P001', 'A', 'B', 'C', 'FAR'] };
  const positions = new Map([
    ['P001', { x: 0, y: 0 }],
    ['A', { x: 250, y: 0 }],
    ['B', { x: 0, y: 200 }],
    ['C', { x: -600, y: 300 }],
    ['FAR', { x: 5000, y: 0 }],
  ]);
  const canvas = { width: 1000, height: 800 };

  it('keeps the victim and the nearest neighbours that fit at the minimum zoom', () => {
    // At minZoom 0.6 with 12% padding: ~1267 x 1013 world units fit.
    expect(readableFocusIds(target, positions, canvas)).toEqual(['P001', 'B', 'A', 'C']);
  });

  it('takes everything when the zoom floor allows it, and only the victim when nothing fits', () => {
    expect(readableFocusIds(target, positions, canvas, { minZoom: 0.1 })).toHaveLength(5);
    expect(readableFocusIds(target, positions, { width: 100, height: 60 })).toEqual(['P001']);
  });

  it('ignores neighbours without a position and copes with a missing victim position', () => {
    expect(readableFocusIds(target, new Map([['P001', { x: 0, y: 0 }]]), canvas)).toEqual(['P001']);
    expect(readableFocusIds(target, new Map(), canvas)).toEqual(['P001']);
  });
});
