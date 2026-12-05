import { QueryError, type QueryErrorCode } from '@crw/cypher';
import type { ApiError } from '@crw/shared';
import type { ZodTypeAny, z } from 'zod';

/** An error with an HTTP status and the structured body (`code`, `message`, `details`). */
export class HttpError extends Error {
  override readonly name = 'HttpError';
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  body(): ApiError {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

const QUERY_ERROR_STATUS: Record<QueryErrorCode, number> = {
  CASE_ID_REQUIRED: 400,
  VALIDATION_FAILED: 400,
  NOT_FOUND: 404,
  ALREADY_EXISTS: 409,
  EXCLUDED_SOURCE: 422,
  RESTRICTED_SOURCE: 422,
  EXCLUDED_STUB: 422,
  NO_OP_TRANSITION: 409,
  INVALID_TRANSITION: 409,
  HUMAN_ACTOR_REQUIRED: 403,
  STALE_STATUS: 409,
  SIGN_OFF_REQUIRED: 422,
  REJECTED_NOT_ALLOWED: 403,
  IMPORT_INCOMPLETE: 500,
};

/** Map a query-layer error onto an HTTP error; anything else is left for the 500 handler. */
export function toHttpError(err: unknown): HttpError | null {
  if (err instanceof HttpError) return err;
  if (err instanceof QueryError) {
    return new HttpError(QUERY_ERROR_STATUS[err.code] ?? 400, err.code, err.message, err.details);
  }
  return null;
}

/** Validate route params / query / body with zod, failing with a structured 400. */
export function parseOr400<S extends ZodTypeAny>(
  schema: S,
  value: unknown,
  where: string,
): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid ' + where, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  return parsed.data;
}
