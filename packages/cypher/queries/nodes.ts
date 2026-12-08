import {
  ChangeNodeStatusInput,
  CreateNodeInput,
  EntityId,
  LinkStatus,
  NodeType,
  UpdateNodeInput,
  evaluateNodeStatusTransition,
  type AuditEvent,
  type CreatedBy,
  type NodeProperties,
  type WallNode,
} from '@crw/shared';
import { z } from 'zod';
import { QueryError, isConstraintViolation, parseInput } from '../src/errors';
import { uuidv7 } from '../src/ids';
import { type Db, executeRead, executeWrite } from '../src/tx';
import { CaseScoped } from './common';

/**
 * Default node projection. Private witnesses are shown by role (ADR-009): `label` is the
 * role-first displayName, and `legalName` is never returned by default reads.
 */
const NODE_PROJECTION = `n {
  .id, .caseId, .type, .status, .privacy, .properties,
  label: CASE WHEN n.privacy = 'private_witness' THEN coalesce(n.displayName, n.label) ELSE n.label END,
  createdAt: toString(n.createdAt), updatedAt: toString(n.updatedAt)
} AS n`;

export const NODE_CYPHER = {
  createNode:
    `
MATCH (c:Case {caseId: $caseId})
CREATE (n:Node {caseId: $caseId, id: $id, type: $type, label: $label, properties: $properties,
                status: $status, privacy: $privacy, displayName: $displayName,
                createdAt: datetime(), updatedAt: datetime()})
RETURN ` + NODE_PROJECTION,

  getNode:
    `
MATCH (n:Node {caseId: $caseId, id: $id})
RETURN ` + NODE_PROJECTION,

  listNodes:
    `
MATCH (n:Node {caseId: $caseId})
WHERE ($type IS NULL OR n.type = $type) AND ($status IS NULL OR n.status = $status)
RETURN ` +
    NODE_PROJECTION +
    `
ORDER BY n.id`,

  /** Plain edits only; type, id, caseId and status are not changed here. */
  updateNode:
    `
MATCH (n:Node {caseId: $caseId, id: $id})
SET n.label = coalesce($label, n.label),
    n.properties = coalesce($properties, n.properties),
    n.displayName = coalesce($displayName, n.displayName),
    n.updatedAt = datetime()
RETURN ` + NODE_PROJECTION,

  /** Read current status and creator inside the write transaction, before deciding (ADR-018). */
  readNodeForStatusChange: `
MATCH (n:Node {caseId: $caseId, id: $id})
RETURN n.status AS status, coalesce(n.createdBy, 'investigator') AS createdBy`,

  /**
   * Human entity review (ADR-018 §1). Sets only `status`, `updatedAt` and `updatedBy`; seed*
   * fields, `statusRule`, `notes`, label and privacy are never written. The AuditEvent is created
   * in the same transaction. `WHERE n.status = $from` makes a concurrent change return 0 rows.
   */
  applyNodeStatusChange: `
MATCH (n:Node {caseId: $caseId, id: $id})
WHERE n.status = $from
SET n.status = $to, n.updatedAt = datetime(), n.updatedBy = $actorId
CREATE (n)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId, id: $auditId,
        action: 'node.status_change', targetKind: 'Node', targetId: $id,
        actorKind: $actorKind, actorId: $actorId, from: $from, to: $to, reason: $reason,
        at: datetime()})
RETURN ev {.id, .caseId, .action, .targetKind, .targetId, .actorKind, .actorId, .from, .to, .reason,
           at: toString(ev.at)} AS audit`,
} as const;

function parseProperties(raw: unknown): NodeProperties {
  if (typeof raw !== 'string' || raw === '') return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as NodeProperties) : {};
  } catch {
    return {};
  }
}

export function toWallNode(raw: unknown): WallNode {
  const n = raw as Record<string, unknown>;
  return {
    id: n.id as string,
    caseId: n.caseId as string,
    type: n.type as WallNode['type'],
    label: n.label as string,
    properties: parseProperties(n.properties),
    status: n.status as WallNode['status'],
    privacy: (n.privacy as WallNode['privacy'] | undefined) ?? null,
    createdAt: n.createdAt as string,
    updatedAt: n.updatedAt as string,
  };
}

export async function createNode(db: Db, input: CreateNodeInput): Promise<WallNode> {
  const v = parseInput(CreateNodeInput, input);
  const params = { ...v, id: v.id ?? uuidv7(), properties: JSON.stringify(v.properties) };
  try {
    return await executeWrite(db, async (tx) => {
      const res = await tx.run(NODE_CYPHER.createNode, params);
      const rec = res.records[0];
      if (!rec) throw new QueryError('NOT_FOUND', 'Case not found', { caseId: v.caseId });
      return toWallNode(rec.get('n'));
    });
  } catch (err) {
    if (isConstraintViolation(err)) {
      throw new QueryError('ALREADY_EXISTS', 'Node id already exists in this case', {
        id: params.id,
      });
    }
    throw err;
  }
}

const GetNodeInput = CaseScoped.extend({ id: EntityId });

export async function getNode(
  db: Db,
  input: z.input<typeof GetNodeInput>,
): Promise<WallNode | null> {
  const v = parseInput(GetNodeInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(NODE_CYPHER.getNode, v);
    const rec = res.records[0];
    return rec ? toWallNode(rec.get('n')) : null;
  });
}

const ListNodesInput = CaseScoped.extend({
  type: NodeType.nullable().default(null),
  status: LinkStatus.nullable().default(null),
});

export async function listNodes(
  db: Db,
  input: z.input<typeof ListNodesInput>,
): Promise<WallNode[]> {
  const v = parseInput(ListNodesInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(NODE_CYPHER.listNodes, v);
    return res.records.map((r) => toWallNode(r.get('n')));
  });
}

export async function updateNode(db: Db, input: UpdateNodeInput): Promise<WallNode> {
  const v = parseInput(UpdateNodeInput, input);
  const params = {
    caseId: v.caseId,
    id: v.id,
    label: v.label ?? null,
    properties: v.properties === undefined ? null : JSON.stringify(v.properties),
    displayName: v.displayName ?? null,
  };
  return executeWrite(db, async (tx) => {
    const res = await tx.run(NODE_CYPHER.updateNode, params);
    const rec = res.records[0];
    if (!rec) throw new QueryError('NOT_FOUND', 'Node not found', { id: v.id });
    return toWallNode(rec.get('n'));
  });
}

export interface NodeStatusChangeResult {
  node: WallNode;
  audit: AuditEvent;
}

/**
 * Change an entity's review status (ADR-018 §1). Enforces the shared status machine
 * (`evaluateNodeStatusTransition`): human actor only, no auto-confirm, `rejected` terminal. A
 * reason is required for `rejected` / `disputed` (validated by `ChangeNodeStatusInput`). The
 * status and an (:AuditEvent {action: 'node.status_change'}) are written in one transaction.
 */
export async function changeNodeStatus(
  db: Db,
  input: ChangeNodeStatusInput,
): Promise<NodeStatusChangeResult> {
  const v = parseInput(ChangeNodeStatusInput, input);
  return executeWrite(db, async (tx) => {
    const cur = await tx.run(NODE_CYPHER.readNodeForStatusChange, { caseId: v.caseId, id: v.id });
    const row = cur.records[0];
    if (!row) throw new QueryError('NOT_FOUND', 'Node not found', { id: v.id });
    const from = row.get('status') as LinkStatus;
    const createdBy = row.get('createdBy') as CreatedBy;

    const decision = evaluateNodeStatusTransition({
      from,
      to: v.to,
      createdBy,
      actor: v.actor,
      expectedFrom: v.expectedFrom,
    });
    if (!decision.ok) {
      throw new QueryError(decision.code, decision.message, { id: v.id, from, to: v.to });
    }

    const applied = await tx.run(NODE_CYPHER.applyNodeStatusChange, {
      caseId: v.caseId,
      id: v.id,
      from,
      to: v.to,
      actorKind: v.actor.kind,
      actorId: v.actor.id,
      reason: v.reason,
      auditId: uuidv7(),
    });
    const auditRec = applied.records[0];
    if (!auditRec) {
      throw new QueryError('STALE_STATUS', 'Node status changed concurrently', { id: v.id });
    }
    const after = await tx.run(NODE_CYPHER.getNode, { caseId: v.caseId, id: v.id });
    return {
      node: toWallNode(after.records[0]?.get('n')),
      audit: auditRec.get('audit') as AuditEvent,
    };
  });
}
