import {
  checkAssertionSync,
  checkContradictionIntegrity,
  checkNoExcludedSources,
  executeRead,
  executeWrite,
  QueryError,
  readSeedState,
  requireCaseId,
  seedCaseCounts,
  writeSeedImport,
  type Db,
  type IntegrityProblem,
  type SeedCaseCounts,
  type SeedImportWriteResult,
  type SyncProblem,
  type WriteCounters,
} from '@crw/cypher';
import { computeDrift, type DriftResult } from './drift';
import { loadSeedInputs, type SeedInputs } from './load';
import { findRepoRoot } from './paths';
import type { SignOffResolution } from './signoff';
import { computeImportSource } from './source';
import {
  EXPECTED_DERIVED,
  FROZEN_COUNTS,
  buildPlan,
  type ImportPlan,
  type PlanFindings,
} from './transform';

export const DEFAULT_CASE_ID = 'atadero-1999';
export const CASE_TITLE = 'Jaryd Atadero (1999)';
export const CASE_SUMMARY =
  'Disappearance of Jaryd Atadero, 2 Oct 1999, Big South Trail, Roosevelt National Forest, Colorado; remains recovered 2003. Seed import from seed/atadero.';

export type ImportStatus =
  'imported' | 'dry_run' | 'validation_failed' | 'refused_no_signoff' | 'checks_failed';

export const EXIT_CODES: Record<ImportStatus, number> = {
  imported: 0,
  dry_run: 0,
  validation_failed: 1,
  checks_failed: 1,
  refused_no_signoff: 2,
};

export interface ImportReport {
  status: ImportStatus;
  ok: boolean;
  message: string;
  caseId: string;
  importSource: string;
  dryRun: boolean;
  signOff: {
    mode: SignOffResolution['mode'];
    signedOffBy: string | null;
    signedOffAt: string | null;
    seedImportCreated: boolean;
  };
  findings: PlanFindings;
  frozenCheck: {
    input: { ok: boolean; mismatches: { key: string; expected: number; actual: number }[] };
    database: {
      ok: boolean | null;
      counts: SeedCaseCounts | null;
      mismatches: { key: string; expected: number; actual: number }[];
    };
  };
  drift: DriftResult['drift'];
  pendingUpgrades: DriftResult['pendingUpgrades'];
  toCreate: Record<string, number> | null;
  created: SeedImportWriteResult['created'] | null;
  writes: WriteCounters | null;
  checks: {
    assertionSync: SyncProblem[];
    contradictionIntegrity: IntegrityProblem[];
    excludedSources: IntegrityProblem[];
  } | null;
  warnings: string[];
}

export interface RunImportOptions {
  caseId?: string;
  dryRun?: boolean;
  signOff: SignOffResolution;
  /** Database; required unless dryRun. In a dry run it is optional (used read-only for drift). */
  db?: Db | null;
  root?: string;
  /** Override for tests; defaults to `seed/atadero@<sha>` from git. */
  importSource?: string;
  /** Pre-parsed inputs (tests); defaults to reading the named seed files. */
  inputs?: SeedInputs;
}

/** Compare database counts after import with the frozen seed. Pure. */
export function databaseFrozenMismatches(c: SeedCaseCounts) {
  const expected: [string, number, number][] = [
    ['entities (Node)', FROZEN_COUNTS.entities, c.nodes],
    ['relationships (Assertion)', FROZEN_COUNTS.relationships, c.assertions],
    ['relationships (RELATED_TO)', FROZEN_COUNTS.relationships, c.relatedTo],
    ['evidence (usable)', FROZEN_COUNTS.evidence, c.evidence],
    ['contradictions', FROZEN_COUNTS.contradictions, c.contradictions],
    ['pairs', FROZEN_COUNTS.pairs, c.pairs],
    ['activePairs', FROZEN_COUNTS.activePairs, c.pairs - c.withdrawnPairs],
    ['withdrawnPairs', FROZEN_COUNTS.withdrawnPairs, c.withdrawnPairs],
    ['assertionSupports', EXPECTED_DERIVED.assertionSupports, c.assertionSupports],
    ['nodeSupports', EXPECTED_DERIVED.nodeSupports, c.nodeSupports],
    ['media', EXPECTED_DERIVED.media, c.media],
    ['excludedStubs', EXPECTED_DERIVED.excludedStubs, c.excludedStubs],
  ];
  return expected
    .filter(([, e, a]) => e !== a)
    .map(([key, expected, actual]) => ({ key, expected, actual }));
}

function idSuffix(sha: string): string {
  return sha.replace(/[^A-Za-z0-9-]/g, '-');
}

/**
 * Parse, validate, and (unless dryRun) import the Atadero seed into one case, in a single write
 * transaction. Never throws for validation problems or a missing sign-off: those return a
 * report with `ok: false` and nothing written. Database errors are thrown.
 */
export async function runImport(opts: RunImportOptions): Promise<ImportReport> {
  const caseId = requireCaseId(opts.caseId ?? DEFAULT_CASE_ID);
  const dryRun = opts.dryRun ?? false;
  const root = opts.root ?? findRepoRoot();
  const src = opts.importSource
    ? {
        importSource: opts.importSource,
        sha: opts.importSource.split('@')[1] ?? 'custom',
        dirty: false,
      }
    : computeImportSource(root);
  const inputs = opts.inputs ?? loadSeedInputs(root);
  const { plan, findings } = buildPlan(inputs, opts.signOff.mode);
  if (src.dirty)
    findings.warnings.push('seed input files differ from git HEAD; importSource marked -dirty');

  const report: ImportReport = {
    status: 'dry_run',
    ok: true,
    message: '',
    caseId,
    importSource: src.importSource,
    dryRun,
    signOff: {
      mode: opts.signOff.mode,
      signedOffBy: opts.signOff.signOff?.signedOffBy ?? null,
      signedOffAt: opts.signOff.signOff?.signedOffAt ?? null,
      seedImportCreated: false,
    },
    findings,
    frozenCheck: {
      input: { ok: findings.frozenMismatches.length === 0, mismatches: findings.frozenMismatches },
      database: { ok: null, counts: null, mismatches: [] },
    },
    drift: [],
    pendingUpgrades: [],
    toCreate: null,
    created: null,
    writes: null,
    checks: null,
    warnings: findings.warnings,
  };

  if (findings.errors.length || findings.exclusions.length || findings.frozenMismatches.length) {
    report.status = 'validation_failed';
    report.ok = false;
    report.message =
      'Validation failed before any write: ' +
      findings.errors.length +
      ' error(s), ' +
      findings.exclusions.length +
      ' excluded-source match(es) (ADR-012), ' +
      findings.frozenMismatches.length +
      ' frozen-count mismatch(es).';
    return report;
  }

  const needs = findings.needsSignOff;
  // Entities always import as suggested (ADR-016 §6), so only links and contradictions need it.
  const needCount = needs.assertions + needs.topics + needs.pairs;
  if (opts.signOff.mode === 'missing' && needCount > 0) {
    const msg =
      'Refusing to import: ' +
      needs.assertions +
      ' links would be confirmed and ' +
      needs.topics +
      ' contradiction topics (' +
      needs.pairs +
      ' pairs) resolved/narrowed without a recorded sign-off (ADR-002). Pass --signed-off-by <name> ' +
      '--signed-off-at <YYYY-MM-DD> (or CRW_SEED_SIGNED_OFF_BY / CRW_SEED_SIGNED_OFF_AT), or ' +
      '--without-signoff to import those rows as suggested / unresolved.';
    if (!dryRun) {
      report.status = 'refused_no_signoff';
      report.ok = false;
      report.message = msg;
      return report;
    }
    findings.warnings.push('dry run: ' + msg);
  }

  const auditId = (opts.signOff.signOff ? 'seed-signoff-' : 'seed-unsigned-') + idSuffix(src.sha);
  const writeInput = (driftIds: DriftResult['driftIds']) => ({
    caseId,
    importSource: src.importSource,
    caseTitle: CASE_TITLE,
    caseSummary: CASE_SUMMARY,
    signOff: opts.signOff.signOff,
    auditId,
    auditTargetId: 'seed-atadero-' + idSuffix(src.sha),
    ...stripPlan(plan),
    driftIds,
  });

  if (dryRun) {
    if (opts.db) {
      const stored = await executeRead(opts.db, (tx) => readSeedState(tx, caseId));
      const d = computeDrift(plan, stored, {
        signOff: opts.signOff.signOff,
        importSource: src.importSource,
      });
      report.drift = d.drift;
      report.pendingUpgrades = d.pendingUpgrades;
      report.toCreate = d.newCounts;
    } else {
      findings.warnings.push('dry run without a database: drift not computed');
    }
    report.status = 'dry_run';
    report.message = 'Dry run: parsed and validated; nothing written.';
    return report;
  }

  if (!opts.db) throw new Error('A database is required unless --dry-run');
  const db = opts.db;
  const result = await executeWrite(db, async (tx) => {
    const stored = await readSeedState(tx, caseId);
    const d = computeDrift(plan, stored, {
      signOff: opts.signOff.signOff,
      importSource: src.importSource,
    });
    const w = await writeSeedImport(tx, writeInput(d.driftIds));
    const expectCreated: [string, number, number][] = [
      ['nodes', d.newCounts.nodes ?? 0, w.created.nodes],
      ['evidence', d.newCounts.evidence ?? 0, w.created.evidence],
      ['excludedStubs', d.newCounts.excludedStubs ?? 0, w.created.excludedStubs],
      ['assertions', d.newCounts.assertions ?? 0, w.created.assertions],
      ['contradictions', d.newCounts.contradictions ?? 0, w.created.topics],
      ['pairs', d.newCounts.pairs ?? 0, w.created.pairs],
      ['media', d.newCounts.media ?? 0, w.created.media],
    ];
    const short = expectCreated.filter(([, e, a]) => e !== a);
    if (short.length) {
      // Throwing rolls back the whole transaction: nothing is half-imported.
      throw new QueryError('IMPORT_INCOMPLETE', 'Some planned rows could not be written', {
        mismatches: short.map(([kind, expected, actual]) => ({ kind, expected, actual })),
      });
    }
    return { d, w };
  });
  report.drift = result.d.drift;
  report.pendingUpgrades = result.d.pendingUpgrades;
  report.toCreate = result.d.newCounts;
  report.created = result.w.created;
  report.writes = result.w.counters;
  report.signOff.seedImportCreated = result.w.seedImportCreated;

  const counts = await seedCaseCounts(db, { caseId });
  const mismatches = counts
    ? databaseFrozenMismatches(counts)
    : [{ key: 'case', expected: 1, actual: 0 }];
  report.frozenCheck.database = { ok: mismatches.length === 0, counts, mismatches };
  report.checks = {
    assertionSync: await checkAssertionSync(db, { caseId }),
    contradictionIntegrity: await checkContradictionIntegrity(db, { caseId }),
    excludedSources: await checkNoExcludedSources(db, { caseId }),
  };
  const checksOk =
    report.checks.assertionSync.length === 0 &&
    report.checks.contradictionIntegrity.length === 0 &&
    report.checks.excludedSources.length === 0 &&
    mismatches.length === 0;
  report.status = checksOk ? 'imported' : 'checks_failed';
  report.ok = checksOk;
  report.message = checksOk
    ? 'Imported into case ' + caseId + '.'
    : 'Import committed but post-import checks failed; see checks and frozenCheck.database.';
  return report;
}

function stripPlan(plan: ImportPlan) {
  const rows = <T extends { id: string; props: unknown }>(xs: T[]) =>
    xs.map((x) => ({ id: x.id, props: x.props })) as { id: string; props: T['props'] }[];
  return {
    nodes: rows(plan.nodes),
    excludedStubs: rows(plan.excludedStubs),
    evidence: rows(plan.evidence),
    assertions: plan.assertions.map((a) => ({
      id: a.id,
      fromId: a.fromId,
      toId: a.toId,
      props: a.props,
      edgeProps: a.edgeProps,
    })),
    supportsAssertion: plan.supportsAssertion,
    supportsNode: plan.supportsNode,
    citations: plan.citations,
    topics: rows(plan.topics),
    concernsNode: plan.concernsNode,
    concernsAssertion: plan.concernsAssertion,
    settles: plan.settles,
    pairs: plan.pairs.map((p) => ({
      id: p.id,
      contradictionId: p.contradictionId,
      a: p.a,
      b: p.b,
      props: p.props,
    })),
    media: rows(plan.media),
    mediaLinks: plan.mediaLinks,
  };
}

/** True when a run wrote nothing and found no drift (used by --expect-noop and CI). */
export function isNoop(report: ImportReport): boolean {
  const w = report.writes;
  const noWrites =
    w !== null &&
    w.nodesCreated === 0 &&
    w.relationshipsCreated === 0 &&
    w.propertiesSet === 0 &&
    w.labelsAdded === 0 &&
    w.nodesDeleted === 0 &&
    w.relationshipsDeleted === 0;
  return noWrites && report.drift.length === 0;
}
