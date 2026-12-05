import type { SeedSignOff } from '@crw/cypher';

/** ADR-002 consequences: signedOffAt on or after 2026-12-01 (America/Chicago). */
export const EARLIEST_SIGN_OFF = '2026-12-01';

export class SignOffError extends Error {
  override readonly name = 'SignOffError';
}

export interface SignOffSources {
  signedOffBy?: string | undefined;
  signedOffAt?: string | undefined;
  note?: string | undefined;
  withoutSignOff?: boolean | undefined;
  env?: Record<string, string | undefined>;
}

export type SignOffResolution =
  | { mode: 'signed'; signOff: SeedSignOff }
  | { mode: 'without-signoff'; signOff: null }
  | { mode: 'missing'; signOff: null };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** Validate and normalize signedOffAt to a full ISO-8601 UTC datetime. Pure. */
export function parseSignedOffAt(raw: string): string {
  const v = raw.trim();
  if (!ISO_DATE.test(v)) throw new SignOffError('--signed-off-at must be an ISO date (YYYY-MM-DD)');
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(v);
  const t = Date.parse(dateOnly ? v + 'T00:00:00Z' : v);
  if (Number.isNaN(t)) throw new SignOffError('--signed-off-at is not a valid date');
  const iso = new Date(t).toISOString();
  if (dateOnly && iso.slice(0, 10) !== v)
    throw new SignOffError('--signed-off-at is not a valid date');
  if (iso.slice(0, 10) < EARLIEST_SIGN_OFF) {
    throw new SignOffError(
      '--signed-off-at must be on or after ' + EARLIEST_SIGN_OFF + ' (ADR-002)',
    );
  }
  return iso;
}

/**
 * Resolve the sign-off from CLI flags, falling back to CRW_SEED_SIGNED_OFF_BY /
 * CRW_SEED_SIGNED_OFF_AT. Flags win over env. `--without-signoff` together with any sign-off
 * value is refused as ambiguous. Pure.
 */
export function resolveSignOff(src: SignOffSources): SignOffResolution {
  const env = src.env ?? {};
  const by = (src.signedOffBy ?? env.CRW_SEED_SIGNED_OFF_BY ?? '').trim();
  const at = (src.signedOffAt ?? env.CRW_SEED_SIGNED_OFF_AT ?? '').trim();
  if (src.withoutSignOff) {
    if (by || at) {
      throw new SignOffError('--without-signoff cannot be combined with a sign-off (flags or env)');
    }
    return { mode: 'without-signoff', signOff: null };
  }
  if (!by && !at) return { mode: 'missing', signOff: null };
  if (!by) throw new SignOffError('--signed-off-by is required with --signed-off-at');
  if (!at) throw new SignOffError('--signed-off-at is required with --signed-off-by');
  if (by.length > 200 || /[\r\n\t]/.test(by))
    throw new SignOffError('--signed-off-by is not a valid name');
  const note = src.note?.trim() || null;
  return { mode: 'signed', signOff: { signedOffBy: by, signedOffAt: parseSignedOffAt(at), note } };
}
