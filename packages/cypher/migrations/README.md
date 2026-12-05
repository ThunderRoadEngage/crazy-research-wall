# Migrations

Numbered, idempotent `.cypher` files (`001_*.cypher`, `002_*.cypher`, …), applied in order by `pnpm migrate`.

| file | contents |
|---|---|
| `001_constraints.cypher` | Uniqueness constraints: `:Case(caseId)`; `(caseId, id)` on `:Node`, `:Assertion`, `:Evidence`, `:Contradiction`, `:Media`, `:AuditEvent`, `RELATED_TO`, `CONTRADICTS`; `(caseId, importSource)` on `:SeedImport`. |
| `002_indexes.cypher` | Range indexes: node type/status, assertion status/type, `RELATED_TO` status/type and `RELATED_TO.id`, evidence source/independence group/locator, contradiction state, `CONTRADICTS` pair state and topic, audit target. |
| `003_wall_layout.cypher` | `(caseId, nodeId)` uniqueness on `:WallLayout` (saved wall card positions, ADR-017). |

Sources: `docs/DECISIONS.md` (ADR-001, ADR-006, ADR-007, ADR-013) and `docs/seed-mapping/seed-mapping.md` §3.1.

## Rules

- **Neo4j 5.26 Community is the baseline** (ADR-015, proposed). Do not use Enterprise-only features:
  no property existence constraints, no node/relationship key constraints, no property type
  constraints. Required-ness is enforced in zod (`packages/shared`) and the named queries.
- Every statement must be idempotent (`IF NOT EXISTS`). No APOC-only features unless a decision doc says so.
- Filenames are `NNN_snake_case.cypher` (three or more digits). The runner refuses any other `.cypher`
  filename and duplicate numbers.
- Statements are separated by `;`. `//` and `/* */` comments and quoted strings are handled by the splitter.
- **Never edit an applied migration.** The runner stores a SHA-256 checksum per file and fails loudly if
  it changes. Add a new numbered file instead.
- Documents are `:Node {type: 'Document'}` (ADR-007); there is no `:Document` label.

## Runner

`pnpm migrate` (root) runs `packages/cypher/src/scripts/migrate.ts`:

1. Ensures the bookkeeping constraint `migration_id` on `(:Migration {id})`.
2. Reads applied migrations from `(:Migration {id, filename, checksum, appliedAt})`.
3. Fails if a recorded checksum no longer matches its file, or a recorded file is missing.
4. Applies each pending file's statements one per transaction (Neo4j does not mix schema and data
   writes in one transaction), then records the `:Migration` node.

`:Migration` nodes are global schema bookkeeping, not case data, so they are the one deliberate
exception to `caseId` scoping. Credentials come from the environment (`NEO4J_URI`, `NEO4J_USER`,
`NEO4J_PASSWORD`, `NEO4J_DATABASE`) or the repo-root `.env`.
