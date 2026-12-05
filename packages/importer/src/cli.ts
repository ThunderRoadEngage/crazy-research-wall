// pnpm import:atadero — idempotent Atadero seed import (CLAUDE.md "Start here" step 8).
import { writeFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createDriver, loadRootEnv, Neo4jEnv, type Db } from '@crw/cypher';
import { assertNotRaw } from './paths';
import { formatSummary } from './report';
import { DEFAULT_CASE_ID, EXIT_CODES, isNoop, runImport } from './run';
import { SignOffError, resolveSignOff } from './signoff';

const HELP = `Usage: pnpm import:atadero [options]

  --case <caseId>           target case (default ${DEFAULT_CASE_ID})
  --dry-run                 parse, validate and compute the report; never writes
  --signed-off-by <name>    ADR-002 sign-off (or env CRW_SEED_SIGNED_OFF_BY)
  --signed-off-at <date>    ISO date on/after 2026-12-01 (or env CRW_SEED_SIGNED_OFF_AT)
  --sign-off-note <text>    optional note stored on the SeedImport
  --without-signoff         import confirmed links as suggested (and resolved/narrowed
                            contradictions as unresolved), flagged signOffPending
  --report <path>           write the JSON report to <path>
  --expect-noop             exit 4 unless the run wrote nothing and found no drift
  --json                    print the JSON report instead of the summary
  -h, --help

Exit codes: 0 ok, 1 validation or post-import checks failed, 2 refused (no sign-off),
3 database/runtime error, 4 --expect-noop violated.`;

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      case: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      'signed-off-by': { type: 'string' },
      'signed-off-at': { type: 'string' },
      'sign-off-note': { type: 'string' },
      'without-signoff': { type: 'boolean', default: false },
      report: { type: 'string' },
      'expect-noop': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  loadRootEnv();
  let signOff;
  try {
    signOff = resolveSignOff({
      signedOffBy: values['signed-off-by'],
      signedOffAt: values['signed-off-at'],
      note: values['sign-off-note'],
      withoutSignOff: values['without-signoff'],
      env: process.env,
    });
  } catch (err) {
    if (err instanceof SignOffError) {
      console.error('Sign-off error: ' + err.message);
      return 2;
    }
    throw err;
  }

  const dryRun = values['dry-run'];
  let db: Db | null = null;
  const env = Neo4jEnv.safeParse(process.env);
  if (env.success) {
    db = { driver: createDriver(env.data), database: env.data.NEO4J_DATABASE };
  } else if (!dryRun) {
    console.error('NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD must be set (env or repo-root .env).');
    return 3;
  }
  try {
    if (db && dryRun) {
      try {
        await db.driver.verifyConnectivity();
      } catch {
        console.error('warning: database unreachable; dry run continues without drift');
        await db.driver.close();
        db = null;
      }
    }
    const report = await runImport({ caseId: values.case ?? DEFAULT_CASE_ID, dryRun, signOff, db });
    if (values.report) {
      const base = process.env.INIT_CWD ?? process.cwd();
      const path = isAbsolute(values.report) ? values.report : resolve(base, values.report);
      assertNotRaw(path);
      writeFileSync(path, JSON.stringify(report, null, 2) + '\n');
    }
    console.log(values.json ? JSON.stringify(report, null, 2) : formatSummary(report));
    if (!report.ok) return EXIT_CODES[report.status];
    if (values['expect-noop'] && !isNoop(report)) {
      console.error('--expect-noop: this run wrote data or found drift');
      return 4;
    }
    return EXIT_CODES[report.status];
  } catch (err) {
    const e = err as { code?: string; message?: string; details?: unknown };
    console.error(
      'Import failed (nothing committed): ' +
        (e.code ? e.code + ': ' : '') +
        (e.message ?? String(err)),
    );
    if (e.details) console.error(JSON.stringify(e.details));
    return 3;
  } finally {
    if (db) await db.driver.close();
  }
}

process.exitCode = await main();
