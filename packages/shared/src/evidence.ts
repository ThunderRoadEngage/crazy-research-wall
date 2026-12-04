import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime, UnitInterval } from './ids';

/** `source_type` values in the frozen Atadero seed (seed-mapping.md "Seed at a glance"). */
export const SOURCE_TYPES = ['official', 'news', 'research', 'book', 'other'] as const;
export const SourceType = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof SourceType>;

/**
 * A sourced claim or artifact. Append-only (ADR-005): never edited in place. Supersede with a
 * new row linked by `REVISION_OF`.
 */
export const Evidence = z.object({
  id: EntityId,
  caseId: CaseId,
  claim: z.string(),
  sourceTitle: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  sourceDate: z.string().nullable(),
  sourceType: SourceType.nullable(),
  reliability: UnitInterval,
  /** ADR-010: corroboration counts distinct independence groups, not rows. */
  sourceKey: z.string().nullable(),
  independenceGroup: z.string().nullable(),
  /** ADR-007 page locators. */
  locatorDocumentId: z.string().nullable(),
  locatorPages: z.array(z.number().int()).nullable(),
  locatorScanPages: z.array(z.number().int()).nullable(),
  locatorRaw: z.string().nullable(),
  /** ADR-012: excluded stubs exist only as endpoints of withdrawn pairs. */
  excluded: z.boolean(),
  /** Id of the row this one revises, if any (ADR-005). */
  revisionOf: EntityId.nullable(),
  createdBy: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type Evidence = z.infer<typeof Evidence>;

const evidenceFields = {
  caseId: CaseId,
  /** Omit to get a new UUIDv7. */
  id: EntityId.optional(),
  claim: z.string().min(1).max(20_000),
  sourceTitle: z.string().min(1).max(500).nullable().default(null),
  sourceUrl: z.string().min(1).max(2000).nullable().default(null),
  sourceDate: z.string().min(1).max(100).nullable().default(null),
  sourceType: SourceType.nullable().default(null),
  reliability: UnitInterval,
  sourceKey: z.string().min(1).max(100).nullable().default(null),
  independenceGroup: z.string().min(1).max(100).nullable().default(null),
  locatorDocumentId: EntityId.nullable().default(null),
  locatorPages: z.array(z.number().int().min(0)).nullable().default(null),
  locatorScanPages: z.array(z.number().int().min(0)).nullable().default(null),
  locatorRaw: z.string().max(500).nullable().default(null),
  /** Actor id of whoever recorded the row. */
  createdBy: z.string().min(1).max(200),
};

export const CreateEvidenceInput = z.object(evidenceFields);
export type CreateEvidenceInput = z.input<typeof CreateEvidenceInput>;

export const ReviseEvidenceInput = z.object({
  ...evidenceFields,
  /** The earlier row being superseded. It is left untouched. */
  revisesId: EntityId,
  reason: z.string().min(1).max(2000),
});
export type ReviseEvidenceInput = z.input<typeof ReviseEvidenceInput>;

export const SUPPORT_TARGET_KINDS = ['Assertion', 'Node'] as const;
export const SupportTargetKind = z.enum(SUPPORT_TARGET_KINDS);
export type SupportTargetKind = z.infer<typeof SupportTargetKind>;

export const AttachEvidenceInput = z.object({
  caseId: CaseId,
  evidenceId: EntityId,
  /** `Assertion` for relationship-level support (ADR-001), `Node` for entity-level support. */
  targetKind: SupportTargetKind,
  targetId: EntityId,
  createdBy: z.string().min(1).max(200),
});
export type AttachEvidenceInput = z.input<typeof AttachEvidenceInput>;
