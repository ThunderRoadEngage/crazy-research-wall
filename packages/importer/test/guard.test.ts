import {
  ALL_CYPHER,
  QueryError,
  SEED_IMPORT_CYPHER,
  assertSignOffGuard,
  writeSeedImport,
} from '@crw/cypher';
import type { Driver, ManagedTransaction } from 'neo4j-driver';
import { describe, expect, it } from 'vitest';
import { buildPlan, findRepoRoot, loadSeedInputs, runImport } from '../src/index';

const inputs = loadSeedInputs(findRepoRoot());

const noTx = {
  run: () => {
    throw new Error('database must not be touched');
  },
} as unknown as ManagedTransaction;
const noDb = {
  driver: {
    session: () => {
      throw new Error('database must not be touched');
    },
  } as unknown as Driver,
  database: 'neo4j',
};

function writeInput(mode: 'signed' | 'missing') {
  const { plan } = buildPlan(inputs, mode);
  return {
    caseId: 'guard-test',
    importSource: 'seed/atadero@test',
    caseTitle: 't',
    caseSummary: null,
    signOff: null,
    auditId: 'a',
    auditTargetId: 't',
    ...plan,
    driftIds: { nodes: [], assertions: [], contradictions: [], pairs: [], media: [] },
  };
}

describe('sign-off guard (ADR-002 §4)', () => {
  it('refuses confirmed rows without a sign-off before any statement runs', async () => {
    await expect(writeSeedImport(noTx, writeInput('missing'))).rejects.toMatchObject({
      code: 'SIGN_OFF_REQUIRED',
    });
  });

  it('refuses resolved/narrowed topics without a sign-off', () => {
    expect(() =>
      assertSignOffGuard({
        signOff: null,
        nodes: [],
        assertions: [],
        topics: [{ id: 'C1', props: { state: 'resolved' } }],
        pairs: [],
      }),
    ).toThrow(QueryError);
  });

  it('never writes rejected, even with a sign-off', () => {
    expect(() =>
      assertSignOffGuard({
        signOff: { signedOffBy: 'x', signedOffAt: '2026-12-04T00:00:00Z', note: null },
        nodes: [],
        assertions: [{ id: 'R1', props: { status: 'rejected' } }],
        topics: [],
        pairs: [],
      }),
    ).toThrow(/never writes rejected/);
  });

  it('runImport refuses with no sign-off and never touches the database', async () => {
    const report = await runImport({
      caseId: 'guard-test',
      signOff: { mode: 'missing', signOff: null },
      db: noDb,
      inputs,
      importSource: 'seed/atadero@test',
    });
    expect(report.status).toBe('refused_no_signoff');
    expect(report.ok).toBe(false);
    expect(report.writes).toBeNull();
  });

  it('runImport fails validation before any write when CanAm is present', async () => {
    const bad = structuredClone(inputs);
    (bad.evidence[3] as Record<string, string>).source_key = 'CanAm';
    const report = await runImport({
      caseId: 'guard-test',
      signOff: {
        mode: 'signed',
        signOff: { signedOffBy: 'x', signedOffAt: '2026-12-04T00:00:00Z', note: null },
      },
      db: noDb,
      inputs: bad,
      importSource: 'seed/atadero@test',
    });
    expect(report.status).toBe('validation_failed');
    expect(report.findings.exclusions[0]).toMatchObject({ kind: 'evidence', hit: 'source_key' });
  });
});

describe('seed import Cypher (static)', () => {
  const entries = Object.entries(SEED_IMPORT_CYPHER);

  it('is part of ALL_CYPHER so the shared static checks cover it', () => {
    for (const [k] of entries) expect(ALL_CYPHER['seedImport.' + k]).toBeDefined();
  });

  it.each(entries)('%s is scoped with caseId: $caseId', (_k, q) => {
    expect(q).toContain('caseId: $caseId');
  });

  it('never SETs Evidence after create, never deletes, never writes rejected', () => {
    for (const [k, q] of entries) {
      expect(q, k).not.toMatch(/\bDELETE\b|\bREMOVE\b/);
      expect(q, k).not.toMatch(/'rejected'\s*[,}]/);
      expect(q, k).not.toMatch(/MERGE\s*\(\w*:Evidence/);
    }
    // Evidence properties are only set in the statements that CREATE the row.
    for (const [k, q] of entries) {
      if (/SET\s+ev[.\s]/.test(q)) expect(q, k).toMatch(/CREATE \(ev:Evidence/);
    }
  });
});
