import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { ActorKind } from './relationships';

/**
 * `node.status_change` records a human review decision on an entity's status (ADR-018 §1), with
 * from / to status and the reason (required for rejected and disputed, ADR-018 §2).
 * `node.card_edit` records a human edit of a wall card's label or investigator notes
 * (ADR-017). Seed fields are never touched by it.
 * `seed.sign_off` records the ADR-002 sign-off for a seed import (written in the same transaction
 * as the confirmed rows). `seed.import_unsigned` records an import run with `--without-signoff`,
 * where confirmed links were downgraded to `suggested` (ADR-016).
 */
export const AUDIT_ACTIONS = [
  'link.status_change',
  'node.status_change',
  'node.card_edit',
  'seed.sign_off',
  'seed.import_unsigned',
] as const;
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
  targetKind: z.enum(['Assertion', 'Node', 'SeedImport', 'Case']),
  targetId: EntityId,
  actorKind: ActorKind,
  actorId: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string().nullable(),
  at: IsoDateTime,
});
export type AuditEvent = z.infer<typeof AuditEvent>;
