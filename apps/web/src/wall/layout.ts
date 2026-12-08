import type { GraphPayload, NodeType } from '@crw/shared';

/**
 * Deterministic initial layout, used for any card without a saved position (ADR-017).
 *
 * Cards are grouped into type zones laid out left to right. Inside a zone, cards are placed
 * row by row; the order comes from a few barycentre passes (each card moves towards the mean
 * height of its neighbours in other zones), so linked cards tend to sit at similar heights and
 * edges stay short. Same payload in, same positions out: no randomness, no physics, O(passes x E).
 */

export const CARD_W = 184;
export const CARD_H = 62;
const COL_GAP = 22;
const ROW_GAP = 18;
const ZONE_GAP = 90;
const TARGET_ASPECT = 1.6;
const PASSES = 4;

export interface Zone {
  key: string;
  title: string;
  types: readonly string[];
}

/** Zone order puts heavily linked kinds (people, events) in the middle. */
export const ZONES: readonly Zone[] = [
  { key: 'org', title: 'Organizations', types: ['Organization'] },
  { key: 'person', title: 'People', types: ['Person'] },
  { key: 'event', title: 'Events', types: ['Event'] },
  { key: 'place', title: 'Locations', types: ['Location'] },
  { key: 'item', title: 'Items & vehicles', types: ['Item', 'Vehicle'] },
  { key: 'doc', title: 'Documents', types: ['Document'] },
];
export const OTHER_ZONE: Zone = { key: 'other', title: 'Other', types: [] };

export interface ZoneBox {
  key: string;
  title: string;
  x: number;
  y: number;
  width: number;
  count: number;
  types: readonly string[];
}

export interface LayoutResult {
  positions: Map<string, { x: number; y: number }>;
  zones: ZoneBox[];
}

function zoneOf(type: string): Zone {
  return ZONES.find((z) => z.types.includes(type as NodeType)) ?? OTHER_ZONE;
}

/** Key of the type zone a node type belongs to (`other` for types without a zone). */
export function zoneKeyOf(type: string): string {
  return zoneOf(type).key;
}

function byId(a: string, b: string) {
  return a.localeCompare(b, 'en', { numeric: true });
}

export function computeLayout(payload: Pick<GraphPayload, 'nodes' | 'edges'>): LayoutResult {
  const zones = [...ZONES, OTHER_ZONE];
  const members = new Map<string, string[]>(zones.map((z) => [z.key, []]));
  for (const n of [...payload.nodes].sort((a, b) => byId(a.id, b.id))) {
    members.get(zoneOf(n.type).key)?.push(n.id);
  }
  const used = zones.filter((z) => (members.get(z.key)?.length ?? 0) > 0);
  const total = payload.nodes.length;
  if (total === 0) return { positions: new Map(), zones: [] };

  // Neighbour lists (undirected) and degree.
  const nbrs = new Map<string, string[]>(payload.nodes.map((n) => [n.id, []]));
  for (const e of payload.edges) {
    if (e.source === e.target) continue;
    nbrs.get(e.source)?.push(e.target);
    nbrs.get(e.target)?.push(e.source);
  }

  // Pick rows-per-column so the whole wall is close to the target aspect ratio.
  const cellW = CARD_W + COL_GAP;
  const cellH = CARD_H + ROW_GAP;
  let rows = 1;
  let bestScore = Infinity;
  for (let r = 4; r <= Math.max(4, total); r++) {
    const cols = used.reduce((s, z) => s + Math.ceil((members.get(z.key)?.length ?? 0) / r), 0);
    const w = cols * cellW + (used.length - 1) * ZONE_GAP;
    const h = r * cellH;
    const score = Math.abs(Math.log(w / h / TARGET_ASPECT));
    if (score < bestScore) {
      bestScore = score;
      rows = r;
    }
  }
  const height = rows * cellH;

  // Zone geometry.
  const boxes: (ZoneBox & { cols: number; zoneRows: number; rowStep: number })[] = [];
  let x = 0;
  for (const z of used) {
    const count = members.get(z.key)?.length ?? 0;
    const cols = Math.ceil(count / rows);
    const zoneRows = Math.ceil(count / cols);
    // Spread short zones over the full height (capped) so their rows line up with neighbours.
    const rowStep = Math.min(cellH * 1.8, Math.max(cellH, height / zoneRows));
    boxes.push({
      key: z.key,
      title: z.title,
      types: z.types,
      x,
      y: 0,
      width: cols * cellW - COL_GAP,
      count,
      cols,
      zoneRows,
      rowStep,
    });
    x += cols * cellW + ZONE_GAP;
  }

  const positions = new Map<string, { x: number; y: number }>();
  const place = (box: (typeof boxes)[number], order: string[]) => {
    const used = box.zoneRows * box.rowStep;
    const top = (height - used) / 2;
    order.forEach((id, i) => {
      const r = Math.floor(i / box.cols);
      const c = i % box.cols;
      positions.set(id, { x: box.x + c * cellW, y: top + r * box.rowStep });
    });
  };

  // Initial order: hubs first, then id.
  const degree = (id: string) => nbrs.get(id)?.length ?? 0;
  const orders = new Map<string, string[]>();
  for (const box of boxes) {
    const order = [...(members.get(box.key) ?? [])].sort(
      (a, b) => degree(b) - degree(a) || byId(a, b),
    );
    orders.set(box.key, order);
    place(box, order);
  }

  // Barycentre passes.
  for (let pass = 0; pass < PASSES; pass++) {
    for (const box of boxes) {
      const order = orders.get(box.key) ?? [];
      const key = new Map<string, number>();
      for (const id of order) {
        const ys = (nbrs.get(id) ?? [])
          .map((n) => positions.get(n)?.y)
          .filter((y): y is number => y !== undefined);
        key.set(id, ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : height / 2);
      }
      const next = [...order].sort(
        (a, b) => (key.get(a) ?? 0) - (key.get(b) ?? 0) || degree(b) - degree(a) || byId(a, b),
      );
      orders.set(box.key, next);
      place(box, next);
    }
  }

  return {
    positions,
    zones: boxes.map(({ key, title, x, y, width, count, types }) => ({
      key,
      title,
      x,
      y,
      width,
      count,
      types,
    })),
  };
}
