import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { LinkStatus } from './status';

// ---------------------------------------------------------------------------------------------
// Case
// ---------------------------------------------------------------------------------------------

export const Case = z.object({
  caseId: CaseId,
  title: z.string().min(1).max(300),
  /** Free text until an ADR fixes a case status vocabulary (see PR open questions). */
  status: z.string().min(1).max(40),
  summary: z.string().max(10_000).nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Case = z.infer<typeof Case>;

export const CreateCaseInput = z.object({
  caseId: CaseId,
  title: z.string().min(1).max(300),
  status: z.string().min(1).max(40).default('open'),
  summary: z.string().max(10_000).nullable().default(null),
});
export type CreateCaseInput = z.input<typeof CreateCaseInput>;

// ---------------------------------------------------------------------------------------------
// Node (generic entity)
// ---------------------------------------------------------------------------------------------

/**
 * Entity kinds. These are the seven kinds in the frozen Atadero seed (seed `Object` maps to
 * `Item`, ADR-004). Extend only when needed, and document it in docs/DECISIONS.md.
 */
export const NODE_TYPES = [
  'Person',
  'Location',
  'Vehicle',
  'Organization',
  'Event',
  'Document',
  'Item',
] as const;
export const NodeType = z.enum(NODE_TYPES);
export type NodeType = z.infer<typeof NodeType>;

/** ADR-009: private witnesses are shown by role, not by name, by default. */
export const NODE_PRIVACY = ['private_witness', 'public_role_only'] as const;
export const NodePrivacy = z.enum(NODE_PRIVACY);
export type NodePrivacy = z.infer<typeof NodePrivacy>;

/**
 * Extra attributes. Neo4j cannot store a map as a property, so this is serialized to a JSON
 * string in the database and parsed back by the query layer. Values are display-only, not
 * sourced claims.
 */
export const NodeProperties = z.record(z.string(), z.unknown());
export type NodeProperties = z.infer<typeof NodeProperties>;

/**
 * A Node as returned by default reads. `label` is already the role-first display name for
 * private witnesses; `legalName` is never part of a default read (ADR-009).
 */
export const WallNode = z.object({
  id: EntityId,
  caseId: CaseId,
  type: NodeType,
  label: z.string(),
  properties: NodeProperties,
  status: LinkStatus,
  privacy: NodePrivacy.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type WallNode = z.infer<typeof WallNode>;

export const CreateNodeInput = z
  .object({
    caseId: CaseId,
    /** Omit to get a new UUIDv7. */
    id: EntityId.optional(),
    type: NodeType,
    label: z.string().min(1).max(300),
    properties: NodeProperties.default({}),
    /** New wall entities start as `suggested` unless an investigator states otherwise. */
    status: LinkStatus.exclude(['rejected']).default('suggested'),
    privacy: NodePrivacy.nullable().default(null),
    /** Role-first title (ADR-009). Required for private witnesses. */
    displayName: z.string().min(1).max(300).nullable().default(null),
  })
  .superRefine((v, ctx) => {
    if (v.privacy === 'private_witness' && !v.displayName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['displayName'],
        message: 'private witnesses need a role-first displayName (ADR-009)',
      });
    }
  });
export type CreateNodeInput = z.input<typeof CreateNodeInput>;

/**
 * Editable node fields. `type`, `id` and `caseId` are immutable; `status` changes and legal-name
 * reveal are separate, audited actions and are not part of a plain update.
 */
export const UpdateNodeInput = z
  .object({
    caseId: CaseId,
    id: EntityId,
    label: z.string().min(1).max(300).optional(),
    properties: NodeProperties.optional(),
    displayName: z.string().min(1).max(300).optional(),
  })
  .refine(
    (v) => v.label !== undefined || v.properties !== undefined || v.displayName !== undefined,
    { message: 'nothing to update' },
  );
export type UpdateNodeInput = z.input<typeof UpdateNodeInput>;
