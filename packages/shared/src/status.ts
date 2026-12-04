import { z } from 'zod';

/**
 * Link status (CLAUDE.md, ADR-002). `rejected` is set only by a human after import;
 * AI and analytics output always starts as `suggested`.
 */
export const LINK_STATUSES = ['suggested', 'confirmed', 'disputed', 'rejected'] as const;
export const LinkStatus = z.enum(LINK_STATUSES);
export type LinkStatus = z.infer<typeof LinkStatus>;

/** Who created a link (CLAUDE.md). */
export const CREATED_BY = ['investigator', 'ai', 'analytics'] as const;
export const CreatedBy = z.enum(CREATED_BY);
export type CreatedBy = z.infer<typeof CreatedBy>;

/** Contradiction topic `state` and pair `pairState` (ADR-006, amended by ADR-013). */
export const CONTRADICTION_STATES = ['unresolved', 'narrowed', 'resolved', 'withdrawn'] as const;
export const ContradictionState = z.enum(CONTRADICTION_STATES);
export type ContradictionState = z.infer<typeof ContradictionState>;
