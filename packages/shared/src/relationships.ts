import { z } from 'zod';
import { CaseId, EntityId, IsoDateTime, UnitInterval } from './ids';
import { CreatedBy, LinkStatus } from './status';
import { RelType } from './vocabulary';

/**
 * Suggestion provenance (CLAUDE.md hard rule). AI suggestions record model, prompt version,
 * score and timestamp; analytics suggestions also record algorithm and run id.
 */
export const Provenance = z.object({
  model: z.string().min(1).max(200).nullable().default(null),
  promptVersion: z.string().min(1).max(200).nullable().default(null),
  algorithm: z.string().min(1).max(200).nullable().default(null),
  runId: z.string().min(1).max(200).nullable().default(null),
  /** Algorithm parameters, stored as a JSON string in the database. */
  parameters: z.record(z.string(), z.unknown()).nullable().default(null),
  score: z.number().nullable().default(null),
  suggestedAt: IsoDateTime.nullable().default(null),
});
export type Provenance = z.infer<typeof Provenance>;

/**
 * A wall link. The `:Assertion` is the system of record; `:RELATED_TO` is a synced copy with the
 * same `id` (ADR-001). Endpoints are immutable.
 */
export const Relationship = z.object({
  id: EntityId,
  caseId: CaseId,
  fromId: EntityId,
  toId: EntityId,
  type: RelType,
  qualifier: z.string().nullable(),
  status: LinkStatus,
  confidence: UnitInterval.nullable(),
  createdBy: CreatedBy,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  provenance: Provenance.nullable(),
  /** Count of usable (non-excluded) supporting Evidence. 0 on a confirmed link is a gap to surface. */
  evidenceCount: z.number().int().min(0),
});
export type Relationship = z.infer<typeof Relationship>;

/** ADR-003: short snake_case token, or empty. */
export const Qualifier = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(?:_[a-z0-9]+)*$/, 'qualifier must be snake_case');

export const CreateRelationshipInput = z
  .object({
    caseId: CaseId,
    /** Omit to get a new UUIDv7. */
    id: EntityId.optional(),
    fromId: EntityId,
    toId: EntityId,
    type: RelType,
    qualifier: Qualifier.nullable().default(null),
    status: LinkStatus.default('suggested'),
    confidence: UnitInterval.nullable().default(null),
    createdBy: CreatedBy,
    provenance: Provenance.nullable().default(null),
  })
  .superRefine((v, ctx) => {
    if (v.fromId === v.toId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toId'],
        message: 'self-links are not allowed',
      });
    }
    if (v.createdBy === 'investigator') {
      if (v.status === 'rejected') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['status'],
          message: 'a link cannot be created as rejected',
        });
      }
      return;
    }
    // AI and analytics output starts as `suggested` only, with full provenance.
    if (v.status !== 'suggested') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['status'],
        message: v.createdBy + ' links must start as suggested',
      });
    }
    const p = v.provenance;
    const need: (keyof Provenance)[] =
      v.createdBy === 'ai'
        ? ['model', 'promptVersion', 'score', 'suggestedAt']
        : ['algorithm', 'runId', 'score', 'suggestedAt'];
    for (const key of need) {
      if (!p || p[key] === null || p[key] === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['provenance', key],
          message: 'provenance.' + key + ' is required for ' + v.createdBy + ' suggestions',
        });
      }
    }
  });
export type CreateRelationshipInput = z.input<typeof CreateRelationshipInput>;

/** Who performs an action. Only `human` actors may change a link's status. */
export const ACTOR_KINDS = ['human', 'ai', 'analytics'] as const;
export const ActorKind = z.enum(ACTOR_KINDS);
export type ActorKind = z.infer<typeof ActorKind>;

export const Actor = z.object({
  kind: ActorKind,
  /** Stable id of the person or process (e.g. a username, model id, or run id). */
  id: z.string().min(1).max(200),
});
export type Actor = z.infer<typeof Actor>;

export const ChangeLinkStatusInput = z.object({
  caseId: CaseId,
  id: EntityId,
  to: LinkStatus,
  actor: Actor,
  /** Optimistic check: if given, the change fails with STALE_STATUS when the current status differs. */
  expectedFrom: LinkStatus.optional(),
  reason: z.string().max(2000).nullable().default(null),
});
export type ChangeLinkStatusInput = z.input<typeof ChangeLinkStatusInput>;
