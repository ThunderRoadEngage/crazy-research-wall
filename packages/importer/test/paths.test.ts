import { describe, expect, it } from 'vitest';
import {
  RestrictedPathError,
  SEED_FILES,
  assertNotRaw,
  findRepoRoot,
  mediaFilePresent,
  mentionsRaw,
  readSeedFile,
  resolveMediaFile,
  resolveSeedFile,
} from '../src/index';

const root = findRepoRoot();

describe('file resolver never touches _raw', () => {
  it.each([
    'seed/atadero/_raw/sheriff_report_full.pdf',
    'seed/atadero/_RAW/x.csv',
    'seed\\atadero\\_raw\\x.csv',
    'seed/atadero/media/../_raw/a.csv',
    '_raw/entities.csv',
    'seed/atadero/my_raw_notes.csv',
  ])('refuses %s', (p) => {
    expect(mentionsRaw(p)).toBe(true);
    expect(() => resolveSeedFile(root, p)).toThrow(RestrictedPathError);
    expect(() => assertNotRaw(p)).toThrow(RestrictedPathError);
  });

  it('refuses _raw in media filenames', () => {
    expect(() => resolveMediaFile(root, '_raw.jpg')).toThrow(RestrictedPathError);
    expect(() => resolveMediaFile(root, 'x_raw_y.png')).toThrow(RestrictedPathError);
    expect(() => mediaFilePresent(root, '_raw-1.jpg')).toThrow(RestrictedPathError);
  });

  it('refuses traversal, absolute and non-allowlisted paths', () => {
    expect(() => resolveSeedFile(root, '../seed/atadero/entities.csv')).toThrow(
      RestrictedPathError,
    );
    expect(() => resolveSeedFile(root, '/etc/passwd')).toThrow(RestrictedPathError);
    expect(() => resolveSeedFile(root, 'seed/atadero/README.md')).toThrow(RestrictedPathError);
    expect(() => resolveSeedFile(root, 'seed/atadero/scripts/build.py')).toThrow(
      RestrictedPathError,
    );
    expect(() => resolveMediaFile(root, '../entities.csv')).toThrow(RestrictedPathError);
    expect(() => resolveMediaFile(root, 'sub/remains-1.jpg')).toThrow(RestrictedPathError);
  });

  it('allows exactly the named inputs, none of them under _raw', () => {
    for (const rel of Object.values(SEED_FILES)) {
      expect(mentionsRaw(rel)).toBe(false);
      expect(resolveSeedFile(root, rel)).toContain(rel);
    }
    expect(readSeedFile(root, 'entities').startsWith('id,type,name')).toBe(true);
  });

  it('only stats media files; a missing one is reported, not invented', () => {
    expect(mediaFilePresent(root, 'jaryd-atadero.png')).toBe(true);
    expect(mediaFilePresent(root, 'does-not-exist.jpg')).toBe(false);
  });
});
