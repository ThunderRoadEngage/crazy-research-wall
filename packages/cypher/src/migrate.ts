import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Driver } from 'neo4j-driver';

/** Default location: packages/cypher/migrations. */
export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

const MIGRATION_FILE = /^(\d{3,})_([a-z0-9]+(?:_[a-z0-9]+)*)\.cypher$/;

export interface MigrationFile {
  /** Numeric prefix as written, e.g. `001`. */
  id: string;
  filename: string;
}

export interface MigrationSource extends MigrationFile {
  checksum: string;
  statements: string[];
}

export interface AppliedMigration {
  id: string;
  filename: string;
  checksum: string;
}

export class MigrationError extends Error {
  override readonly name = 'MigrationError';
}

// ---------------------------------------------------------------------------------------------
// Pure helpers (no I/O): unit-tested without a database
// ---------------------------------------------------------------------------------------------

/**
 * Pick `.cypher` files and order them by numeric prefix. Non-`.cypher` files (README.md) are
 * ignored; a `.cypher` file with a bad name or a duplicate number is an error, not a silent skip.
 */
export function orderMigrationFiles(filenames: readonly string[]): MigrationFile[] {
  const files: MigrationFile[] = [];
  for (const filename of filenames) {
    if (!filename.endsWith('.cypher')) continue;
    const m = MIGRATION_FILE.exec(filename);
    if (!m || m[1] === undefined) {
      throw new MigrationError(
        'Bad migration filename "' + filename + '": expected NNN_snake_case.cypher',
      );
    }
    files.push({ id: m[1], filename });
  }
  files.sort((a, b) => Number(a.id) - Number(b.id) || a.filename.localeCompare(b.filename));
  for (let i = 1; i < files.length; i++) {
    const prev = files[i - 1];
    const cur = files[i];
    if (prev && cur && Number(prev.id) === Number(cur.id)) {
      throw new MigrationError(
        'Duplicate migration number ' + cur.id + ': ' + prev.filename + ', ' + cur.filename,
      );
    }
  }
  return files;
}

/**
 * Split a Cypher script into statements on `;`. Semicolons inside '…', "…", `…` and inside
 * `//` or `/* *\/` comments do not split. Comments are stripped; empty statements are dropped.
 */
export function splitStatements(script: string): string[] {
  const statements: string[] = [];
  let current = '';
  let i = 0;
  const n = script.length;
  while (i < n) {
    const ch = script[i] as string;
    const next = script[i + 1];
    if (ch === '/' && next === '/') {
      while (i < n && script[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = script.indexOf('*/', i + 2);
      if (end === -1) throw new MigrationError('Unterminated /* comment in migration');
      i = end + 2;
      current += ' ';
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < n) {
        const c = script[j];
        if (c === '\\' && ch !== '`') {
          j += 2;
          continue;
        }
        if (c === ch) {
          // Backtick identifiers escape a backtick by doubling it.
          if (ch === '`' && script[j + 1] === '`') {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      if (j >= n) throw new MigrationError('Unterminated quoted string in migration');
      current += script.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === ';') {
      if (current.trim()) statements.push(current.trim());
      current = '';
      i++;
      continue;
    }
    current += ch;
    i++;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

/** SHA-256 (hex) of the file content with line endings normalized, so CRLF checkouts match. */
export function checksum(content: string): string {
  return createHash('sha256').update(content.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

/**
 * Compare files on disk with recorded migrations and return the pending ones in order.
 * Throws if a recorded checksum changed or a recorded migration is missing from disk.
 */
export function planMigrations(
  sources: readonly MigrationSource[],
  applied: readonly AppliedMigration[],
): MigrationSource[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  for (const rec of applied) {
    const src = byId.get(rec.id);
    if (!src) {
      throw new MigrationError(
        'Applied migration ' + rec.id + ' (' + rec.filename + ') is missing from disk',
      );
    }
    if (src.checksum !== rec.checksum) {
      throw new MigrationError(
        'Checksum changed for applied migration ' +
          rec.filename +
          ' (recorded ' +
          rec.checksum.slice(0, 12) +
          ', now ' +
          src.checksum.slice(0, 12) +
          '). Never edit an applied migration; add a new numbered file.',
      );
    }
    if (src.filename !== rec.filename) {
      throw new MigrationError(
        'Applied migration ' + rec.id + ' was renamed from ' + rec.filename + ' to ' + src.filename,
      );
    }
  }
  const appliedIds = new Set(applied.map((a) => a.id));
  return sources.filter((s) => !appliedIds.has(s.id));
}

// ---------------------------------------------------------------------------------------------
// I/O
// ---------------------------------------------------------------------------------------------

export async function loadMigrations(dir: string = MIGRATIONS_DIR): Promise<MigrationSource[]> {
  const files = orderMigrationFiles(await readdir(dir));
  return Promise.all(
    files.map(async (f) => {
      const content = await readFile(join(dir, f.filename), 'utf8');
      const statements = splitStatements(content);
      if (statements.length === 0) {
        throw new MigrationError('Migration ' + f.filename + ' has no statements');
      }
      return { ...f, checksum: checksum(content), statements };
    }),
  );
}

// Bookkeeping queries. (:Migration) is global schema metadata, not case data: the one
// deliberate exception to caseId scoping. No user input reaches these.
const ENSURE_MIGRATION_CONSTRAINT =
  'CREATE CONSTRAINT migration_id IF NOT EXISTS FOR (m:Migration) REQUIRE m.id IS UNIQUE';
const LIST_APPLIED =
  'MATCH (m:Migration) RETURN m.id AS id, m.filename AS filename, m.checksum AS checksum ORDER BY m.id';
const RECORD_APPLIED = `
CREATE (m:Migration {id: $id, filename: $filename, checksum: $checksum, appliedAt: datetime()})
RETURN m.id AS id`;

export interface MigrateOptions {
  database: string;
  dir?: string;
  log?: (message: string) => void;
}

export interface MigrateResult {
  applied: string[];
  skipped: string[];
}

/** Apply pending migrations in order. Idempotent: a second run applies nothing. */
export async function runMigrations(driver: Driver, opts: MigrateOptions): Promise<MigrateResult> {
  const log = opts.log ?? (() => {});
  const sources = await loadMigrations(opts.dir);
  const session = driver.session({ database: opts.database });
  try {
    await session.executeWrite((tx) => tx.run(ENSURE_MIGRATION_CONSTRAINT));
    const res = await session.executeRead((tx) => tx.run(LIST_APPLIED));
    const applied: AppliedMigration[] = res.records.map((r) => ({
      id: r.get('id') as string,
      filename: r.get('filename') as string,
      checksum: r.get('checksum') as string,
    }));
    const pending = planMigrations(sources, applied);
    for (const m of pending) {
      log('applying ' + m.filename + ' (' + m.statements.length + ' statements)');
      // Neo4j cannot mix schema and data writes in one transaction, so each statement runs in
      // its own transaction. Statements are IF NOT EXISTS, so a re-run after a partial failure
      // is safe.
      for (const statement of m.statements) {
        await session.executeWrite((tx) => tx.run(statement));
      }
      await session.executeWrite((tx) =>
        tx.run(RECORD_APPLIED, { id: m.id, filename: m.filename, checksum: m.checksum }),
      );
    }
    const pendingIds = new Set(pending.map((p) => p.id));
    return {
      applied: pending.map((p) => p.filename),
      skipped: sources.filter((s) => !pendingIds.has(s.id)).map((s) => s.filename),
    };
  } finally {
    await session.close();
  }
}
