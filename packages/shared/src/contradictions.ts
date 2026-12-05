import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { ContradictionState } from './status';

export const ContradictionPair = z.object({
  id: z.string(),
  a: EntityId,
  b: EntityId,
  aspect: z.string().nullable(),
  pairState: ContradictionState,
  withdrawnReason: z.string().nullable(),
  aExcluded: z.boolean(),
  bExcluded: z.boolean(),
});
export type ContradictionPair = z.infer<typeof ContradictionPair>;

export const ContradictionConcern = z.object({
  id: EntityId,
  kind: z.string(),
  label: z.string().nullable(),
});
export type ContradictionConcern = z.infer<typeof ContradictionConcern>;

/**
 * Contradiction topic (ADR-006, ADR-013). Never hidden: unresolved first, then narrowed, resolved
 * and withdrawn last.
 */
export const Contradiction = z.object({
  id: EntityId,
  caseId: CaseId,
  title: z.string(),
  state: ContradictionState,
  seedStatusLabel: z.string().nullable(),
  resolutionNote: z.string().nullable(),
  gaps: z.string().nullable(),
  withdrawnReason: z.string().nullable(),
  withdrawnLabel: z.string().nullable(),
  createdAt: IsoDateTime.nullable(),
  concerns: z.array(ContradictionConcern),
  pairs: z.array(ContradictionPair),
  settledBy: z.array(z.string()),
});
export type Contradiction = z.infer<typeof Contradiction>;

/**
 * New topics recorded on the wall start `unresolved`. Other states are reached only by audited
 * human transitions or a signed-off import (ADR-002, ADR-006), which are out of scope here.
 */
export const CreateContradictionInput = z.object({
  caseId: CaseId,
  id: EntityId.optional(),
  title: z.string().min(1).max(500),
  gaps: z.string().max(5000).nullable().default(null),
  createdBy: z.string().min(1).max(200),
});
export type CreateContradictionInput = z.input<typeof CreateContradictionInput>;
