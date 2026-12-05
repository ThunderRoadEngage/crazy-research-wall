import { CaseId } from '@crw/shared';
import type { ZodTypeAny, z } from 'zod';

export type QueryErrorCode =
  | 'CASE_ID_REQUIRED'
  | 'VALIDATION_FAILED'
  | 'NOT_FOUND'
  | 'ALREADY_EXISTS'
  | 'EXCLUDED_SOURCE'
  | 'RESTRICTED_SOURCE'
  | 'EXCLUDED_STUB'
  | 'NO_OP_TRANSITION'
  | 'INVALID_TRANSITION'
  | 'HUMAN_ACTOR_REQUIRED'
  | 'STALE_STATUS'
  | 'SIGN_OFF_REQUIRED'
  | 'REJECTED_NOT_ALLOWED'
  | 'IMPORT_INCOMPLETE';

/**
 * Structured error from the query layer. Maps onto the API error body (`code`, `message`,
 * `details`). Messages carry ids and codes only, never evidence text or personal data.
 */
export class QueryError extends Error {
  override readonly name = 'QueryError';
  constructor(
    readonly code: QueryErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/**
 * Fail closed on a missing or malformed caseId. Called first by every named query, before any
 * session is opened.
 */
export function requireCaseId(caseId: unknown): string {
  const parsed = CaseId.safeParse(caseId);
  if (!parsed.success) {
    throw new QueryError('CASE_ID_REQUIRED', 'A valid caseId is required', {
      issues: parsed.error.issues.map((i) => i.message),
    });
  }
  return parsed.data;
}

/** Parse input with a zod schema after checking caseId, mapping failures to VALIDATION_FAILED. */
export function parseInput<S extends ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  requireCaseId((input as { caseId?: unknown } | null | undefined)?.caseId);
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new QueryError('VALIDATION_FAILED', 'Invalid input', {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return parsed.data;
}

/** True when `err` is a Neo4j uniqueness-constraint violation. */
export function isConstraintViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === 'Neo.ClientError.Schema.ConstraintValidationFailed'
  );
}
