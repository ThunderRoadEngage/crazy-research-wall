import { execFileSync } from 'node:child_process';
import { SEED_FILES } from './paths';

/**
 * `importSource` is `seed/atadero@<short sha>` of the last commit that touched the named input
 * files (ADR-002: pinned to the frozen commit). Git is asked only about those named files, so it
 * never looks inside seed/atadero/_raw/. A modified working copy gets a `-dirty` suffix.
 */
export function computeImportSource(root: string): {
  importSource: string;
  sha: string;
  dirty: boolean;
} {
  const files = Object.values(SEED_FILES);
  let sha = 'unknown';
  let dirty = false;
  try {
    sha =
      execFileSync('git', ['-C', root, 'log', '-1', '--format=%h', '--', ...files], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() || 'unknown';
    const status = execFileSync(
      'git',
      ['-C', root, 'status', '--porcelain', '--untracked-files=no', '--', ...files],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    dirty = status.length > 0;
  } catch {
    sha = 'unknown';
  }
  const ref = dirty ? sha + '-dirty' : sha;
  return { importSource: 'seed/atadero@' + ref, sha: ref, dirty };
}
