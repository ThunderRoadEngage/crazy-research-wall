import { z } from 'zod';

/**
 * Wall relationship vocabulary (ADR-003): the 85 approved types from
 * docs/seed-mapping/seed-mapping.md §2.1, plus the reserved, currently unused `KNOWS` and
 * `MENTIONED_IN` from CLAUDE.md. New types are added only by a later ADR.
 *
 * - `symmetric`: stored once in seed direction, queried undirected.
 * - `negative`: asserts that something is NOT connected; never projected into GDS.
 * - `analytic: false`: excluded from GDS projections by default (structural and negative types).
 */
export interface RelTypeAttributes {
  readonly symmetric: boolean;
  readonly negative: boolean;
  readonly analytic: boolean;
}

export const REL_TYPE_ATTRIBUTES = {
  ADVOCATED_FOR: { symmetric: false, negative: false, analytic: true },
  ANALYZED: { symmetric: false, negative: false, analytic: true },
  ASSESSED: { symmetric: false, negative: false, analytic: true },
  ASSOCIATED_WITH: { symmetric: false, negative: false, analytic: true },
  ATTRIBUTED_TO: { symmetric: false, negative: false, analytic: true },
  AUTHORED: { symmetric: false, negative: false, analytic: true },
  BELONGED_TO: { symmetric: false, negative: false, analytic: true },
  CARRIED: { symmetric: false, negative: false, analytic: true },
  CHILD_OF: { symmetric: false, negative: false, analytic: true },
  CITES: { symmetric: false, negative: false, analytic: true },
  COLLECTED: { symmetric: false, negative: false, analytic: true },
  COMMENTED_ON: { symmetric: false, negative: false, analytic: true },
  COMMUNICATED_WITH: { symmetric: true, negative: false, analytic: true },
  CONDUCTED: { symmetric: false, negative: false, analytic: true },
  CONFLICTS_WITH: { symmetric: true, negative: false, analytic: true },
  CONNECTS_TO: { symmetric: true, negative: false, analytic: true },
  DEDICATES: { symmetric: false, negative: false, analytic: true },
  DELAYED: { symmetric: false, negative: false, analytic: true },
  DELIVERED_TO: { symmetric: false, negative: false, analytic: true },
  DEPARTED_FROM: { symmetric: false, negative: false, analytic: true },
  DESIGNATED_BY: { symmetric: false, negative: false, analytic: true },
  DIED_AT: { symmetric: false, negative: false, analytic: true },
  DISCOVERED: { symmetric: false, negative: false, analytic: true },
  DOCUMENTS: { symmetric: false, negative: false, analytic: true },
  EMPLOYED_BY: { symmetric: false, negative: false, analytic: true },
  ENACTED: { symmetric: false, negative: false, analytic: true },
  ENACTED_BY: { symmetric: false, negative: false, analytic: true },
  ENDED: { symmetric: false, negative: false, analytic: true },
  FOUND_AT: { symmetric: false, negative: false, analytic: true },
  FOUND_DURING: { symmetric: false, negative: false, analytic: true },
  HEADED_TOWARD: { symmetric: false, negative: false, analytic: true },
  HELD_CUSTODY_OF: { symmetric: false, negative: false, analytic: true },
  HONORED: { symmetric: false, negative: false, analytic: true },
  IDENTIFIED_AREA_NEAR: { symmetric: false, negative: false, analytic: true },
  IDENTIFIED_AS: { symmetric: false, negative: false, analytic: true },
  INJURED_IN: { symmetric: false, negative: false, analytic: true },
  INTERVIEWED: { symmetric: false, negative: false, analytic: true },
  INVESTIGATED: { symmetric: false, negative: false, analytic: true },
  INVOLVED_IN: { symmetric: false, negative: false, analytic: true },
  IN_CARE_OF: { symmetric: false, negative: false, analytic: true },
  ISSUED: { symmetric: false, negative: false, analytic: true },
  LEADS: { symmetric: false, negative: false, analytic: true },
  LEGAL_ACTION_AGAINST: { symmetric: false, negative: false, analytic: true },
  LOCATED_IN: { symmetric: false, negative: false, analytic: true },
  MARKED: { symmetric: false, negative: false, analytic: true },
  MEMBER_OF: { symmetric: false, negative: false, analytic: true },
  NEAR: { symmetric: true, negative: false, analytic: true },
  NOT_BELONGING_TO: { symmetric: false, negative: true, analytic: false },
  NOT_RECOVERED_IN: { symmetric: false, negative: true, analytic: false },
  OCCURRED_AT: { symmetric: false, negative: false, analytic: true },
  OPERATED: { symmetric: false, negative: false, analytic: true },
  ORDERED: { symmetric: false, negative: false, analytic: true },
  ORGANIZED: { symmetric: false, negative: false, analytic: true },
  ORIGINALLY_PLANNED_FOR: { symmetric: false, negative: false, analytic: true },
  OWNED: { symmetric: false, negative: false, analytic: true },
  PARTICIPATED_IN: { symmetric: false, negative: false, analytic: true },
  PART_OF: { symmetric: false, negative: false, analytic: false },
  PROCLAIMED: { symmetric: false, negative: false, analytic: true },
  PRODUCED: { symmetric: false, negative: false, analytic: true },
  PUBLISHED: { symmetric: false, negative: false, analytic: true },
  RECEIVED: { symmetric: false, negative: false, analytic: true },
  RECORDED: { symmetric: false, negative: false, analytic: true },
  REPORTED: { symmetric: false, negative: false, analytic: true },
  REQUESTED: { symmetric: false, negative: false, analytic: true },
  REQUIRES: { symmetric: false, negative: false, analytic: true },
  RESIDED_IN: { symmetric: false, negative: false, analytic: true },
  RESPONSIBLE_FOR: { symmetric: false, negative: false, analytic: true },
  RESTRICTED: { symmetric: false, negative: false, analytic: true },
  REVIEWED: { symmetric: false, negative: false, analytic: true },
  SAW: { symmetric: false, negative: false, analytic: true },
  SEARCHED: { symmetric: false, negative: false, analytic: true },
  SEEN_AT: { symmetric: false, negative: false, analytic: true },
  SEEN_WITH: { symmetric: false, negative: false, analytic: true },
  SENT: { symmetric: false, negative: false, analytic: true },
  SENT_TO: { symmetric: false, negative: false, analytic: true },
  SIBLING_OF: { symmetric: true, negative: false, analytic: true },
  SIGNED: { symmetric: false, negative: false, analytic: true },
  SPOKESPERSON_FOR: { symmetric: false, negative: false, analytic: true },
  SPOKE_AT: { symmetric: false, negative: false, analytic: true },
  SPONSORED: { symmetric: false, negative: false, analytic: true },
  SPOUSE_OF: { symmetric: true, negative: false, analytic: true },
  STARTED: { symmetric: false, negative: false, analytic: true },
  SUBJECT_OF: { symmetric: false, negative: false, analytic: true },
  VISITED: { symmetric: false, negative: false, analytic: true },
  WITNESS_TO: { symmetric: false, negative: false, analytic: true },
  KNOWS: { symmetric: true, negative: false, analytic: true },
  MENTIONED_IN: { symmetric: false, negative: false, analytic: true },
} as const satisfies Record<string, RelTypeAttributes>;

export type RelType = keyof typeof REL_TYPE_ATTRIBUTES;
export const REL_TYPES = Object.keys(REL_TYPE_ATTRIBUTES) as [RelType, ...RelType[]];
export const RelType = z.enum(REL_TYPES);

/**
 * Schema relationship labels that must never appear as a `RELATED_TO.type` value (ADR-003 §4).
 */
export const RESERVED_SCHEMA_LABELS = [
  'RELATED_TO',
  'CONTRADICTS',
  'SUPPORTED_BY',
  'LINK_FROM',
  'LINK_TO',
  'CONCERNS',
  'RESOLVES',
  'NARROWS',
  'SIGNED_OFF',
  'CITES_DOCUMENT',
  'PART_OF_CASE',
] as const;

/** Types excluded from GDS projections by default: `analytic: false` (ADR-003 §5). */
export const NON_ANALYTIC_REL_TYPES: readonly RelType[] = REL_TYPES.filter(
  (t) => !REL_TYPE_ATTRIBUTES[t].analytic,
);
