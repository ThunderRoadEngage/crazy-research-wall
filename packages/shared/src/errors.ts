import { z } from 'zod';

/** Structured API error body (CLAUDE.md: `code`, `message`, `details`). */
export const ApiError = z.object({
  code: z.string().min(1),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiError>;
