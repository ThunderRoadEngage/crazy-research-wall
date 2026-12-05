# apps/api — wall API (Fastify + zod)

Case-scoped HTTP API for the React Flow wall (CLAUDE.md "Start here" step 5, ADR-014, ADR-017).
Every route validates path, query and body with zod and calls named, parameterized,
`caseId`-scoped queries in `packages/cypher`. The UI never runs Cypher.

## Run

```bash
# Neo4j up, migrated and imported first (see CLAUDE.md "Commands")
pnpm --filter api dev        # 127.0.0.1:3001 (API_HOST / API_PORT override)
```

Credentials come from the environment (`NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`,
`NEO4J_DATABASE`) or the repo-root `.env`. Logs carry request metadata only.

## Endpoints

| method | path | notes |
|---|---|---|
| GET | `/health`, `/health/db` | liveness; Neo4j + GDS versions |
| GET | `/cases` | case headers |
| GET | `/cases/:caseId` | one case, 404 `CASE_NOT_FOUND` |
| GET | `/cases/:caseId/graph[?statuses=a,b]` | the library-agnostic `{caseId, nodes, edges}` payload (`GraphPayload`), unchanged; default is every status |
| GET | `/cases/:caseId/layout` | saved card positions `{nodeId, x, y, pinned, updatedAt, updatedBy}` |
| PUT | `/cases/:caseId/layout` | `{actor, positions: [{nodeId, x, y, pinned?}]}` (1..2000); unknown node ids → 404, nothing written |
| PATCH | `/cases/:caseId/nodes/:nodeId/layout` | `{actor, x, y, pinned?}` (pin toggle) |
| GET | `/cases/:caseId/contradictions` | every topic, unresolved → narrowed → resolved → withdrawn, with pairs, concerns and `evidence` summaries for each pair side (excluded stubs show only `withdrawn - CanAm only`) |
| GET | `/cases/:caseId/nodes/:nodeId` | node detail: role-first label, privacy basis, aliases, properties, seed info, evidence (locators, sections, independence group, reliability), corroboration, documents, contradictions, media metadata, incident links |
| PATCH | `/cases/:caseId/nodes/:nodeId` | `{actor, label?, notes?, reason?}`; audited `node.card_edit`; never writes `seed*`, status or privacy; unknown fields → 400 |
| GET | `/cases/:caseId/links/:linkId` | link detail: relationship, endpoints, seed fields, evidence, corroboration, contradictions, status audit trail |
| POST | `/cases/:caseId/links/:linkId/status` | `{actor, to, expectedFrom?, reason?, actorKind?}` → `changeLinkStatus` with a human actor |

Errors are `{code, message, details?}`: 400 `VALIDATION_FAILED`, 403 `HUMAN_ACTOR_REQUIRED`,
404 `NOT_FOUND` / `CASE_NOT_FOUND`, 409 `INVALID_TRANSITION` / `NO_OP_TRANSITION` /
`STALE_STATUS`, 500 `INTERNAL` (message hidden).

## Privacy and media

- Private witnesses are returned by their role-first label. `legalName`, `seedNameSha256` and the
  private seed name are never in any response (ADR-009, ADR-016 §7). Officials and responders are
  returned by recorded name.
- Media is metadata only. No files or thumbnails are served; sensitive media is always
  `displayDefault: 'hidden'` with `thumbnailUrl: null` (ADR-008). The audited reveal is future work.
- Evidence never returns a local `_raw/` path as a URL.

## Actor (no auth yet)

Writes carry an explicit `actor` (non-empty single line, max 200 chars). It is recorded on layout
rows and audit events but is **self-declared, not authenticated**. `actorKind` defaults to
`human`; `ai` and `analytics` are refused (403) for status changes, so suggestions are never
confirmed or rejected automatically. Real authentication is future work.

## Tests

- `pnpm --filter api test` — unit tests with a fake service (validation, error shape, actor
  required, no auto-confirm path). No database.
- `pnpm --filter api test:int` — imports the Atadero seed into two random cases (test sign-off)
  and exercises the routes with `fastify.inject`. Skips without `NEO4J_*`; `CRW_REQUIRE_DB=1`
  fails instead.
