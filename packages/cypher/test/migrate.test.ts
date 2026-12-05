import { describe, expect, it } from 'vitest';
import {
  MigrationError,
  checksum,
  loadMigrations,
  orderMigrationFiles,
  planMigrations,
  splitStatements,
  type MigrationSource,
} from '../src/migrate';

describe('orderMigrationFiles', () => {
  it('orders numerically and ignores non-cypher files', () => {
    expect(
      orderMigrationFiles(['010_ten.cypher', 'README.md', '002_two.cypher', '001_one.cypher']),
    ).toEqual([
      { id: '001', filename: '001_one.cypher' },
      { id: '002', filename: '002_two.cypher' },
      { id: '010', filename: '010_ten.cypher' },
    ]);
  });

  it('rejects bad names and duplicate numbers loudly', () => {
    expect(() => orderMigrationFiles(['1_short.cypher'])).toThrow(MigrationError);
    expect(() => orderMigrationFiles(['001-dash.cypher'])).toThrow(/Bad migration filename/);
    expect(() => orderMigrationFiles(['001_a.cypher', '001_b.cypher'])).toThrow(/Duplicate/);
  });
});

describe('splitStatements', () => {
  it('splits on semicolons and drops comments and blanks', () => {
    const script = `// header; with a semicolon
CREATE CONSTRAINT a IF NOT EXISTS FOR (n:A) REQUIRE n.id IS UNIQUE;

/* block; comment */
CREATE INDEX b IF NOT EXISTS FOR (n:B) ON (n.x);
;
`;
    expect(splitStatements(script)).toEqual([
      'CREATE CONSTRAINT a IF NOT EXISTS FOR (n:A) REQUIRE n.id IS UNIQUE',
      'CREATE INDEX b IF NOT EXISTS FOR (n:B) ON (n.x)',
    ]);
  });

  it('keeps semicolons inside strings and backtick identifiers', () => {
    expect(
      splitStatements('RETURN \'a;b\' AS x; RETURN "c;\\"d" AS `y;``z`; RETURN 1 // tail;'),
    ).toEqual(["RETURN 'a;b' AS x", 'RETURN "c;\\"d" AS `y;``z`', 'RETURN 1']);
  });

  it('fails on unterminated strings or comments', () => {
    expect(() => splitStatements("RETURN 'oops")).toThrow(MigrationError);
    expect(() => splitStatements('/* never closed')).toThrow(MigrationError);
  });
});

describe('checksum', () => {
  it('is stable sha256 hex and ignores CRLF vs LF', () => {
    expect(checksum('a\nb')).toMatch(/^[0-9a-f]{64}$/);
    expect(checksum('a\r\nb')).toBe(checksum('a\nb'));
    expect(checksum('a\nb')).not.toBe(checksum('a\nc'));
  });
});

describe('planMigrations', () => {
  const src = (id: string, body: string): MigrationSource => ({
    id,
    filename: id + '_m.cypher',
    checksum: checksum(body),
    statements: [body],
  });
  const sources = [src('001', 'A'), src('002', 'B'), src('003', 'C')];

  it('returns pending migrations in order and skips applied ones', () => {
    const applied = [{ id: '001', filename: '001_m.cypher', checksum: checksum('A') }];
    expect(planMigrations(sources, applied).map((m) => m.id)).toEqual(['002', '003']);
  });

  it('is idempotent: nothing pending once all are applied', () => {
    const applied = sources.map(({ id, filename, checksum }) => ({ id, filename, checksum }));
    expect(planMigrations(sources, applied)).toEqual([]);
  });

  it('errors loudly if an applied migration changed', () => {
    const applied = [{ id: '002', filename: '002_m.cypher', checksum: checksum('B-edited') }];
    expect(() => planMigrations(sources, applied)).toThrow(/Checksum changed/);
  });

  it('errors if an applied migration is missing or renamed', () => {
    expect(() =>
      planMigrations(sources, [{ id: '009', filename: '009_x.cypher', checksum: 'x' }]),
    ).toThrow(/missing from disk/);
    expect(() =>
      planMigrations(sources, [{ id: '001', filename: '001_old.cypher', checksum: checksum('A') }]),
    ).toThrow(/renamed/);
  });
});

describe('repository migrations', () => {
  it('parse, are idempotent and use no Enterprise-only constraints', async () => {
    const migrations = await loadMigrations();
    expect(migrations.map((m) => m.filename)).toEqual([
      '001_constraints.cypher',
      '002_indexes.cypher',
      '003_wall_layout.cypher',
    ]);
    for (const m of migrations) {
      for (const s of m.statements) {
        expect(s, s).toMatch(/^CREATE (CONSTRAINT|INDEX) [A-Za-z_]+ IF NOT EXISTS\b/);
        expect(s).not.toMatch(/IS NOT NULL|IS NODE KEY|IS RELATIONSHIP KEY|IS KEY|IS ::|apoc\./i);
      }
    }
  });

  it('cover the required labels and the RELATED_TO.id relationship index', async () => {
    const all = (await loadMigrations()).flatMap((m) => m.statements).join('\n');
    for (const label of ['Case', 'Node', 'Assertion', 'Evidence', 'Contradiction', 'Media']) {
      expect(all).toMatch(new RegExp('FOR \\(\\w+:' + label + '\\) REQUIRE'));
    }
    expect(all).toMatch(/FOR \(\)-\[r:RELATED_TO\]-\(\) REQUIRE \(r\.caseId, r\.id\) IS UNIQUE/);
    expect(all).toMatch(/FOR \(\)-\[r:RELATED_TO\]-\(\) ON \(r\.id\)/);
    expect(all).toMatch(/FOR \(k:Contradiction\) ON \(k\.caseId, k\.state\)/);
    expect(all).toMatch(/FOR \(a:Assertion\) ON \(a\.caseId, a\.status\)/);
    expect(all).toMatch(/FOR \(n:Node\) ON \(n\.caseId, n\.type\)/);
  });
});
