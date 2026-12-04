// 002_indexes: range indexes for case-scoped lookups (Neo4j 5.26 Community).
//
// Every composite index leads with caseId because every query filters by it. The uniqueness
// constraints in 001 already provide backing indexes on (caseId, id).
// Idempotent: every statement uses IF NOT EXISTS.

// Nodes: wall filters by entity type (Documents are type 'Document', ADR-007) and status.
CREATE INDEX node_case_type IF NOT EXISTS
FOR (n:Node) ON (n.caseId, n.type);

CREATE INDEX node_case_status IF NOT EXISTS
FOR (n:Node) ON (n.caseId, n.status);

// Assertions (system of record for links, ADR-001): review queue by status, filters by type.
CREATE INDEX assertion_case_status IF NOT EXISTS
FOR (a:Assertion) ON (a.caseId, a.status);

CREATE INDEX assertion_case_type IF NOT EXISTS
FOR (a:Assertion) ON (a.caseId, a.type);

// RELATED_TO (synced copy): status/type filters for the wall payload and GDS projections.
CREATE INDEX related_to_case_status IF NOT EXISTS
FOR ()-[r:RELATED_TO]-() ON (r.caseId, r.status);

CREATE INDEX related_to_case_type IF NOT EXISTS
FOR ()-[r:RELATED_TO]-() ON (r.caseId, r.type);

// Single-property relationship range index on RELATED_TO.id, for id lookups
// (e.g. MATCH ()-[r:RELATED_TO {caseId: $caseId, id: $id}]->()).
CREATE INDEX related_to_id IF NOT EXISTS
FOR ()-[r:RELATED_TO]-() ON (r.id);

// Evidence: source independence (ADR-010) and page locators (ADR-007, seed-mapping §3.1).
CREATE INDEX evidence_case_source IF NOT EXISTS
FOR (e:Evidence) ON (e.caseId, e.sourceKey);

CREATE INDEX evidence_case_group IF NOT EXISTS
FOR (e:Evidence) ON (e.caseId, e.independenceGroup);

CREATE INDEX evidence_case_locator IF NOT EXISTS
FOR (e:Evidence) ON (e.caseId, e.locatorDocumentId);

// Contradictions: topic state and pair state (ADR-006, ADR-013, seed-mapping §3.1).
CREATE INDEX contradiction_case_state IF NOT EXISTS
FOR (k:Contradiction) ON (k.caseId, k.state);

CREATE INDEX contradicts_case_state IF NOT EXISTS
FOR ()-[x:CONTRADICTS]-() ON (x.caseId, x.pairState);

CREATE INDEX contradicts_case_topic IF NOT EXISTS
FOR ()-[x:CONTRADICTS]-() ON (x.caseId, x.contradictionId);

// Audit trail lookups by target.
CREATE INDEX audit_event_case_target IF NOT EXISTS
FOR (ev:AuditEvent) ON (ev.caseId, ev.targetId);
