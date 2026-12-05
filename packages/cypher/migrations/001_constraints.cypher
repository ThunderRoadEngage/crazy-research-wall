// 001_constraints: uniqueness constraints for the case-scoped model.
//
// SUPPORTED BASELINE: Neo4j 5.26 COMMUNITY (ADR-015, proposed). Community supports single and
// composite property UNIQUENESS constraints on nodes and (since 5.7) relationships, and range
// indexes on node and relationship properties.
//
// Deliberately NOT used, because they are Enterprise-only:
//   - property existence constraints (REQUIRE x.p IS NOT NULL)
//   - node key / relationship key constraints (REQUIRE (x.a, x.b) IS NODE KEY)
//   - property type constraints (REQUIRE x.p IS :: STRING)
// Required-ness and types are enforced in the zod schemas (packages/shared) and the named,
// parameterized queries in packages/cypher/queries instead.
//
// Ids are unique per (caseId, id), never globally (ADR-001 §5): seed ids are kept verbatim, so
// two cases may both have a P001. Documents are (:Node {type: 'Document'}) (ADR-007), so they are
// covered by node_case_id; there is no separate :Document label.
//
// The (:Migration) bookkeeping constraint is created by the runner itself (src/migrate.ts).
// Idempotent: every statement uses IF NOT EXISTS.

CREATE CONSTRAINT case_caseId IF NOT EXISTS
FOR (c:Case) REQUIRE c.caseId IS UNIQUE;

CREATE CONSTRAINT node_case_id IF NOT EXISTS
FOR (n:Node) REQUIRE (n.caseId, n.id) IS UNIQUE;

CREATE CONSTRAINT assertion_case_id IF NOT EXISTS
FOR (a:Assertion) REQUIRE (a.caseId, a.id) IS UNIQUE;

CREATE CONSTRAINT evidence_case_id IF NOT EXISTS
FOR (e:Evidence) REQUIRE (e.caseId, e.id) IS UNIQUE;

CREATE CONSTRAINT contradiction_case_id IF NOT EXISTS
FOR (k:Contradiction) REQUIRE (k.caseId, k.id) IS UNIQUE;

CREATE CONSTRAINT media_case_id IF NOT EXISTS
FOR (m:Media) REQUIRE (m.caseId, m.id) IS UNIQUE;

CREATE CONSTRAINT audit_event_case_id IF NOT EXISTS
FOR (ev:AuditEvent) REQUIRE (ev.caseId, ev.id) IS UNIQUE;

// ADR-002: one sign-off record per (caseId, importSource); the import query MERGEs on this pair.
CREATE CONSTRAINT seed_import_case_source IF NOT EXISTS
FOR (s:SeedImport) REQUIRE (s.caseId, s.importSource) IS UNIQUE;

// Relationship uniqueness (Community, Neo4j >= 5.7). The synced RELATED_TO copy shares its id
// with the :Assertion (ADR-001), so a second edge for the same link fails loudly.
CREATE CONSTRAINT related_to_case_id IF NOT EXISTS
FOR ()-[r:RELATED_TO]-() REQUIRE (r.caseId, r.id) IS UNIQUE;

CREATE CONSTRAINT contradicts_case_id IF NOT EXISTS
FOR ()-[x:CONTRADICTS]-() REQUIRE (x.caseId, x.id) IS UNIQUE;
