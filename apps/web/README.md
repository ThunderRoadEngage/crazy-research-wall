# apps/web — React Flow wall

Vite + React + `@xyflow/react` (ADR-014). Talks only to the API under `/api` (Vite proxies it
to `API_PROXY_TARGET`, default `http://127.0.0.1:3001`).

```bash
pnpm --filter web dev                                  # 127.0.0.1:5173
pnpm --filter web build && pnpm --filter web preview   # 127.0.0.1:4173
pnpm --filter web test                                 # vitest + jsdom + Testing Library
```

## Features

- **Case picker** (defaults to `atadero-1999`; `?case=` in the URL).
- **Cards** per type (Person, Location, Event, Item, Document, Organization, Vehicle, fallback)
  with drawn SVG glyphs, id, evidence count, "by role" marker for private witnesses, and a
  **contested** badge only when an unresolved (red) or narrowed (amber) contradiction concerns the
  element (ADR-006 §6, ADR-013 §4).
- **Links** labelled with wall type + qualifier; suggested dashed indigo, confirmed solid slate,
  disputed thick amber, rejected dotted red and **hidden by default** (toggle in the filter bar).
  Labels show when zoomed in or for the selection.
- **Contradictions panel**: unresolved topics first as full cards, never hidden by filters;
  narrowed, resolved and withdrawn as muted chips, withdrawn last ("withdrawn - CanAm only").
  Selecting a topic highlights what it concerns, dims the rest, and zooms to it.
- **Detail panel** for a node or link: status, seed info, evidence with locators, sections,
  independence group, reliability and sources, corroboration, contradictions, documents, media
  metadata. Private witnesses by role; officials by name. Sensitive media sits behind an
  intentional reveal that shows only a placeholder and caption (no image; audited reveal is
  future work).
- **Hand editing** (needs a name in "Acting as"): drag cards (positions saved, debounced 600 ms),
  pin/unpin, edit label/notes, and review **link and entity status** (ADR-018): the detail panel
  shows buttons for the allowed transitions only (rejected is final, so none). Choosing one opens
  an inline reason box; for **reject and dispute the reason is required** and the submit button
  stays disabled until it has text; reject asks for confirmation. The panel's history lists each
  change with its actor and reason. Layout is one shared layout per case (ADR-017).
- **Default view** (ADR-018 §3): on load the wall zooms to Jaryd Atadero (P001, found by
  `findVictimFocus` in `src/wall/focus.ts`) and his direct neighbours over visible links; if no
  victim card is found it fits the whole wall. **Focus victim** returns to that view and
  **Fit view** shows everything drawn: cards and group cards, never cards hidden in a collapsed
  zone or by a filter (`visibleWallBounds` in `src/wall/bounds.ts`). It does not use React
  Flow's own fit, which skips cards that were never on screen and so cut off the far-left
  Organizations column. While the wall is still at a fit, a collapse change (toggle, Collapse
  all, Expand all, auto-expand) refits; after a manual pan or zoom, or a focus zoom, it does not.
- Search (Enter zooms to hits), type and status filters, minimap, controls, Re-layout.
- **Collapsible type zones** (ADR-019, accepted 2026-12-08): each zone header has a toggle (a button with
  `aria-expanded`) showing the zone name and count. The toolbar has **Collapse all** and
  **Expand all**. A collapsed zone becomes one group card showing members, counts by entity
  status, contested members (unresolved and narrowed), links inside, and members hidden by a
  filter, with a contested badge when anything inside is contested. It shows counts only, never
  labels, so no private witness's name can appear. Links touching a collapsed zone are bundled
  into one edge per (zone, card) or (zone, zone) pair, labelled "N links", styled by the
  strongest status (disputed > confirmed > suggested > rejected) with a contested halo. Rejected
  links count only when shown. Links inside the zone are counted on the card. Clicking a group
  card or bundle expands it.
  - Selecting a contradiction expands every zone holding what it concerns (saved), and so does
    selecting a node or link from a panel or using Focus victim.
  - Search opens the zones holding hits while the query is active, without saving that state.
    Enter keeps them open and zooms to the hits.
  - The collapse state is saved per case in `localStorage`
    (`crw.wall.collapsedZones.v1:<caseId>`) and is never sent to the API. Collapsing only hides
    cards, so expanding restores their positions exactly. Group cards are not draggable and are
    never persisted.

## Code map

| file | role |
|---|---|
| `src/wall/mapping.ts` | the only payload → React Flow mapping (pure, unit-tested); view folding keeps object identity |
| `src/wall/zones.ts` | collapsed zones: bundling, group summaries, auto-expand rules, localStorage (pure, unit-tested) |
| `src/wall/bounds.ts` | fit bounds from the drawn cards and group cards, measured sizes where known (pure, unit-tested) |
| `src/wall/focus.ts` | default-view target: the victim and his direct neighbours (pure, unit-tested) |
| `src/wall/layout.ts` | deterministic initial layout: type zones + barycentre ordering |
| `src/wall/visual.ts` | type colours, status edge styles |
| `src/wall/EntityNode.tsx`, `WallEdge.tsx`, `TypeGlyph.tsx` | memoised cards, zone headers, group cards, floating straight and bundled edges |
| `src/panels/*` | contradictions and detail panels |
| `src/api.ts` | typed API client |
