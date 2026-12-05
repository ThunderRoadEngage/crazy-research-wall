import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * File access for the importer. It reads ONLY the named CSV files below and only `lstat`s files
 * under seed/atadero/media/. Nothing under seed/atadero/_raw/ is ever listed, opened, hashed or
 * statted (CLAUDE.md hard rule; the folder holds a sheriff's report with PII). There is no
 * directory listing or globbing anywhere in this module.
 */

/** Repo-relative paths of every file the importer may read. */
export const SEED_FILES = {
  entities: 'seed/atadero/entities.csv',
  relationships: 'seed/atadero/relationships.csv',
  evidence: 'seed/atadero/evidence.csv',
  media: 'seed/atadero/media.csv',
  contradictions: 'seed/atadero/contradictions.csv',
  contradictionPairs: 'seed/atadero/contradiction_pairs.csv',
  relTypeMap: 'docs/seed-mapping/rel-type-map.csv',
  evidenceLocators: 'docs/seed-mapping/evidence-locators.csv',
  topicsMap: 'docs/seed-mapping/contradiction-topics.csv',
  pairsMap: 'docs/seed-mapping/contradiction-pairs.csv',
} as const;
export type SeedFileKey = keyof typeof SEED_FILES;

export const MEDIA_DIR = 'seed/atadero/media';

export class RestrictedPathError extends Error {
  override readonly name = 'RestrictedPathError';
}

/** True if a path mentions `_raw` anywhere (case-insensitive, either slash style). Pure. */
export function mentionsRaw(path: string): boolean {
  return /_raw/i.test(path.replace(/\\/g, '/'));
}

/** Throw unless `path` is free of `_raw`. Called before every file-system access. */
export function assertNotRaw(path: string): void {
  if (mentionsRaw(path)) {
    throw new RestrictedPathError(
      'Refusing to touch a path containing "_raw" (seed/atadero/_raw/ is never read): ' +
        path.replace(/[^\w./-]/g, '?'),
    );
  }
}

/** Find the repo root (the directory holding pnpm-workspace.yaml). */
export function findRepoRoot(start: string = dirname(fileURLToPath(import.meta.url))): string {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error('Could not find the repo root (pnpm-workspace.yaml)');
    dir = parent;
  }
}

/**
 * Resolve a repo-relative seed path to an absolute path. Refuses `_raw`, absolute paths, `..`
 * segments, anything not in the SEED_FILES allowlist, and anything that escapes the root. Pure.
 */
export function resolveSeedFile(root: string, relPath: string): string {
  assertNotRaw(relPath);
  if (isAbsolute(relPath)) throw new RestrictedPathError('Seed paths must be repo-relative');
  const norm = normalize(relPath).split(sep).join('/');
  if (norm.split('/').includes('..')) throw new RestrictedPathError('No ".." in seed paths');
  if (!(Object.values(SEED_FILES) as string[]).includes(norm)) {
    throw new RestrictedPathError('Not an allowed seed file: ' + norm);
  }
  const abs = resolve(root, norm);
  assertNotRaw(abs);
  const rel = relative(root, abs);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new RestrictedPathError('Path escapes root');
  return abs;
}

const MEDIA_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(png|jpe?g|gif|webp)$/i;

/** Resolve a media filename under seed/atadero/media/. Refuses `_raw`, slashes and `..`. Pure. */
export function resolveMediaFile(root: string, filename: string): string {
  assertNotRaw(filename);
  if (!MEDIA_FILENAME.test(filename) || filename.includes('..')) {
    throw new RestrictedPathError('Bad media filename: ' + filename.replace(/[^\w.-]/g, '?'));
  }
  const abs = resolve(root, MEDIA_DIR, filename);
  assertNotRaw(abs);
  const rel = relative(resolve(root, MEDIA_DIR), abs);
  if (rel !== filename) throw new RestrictedPathError('Media path escapes the media folder');
  return abs;
}

/** Read one allowlisted seed file as UTF-8. Symlinks are refused (never followed). */
export function readSeedFile(root: string, key: SeedFileKey): string {
  const abs = resolveSeedFile(root, SEED_FILES[key]);
  const st = lstatSync(abs);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new RestrictedPathError('Seed file is not a regular file: ' + SEED_FILES[key]);
  }
  return readFileSync(abs, 'utf8');
}

/** True if a listed media file exists as a regular file. Only lstat; never opened or followed. */
export function mediaFilePresent(root: string, filename: string): boolean {
  const abs = resolveMediaFile(root, filename);
  try {
    const st = lstatSync(abs);
    return st.isFile() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}
