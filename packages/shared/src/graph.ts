import { z } from 'zod';
import { CaseId, EntityId, UnitInterval } from './ids';
import { NodePrivacy, NodeType } from './entities';
import { CreatedBy, LinkStatus } from './status';
import { RelType } from './vocabulary';

/**
 * Wall graph payload. Library-agnostic on purpose (ADR-014): plain nodes and edges with no
 * React Flow, Cytoscape or Sigma fields (no positions, handles or styles).
 */

/** ADR-006 §6: only `unresolved` or `narrowed` topics badge, and only what they CONCERN. */
export const ContestedBadge = z.object({
  state: z.enum(['unresolved', 'narrowed']),
  contradictionIds: z.array(EntityId),
});
export type ContestedBadge = z.infer<typeof ContestedBadge>;

export const GraphNode = z.object({
  id: EntityId,
  type: NodeType,
  /** Role-first for private witnesses (ADR-009); legal names are never in the default payload. */
  label: z.string(),
  status: LinkStatus,
  privacy: NodePrivacy.nullable(),
  evidenceCount: z.number().int().min(0),
  contested: ContestedBadge.nullable(),
});
export type GraphNode = z.infer<typeof GraphNode>;

export const GraphEdge = z.object({
  /** Same id as the `:Assertion` (ADR-001). */
  id: EntityId,
  source: EntityId,
  target: EntityId,
  type: RelType,
  qualifier: z.string().nullable(),
  status: LinkStatus,
  confidence: UnitInterval.nullable(),
  createdBy: CreatedBy,
  evidenceCount: z.number().int().min(0),
  /** True when the link is confirmed but has no usable Evidence: a gap the UI must surface. */
  unsourced: z.boolean(),
  contested: ContestedBadge.nullable(),
});
export type GraphEdge = z.infer<typeof GraphEdge>;

export const GraphPayload = z.object({
  caseId: CaseId,
  nodes: z.array(GraphNode),
  edges: z.array(GraphEdge),
});
export type GraphPayload = z.infer<typeof GraphPayload>;

export const GetGraphInput = z.object({
  caseId: CaseId,
  /** Defaults to every status: rejected and disputed links are retained for audit. */
  statuses: z.array(LinkStatus).min(1).optional(),
});
export type GetGraphInput = z.input<typeof GetGraphInput>;
