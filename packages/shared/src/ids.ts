import { z } from 'zod';

/**
 * Public case key, e.g. `atadero-1999`. `:Case` is the isolation boundary; every query is
 * scoped by it, so it is validated strictly (lowercase slug, no whitespace).
 */
export const CaseId = z
  .string()
  .min(1, 'caseId is required')
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'caseId must be a lowercase slug such as atadero-1999');
export type CaseId = z.infer<typeof CaseId>;

/**
 * Id of a Node, Assertion, Evidence, Contradiction or Media inside a case. Seed ids are kept
 * verbatim (`P001`, `R001`, `EV001`); wall-created ids are UUIDv7 (ADR-001 §5). Unique per
 * `(caseId, id)`, never globally.
 */
export const EntityId = z
  .string()
  .min(1, 'id is required')
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9:._-]*$/, 'id contains unsupported characters');
export type EntityId = z.infer<typeof EntityId>;

/** ISO-8601 timestamp string as returned by the API (Neo4j `datetime()` rendered with toString). */
export const IsoDateTime = z.string().min(1);
export type IsoDateTime = z.infer<typeof IsoDateTime>;

/** 0.0 to 1.0 inclusive: link `confidence` and Evidence `reliability` (kept separate, ADR-010). */
export const UnitInterval = z.number().min(0).max(1);
