# CLAUDE.md — Crazy Research Wall

Read this first. This is the standing brief for Claude Code and other agents working in this repo.

The model below is the **current working summary**. Canonical Cypher (constraints, indexes, and the frozen property set) will live in `packages/cypher/migrations/` once it is checked in. If this file and a migration disagree, the migration wins — update this document and `docs/DECISIONS.md` rather than inventing a parallel schema. Closed design decisions are in `docs/DECISIONS.md`. When the schema is ambiguous, **ask rather than guess**.

## Purpose

**Crazy Research Wall** is a Neo4j-powered, Maltego-inspired node-based link analysis and evidence corroboration tool for cold-case investigations. Investigators pin entities on a wall, relate them, attach evidence, accept or reject AI-suggested links, and run graph analytics (contradictions, link prediction, community detection).

Every assertion on the wall must be traceable to Evidence, with a source and a confidence or reliability score.

## Core data model (working summary)

Canonical Cypher will live in `packages/cypher/migrations/`. Property names here are the working contract (camelCase) and may be remapped if the official model uses a different convention.

```cypher
(:Case {caseId, title, status, summary, createdAt, updatedAt})

(:Node {id, caseId, type, label, properties, status, createdAt, updatedAt})

(:Node)-[:RELATED_TO {
  id, type, status, confidence, caseId, createdBy, createdAt
}]->(:Node)

(:Evidence {
  id, caseId, claim, sourceTitle, sourceUrl, sourceDate, sourceType, reliability
})
```

- `:Case` is the isolation boundary. `caseId` is the public key (e.g. `atadero-1999`).
- `:Node` is a generic entity. `type` distinguishes kinds (`Person`, `Location`, `Vehicle`, `Organization`, `Event`, `Document`, `Item`, … — extend only when needed and document it). `label` is the display name. Extra attributes go in `properties`, not as unsourced top-level claims.
- `:RELATED_TO` is the investigation link. `type` is a controlled vocabulary (`SEEN_AT`, `KNOWS`, `MENTIONED_IN`, …), not a new relationship type per kind. `confidence` is 0.0–1.0. `createdBy` is `investigator` | `ai` | `analytics`.
- **Status enum (working):** `suggested` | `confirmed` | `disputed` | `rejected`. AI and analytics output starts as `suggested` only. Rejected and disputed links are retained for audit; do not delete them to "clean up" the graph.
- `:Evidence` is a sourced claim or artifact. `reliability` is 0.0–1.0.

### Decided design (see `docs/DECISIONS.md`)

`docs/DECISIONS.md` (ADR-001 to ADR-019; ADR-015 is Proposed) is binding. `docs/seed-mapping/` holds the seed-to-schema mapping (`seed-mapping.md` with example Cypher, plus `rel-type-map.csv`, `contradiction-pairs.csv`, `contradiction-topics.csv`, `evidence-locators.csv`). In summary:

- **Relationship evidence (ADR-001):** reified assertions, `(:Node)-[:LINK_FROM]->(:Assertion)-[:LINK_TO]->(:Node)` with `(:Assertion)-[:SUPPORTED_BY]->(:Evidence)`. `RELATED_TO` is kept as a synced copy with the same `id` for display and analytics; write both in one transaction. Entity-level support is `(:Node)-[:SUPPORTED_BY]->(:Evidence)`.
- **Status (ADR-002):** seed `speculative` maps to `suggested`; seed `confirmed` imports as `confirmed` only with Mystic's recorded sign-off (the importer refuses otherwise). Keep the original as `seedStatus`; re-imports never overwrite status, confidence or evidence and report drift instead.
- **Vocabulary (ADR-003):** 85 wall relationship types plus a `qualifier` property; the original seed type is kept as `seedRelType`.
- **Object to Item (ADR-004)**, with poor fits flagged.
- **Evidence is append-only (ADR-005):** revisions use `REVISION_OF`, never in-place edits.
- **Contradictions are nodes with a state (ADR-006, ADR-013):** `unresolved`, `narrowed`, `resolved`, `withdrawn`. Unresolved ones are listed first and never hidden, since exposing where sources disagree is a core goal. A "contested" badge goes only on what a contradiction directly concerns. Resolved and withdrawn ones stay visible as muted chips with no badge; withdrawn are listed last.
- **Documents and locators (ADR-007):** report sections are Documents `PART_OF` D002 (D029 to D031 under D028); page and section locators live on Evidence.
- **Media sensitivity (ADR-008):** remains photos are hidden by default, with no thumbnails, export or AI processing, and an audited reveal.
- **Private witnesses show by role, not name (ADR-009),** with a gated, audited reveal. Officials and responders show by name (ADR-016 §7).
- **Source independence (ADR-010):** corroboration counts distinct `independence_group` values, not rows (all book rows are BOOK; TRE, TRE1 and TRE2 are one group).
- **Wall layout and card edits (ADR-017):** one shared layout per case (per-investigator layouts wait for auth); card edits change only label and investigator notes, audited.
- **Entity review (ADR-018):** entity status uses the same human-only, audited status machine as links (`changeNodeStatus`); a reason is required to reject or dispute a link or entity; the wall opens on the victim and his direct neighbours.
- **Collapsible type zones (ADR-019, Accepted 2026-12-08):** web-only. A collapsed zone becomes one group card showing counts only (never labels), with a contested badge. Links touching it are bundled into one edge per zone and card, labelled with the count and styled by the strongest status. Selecting a contradiction, a panel entity or Focus victim expands the zones it needs. The collapse state is saved per case in `localStorage`, never sent to the API.
- **Excluded sources (ADR-012):** CanAm (David Paulides) must never be used; the importer rejects evidence or documents from an excluded source.

## Hard rules

These are non-negotiable.

- **Parameterized Cypher only.** Never string-concatenate or interpolate user input into Cypher text. Queries live in `packages/cypher` and are called as named functions from the API.
- **Every query filters by `caseId`.** MATCH, CREATE, MERGE, DELETE, and GDS projections are case-scoped. No cross-case leakage.
- **AI-suggested links are never confirmed automatically.** Only an explicit human action moves `suggested` → `confirmed` (or `rejected` / `disputed`). Suggestions must store provenance: model, prompt/version, score, and timestamp (plus algorithm/run id for analytics).
- **Every claim needs evidence/provenance.** Confirmed links still need Evidence. If an investigator accepts a suggestion without evidence, surface that gap in the UI; do not silently treat it as sourced.
- **Represent conflicts explicitly.** Use `CONTRADICTS` between Evidence and/or status flags. Never delete a conflicting source to resolve a disagreement.
- **Never silently overwrite Evidence.** Updates are additive or explicit revisions with history; do not clobber `claim`, source fields, or reliability in place without a trace.
- **Sensitive media is flagged and not displayed by default** (e.g. remains / skull photos). The UI must require an intentional reveal.
- **Private witnesses display by role, not name,** by default (ADR-009).
- **Never use excluded sources.** CanAm (David Paulides) is banned (ADR-012).
- **Never load, import, serve or commit `seed/atadero/_raw/sheriff_report_*`.** The full sheriff's report contains private addresses, phone numbers and dates of birth; it is gitignored and absent from the repo. Evidence pointing at a local `_raw/` path is dropped by the importer.
- **No secrets in the repo.** Commit `.env.example` only. Credentials come from the environment (`NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, etc.).
- The UI does not run Cypher. All business writes go through the API.

## Stack

TypeScript everywhere, strict mode.

| Layer | Guidance |
|-------|----------|
| Monorepo | pnpm workspaces |
| API | Node.js + official `neo4j-driver` + **Fastify** (or similar). Validate all input with **zod**. Prefer this over stuffing Neo4j calls into Next.js route handlers. |
| Web | Vite + React + TypeScript. Graph wall: **xyflow/React Flow** (decided, ADR-014). |
| Database | Neo4j 5 + Graph Data Science (GDS) plugin via Docker Compose. Use GDS Community algorithms. No Enterprise-only or APOC-only features unless a decision doc says so. |
| Shared types | `packages/shared` — entity, relationship, evidence, suggestion types. Do not duplicate across apps. |

**Graph wall (ADR-014):** React Flow, practicality first. Nodes are editable React cards; a Maltego-style look is fine and any "wall" theme is optional polish. Keep the API graph payload library-agnostic. Cytoscape.js is the fallback if performance becomes a real problem, and a read-only Sigma.js overview view may come later; neither is in scope now.

### Suggested layout

```
apps/web/                  React UI (graph wall, inspector, evidence, timeline, suggestion queue)
apps/api/                  Fastify API
packages/cypher/           migrations/, queries/, analytics/
packages/shared/           shared TypeScript types
seed/                      case seed data (see Seed data)
docker/                    docker-compose.yml for Neo4j 5 + GDS
docs/                      ARCHITECTURE, SCHEMA, BACKLOG, DECISIONS
```

Default Neo4j: `bolt://localhost:7687`, HTTP `7474`. Compose may ship a **dev-only** password; change it. Never commit real credentials.

## Algorithms of interest

Analytics run on **case-scoped projections** and write results as **suggestions**, never as confirmed facts. Persist provenance (algorithm, parameters, run id, timestamp, score).

- **AI-suggested links** — model proposes `RELATED_TO` with status `suggested` and full provenance.
- **Contradiction detection** — find conflicting Evidence (and disputed links); materialize `CONTRADICTS` or an equivalent review queue.
- **Topological link prediction** — common neighbors, Adamic-Adar, preferential attachment, via `gds.alpha.linkprediction` or equivalent plain Cypher.
- **GDS link prediction pipelines** — supervised / pipeline workflows when a case graph is rich enough; still written as suggestions.
- **Community detection** — Louvain and Leiden; communities are analytical overlays, not ground truth.

Document algorithm names and Community vs Enterprise requirements next to the query.

## Workflow

- **SuperBot** — orchestrator (scope, backlog, handoffs, standing context).
- **Research Analyst** — case research, evidence, source tracking, seed data.
- **Graph Specialist** — Neo4j schema, Cypher, algorithms, investigative questions as graph operations.
- **Claude Code** — primary coding agent for this repository.
- **Mystic** — human reviewer; reviews and merges.

Work on feature branches. Keep PRs small and focused. Use conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`). Update `docs/DECISIONS.md` for any architectural choice (stack, schema, library, status machine). When the schema is ambiguous, ask rather than guess.

## Conventions

### Testing

- **vitest** for unit tests (query builders, status-machine rules, validators, seed parsers) — these should not need Neo4j.
- Integration tests against Dockerized Neo4j or **testcontainers** (Neo4j 5 + GDS). Never run destructive tests against a researcher's database.
- Cover at least: `caseId` isolation, parameterized queries, suggestion accept/reject (no auto-confirm), evidence attachment, migration apply, and a seed-import smoke test once seed files are in the repo.

### Migrations

Numbered, idempotent `.cypher` files in `packages/cypher/migrations/` (`001_*.cypher`, `002_*.cypher`, …). Constraints and indexes live here. Prefer `IF NOT EXISTS` / idempotent forms. No APOC-only dependencies unless noted in the migration and `docs/SCHEMA.md`.

### Lint, format, errors, logging

- Shared lint + format (eslint + prettier, or the repo standard once scaffolded) and `tsc` in CI.
- API errors are structured (`code`, `message`, `details`). Fail closed on missing `caseId` or invalid status transitions.
- Log request/operation metadata, not sensitive evidence text, personal data, or credentials. No PII leakage in logs.

### Seed data

Seed case: **Jaryd Atadero** (disappeared 2 Oct 1999, Big South Trail, Roosevelt National Forest, Colorado; remains recovered 2003). Sourced files live in `seed/atadero/` and are rebuilt/validated by `seed/atadero/scripts/build.py`. Do not invent case facts.

The seed is **frozen as of Dec 4, 2026**: 238 entities, 355 relationships, 129 evidence rows, 40 contradictions (`contradictions.csv`, `contradictions.md`) and 187 contradiction pairs (`contradiction_pairs.csv`: 167 active, 20 withdrawn). Sources include the Larimer County Sheriff's report (D002, sections D015 to D037, page-cited) and the Ataderos' book (D007). Properties use `|` as the delimiter. Do not edit the seed; changes go through Research Analyst and Mystic.

### Commands

Requires Node 22 (`.nvmrc`), pnpm via Corepack (`corepack enable`), and Docker. Copy `.env.example` to `.env` at the repo root and change the password first; compose reads it via `--env-file .env`.

```bash
pnpm install
pnpm db:up                    # docker compose --env-file .env -f docker/docker-compose.yml up -d --wait
pnpm db:check                 # prints Neo4j and GDS versions (RETURN gds.version())
pnpm migrate                  # apply packages/cypher/migrations/*.cypher in order (idempotent; records (:Migration) nodes)
pnpm dev                      # API (127.0.0.1:3001) + web (127.0.0.1:5173, /api proxied to the API); assumes Neo4j is up, migrated and imported
pnpm --filter api dev
pnpm --filter web dev
pnpm --filter web build && pnpm --filter web preview   # built wall on 127.0.0.1:4173, same /api proxy (API_PROXY_TARGET overrides)
pnpm test                     # unit tests only; no database needed
pnpm test:int                 # integration tests (cypher + importer); needs NEO4J_URI/USER/PASSWORD exported (skips if unset or unreachable)
pnpm lint && pnpm typecheck
pnpm db:down
pnpm import:atadero --dry-run # parse + validate seed/atadero and docs/seed-mapping; no writes (drift read-only if DB is up)
pnpm import:atadero --signed-off-by <name> --signed-off-at <YYYY-MM-DD>   # idempotent import into atadero-1999 (--case to override)
pnpm import:atadero --without-signoff   # imports confirmed rows as suggested (signOffPending); see packages/importer/README.md
```

## Start here (Claude Code)

1. Read this file. Treat the data model as a working summary until Cypher lands in `packages/cypher/migrations/`. If canonical Cypher is provided, put it there and align docs — do not invent a parallel model.
2. Scaffold the pnpm workspace, `apps/api`, `apps/web`, `packages/cypher`, `packages/shared`, `.env.example`, and `docker/docker-compose.yml` with a healthcheck. `docker compose up -d` should yield Neo4j 5 with GDS (`RETURN gds.version()`).
3. Add constraints/indexes and named, parameterized, `caseId`-scoped queries for case, node, relationship, evidence, and the graph payload for the wall.
4. Read `docs/DECISIONS.md` and `docs/seed-mapping/seed-mapping.md` before writing schema, support-attachment or import code. Build to them; propose an ADR change rather than deviating.
5. API: cases, graph-for-case, nodes, relationships, evidence, suggestion accept/reject (human-only confirm). **Status: first wall API built** in `apps/api` (`src/routes/wall.ts`; endpoints in `apps/api/README.md`): cases, graph payload (unchanged), layout, contradictions, node/link detail, card position/pin, card label/notes edit (audited), link status via `changeLinkStatus` and entity status via `changeNodeStatus` (`POST /cases/:caseId/nodes/:nodeId/status`; human only, audited, reason required for rejected/disputed on both). Writes take an explicit `actor` until auth exists. Layout and card edits: ADR-017 (Accepted 2026-12-07); entity review, reasons and default view: ADR-018.
6. UI: graph wall, entity inspector, evidence panel, then timeline and a suggestion review queue. Sensitive media hidden by default. **Status: React Flow wall built** in `apps/web` (`apps/web/README.md`): typed cards, status-styled links (rejected hidden by default), contradictions panel (unresolved first, withdrawn last), detail panel with evidence/locators, role-first witnesses, sensitive media behind a client-side reveal placeholder, drag/pin/edit with debounced layout saves, link and entity status controls (reason required for reject/dispute, history with reasons), default view focused on the victim ("Focus victim" / "Fit view"). Collapsible type zones (ADR-019, Accepted 2026-12-08) are built: zone header toggles, Collapse all and Expand all, group cards, bundled edges, and auto-expand for contradictions, search, panel selection and Focus victim. Timeline and the suggestion queue are not built yet.
7. Analytics endpoints + UI entry points: contradictions, link prediction, community detection — results written as suggestions.
8. Build the idempotent importer for `seed/atadero/` following the mapping: record Mystic's sign-off for confirmed links, reject excluded sources, skip `_raw/`, apply media sensitivity and role-first witnesses, and report drift instead of overwriting. **Status: built** in `packages/importer` (`pnpm import:atadero`; queries in `packages/cypher/queries/seed-import.ts`). The sign-off mechanism, `--without-signoff`, entity status (every entity imports as `suggested`) and witness privacy (officials and responders by name, private witnesses role-first) are decided in ADR-016 (Accepted 2026-12-04). The first real import uses `--signed-off-by Mystic`.
9. Keep `docs/DECISIONS.md` updated when a stack or schema choice is closed.
