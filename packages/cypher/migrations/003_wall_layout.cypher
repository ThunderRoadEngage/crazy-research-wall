// 003_wall_layout: saved wall card positions (ADR-017, proposed).
//
// One (:WallLayout {caseId, nodeId, x, y, pinned, updatedAt, updatedBy}) per card per case,
// attached as (:Node)-[:HAS_LAYOUT {caseId}]->(:WallLayout). Layout is view state, not a claim:
// it is kept off :Node so the entity, its seed fields and its updatedAt are never touched by a drag.
// Neo4j 5.26 Community: composite uniqueness only (ADR-015). Idempotent: IF NOT EXISTS.

CREATE CONSTRAINT wall_layout_case_node IF NOT EXISTS
FOR (w:WallLayout) REQUIRE (w.caseId, w.nodeId) IS UNIQUE;
