import { execFileSync } from 'node:child_process';
import { SEED_FILES } from './paths';

/**
 * The frozen Atadero seed commit (ADR-002, ADR-016 §5). A constant, not "the last commit touching
 * the input files", so shallow CI clones and local checkouts record the same `importSource`, and
 * later mapping-only commits do not change it.
 */
export const FROZEN_SEED_COMMIT = 'b110bad';
export const FROZEN_IMPORT_SOURCE = 'seed/atadero@' + FROZEN_SEED_COMMIT;

/**
 * `importSource` is `seed/atadero@b110bad`, with `-dirty` appended when any of the ten named input
 * files has uncommitted changes (`git status` against HEAD, which works on shallow clones). Git is
 * asked only about those named files, so it never looks inside seed/atadero/_raw/. If git is not
 * available the pinned value is used unchanged.
 */
export function computeImportSource(root: string): {
  importSource: string;
  sha: string;
  dirty: boolean;
} {
  const files = Object.values(SEED_FILES);
  let dirty = false;
  try {
    const status = execFileSync(
      'git',
      ['-C', root, 'status', '--porcelain', '--untracked-files=no', '--', ...files],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    dirty = status.length > 0;
  } catch {
    dirty = false;
  }
  const ref = dirty ? FROZEN_SEED_COMMIT + '-dirty' : FROZEN_SEED_COMMIT;
  return { importSource: 'seed/atadero@' + ref, sha: ref, dirty };
}
