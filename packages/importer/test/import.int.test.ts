import { changeLinkStatus, type Db } from '@crw/cypher';
import { afterAll, describe, expect, it } from 'vitest';
import { cleanupCases, connectTestDb, randomCaseId } from '../../cypher/test/int-helpers';
import {
  FROZEN_IMPORT_SOURCE,
  PUBLIC_OFFICIALS_RESPONDERS,
  findRepoRoot,
  isNoop,
  loadSeedInputs,
  runImport,
  type ImportReport,
  type SignOffResolution,
} from '../src/index';

const db: Db | null = await connectTestDb();
const created: string[] = [];
const inputs = loadSeedInputs(findRepoRoot());
const importSource = 'seed/atadero@int-test';

const signed: SignOffResolution = {
  mode: 'signed',
  signOff: { signedOffBy: 'int-test-signoff', signedOffAt: '2026-12-04T00:00:00.000Z', note: null },
};
const unsigned: SignOffResolution = { mode: 'without-signoff', signOff: null };

function newCaseId(): string {
  const id = randomCaseId();
  created.push(id);
  return id;
}

async function run(caseId: string, signOff: SignOffResolution): Promise<ImportReport> {
  return runImport({ caseId, signOff, db, inputs, importSource });
}

async function scalar(cypher: string, params: Record<string, unknown>): Promise<unknown> {
  const session = (db as Db).driver.session({ database: (db as Db).database });
  try {
    const res = await session.run(cypher, params);
    return res.records[0]?.get(0);
  } finally {
    await session.close();
  }
}

describe.skipIf(!db)('Atadero seed import (Neo4j)', () => {
  afterAll(async () => {
    if (!db) return;
    await cleanupCases(db, created);
    await db.driver.close();
  });

  it('imports the frozen seed, then a second identical run writes nothing and reports zero drift', async () => {
    const caseId = newCaseId();
    const first = await run(caseId, signed);
    expect(first.status, first.message).toBe('imported');
    expect(first.frozenCheck.database.mismatches).toEqual([]);
    expect(first.frozenCheck.database.counts).toMatchObject({
      nodes: 238,
      assertions: 355,
      relatedTo: 355,
      evidence: 129,
      excludedStubs: 1,
      contradictions: 40,
      pairs: 187,
      withdrawnPairs: 20,
      media: 23,
      assertionSupports: 433,
      nodeSupports: 335,
      seedImports: 1,
    });
    expect(first.frozenCheck.database.counts?.assertionStatuses).toEqual({
      confirmed: 314,
      disputed: 11,
      suggested: 30,
    });
    // ADR-016 §6: every entity imports as suggested.
    expect(first.frozenCheck.database.counts?.nodeStatuses).toEqual({ suggested: 238 });
    expect(first.warnings.filter((w) => /C21|CP144|stale/i.test(w))).toEqual([]);
    expect(first.checks).toEqual({
      assertionSync: [],
      contradictionIntegrity: [],
      excludedSources: [],
    });
    expect(first.signOff.seedImportCreated).toBe(true);
    expect(
      await scalar(
        "MATCH (:SeedImport {caseId: $caseId})-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(a:AuditEvent {caseId: $caseId, action: 'seed.sign_off'}) RETURN count(a)",
        { caseId },
      ),
    ).toBe(1);

    const second = await run(caseId, signed);
    expect(second.status).toBe('imported');
    expect(second.drift).toEqual([]);
    expect(Object.values(second.toCreate ?? {}).every((n) => n === 0)).toBe(true);
    expect(second.writes).toEqual({
      nodesCreated: 0,
      relationshipsCreated: 0,
      propertiesSet: 0,
      labelsAdded: 0,
      nodesDeleted: 0,
      relationshipsDeleted: 0,
    });
    expect(isNoop(second)).toBe(true);
    expect(second.signOff.seedImportCreated).toBe(false);
  });

  it('stores privacy per ADR-009 / ADR-016 §7: P029 role-first, officials and P030 by name', async () => {
    const caseId = newCaseId();
    expect((await run(caseId, signed)).status).toBe('imported');
    const node = async (id: string) =>
      (await scalar(
        'MATCH (n:Node {caseId: $caseId, id: $id}) RETURN n {.label, .displayName, .legalName, .privacy, .nameRevealDefault, .seedName, .seedNameSha256, .status}',
        { caseId, id },
      )) as Record<string, unknown>;
    const seedName = (id: string) => inputs.entities.find((e) => e.id === id)?.name?.trim();
    const p029 = await node('P029');
    expect(p029).toMatchObject({
      privacy: 'private_witness',
      legalName: null,
      nameRevealDefault: false,
      seedName: null,
      status: 'suggested',
    });
    expect(p029.label).toBe(p029.displayName);
    expect(typeof p029.seedNameSha256).toBe('string');
    for (const id of ['P039', 'P079', 'P030']) {
      expect(await node(id)).toMatchObject({
        label: seedName(id),
        privacy: null,
        displayName: null,
        legalName: null,
        seedNameSha256: null,
        status: 'suggested',
      });
    }
    expect(
      await scalar(
        "MATCH (n:Node {caseId: $caseId}) WHERE n.privacy = 'private_witness' RETURN count(n)",
        { caseId },
      ),
    ).toBe(21);
    expect(
      await scalar(
        'MATCH (n:Node {caseId: $caseId}) WHERE n.id IN $ids AND n.privacy IS NULL AND n.label = n.seedName RETURN count(n)',
        { caseId, ids: [...PUBLIC_OFFICIALS_RESPONDERS] },
      ),
    ).toBe(23);
  });

  it('records importSource pinned to the frozen seed commit when not overridden', async () => {
    const caseId = newCaseId();
    const report = await runImport({ caseId, signOff: signed, db, inputs, dryRun: true });
    expect(report.importSource).toMatch(/^seed\/atadero@b110bad(-dirty)?$/);
    expect(report.importSource.startsWith(FROZEN_IMPORT_SOURCE)).toBe(true);
  });

  it('never overwrites a status changed by a human; reports it as drift', async () => {
    const caseId = newCaseId();
    expect((await run(caseId, signed)).status).toBe('imported');
    await changeLinkStatus(db as Db, {
      caseId,
      id: 'R001',
      to: 'disputed',
      actor: { kind: 'human', id: 'int-test-reviewer' },
      reason: 'integration test',
    });
    const again = await run(caseId, signed);
    expect(again.status).toBe('imported');
    expect(again.drift).toEqual([
      { kind: 'assertion', id: 'R001', field: 'status', stored: 'disputed', incoming: 'confirmed' },
    ]);
    expect(
      await scalar('MATCH (a:Assertion {caseId: $caseId, id: $id}) RETURN a.status', {
        caseId,
        id: 'R001',
      }),
    ).toBe('disputed');
    expect(
      await scalar('MATCH ()-[r:RELATED_TO {caseId: $caseId, id: $id}]->() RETURN r.status', {
        caseId,
        id: 'R001',
      }),
    ).toBe('disputed');
    expect(
      await scalar('MATCH (a:Assertion {caseId: $caseId, id: $id}) RETURN a.seedDrift', {
        caseId,
        id: 'R001',
      }),
    ).toBe(true);
    expect(again.checks?.assertionSync).toEqual([]);
    // A third run flags nothing new: seedDrift is already set.
    const third = await run(caseId, signed);
    expect(third.drift).toHaveLength(1);
    expect(third.writes?.propertiesSet).toBe(0);
  });

  it('refuses without a sign-off and writes nothing', async () => {
    const caseId = newCaseId();
    const report = await run(caseId, { mode: 'missing', signOff: null });
    expect(report.status).toBe('refused_no_signoff');
    expect(report.message).toMatch(/314 links would be confirmed/);
    expect(report.message).not.toMatch(/entities/);
    expect(await scalar('MATCH (c:Case {caseId: $caseId}) RETURN count(c)', { caseId })).toBe(0);
    expect(await scalar('MATCH (n:Node {caseId: $caseId}) RETURN count(n)', { caseId })).toBe(0);
  });

  it('--without-signoff downgrades confirmed links (not entities); a later signed run does not upgrade them', async () => {
    const caseId = newCaseId();
    const first = await run(caseId, unsigned);
    expect(first.status, first.message).toBe('imported');
    expect(first.findings.downgraded.assertions).toHaveLength(314);
    expect(first.findings.downgraded.nodes).toEqual([]);
    const counts = first.frozenCheck.database.counts;
    expect(counts?.nodeStatuses).toEqual({ suggested: 238 });
    expect(counts?.assertionStatuses).toEqual({ suggested: 344, disputed: 11 });
    expect(counts?.topicStates).toEqual({ unresolved: 36, withdrawn: 4 });
    expect(counts?.seedImports).toBe(0);
    expect(
      await scalar(
        "MATCH (a:Assertion {caseId: $caseId}) WHERE a.signOffPending AND a.seedStatus = 'confirmed' AND a.status = 'suggested' RETURN count(a)",
        { caseId },
      ),
    ).toBe(314);
    expect(
      await scalar(
        "MATCH (a:Assertion {caseId: $caseId}) WHERE a.status = 'rejected' RETURN count(a)",
        { caseId },
      ),
    ).toBe(0);

    const signedLater = await run(caseId, signed);
    expect(signedLater.status).toBe('imported');
    expect(signedLater.drift).toEqual([]);
    expect(signedLater.pendingUpgrades.filter((p) => p.kind === 'assertion')).toHaveLength(314);
    expect(signedLater.pendingUpgrades.filter((p) => p.kind === 'node')).toEqual([]);
    expect(signedLater.frozenCheck.database.counts?.assertionStatuses).toEqual({
      suggested: 344,
      disputed: 11,
    });
    expect(signedLater.signOff.seedImportCreated).toBe(true);
  });
});
