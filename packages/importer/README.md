# @crw/importer — Atadero seed importer

Idempotent, case-scoped import of the frozen Atadero seed (`seed/atadero/`) through the seed-to-schema mapping (`docs/seed-mapping/`). Built to `docs/DECISIONS.md` (ADR-001 to ADR-013) and `docs/seed-mapping/seed-mapping.md` §8. The sign-off mechanism and import-time inferences are in **ADR-016 (Accepted 2026-12-04, Mystic)**.

The Cypher lives in `packages/cypher/queries/seed-import.ts` (named, parameterized, every pattern `caseId`-scoped, Neo4j 5.26 Community, no APOC). This package parses, validates, plans, diffs and reports.

## Usage

```bash
pnpm migrate                                   # once
pnpm import:atadero --dry-run                  # parse + validate; drift read-only if a DB is reachable
pnpm import:atadero --signed-off-by Mystic --signed-off-at 2026-12-04   # first real import of the frozen seed
pnpm import:atadero --case my-case --signed-off-by <name> --signed-off-at 2026-12-04 --report /tmp/r.json
pnpm import:atadero --without-signoff          # confirmed links imported as suggested (signOffPending)
pnpm import:atadero --help
```

| option | meaning |
|---|---|
| `--case <caseId>` | target case (default `atadero-1999`) |
| `--dry-run` | never writes |
| `--signed-off-by`, `--signed-off-at` | ADR-002 sign-off; env `CRW_SEED_SIGNED_OFF_BY` / `CRW_SEED_SIGNED_OFF_AT` as fallback. Date must be on/after 2026-12-01 |
| `--sign-off-note` | optional note on the `SeedImport` |
| `--without-signoff` | explicit opt-in: confirmed links → `suggested`, resolved/narrowed → `unresolved`, `signOffPending: true`, listed in the report. Pending rows stay pending after a later signed import (listed as `pendingUpgrades`; no apply action yet) |
| `--report <path>` | JSON report (relative to the directory you ran pnpm from) |
| `--expect-noop` | exit 4 unless nothing was written and drift is zero (used in CI) |
| `--json` | print the JSON report |

Exit codes: `0` ok · `1` validation or post-import checks failed · `2` refused (no sign-off) · `3` database/runtime error · `4` `--expect-noop` violated.

Credentials come from `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `NEO4J_DATABASE` (env or repo-root `.env`).

## What it does

1. Reads **only** the ten named CSVs (`paths.ts` allowlist) and `lstat`s files under `seed/atadero/media/`. Any path containing `_raw` is refused before any file-system call; there is no directory listing or globbing.
2. Parses with `csv-parse` (quoted commas/newlines), checks required columns, joins `relationships.csv` ↔ `rel-type-map.csv`, `evidence.csv` ↔ `evidence-locators.csv`, seed contradictions ↔ mapping topics/pairs, and fails validation on any disagreement (including seed status labels; there is no stale-label tolerance).
3. Fails before writing on excluded sources (ADR-012: CanAm keys/aliases, `canammissing.com`, retired ids) in entities, evidence, relationships, documents and media; only the `EV041` stub cited by the 20 withdrawn pairs is created (`excluded: true`).
4. Frozen-count check on the parsed input (238 / 355 / 129 / 40 / 187 = 167 + 20, plus 433/335 supports, 23 media, 1 stub) and again on the database after import.
5. One write transaction: `Case` (MERGE), sign-off (`SeedImport` + `AuditEvent`), Nodes, stub, Evidence (append-only, locators set at create), Assertions + `RELATED_TO`, `SUPPORTED_BY`, `CITES_DOCUMENT`, Contradictions + `CONCERNS` + `RESOLVES`/`NARROWS`, `CONTRADICTS` + `POSITION_IN`, Media + `DEPICTS`/`PUBLISHED_IN`/`CREDITED_TO`. Every row is CREATE-if-absent; status, confidence, state and Evidence are never overwritten.
6. Drift report (`kind`, `id`, `field`, `stored`, `incoming`); drifted rows (not Evidence) get `seedDrift: true`. A second identical import writes nothing.
7. Post-import checks: `checkAssertionSync`, `checkContradictionIntegrity`, `checkNoExcludedSources` must return 0 rows.

Mapping specifics: every entity imports as `suggested` (`statusRule: 'import_default_suggested'`, no sign-off needed, not compared on re-import); links: `confirmed` only with the sign-off, `speculative → suggested`, `disputed` stays, never `rejected`, `createdBy: 'investigator'`; `importSource: 'seed/atadero@b110bad'` (the frozen seed commit, a constant; `-dirty` if any of the ten input files has uncommitted changes); `Object → Item` with misfits in `properties.misfit`; R301 flip flagged `seedDirectionFlipped`; reserved seed types renamed (R282, R355); D029–D031 parent rewrite safety net; R113–R115 skip/remap safety net; remains photos `sensitive`, `displayDefault: 'hidden'`, no thumbnails/export/AI; portrait shown with `contentNote`; privacy (ADR-009, ADR-016 §7): officials and responders P039–P056 and P075–P079 show by recorded name (explicit list), as does P030; private witnesses such as P029 are role-first (`label = displayName`; `legalName` gated, or absent when the seed name is already a role label: all 21 in the frozen seed); P003/P005/P006 `public_role_only`.

The printed summary and report carry ids, counts and states only, never legal names of private witnesses (their seed name is stored and compared as a SHA-256).

## Tests

- `pnpm --filter @crw/importer test` — unit tests, no database (resolver `_raw` refusal, CSV, joins, label disagreements, status mapping, entity status, sign-off guard, CanAm fail-closed, privacy incl. P029/P030/officials, media, locators, frozen counts on the real seed, pinned importSource, drift logic, static Cypher checks).
- `pnpm test:int` — imports the real seed twice into random case ids; skips without a DB unless `CRW_REQUIRE_DB=1`; cleans up only its own cases.
