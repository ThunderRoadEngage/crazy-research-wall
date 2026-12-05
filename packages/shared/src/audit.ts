import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { ActorKind } from './relationships';

export const AUDIT_ACTIONS = ['link.status_change'] as const;
export const AuditAction = z.enum(AUDIT_ACTIONS);
export type AuditAction = z.infer<typeof AuditAction>;

/**
 * Audit record, written in the same transaction as the change it records. Holds ids and
 * states only, never evidence text or personal data.
 */
export const AuditEvent = z.object({
  id: EntityId,
  caseId: CaseId,
  action: AuditAction,
  targetKind: z.literal('Assertion'),
  targetId: EntityId,
  actorKind: ActorKind,
  actorId: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string().nullable(),
  at: IsoDateTime,
});
export type AuditEvent = z.infer<typeof AuditEvent>;
