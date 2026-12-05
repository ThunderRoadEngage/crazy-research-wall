import { describe, expect, it } from 'vitest';
import { SignOffError, parseSignedOffAt, resolveSignOff } from '../src/index';

describe('sign-off resolution (ADR-002)', () => {
  it('is missing by default, so the importer refuses', () => {
    expect(resolveSignOff({ env: {} })).toEqual({ mode: 'missing', signOff: null });
  });

  it('accepts flags and normalizes the date', () => {
    const r = resolveSignOff({ signedOffBy: 'reviewer', signedOffAt: '2026-12-04', env: {} });
    expect(r).toEqual({
      mode: 'signed',
      signOff: { signedOffBy: 'reviewer', signedOffAt: '2026-12-04T00:00:00.000Z', note: null },
    });
  });

  it('falls back to env, and flags win over env', () => {
    const env = { CRW_SEED_SIGNED_OFF_BY: 'env-name', CRW_SEED_SIGNED_OFF_AT: '2026-12-02' };
    expect(resolveSignOff({ env }).signOff?.signedOffBy).toBe('env-name');
    expect(resolveSignOff({ signedOffBy: 'flag', env }).signOff?.signedOffBy).toBe('flag');
  });

  it('refuses dates before 2026-12-01, invalid dates and half-given sign-offs', () => {
    expect(() => parseSignedOffAt('2026-11-30')).toThrow(SignOffError);
    expect(() => parseSignedOffAt('2026-02-30')).toThrow(SignOffError);
    expect(() => parseSignedOffAt('yesterday')).toThrow(SignOffError);
    expect(parseSignedOffAt('2026-12-01')).toBe('2026-12-01T00:00:00.000Z');
    expect(() => resolveSignOff({ signedOffBy: 'x', env: {} })).toThrow(/signed-off-at/);
    expect(() => resolveSignOff({ signedOffAt: '2026-12-04', env: {} })).toThrow(/signed-off-by/);
    expect(() =>
      resolveSignOff({ signedOffBy: 'a\nb', signedOffAt: '2026-12-04', env: {} }),
    ).toThrow(SignOffError);
  });

  it('refuses --without-signoff combined with any sign-off value', () => {
    expect(resolveSignOff({ withoutSignOff: true, env: {} }).mode).toBe('without-signoff');
    expect(() =>
      resolveSignOff({ withoutSignOff: true, env: { CRW_SEED_SIGNED_OFF_BY: 'x' } }),
    ).toThrow(SignOffError);
  });
});
