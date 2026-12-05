import { describe, expect, it } from 'vitest';
import {
  FROZEN_COUNTS,
  FROZEN_IMPORT_SOURCE,
  PUBLIC_OFFICIALS_RESPONDERS,
  buildPlan,
  computeImportSource,
  checkFrozenCounts,
  decidePrivacy,
  findRepoRoot,
  loadSeedInputs,
  mapSeedStatus,
  mapSource,
  parseProperties,
  parseSeedDate,
  type SeedInputs,
} from '../src/index';

const real = loadSeedInputs(findRepoRoot());
const clone = (): SeedInputs => structuredClone(real);
const props = (rows: { id: string; props: Record<string, unknown> }[], id: string) =>
  rows.find((r) => r.id === id)?.props ?? {};

describe('pure helpers', () => {
  it('maps seed statuses and never yields rejected (ADR-002)', () => {
    expect(mapSeedStatus('confirmed')).toBe('confirmed');
    expect(mapSeedStatus('disputed')).toBe('disputed');
    expect(mapSeedStatus('speculative')).toBe('suggested');
    expect(mapSeedStatus('rejected')).toBeNull();
    expect(mapSeedStatus('')).toBeNull();
  });

  it('splits properties on pipes, then on a semicolon before key=', () => {
    expect(parseProperties('area=x;1999_owners=a and b|role=r')).toEqual({
      area: 'x',
      '1999_owners': 'a and b',
      role: 'r',
    });
    expect(parseProperties('role=fisherman;one of two fishermen')).toEqual({
      role: 'fisherman;one of two fishermen',
    });
    expect(parseProperties('')).toEqual({});
  });

  it('parses circa and range dates without inventing anything', () => {
    expect(parseSeedDate('c.2005')).toEqual({ start: '2005', circa: true });
    expect(parseSeedDate('1999-10-02 to 1999-10-04')).toEqual({
      start: '1999-10-02',
      circa: false,
    });
    expect(parseSeedDate('2003-06-05/06').start).toBe('2003-06-05');
    expect(parseSeedDate('accessed 2026-11-23').start).toBe('2026-11-23');
    expect(parseSeedDate('as dated on page')).toEqual({ start: null, circa: false });
  });

  it('maps _raw/ source paths to null / D002 / restricted_local (ADR-007 §5)', () => {
    const s = mapSource('file:_raw/sheriff_report_full.pdf', 'SR');
    expect(s).toMatchObject({
      sourceUrl: null,
      sourceRef: 'D002',
      sourceAccess: 'restricted_local',
    });
    expect(s.seedSourceUrl).toBe('[restricted_local]');
    expect(mapSource('isbn:978-1542751391 (screenshot)', 'BOOK')).toMatchObject({
      sourceUrl: null,
      sourceRef: 'D007',
      isbn: '978-1542751391',
    });
    expect(mapSource('https://example.org/a', 'X').sourceUrl).toBe('https://example.org/a');
  });

  it('shows private witnesses by role, never adding a withheld name (ADR-009)', () => {
    const roleLabel = decidePrivacy(
      'Person',
      'Witness – group member',
      "TRE uses the pseudonym 'Janet'. Real name withheld from loadable files.",
      { role: 'member' },
    );
    expect(roleLabel).toMatchObject({
      privacy: 'private_witness',
      displayName: 'Witness – group member',
      legalName: null,
      aliases: ['Janet'],
      aliasKinds: ['pseudonym'],
    });
    const gated = decidePrivacy(
      'Person',
      'Jane Q. Example',
      'Named in the report; displayed by role only in loadable files.',
      { role: 'trail user;listed witness' },
    );
    expect(gated).toMatchObject({
      privacy: 'private_witness',
      displayName: 'Trail user',
      legalName: 'Jane Q. Example',
    });
    expect(
      decidePrivacy('Person', 'A', 'Living family member - public role only.', {}).privacy,
    ).toBe('public_role_only');
    expect(decidePrivacy('Person', 'Official', '', { role: 'sheriff' }).privacy).toBeNull();
    // ADR-016 §7: a listed official/responder is public despite a "role only" seed note.
    const official = decidePrivacy(
      'Person',
      'John Q. Example',
      'Named in the report; displayed by role only in loadable files.',
      { role: 'LCSO investigator' },
      'P039',
    );
    expect(official).toMatchObject({
      privacy: null,
      basis: 'official_or_responder_public',
      displayName: null,
      legalName: null,
    });
    // ...but the same note on an unlisted id stays gated.
    expect(
      decidePrivacy(
        'Person',
        'John Q. Example',
        'Named in the report; displayed by role only in loadable files.',
        { role: 'director' },
        'P073',
      ),
    ).toMatchObject({ privacy: 'private_witness', legalName: 'John Q. Example' });
    // A role-label name stays role-first even if its id were listed.
    expect(decidePrivacy('Person', 'Witness – x', '', {}, 'P039').privacy).toBe('private_witness');
    expect(decidePrivacy('Location', 'Witness – x', '', {}).privacy).toBeNull();
  });
});

describe('plan on the real frozen seed', () => {
  const { plan, findings } = buildPlan(real, 'signed');

  it('has no validation errors or excluded-source matches', () => {
    expect(findings.errors).toEqual([]);
    expect(findings.exclusions).toEqual([]);
  });

  it('matches the frozen counts', () => {
    expect(findings.frozenMismatches).toEqual([]);
    expect(findings.inputCounts).toMatchObject(FROZEN_COUNTS);
    expect(plan.nodes).toHaveLength(238);
    expect(plan.assertions).toHaveLength(355);
    expect(plan.evidence).toHaveLength(129);
    expect(plan.topics).toHaveLength(40);
    expect(plan.pairs).toHaveLength(187);
    expect(plan.pairs.filter((p) => p.props.seedWallPairState === 'withdrawn')).toHaveLength(20);
    expect(plan.supportsAssertion).toHaveLength(433);
    expect(plan.supportsNode).toHaveLength(335);
  });

  it('joins rel-type-map: types, qualifiers, seed values and the one flip', () => {
    const r301 = plan.assertions.find((a) => a.id === 'R301');
    expect(r301).toMatchObject({ fromId: 'D026', toId: 'E037' });
    expect(r301?.props).toMatchObject({
      type: 'DOCUMENTS',
      seedRelType: 'DOCUMENTED_IN',
      seedDirectionFlipped: true,
      seedFromId: 'E037',
      seedToId: 'D026',
    });
    expect(findings.flippedDirections.map((f) => f.id)).toEqual(['R301']);
    expect(props(plan.assertions, 'R355')).toMatchObject({
      type: 'CONFLICTS_WITH',
      seedStatus: 'disputed',
      status: 'disputed',
    });
    expect(props(plan.assertions, 'R282').type).toBe('ASSOCIATED_WITH');
    for (const a of plan.assertions) {
      expect(a.props.status).not.toBe('rejected');
      expect(a.props.seedRelType).toBeTruthy();
      expect(a.props.seedStatus).toBeTruthy();
    }
  });

  it('maps Object to Item and flags the ADR-004 misfits', () => {
    expect(findings.misfits.map((m) => m.id).sort()).toEqual([
      'X007',
      'X008',
      'X010',
      'X013',
      'X017',
      'X019',
    ]);
    const x019 = props(plan.nodes, 'X019');
    expect(x019.type).toBe('Item');
    expect(JSON.parse(String(x019.properties))).toMatchObject({
      seedType: 'Object',
      misfit: 'animal',
    });
    expect(plan.nodes.some((n) => n.props.type === 'Object')).toBe(false);
  });

  it('consumes locators from evidence-locators.csv, never from claim text', () => {
    expect(props(plan.evidence, 'EV059')).toMatchObject({
      locatorDocumentId: 'D002',
      locatorScanPages: [101],
      locatorRaw: 'D002 pp.82-94; scan pp.101,103',
    });
    // The parsed form lists page 7 only for "pp.7,11"; the importer does not re-parse it.
    expect(props(plan.evidence, 'EV062').locatorPages).toEqual([7]);
    expect(props(plan.evidence, 'EV125').locatorDocumentId).toBe('D011');
    expect(
      plan.citations
        .filter((c) => c.evidenceId === 'EV055')
        .map((c) => c.role)
        .sort(),
    ).toEqual(['primary', 'section']);
    const located = new Set(plan.citations.map((c) => c.evidenceId));
    expect(located.size).toBe(71);
    expect(props(plan.evidence, 'EV001').locatorDocumentId).toBeNull();
  });

  it('keeps independence_group from the seed (TRE1/TRE2 -> TRE, BOOK)', () => {
    const tre = plan.evidence.filter((e) => String(e.props.sourceKey).startsWith('TRE'));
    expect(tre).toHaveLength(18);
    expect(new Set(tre.map((e) => e.props.independenceGroup))).toEqual(new Set(['TRE']));
    const book = plan.evidence.filter((e) => e.props.sourceKey === 'BOOK');
    expect(book).toHaveLength(14);
    expect(new Set(book.map((e) => e.props.independenceGroup))).toEqual(new Set(['BOOK']));
  });

  it('imports contradictions with wall states, including withdrawn topics and the EV041 stub', () => {
    const state = (id: string) => props(plan.topics, id).state;
    for (const id of ['C21', 'C25', 'C26', 'C36']) expect(state(id)).toBe('withdrawn');
    expect(state('C34')).toBe('unresolved');
    expect(props(plan.topics, 'C34').seedStatusLabel).toBe('open');
    expect(plan.excludedStubs.map((s) => s.id)).toEqual(['EV041']);
    expect(findings.excludedStubs[0]?.citedByPairs).toHaveLength(20);
    for (const p of plan.pairs) {
      expect(p.a < p.b).toBe(true);
      if (p.a === 'EV041' || p.b === 'EV041') expect(p.props.pairState).toBe('withdrawn');
    }
    expect(plan.settles.some((s) => s.contradictionId === 'C21')).toBe(false);
    expect(plan.settles.find((s) => s.contradictionId === 'C02')?.relation).toBe('RESOLVES');
    expect(plan.settles.find((s) => s.contradictionId === 'C01')?.relation).toBe('NARROWS');
  });

  it('hides remains photos by default and shows the portrait with a note (ADR-008)', () => {
    const remains = plan.media.filter((m) => m.id.startsWith('remains-'));
    expect(remains).toHaveLength(10);
    for (const m of remains) {
      expect(m.props).toMatchObject({
        sensitive: true,
        sensitivityReason: 'human_remains_minor',
        displayDefault: 'hidden',
        thumbnailsAllowed: false,
        excludeFromExport: true,
        excludeFromAi: true,
      });
    }
    expect(props(plan.media, 'jaryd-atadero.png')).toMatchObject({
      sensitive: false,
      displayDefault: 'shown',
      contentNote: 'minor_victim_portrait',
    });
    expect(
      plan.mediaLinks
        .filter((l) => l.relation === 'CREDITED_TO')
        .map((l) => l.targetId)
        .sort(),
    ).toEqual(expect.arrayContaining(['O001', 'O005']));
  });

  it('labels private witnesses role-first and keeps no legal name in label', () => {
    const p029 = props(plan.nodes, 'P029');
    expect(p029).toMatchObject({ privacy: 'private_witness', legalName: null, aliases: ['Janet'] });
    expect(p029.label).toBe(p029.displayName);
    for (const n of plan.nodes.filter((x) => x.props.privacy === 'private_witness')) {
      expect(n.props.label).toBe(n.props.displayName);
      expect(n.props.nameRevealDefault).toBe(false);
      expect(n.props.seedName).toBeUndefined();
      if (n.props.legalName) expect(n.props.label).not.toBe(n.props.legalName);
    }
  });

  it('shows officials and responders by recorded name (ADR-016 §7)', () => {
    const seedName = (id: string) => real.entities.find((e) => e.id === id)?.name?.trim();
    expect(PUBLIC_OFFICIALS_RESPONDERS).toHaveLength(23);
    expect(findings.publicOfficials).toEqual([...PUBLIC_OFFICIALS_RESPONDERS]);
    for (const id of [...PUBLIC_OFFICIALS_RESPONDERS, 'P030']) {
      const n = props(plan.nodes, id);
      expect(n.label, id).toBe(seedName(id));
      expect(n).toMatchObject({ privacy: null, displayName: null, legalName: null });
      expect(n.seedName).toBe(real.entities.find((e) => e.id === id)?.name);
      expect(n.seedNameSha256).toBeUndefined();
    }
    expect(props(plan.nodes, 'P039').privacyBasis).toBe('official_or_responder_public');
    // P030 (the resort manager) was never gated and stays public.
    expect(props(plan.nodes, 'P030').privacyBasis).toBeNull();
    // P073 (CSN director) is not on the list; its seed name is already a role label.
    expect(props(plan.nodes, 'P073')).toMatchObject({
      privacy: 'private_witness',
      privacyBasis: 'role_label_name',
      legalName: null,
    });
    expect(findings.privateWitnesses).toHaveLength(21);
    // Every remaining private witness already has a role label as its seed name.
    expect(findings.privateWitnesses.filter((p) => p.legalNameGated)).toEqual([]);
    expect(findings.privateWitnesses.every((p) => p.basis === 'role_label_name')).toBe(true);
    expect(findings.publicRoleOnly).toEqual(['P003', 'P005', 'P006']);
  });

  it('imports every entity as suggested, with no sign-off needed (ADR-016 §6)', () => {
    expect(plan.nodes).toHaveLength(238);
    for (const n of plan.nodes) {
      expect(n.props).toMatchObject({
        status: 'suggested',
        statusRule: 'import_default_suggested',
      });
      expect(n.props.signOffPending).toBeUndefined();
      expect(n.statusField).toBeUndefined();
    }
    expect(findings.countsByKind.nodesByStatus).toEqual({ suggested: 238 });
    expect(findings.needsSignOff.nodes).toBe(0);
    expect(findings.downgraded.nodes).toEqual([]);
  });

  it('has no stale-mapping warning for C21 / CP144', () => {
    expect(findings.errors).toEqual([]);
    expect(findings.warnings.filter((w) => /C21|CP144|stale/i.test(w))).toEqual([]);
    expect(props(plan.topics, 'C21')).toMatchObject({
      seedStatus: 'withdrawn',
      seedStatusLabel: 'withdrawn',
      state: 'withdrawn',
    });
    expect(plan.pairs.find((p) => p.id === 'CP144')?.props.seedTopicState).toBe('withdrawn');
  });
});

describe('seed vs mapping label disagreements fail validation', () => {
  it('fails on a topic seed_status that differs from contradictions.csv', () => {
    const inputs = clone();
    const row = inputs.topicsMap.find((t) => t.contradiction_id === 'C21') as Record<
      string,
      string
    >;
    row.seed_status = 'active';
    const { findings } = buildPlan(inputs, 'signed');
    expect(findings.errors).toContain('C21: seed_status differs from contradictions.csv');
    expect(findings.warnings.filter((w) => /stale/i.test(w))).toEqual([]);
  });

  it('fails on a pair seed_topic_state that differs from contradiction_pairs.csv', () => {
    const inputs = clone();
    const row = inputs.pairsMap.find((p) => p.id === 'CP144') as Record<string, string>;
    row.seed_topic_state = 'narrowed';
    const { findings } = buildPlan(inputs, 'signed');
    expect(findings.errors).toContain(
      'CP144: contradiction-pairs.csv disagrees with contradiction_pairs.csv',
    );
  });
});

describe('importSource', () => {
  it('is pinned to the frozen seed commit', () => {
    expect(FROZEN_IMPORT_SOURCE).toBe('seed/atadero@b110bad');
    const src = computeImportSource(findRepoRoot());
    expect(src.importSource).toMatch(/^seed\/atadero@b110bad(-dirty)?$/);
    expect(src.importSource).toBe(
      src.dirty ? FROZEN_IMPORT_SOURCE + '-dirty' : FROZEN_IMPORT_SOURCE,
    );
  });
});

describe('sign-off modes', () => {
  it('without sign-off downgrades confirmed / resolved / narrowed and lists them', () => {
    const { plan, findings } = buildPlan(real, 'without-signoff');
    expect(plan.assertions.filter((a) => a.props.status === 'confirmed')).toHaveLength(0);
    expect(findings.downgraded.assertions).toHaveLength(314);
    for (const id of findings.downgraded.assertions) {
      expect(props(plan.assertions, id)).toMatchObject({
        status: 'suggested',
        seedStatus: 'confirmed',
        signOffPending: true,
      });
    }
    expect(
      plan.topics.filter((t) => ['resolved', 'narrowed'].includes(String(t.props.state))),
    ).toHaveLength(0);
    expect(
      plan.pairs.filter((t) => ['resolved', 'narrowed'].includes(String(t.props.pairState))),
    ).toHaveLength(0);
    expect(props(plan.topics, 'C21').state).toBe('withdrawn');
    // Entities are suggested in every mode; --without-signoff has nothing to downgrade there.
    expect(plan.nodes.every((n) => n.props.status === 'suggested')).toBe(true);
    expect(findings.downgraded.nodes).toEqual([]);
    for (const rows of [plan.nodes, plan.assertions]) {
      for (const r of rows) expect(r.props.status).not.toBe('rejected');
    }
  });

  it('signed keeps confirmed rows and downgrades nothing', () => {
    const { findings } = buildPlan(real, 'signed');
    expect(findings.downgraded.assertions).toEqual([]);
    expect(findings.needsSignOff.assertions).toBe(314);
  });
});

describe('fail closed on excluded sources (ADR-012) and wrong counts', () => {
  it('rejects evidence with a CanAm source key, URL or title', () => {
    for (const patch of [
      { source_key: 'CANAM', independence_group: 'CANAM' },
      { source_url: 'https://www.canammissing.com/x' },
      { source_title: 'Missing 411 western United States' },
    ]) {
      const inputs = clone();
      Object.assign(inputs.evidence[0] as object, patch);
      const { findings } = buildPlan(inputs, 'signed');
      expect(findings.exclusions.length).toBeGreaterThan(0);
    }
  });

  it('rejects a retired id coming back as an entity, link or support', () => {
    const inputs = clone();
    inputs.entities.push({ ...(inputs.entities[0] as Record<string, string>), id: 'P027' });
    inputs.relationships.push({
      ...(inputs.relationships[0] as Record<string, string>),
      id: 'R132',
    });
    (inputs.evidence[0] as Record<string, string>).supports += ';D014';
    const { findings } = buildPlan(inputs, 'signed');
    const ids = findings.exclusions.map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['P027', 'R132', 'EV001']));
  });

  it('rejects an entity or media row naming CanAm', () => {
    const inputs = clone();
    (inputs.entities[5] as Record<string, string>).notes = 'per CanAm';
    (inputs.media[0] as Record<string, string>).source_url = 'https://canammissing.com/p.jpg';
    const { findings } = buildPlan(inputs, 'signed');
    expect(findings.exclusions.map((x) => x.kind).sort()).toEqual(['entity', 'media']);
  });

  it('flags a frozen-count mismatch', () => {
    const inputs = clone();
    inputs.evidence.pop();
    const { findings } = buildPlan(inputs, 'signed');
    expect(findings.frozenMismatches.map((m) => m.key)).toContain('evidence');
    expect(checkFrozenCounts({ ...FROZEN_COUNTS, pairs: 186 })).toEqual([
      { key: 'pairs', expected: 187, actual: 186 },
    ]);
  });

  it('flags a mapping row that disagrees with the seed', () => {
    const inputs = clone();
    (inputs.relTypeMap[0] as Record<string, string>).confidence = '0.1';
    expect(buildPlan(inputs, 'signed').findings.errors.join('\n')).toMatch(
      /R001: confidence differs/,
    );
  });

  it('warns but does not fail when a listed media file is missing', () => {
    const inputs = clone();
    inputs.mediaPresent['book-p137.jpg'] = false;
    const { plan, findings } = buildPlan(inputs, 'signed');
    expect(findings.errors).toEqual([]);
    expect(findings.missingMedia).toEqual(['book-p137.jpg']);
    expect(props(plan.media, 'book-p137.jpg').fileMissing).toBe(true);
  });
});
