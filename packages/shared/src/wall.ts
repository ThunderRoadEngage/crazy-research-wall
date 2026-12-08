import { z } from 'zod';
import { NodePrivacy, NodeType } from './entities';
import { Evidence } from './evidence';
import { CaseId, EntityId, IsoDateTime } from './ids';
import { ContradictionState, LinkStatus } from './status';
import { Relationship } from './relationships';

/**
 * Wall DTOs for the first React Flow wall (CLAUDE.md "Start here" steps 5 and 6, ADR-014,
 * ADR-017). Library-agnostic: no React Flow fields. The {nodes, edges} graph payload itself is
 * `GraphPayload` in ./graph and is unchanged; layout and detail views are separate reads.
 */

// ---------------------------------------------------------------------------------------------
// Actor for hand edits (no auth yet)
// ---------------------------------------------------------------------------------------------

/**
 * Who is making a hand edit. There is no authentication yet, so writes carry an explicit,
 * self-declared actor name. It is recorded on every write and audit event. Real auth is future
 * work (see apps/api/README.md); until then the actor is a label, not a security boundary.
 */
export const ActorName = z
  .string()
  .trim()
  .min(1, 'actor is required')
  .max(200)
  .regex(/^[^\r\n\t]+$/, 'actor must be a single line');
export type ActorName = z.infer<typeof ActorName>;

// ---------------------------------------------------------------------------------------------
// Layout (ADR-017): one saved card position per (caseId, nodeId); view state, not a claim.
// ---------------------------------------------------------------------------------------------

/** Wall coordinates are bounded so a bad client cannot store absurd values. */
const Coord = z.number().finite().min(-1_000_000).max(1_000_000);

export const WallPosition = z.object({
  nodeId: EntityId,
  x: Coord,
  y: Coord,
  pinned: z.boolean(),
});
export type WallPosition = z.infer<typeof WallPosition>;

export const WallLayout = z.object({
  caseId: CaseId,
  positions: z.array(
    WallPosition.extend({ updatedAt: IsoDateTime.nullable(), updatedBy: z.string().nullable() }),
  ),
});
export type WallLayout = z.infer<typeof WallLayout>;

export const SavePositionsInput = z.object({
  caseId: CaseId,
  actor: ActorName,
  positions: z
    .array(
      z.object({
        nodeId: EntityId,
        x: Coord,
        y: Coord,
        /** Omit to keep the stored pin state (false for a first save). */
        pinned: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(2000),
});
export type SavePositionsInput = z.input<typeof SavePositionsInput>;

// ---------------------------------------------------------------------------------------------
// Card edits (ADR-017): label and investigator notes, human-only, audited.
// ---------------------------------------------------------------------------------------------

export const EditNodeCardInput = z
  .object({
    caseId: CaseId,
    id: EntityId,
    actor: ActorName,
    label: z.string().trim().min(1).max(300).optional(),
    /** Investigator notes; separate from the seed `notes` copy, which is never edited. */
    notes: z.string().max(10_000).optional(),
    reason: z.string().max(2000).nullable().default(null),
  })
  .refine((v) => v.label !== undefined || v.notes !== undefined, {
    message: 'nothing to update: give label and/or notes',
  });
export type EditNodeCardInput = z.input<typeof EditNodeCardInput>;

// ---------------------------------------------------------------------------------------------
// Detail views
// ---------------------------------------------------------------------------------------------

export const EntityRef = z.object({
  id: EntityId,
  type: NodeType,
  /** Role-first for private witnesses (ADR-009). */
  label: z.string(),
});
export type EntityRef = z.infer<typeof EntityRef>;

export const SectionRef = z.object({
  id: EntityId,
  label: z.string().nullable(),
  pages: z.array(z.number().int()).nullable(),
});
export type SectionRef = z.infer<typeof SectionRef>;

/** Evidence row plus the ADR-007 document / section citations and source access fields. */
export const EvidenceDetail = Evidence.extend({
  sourceRef: z.string().nullable(),
  sourceAccess: z.string().nullable(),
  sourceNote: z.string().nullable(),
  sourceDateRaw: z.string().nullable(),
  isbn: z.string().nullable(),
  document: SectionRef.nullable(),
  sections: z.array(SectionRef),
});
export type EvidenceDetail = z.infer<typeof EvidenceDetail>;

export const ContradictionRef = z.object({
  id: EntityId,
  title: z.string(),
  state: ContradictionState,
  withdrawnLabel: z.string().nullable(),
});
export type ContradictionRef = z.infer<typeof ContradictionRef>;

/**
 * Media metadata only (ADR-008). Files are never served by the wall API in this step, and
 * sensitive media never has a thumbnail; `thumbnailUrl` is always null for it.
 */
export const MediaMeta = z.object({
  id: EntityId,
  relation: z.string(),
  caption: z.string().nullable(),
  sensitive: z.boolean(),
  displayDefault: z.enum(['hidden', 'shown']),
  sensitivityReason: z.string().nullable(),
  contentNote: z.string().nullable(),
  fileMissing: z.boolean(),
  thumbnailUrl: z.null(),
});
export type MediaMeta = z.infer<typeof MediaMeta>;

export const IncidentLink = z.object({
  id: EntityId,
  type: z.string(),
  qualifier: z.string().nullable(),
  status: LinkStatus,
  direction: z.enum(['out', 'in']),
  other: EntityRef,
});
export type IncidentLink = z.infer<typeof IncidentLink>;

/** ADR-010: noisy-OR over distinct independence groups, best reliability per group. */
export const Corroboration = z.object({
  independentSources: z.number().int().min(0),
  score: z.number().min(0).max(1),
  groups: z.array(z.object({ group: z.string(), bestReliability: z.number(), rows: z.number() })),
});
export type Corroboration = z.infer<typeof Corroboration>;

export const SeedInfo = z.record(z.string(), z.unknown());
export type SeedInfo = z.infer<typeof SeedInfo>;

/**
 * One row of a detail panel's history (links and entities). `reason` is null on older rows and on
 * confirm / card edits without one; rejected and disputed changes always carry one (ADR-018 §2).
 * For `node.card_edit`, `from` / `to` hold the label only, never notes text (ADR-017 §4).
 */
export const AuditEntry = z.object({
  id: z.string(),
  action: z.string(),
  actorKind: z.string(),
  actorId: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string().nullable(),
  at: IsoDateTime,
});
export type AuditEntry = z.infer<typeof AuditEntry>;

/** Kept for existing imports; same shape as `AuditEntry`. */
export const LinkAuditEntry = AuditEntry;
export type LinkAuditEntry = AuditEntry;

/**
 * Node detail. Never carries `legalName` or a hashed seed name (ADR-009): private witnesses show
 * their role-first label; officials and responders show by name (ADR-016 §7).
 */
export const NodeDetail = z.object({
  caseId: CaseId,
  node: z.object({
    id: EntityId,
    type: NodeType,
    label: z.string(),
    status: LinkStatus,
    privacy: NodePrivacy.nullable(),
    privacyBasis: z.string().nullable(),
    aliases: z.array(z.object({ alias: z.string(), kind: z.string().nullable() })),
    properties: z.record(z.string(), z.unknown()),
    seedNotes: z.string().nullable(),
    investigatorNotes: z.string().nullable(),
    /** The label before the first hand edit (null if never edited). */
    originalLabel: z.string().nullable(),
    seed: SeedInfo,
    createdAt: IsoDateTime.nullable(),
    updatedAt: IsoDateTime.nullable(),
    updatedBy: z.string().nullable(),
  }),
  evidence: z.array(EvidenceDetail),
  corroboration: Corroboration,
  documents: z.array(SectionRef),
  contradictions: z.array(ContradictionRef),
  media: z.array(MediaMeta),
  links: z.array(IncidentLink),
  /** Status changes and card edits on this entity, newest first (ADR-017, ADR-018). */
  audit: z.array(AuditEntry),
});
export type NodeDetail = z.infer<typeof NodeDetail>;

export const LinkDetail = z.object({
  caseId: CaseId,
  link: Relationship.extend({ unsourced: z.boolean() }),
  source: EntityRef,
  target: EntityRef,
  seed: SeedInfo,
  evidence: z.array(EvidenceDetail),
  corroboration: Corroboration,
  documents: z.array(SectionRef),
  contradictions: z.array(ContradictionRef),
  audit: z.array(AuditEntry),
});
export type LinkDetail = z.infer<typeof LinkDetail>;

/** Short evidence summary used by the contradictions panel to describe each pair's sides. */
export const EvidenceSummary = z.object({
  id: EntityId,
  claim: z.string().nullable(),
  sourceTitle: z.string().nullable(),
  sourceKey: z.string().nullable(),
  independenceGroup: z.string().nullable(),
  reliability: z.number().nullable(),
  locatorRaw: z.string().nullable(),
  excluded: z.boolean(),
  exclusionLabel: z.string().nullable(),
});
export type EvidenceSummary = z.infer<typeof EvidenceSummary>;
