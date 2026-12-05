import {
  GetGraphInput,
  contestedStateFor,
  type ContestedBadge,
  type GraphEdge,
  type GraphNode,
  type GraphPayload,
} from '@crw/shared';
import { parseInput } from '../src/errors';
import { type Db, executeRead } from '../src/tx';
import { usableEvidenceCount } from './common';

/**
 * Wall graph payload: plain {nodes, edges} DTOs with no view-library fields (ADR-014).
 * Labels are role-first for private witnesses (ADR-009). Contested badges follow ADR-006 §6 and
 * ADR-013 §4: only unresolved/narrowed topics, only on what they CONCERN.
 */
export const GRAPH_CYPHER = {
  graphNodes:
    `
MATCH (n:Node {caseId: $caseId})
RETURN n.id AS id, n.type AS type,
       CASE WHEN n.privacy = 'private_witness' THEN coalesce(n.displayName, n.label) ELSE n.label END AS label,
       n.status AS status, n.privacy AS privacy,
       ` +
    usableEvidenceCount('n') +
    ` AS evidenceCount
ORDER BY id`,

  graphEdges:
    `
MATCH (s:Node {caseId: $caseId})-[r:RELATED_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
WHERE $statuses IS NULL OR r.status IN $statuses
OPTIONAL MATCH (a:Assertion {caseId: $caseId, id: r.id})
RETURN r.id AS id, s.id AS source, t.id AS target, r.type AS type, r.qualifier AS qualifier,
       r.status AS status, r.confidence AS confidence, r.createdBy AS createdBy,
       CASE WHEN a IS NULL THEN 0 ELSE ` +
    usableEvidenceCount('a') +
    ` END AS evidenceCount
ORDER BY id`,

  contestedBadges: `
MATCH (k:Contradiction {caseId: $caseId})-[:CONCERNS {caseId: $caseId}]->(t)
WHERE k.state IN ['unresolved', 'narrowed'] AND t.caseId = $caseId
WITH t, collect(k.id) AS ids, collect(k.state) AS states
RETURN t.id AS id, head(labels(t)) AS kind, ids, states`,
} as const;

interface BadgeRow {
  id: string;
  kind: string;
  ids: string[];
  states: string[];
}

/** Build badge lookups for nodes and links (an Assertion id equals its RELATED_TO id). Pure. */
export function buildBadgeMaps(rows: readonly BadgeRow[]): {
  nodes: Map<string, ContestedBadge>;
  links: Map<string, ContestedBadge>;
} {
  const nodes = new Map<string, ContestedBadge>();
  const links = new Map<string, ContestedBadge>();
  for (const row of rows) {
    const state = contestedStateFor(row.states);
    if (!state) continue;
    const badge: ContestedBadge = { state, contradictionIds: [...row.ids].sort() };
    if (row.kind === 'Node') nodes.set(row.id, badge);
    else if (row.kind === 'Assertion') links.set(row.id, badge);
  }
  return { nodes, links };
}

export async function getGraph(db: Db, input: GetGraphInput): Promise<GraphPayload> {
  const v = parseInput(GetGraphInput, input);
  const params = { caseId: v.caseId, statuses: v.statuses ?? null };
  return executeRead(db, async (tx) => {
    const nodeRes = await tx.run(GRAPH_CYPHER.graphNodes, params);
    const edgeRes = await tx.run(GRAPH_CYPHER.graphEdges, params);
    const badgeRes = await tx.run(GRAPH_CYPHER.contestedBadges, params);
    const badges = buildBadgeMaps(
      badgeRes.records.map((r) => ({
        id: r.get('id') as string,
        kind: r.get('kind') as string,
        ids: r.get('ids') as string[],
        states: r.get('states') as string[],
      })),
    );
    const nodes: GraphNode[] = nodeRes.records.map((r) => {
      const id = r.get('id') as string;
      return {
        id,
        type: r.get('type') as GraphNode['type'],
        label: r.get('label') as string,
        status: r.get('status') as GraphNode['status'],
        privacy: (r.get('privacy') as GraphNode['privacy']) ?? null,
        evidenceCount: Number(r.get('evidenceCount')),
        contested: badges.nodes.get(id) ?? null,
      };
    });
    const edges: GraphEdge[] = edgeRes.records.map((r) => {
      const id = r.get('id') as string;
      const status = r.get('status') as GraphEdge['status'];
      const evidenceCount = Number(r.get('evidenceCount'));
      return {
        id,
        source: r.get('source') as string,
        target: r.get('target') as string,
        type: r.get('type') as GraphEdge['type'],
        qualifier: (r.get('qualifier') as string | null) ?? null,
        status,
        confidence: (r.get('confidence') as number | null) ?? null,
        createdBy: r.get('createdBy') as GraphEdge['createdBy'],
        evidenceCount,
        unsourced: status === 'confirmed' && evidenceCount === 0,
        contested: badges.links.get(id) ?? null,
      };
    });
    return { caseId: v.caseId, nodes, edges };
  });
}
