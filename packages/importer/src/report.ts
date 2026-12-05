import type { ImportReport } from './run';

function kv(obj: Record<string, number> | null | undefined): string {
  if (!obj) return '-';
  return Object.entries(obj)
    .map(([k, v]) => k + '=' + v)
    .join(', ');
}

function list(ids: readonly string[], max = 12): string {
  if (ids.length === 0) return 'none';
  return (
    ids.slice(0, max).join(', ') + (ids.length > max ? ', … (+' + (ids.length - max) + ')' : '')
  );
}

/**
 * Human-readable summary. Contains ids, counts and states only: no evidence text, no legal names
 * of private witnesses (CLAUDE.md logging rule).
 */
export function formatSummary(r: ImportReport): string {
  const f = r.findings;
  const out: string[] = [];
  out.push('Atadero seed import — ' + r.status.toUpperCase() + (r.dryRun ? ' (dry run)' : ''));
  out.push('  case:          ' + r.caseId);
  out.push('  importSource:  ' + r.importSource);
  out.push(
    '  sign-off:      ' +
      r.signOff.mode +
      (r.signOff.signedOffBy
        ? ' by ' + r.signOff.signedOffBy + ' at ' + r.signOff.signedOffAt
        : '') +
      (r.signOff.seedImportCreated ? ' (SeedImport + AuditEvent recorded)' : ''),
  );
  out.push('  ' + r.message);
  out.push('');
  out.push('Input counts:    ' + kv(f.inputCounts));
  out.push(
    'Frozen check (input):    ' +
      (r.frozenCheck.input.ok ? 'OK' : 'FAILED ' + JSON.stringify(r.frozenCheck.input.mismatches)),
  );
  if (r.frozenCheck.database.ok !== null) {
    out.push(
      'Frozen check (database): ' +
        (r.frozenCheck.database.ok
          ? 'OK'
          : 'FAILED ' + JSON.stringify(r.frozenCheck.database.mismatches)),
    );
    const c = r.frozenCheck.database.counts;
    if (c) {
      out.push(
        '  db: nodes=' +
          c.nodes +
          ' assertions=' +
          c.assertions +
          ' relatedTo=' +
          c.relatedTo +
          ' evidence=' +
          c.evidence +
          ' stubs=' +
          c.excludedStubs +
          ' contradictions=' +
          c.contradictions +
          ' pairs=' +
          c.pairs +
          ' (withdrawn ' +
          c.withdrawnPairs +
          ') media=' +
          c.media +
          ' supports=' +
          c.assertionSupports +
          '/' +
          c.nodeSupports +
          ' seedImports=' +
          c.seedImports,
      );
      out.push('  db node statuses:      ' + kv(c.nodeStatuses));
      out.push('  db assertion statuses: ' + kv(c.assertionStatuses));
      out.push('  db topic states:       ' + kv(c.topicStates));
    }
  }
  for (const [k, v] of Object.entries(f.countsByKind)) out.push('  ' + k + ': ' + kv(v));
  out.push('');
  out.push('Misfits (ADR-004):       ' + list(f.misfits.map((m) => m.id + ':' + m.misfit)));
  out.push(
    'Flipped (ADR-003):       ' +
      list(f.flippedDirections.map((x) => x.id + ' ' + x.seedRelType + '->' + x.wallType)),
  );
  out.push(
    'Renamed reserved types:  ' +
      list(f.renamedReservedTypes.map((x) => x.id + ' ' + x.seedRelType + '->' + x.wallType)),
  );
  out.push('Parent rewrites (ADR-7): ' + list(f.parentRewrites.map((x) => x.id)));
  out.push('Skipped duplicates:      ' + list(f.skippedDuplicates));
  out.push(
    'Excluded stubs (ADR-12): ' +
      list(f.excludedStubs.map((s) => s.id + ' (' + s.citedByPairs.length + ' withdrawn pairs)')),
  );
  out.push(
    'Private witnesses:       ' +
      f.privateWitnesses.length +
      ' (' +
      f.privateWitnesses.filter((p) => p.legalNameGated).length +
      ' with a gated legal name)',
  );
  out.push('Public role only:        ' + list(f.publicRoleOnly));
  out.push('Officials by name:       ' + f.publicOfficials.length + ' (ADR-016 §7)');
  out.push('Sensitive media hidden:  ' + f.sensitiveMedia.length);
  out.push('Missing media files:     ' + list(f.missingMedia));
  const dg = f.downgraded;
  out.push(
    'Downgraded (no sign-off): links=' +
      dg.assertions.length +
      ' entities=' +
      dg.nodes.length +
      ' topics=' +
      dg.topics.length +
      ' pairs=' +
      dg.pairs.length,
  );
  if (f.exclusions.length) {
    out.push('EXCLUDED-SOURCE MATCHES (ADR-012):');
    for (const x of f.exclusions.slice(0, 50))
      out.push('  ' + x.kind + ' ' + x.id + ' ' + x.field + ': ' + x.hit);
  }
  if (f.errors.length) {
    out.push('VALIDATION ERRORS (' + f.errors.length + '):');
    for (const e of f.errors.slice(0, 50)) out.push('  ' + e);
  }
  if (r.warnings.length) {
    out.push('Warnings (' + r.warnings.length + '):');
    for (const w of r.warnings.slice(0, 30)) out.push('  ' + w);
  }
  out.push('');
  if (r.toCreate) out.push('New rows:        ' + kv(r.toCreate));
  if (r.writes) out.push('Writes:          ' + kv(r.writes as unknown as Record<string, number>));
  out.push('Drift:           ' + r.drift.length + ' field(s)');
  for (const d of r.drift.slice(0, 40)) {
    out.push(
      '  ' +
        d.kind +
        ' ' +
        d.id +
        ' ' +
        d.field +
        ': stored=' +
        JSON.stringify(d.stored) +
        ' incoming=' +
        JSON.stringify(d.incoming),
    );
  }
  out.push('Pending upgrades (not applied): ' + r.pendingUpgrades.length);
  if (r.checks) {
    out.push(
      'Checks: assertionSync=' +
        r.checks.assertionSync.length +
        ' contradictionIntegrity=' +
        r.checks.contradictionIntegrity.length +
        ' excludedSources=' +
        r.checks.excludedSources.length,
    );
  }
  return out.join('\n');
}
