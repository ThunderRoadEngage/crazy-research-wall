import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { ActorKind } from './relationships';

/**
 * `seed.sign_off` records the ADR-002 sign-off for a seed import (written in the same transaction
 * as the confirmed rows). `seed.import_unsigned` records an import run with `--without-signoff`,
 * where confirmed rows were downgraded to `suggested` (proposed ADR-016).
 */
export const AUDIT_ACTIONS = [
  'link.status_change',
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
  targetKind: z.enum(['Assertion', 'SeedImport', 'Case']),
  targetId: EntityId,
  actorKind: ActorKind,
  actorId: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string().nullable(),
  at: IsoDateTime,
});
export type AuditEvent = z.infer<typeof AuditEvent>;
