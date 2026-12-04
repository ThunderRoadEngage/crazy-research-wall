# Migrations

Numbered, idempotent `.cypher` files (`001_*.cypher`, `002_*.cypher`, …), applied in order by `pnpm migrate`.
Constraints and indexes for the reified Assertion model, Evidence, Contradiction and Document nodes land here in
step 2 (see `docs/DECISIONS.md` ADR-001, ADR-006, ADR-007 and `docs/seed-mapping/seed-mapping.md` §3.1).

Use `IF NOT EXISTS` forms. No APOC-only features unless a decision doc says so.
