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
  **Fit view** shows everything.
- Search (Enter zooms to hits), type and status filters, minimap, controls, Re-layout.

## Code map

| file | role |
|---|---|
| `src/wall/mapping.ts` | the only payload → React Flow mapping (pure, unit-tested); view folding keeps object identity |
| `src/wall/focus.ts` | default-view target: the victim and his direct neighbours (pure, unit-tested) |
| `src/wall/layout.ts` | deterministic initial layout: type zones + barycentre ordering |
| `src/wall/visual.ts` | type colours, status edge styles |
| `src/wall/EntityNode.tsx`, `WallEdge.tsx`, `TypeGlyph.tsx` | memoised cards and floating straight edges |
| `src/panels/*` | contradictions and detail panels |
| `src/api.ts` | typed API client |
