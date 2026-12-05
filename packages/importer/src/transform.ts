import { createHash } from 'node:crypto';
import {
  EXCLUDED_SOURCES,
  findExclusion,
  isRestrictedLocalPath,
  type SeedAssertionRow,
  type SeedCitation,
  type SeedLink,
  type SeedMediaLink,
  type SeedPairRow,
  type SeedPropValue,
  type SeedProps,
  type SeedRow,
  type SeedSettle,
} from '@crw/cypher';
import {
  CONTRADICTION_STATES,
  EntityId,
  NODE_TYPES,
  Qualifier,
  REL_TYPE_ATTRIBUTES,
  RESERVED_SCHEMA_LABELS,
  RelType,
  SOURCE_TYPES,
  type ContradictionState,
  type LinkStatus,
  type NodeType,
} from '@crw/shared';
import type { CsvRecord } from './csv';
import type { SeedInputs } from './load';

// ---------------------------------------------------------------------------------------------
// Constants from the decision record and seed mapping
// ---------------------------------------------------------------------------------------------

/** Frozen seed of 2026-12-04 (CLAUDE.md, seed-mapping.md "Seed at a glance"). */
export const FROZEN_COUNTS = {
  entities: 238,
  relationships: 355,
  evidence: 129,
  contradictions: 40,
  pairs: 187,
  activePairs: 167,
  withdrawnPairs: 20,
} as const;
export type FrozenCounts = { [K in keyof typeof FROZEN_COUNTS]: number };

/** Further counts the mapping states for the frozen seed (seed-mapping §3.8, §6, §8). */
export const EXPECTED_DERIVED = {
  assertionSupports: 433,
  nodeSupports: 335,
  media: 23,
  sensitiveMedia: 10,
  excludedStubs: 1,
} as const;

/** ADR-004: seed Object -> Item, with misfits flagged in properties.misfit. */
export const OBJECT_MISFITS: Readonly<Record<string, string>> = {
  X010: 'program',
  X007: 'trace',
  X008: 'trace',
  X013: 'trace',
  X017: 'trace',
  X019: 'animal',
};

/** ADR-003 §3: the only listed exact inverse that may be flipped on import. */
export const ALLOWED_FLIPS: Readonly<Record<string, string>> = { DOCUMENTED_IN: 'DOCUMENTS' };

/** ADR-011 safety net: dropped duplicates and the links whose support they remap to. */
export const DROPPED_DUPLICATES: Readonly<Record<string, string>> = {
  R113: 'R358',
  R114: 'R359',
  R115: 'R360',
};

/** ADR-007 §2 safety net: these sections belong under D028, never directly under D002. */
export const ES_SUPPLEMENTS = ['D029', 'D030', 'D031'];

export const BOOK_ISBN = '978-1542751391';

const SEED_TYPE_TO_WALL: Readonly<Record<string, NodeType>> = {
  Person: 'Person',
  Location: 'Location',
  Organization: 'Organization',
  Event: 'Event',
  Document: 'Document',
  Vehicle: 'Vehicle',
  Object: 'Item',
};
const ID_PREFIX: Readonly<Record<string, string>> = {
  P: 'Person',
  L: 'Location',
  O: 'Organization',
  E: 'Event',
  D: 'Document',
  V: 'Vehicle',
  X: 'Object',
};

// ---------------------------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------------------------

export type SignOffMode = 'signed' | 'without-signoff' | 'missing';

/** ADR-002 §1: seed status -> wall status. Never returns `rejected`. */
export function mapSeedStatus(seed: string): Exclude<LinkStatus, 'rejected'> | null {
  switch (seed) {
    case 'confirmed':
      return 'confirmed';
    case 'disputed':
      return 'disputed';
    case 'speculative':
      return 'suggested';
    default:
      return null;
  }
}

/** Split a `;`-separated id list, dropping blanks. */
export function splitList(v: string | undefined): string[] {
  return (v ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitInts(v: string | undefined): number[] | null {
  const parts = splitList(v);
  if (parts.length === 0) return null;
  return parts.map((p) => {
    if (!/^\d+$/.test(p)) throw new Error('not an integer page: ' + p);
    return Number(p);
  });
}

function blankToNull(v: string | undefined): string | null {
  return v === undefined || v.trim() === '' ? null : v;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Parse seed `properties`: split on `|`, then on a `;` that precedes `key=` (seed-mapping §7).
 * A `;` used as punctuation inside a value is kept. Duplicate keys get a numeric suffix. Pure.
 */
export function parseProperties(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw.trim()) return out;
  const parts = raw.split('|').flatMap((p) => p.split(/;(?=\s*[A-Za-z0-9_]+=)/));
  let lastKey: string | null = null;
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) {
      if (lastKey !== null) out[lastKey] = out[lastKey] + '|' + part;
      else out['_unkeyed'] = part.trim();
      continue;
    }
    let key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key in out) {
      let i = 2;
      while (key + '_' + i in out) i++;
      key = key + '_' + i;
    }
    out[key] = value;
    lastKey = key;
  }
  return out;
}

/**
 * Parse a seed date such as `1999-10-02`, `1999-10`, `c.2005`, `1999-10-02 to 1999-10-04`,
 * `2003-06-05/06`, `1999-present` or `accessed 2026-11-23`. Returns the leading ISO-style start
 * (year, year-month or full date), whether it is circa, and the raw value. Never invents a date.
 */
export function parseSeedDate(raw: string): { start: string | null; circa: boolean } {
  const v = raw.trim();
  if (!v) return { start: null, circa: false };
  const m = /^(c\.\s*)?(\d{4}(?:-\d{2}(?:-\d{2})?)?)/.exec(v);
  if (m) return { start: m[2] ?? null, circa: Boolean(m[1]) };
  const acc = /^accessed\s+(\d{4}-\d{2}-\d{2})/.exec(v);
  if (acc) return { start: acc[1] ?? null, circa: false };
  return { start: null, circa: false };
}

// ---------------------------------------------------------------------------------------------
// Privacy (ADR-009)
// ---------------------------------------------------------------------------------------------

export interface PrivacyDecision {
  privacy: 'private_witness' | 'public_role_only' | null;
  /** Why this privacy was chosen (proposed ADR-016: there is no privacy column yet). */
  basis: string | null;
  displayName: string | null;
  /** Only when a loadable field provides a legal name; never re-introduced from elsewhere. */
  legalName: string | null;
  aliases: string[];
  aliasKinds: string[];
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Decide privacy and the role-first display name for a Person (ADR-009 and its 2026-12-04
 * amendment). The seed has no `privacy` column, so the rule is conservative:
 * - `name` is already a role label (starts with "Witness", or equals the `role` property, or the
 *   notes say the real name is withheld) -> private_witness, displayName = name, no legalName.
 * - notes say "displayed by role only" -> private_witness, displayName = the role, and the
 *   recorded `name` becomes the gated legalName (it is a loadable field).
 * - notes say "public role only" / "in her role as ... only" -> public_role_only.
 * A TRE pseudonym named in the notes ("pseudonym 'Janet'") is kept as an alias. Pure.
 */
export function decidePrivacy(
  type: string,
  name: string,
  notes: string,
  props: Record<string, string>,
): PrivacyDecision {
  const none: PrivacyDecision = {
    privacy: null,
    basis: null,
    displayName: null,
    legalName: null,
    aliases: [],
    aliasKinds: [],
  };
  if (type !== 'Person') return none;
  const role = (props.role ?? '').trim();
  const aliases: string[] = [];
  const aliasKinds: string[] = [];
  for (const m of notes.matchAll(/pseudonym\s+'([^']+)'/gi)) {
    if (m[1] && !aliases.includes(m[1])) {
      aliases.push(m[1]);
      aliasKinds.push('pseudonym');
    }
  }
  const nameIsRoleLabel =
    /^witness\b/i.test(name.trim()) ||
    (role !== '' && name.trim().toLowerCase() === role.toLowerCase()) ||
    /real name withheld/i.test(notes);
  if (nameIsRoleLabel) {
    return {
      privacy: 'private_witness',
      basis: 'role_label_name',
      displayName: name.trim(),
      legalName: null,
      aliases,
      aliasKinds,
    };
  }
  if (/displayed by role only/i.test(notes)) {
    const first = role.split(';')[0]?.trim() ?? '';
    return {
      privacy: 'private_witness',
      basis: 'seed_note_displayed_by_role_only',
      displayName: first ? capitalize(first) : 'Private witness',
      legalName: name.trim() || null,
      aliases,
      aliasKinds,
    };
  }
  if (
    /public role only/i.test(notes) ||
    /\bin (her|his|their) role as\b[^.]*\bonly\b/i.test(notes)
  ) {
    return { ...none, privacy: 'public_role_only', basis: 'seed_note_public_role_only' };
  }
  return { ...none, aliases, aliasKinds };
}

// ---------------------------------------------------------------------------------------------
// Evidence source fields (ADR-007 §5, seed-mapping §3.7)
// ---------------------------------------------------------------------------------------------

export interface SourceFields {
  sourceUrl: string | null;
  sourceRef: string | null;
  sourceAccess: string | null;
  sourceNote: string | null;
  isbn: string | null;
  /** Stored for drift comparison; a `_raw/` path is replaced by a marker, never kept. */
  seedSourceUrl: string | null;
}

/** Map seed `source_url` + `source_key`. `_raw/` paths become null / D002 / restricted_local. */
export function mapSource(sourceUrl: string, sourceKey: string): SourceFields {
  const raw = sourceUrl.trim();
  const out: SourceFields = {
    sourceUrl: null,
    sourceRef: null,
    sourceAccess: null,
    sourceNote: null,
    isbn: null,
    seedSourceUrl: raw || null,
  };
  if (isRestrictedLocalPath(raw)) {
    return {
      ...out,
      sourceRef: 'D002',
      sourceAccess: 'restricted_local',
      seedSourceUrl: '[restricted_local]',
    };
  }
  if (/^https?:\/\//i.test(raw)) out.sourceUrl = raw;
  else if (raw) {
    const isbn = /^isbn:\s*([0-9Xx-]+)/.exec(raw);
    if (isbn) out.isbn = isbn[1] ?? null;
    out.sourceNote = raw;
  }
  if (sourceKey === 'BOOK') {
    out.sourceRef = 'D007';
    out.isbn = out.isbn ?? BOOK_ISBN;
  } else if (sourceKey === 'SR') {
    out.sourceRef = 'D002';
    if (!out.sourceUrl) out.sourceAccess = 'restricted_local';
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------------------------

/** A planned row plus the stored-vs-incoming comparison used for the drift report. */
export interface PlannedRow extends SeedRow {
  compare: Record<string, SeedPropValue>;
  /** Status-like field compared with its seed value (never overwritten on re-import). */
  statusField?: { field: string; expected: string; pendingValue: string };
  redactCompare?: boolean;
}
export interface PlannedAssertion extends SeedAssertionRow {
  compare: Record<string, SeedPropValue>;
  statusField: { field: string; expected: string; pendingValue: string };
}
export interface PlannedPair extends SeedPairRow {
  compare: Record<string, SeedPropValue>;
  statusField: { field: string; expected: string; pendingValue: string };
}

export interface ImportPlan {
  nodes: PlannedRow[];
  excludedStubs: PlannedRow[];
  evidence: PlannedRow[];
  assertions: PlannedAssertion[];
  supportsAssertion: SeedLink[];
  supportsNode: SeedLink[];
  citations: SeedCitation[];
  topics: PlannedRow[];
  concernsNode: SeedLink[];
  concernsAssertion: SeedLink[];
  settles: SeedSettle[];
  pairs: PlannedPair[];
  media: PlannedRow[];
  mediaLinks: SeedMediaLink[];
}

export interface ExclusionFinding {
  kind: string;
  id: string;
  field: string;
  hit: string;
}

export interface PlanFindings {
  inputCounts: FrozenCounts & { assertionSupports: number; nodeSupports: number; media: number };
  frozenMismatches: { key: string; expected: number; actual: number }[];
  errors: string[];
  warnings: string[];
  exclusions: ExclusionFinding[];
  misfits: { id: string; misfit: string }[];
  flippedDirections: {
    id: string;
    seedRelType: string;
    wallType: string;
    from: string;
    to: string;
  }[];
  renamedReservedTypes: { id: string; seedRelType: string; wallType: string }[];
  parentRewrites: { id: string; from: string; oldParent: string; newParent: string }[];
  skippedDuplicates: string[];
  excludedStubs: { id: string; reason: string; citedByPairs: string[] }[];
  privateWitnesses: { id: string; displayName: string; basis: string; legalNameGated: boolean }[];
  publicRoleOnly: string[];
  missingMedia: string[];
  sensitiveMedia: string[];
  downgraded: { nodes: string[]; assertions: string[]; topics: string[]; pairs: string[] };
  /** Rows that need sign-off (confirmed / resolved / narrowed) before the downgrade. */
  needsSignOff: { nodes: number; assertions: number; topics: number; pairs: number };
  countsByKind: Record<string, Record<string, number>>;
}

function tally(values: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function indexBy(rows: readonly CsvRecord[], key: string, file: string, errors: string[]) {
  const map = new Map<string, CsvRecord>();
  for (const r of rows) {
    const id = r[key] ?? '';
    if (map.has(id)) errors.push(file + ': duplicate id ' + id);
    map.set(id, r);
  }
  return map;
}

/** Scan free text for an excluded-source alias, hostname or retired id (ADR-012). Pure. */
function scanText(
  out: ExclusionFinding[],
  kind: string,
  id: string,
  field: string,
  text: string | undefined,
) {
  if (!text) return;
  const hit = findExclusion({ sourceTitle: text, sourceUrl: /^https?:/i.test(text) ? text : null });
  if (hit) out.push({ kind, id, field, hit });
}

function eq(a: string | undefined, b: string | undefined): boolean {
  return (a ?? '') === (b ?? '');
}

/**
 * Build the import plan from parsed inputs. Pure: no I/O. Validation problems go to
 * `findings.errors` (the caller must refuse to write if any exist); excluded-source matches go
 * to `findings.exclusions` (also fatal, ADR-012 §2).
 */
export function buildPlan(
  inputs: SeedInputs,
  mode: SignOffMode,
): { plan: ImportPlan; findings: PlanFindings } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const exclusions: ExclusionFinding[] = [];
  const retired = new Set<string>(EXCLUDED_SOURCES.retiredIds);
  const downgrade = mode === 'without-signoff';

  // ---- entities -----------------------------------------------------------------------------
  const entityById = indexBy(inputs.entities, 'id', 'entities.csv', errors);
  const documentIds = new Set<string>();
  for (const e of inputs.entities) {
    const id = e.id ?? '';
    if (!EntityId.safeParse(id).success) errors.push('entities.csv: bad id ' + id);
    if (retired.has(id)) exclusions.push({ kind: 'entity', id, field: 'id', hit: 'retired_id' });
    const wall = SEED_TYPE_TO_WALL[e.type ?? ''];
    if (!wall) errors.push('entities.csv: ' + id + ' has unknown type ' + e.type);
    if (ID_PREFIX[id.charAt(0)] !== e.type) {
      errors.push('entities.csv: ' + id + ' prefix does not match type ' + e.type);
    }
    if (wall === 'Document') documentIds.add(id);
    scanText(exclusions, 'entity', id, 'name', e.name);
    scanText(exclusions, 'entity', id, 'properties', e.properties);
    scanText(exclusions, 'entity', id, 'notes', e.notes);
  }
  for (const id of Object.keys(OBJECT_MISFITS)) {
    if (entityById.get(id)?.type !== 'Object')
      errors.push('ADR-004 misfit ' + id + ' is not an Object');
  }

  // ---- relationships + rel-type-map ---------------------------------------------------------
  const relMap = indexBy(inputs.relTypeMap, 'relationship_id', 'rel-type-map.csv', errors);
  const relIds = new Set<string>();
  const assertions: PlannedAssertion[] = [];
  const flippedDirections: PlanFindings['flippedDirections'] = [];
  const renamedReservedTypes: PlanFindings['renamedReservedTypes'] = [];
  const parentRewrites: PlanFindings['parentRewrites'] = [];
  const skippedDuplicates: string[] = [];
  const seenRel = new Set<string>();
  const reserved = new Set<string>(RESERVED_SCHEMA_LABELS);
  let needsAssertions = 0;
  const downgradedAssertions: string[] = [];

  for (const r of inputs.relationships) {
    const id = r.id ?? '';
    if (seenRel.has(id)) errors.push('relationships.csv: duplicate id ' + id);
    seenRel.add(id);
    if (retired.has(id) || retired.has(r.from_id ?? '') || retired.has(r.to_id ?? '')) {
      exclusions.push({ kind: 'relationship', id, field: 'id/endpoints', hit: 'retired_id' });
      continue;
    }
    scanText(exclusions, 'relationship', id, 'notes', r.notes);
    if (id in DROPPED_DUPLICATES) {
      skippedDuplicates.push(id);
      continue;
    }
    const m = relMap.get(id);
    if (!m) {
      errors.push('rel-type-map.csv: no row for ' + id);
      continue;
    }
    relIds.add(id);
    const flipped = m.direction_flipped === 'true';
    if (!eq(m.seed_rel_type, r.rel_type)) errors.push(id + ': seed_rel_type differs from rel_type');
    if (!eq(m.seed_status, r.status)) errors.push(id + ': seed_status differs from status');
    if (Number(m.confidence) !== Number(r.confidence)) errors.push(id + ': confidence differs');
    if (!eq(m.seed_date, r.date)) errors.push(id + ': seed_date differs from date');
    if (!eq(m.seed_notes, r.notes)) errors.push(id + ': seed_notes differs from notes');
    const fromId = flipped ? (r.to_id ?? '') : (r.from_id ?? '');
    let toId = flipped ? (r.from_id ?? '') : (r.to_id ?? '');
    if (!eq(m.from_id, fromId) || !eq(m.to_id, toId)) {
      errors.push(id + ': rel-type-map endpoints do not match the seed (flip=' + flipped + ')');
    }
    if (flipped) {
      if (ALLOWED_FLIPS[r.rel_type ?? ''] !== m.wall_type) {
        errors.push(id + ': direction flip is not a listed exact inverse (ADR-003 §3)');
      }
      flippedDirections.push({
        id,
        seedRelType: r.rel_type ?? '',
        wallType: m.wall_type ?? '',
        from: fromId,
        to: toId,
      });
    }
    const wallType = m.wall_type ?? '';
    if (!RelType.safeParse(wallType).success)
      errors.push(id + ': wall_type not in vocabulary: ' + wallType);
    if (reserved.has(wallType)) errors.push(id + ': wall_type is a reserved schema label');
    if (reserved.has(r.rel_type ?? '')) {
      renamedReservedTypes.push({ id, seedRelType: r.rel_type ?? '', wallType });
    }
    const attrs = REL_TYPE_ATTRIBUTES[wallType as RelType];
    if (attrs) {
      if (
        String(attrs.symmetric) !== m.symmetric ||
        String(attrs.negative) !== m.negative ||
        String(attrs.analytic) !== m.analytic
      ) {
        errors.push(id + ': vocabulary attributes differ from packages/shared');
      }
    }
    const qualifier = blankToNull(m.qualifier);
    if (qualifier !== null && !Qualifier.safeParse(qualifier).success) {
      errors.push(id + ': bad qualifier ' + qualifier);
    }
    const wallStatus = mapSeedStatus(r.status ?? '');
    if (!wallStatus) {
      errors.push(id + ': unknown seed status ' + r.status);
      continue;
    }
    if (wallStatus !== m.wall_status)
      errors.push(id + ': wall_status differs from ADR-002 mapping');
    const confidence = Number(r.confidence);
    if (!(confidence >= 0 && confidence <= 1)) errors.push(id + ': confidence out of range');
    if (!entityById.has(fromId) || !entityById.has(toId)) {
      errors.push(id + ': endpoint not in entities.csv');
    }
    // ADR-007 §2 safety net (expected no-op on the frozen seed).
    let parentRewritten = false;
    if (wallType === 'PART_OF' && ES_SUPPLEMENTS.includes(fromId) && toId === 'D002') {
      parentRewrites.push({ id, from: fromId, oldParent: toId, newParent: 'D028' });
      toId = 'D028';
      parentRewritten = true;
    }
    if (wallStatus === 'confirmed') needsAssertions++;
    const pending = downgrade && wallStatus === 'confirmed';
    if (pending) downgradedAssertions.push(id);
    const status: LinkStatus = pending ? 'suggested' : wallStatus;
    const date = parseSeedDate(r.date ?? '');
    const props: SeedProps = {
      type: wallType,
      qualifier,
      status,
      confidence,
      signOffPending: pending,
      seedWallStatus: wallStatus,
      seedRelType: r.rel_type ?? '',
      seedStatus: r.status ?? '',
      seedConfidence: confidence,
      seedFromId: r.from_id ?? '',
      seedToId: r.to_id ?? '',
      seedDirectionFlipped: flipped,
      seedDate: blankToNull(r.date),
      date: date.start,
      dateCirca: date.circa,
      notes: blankToNull(r.notes),
      seedNotes: blankToNull(r.notes),
      symmetric: attrs?.symmetric ?? false,
      negative: attrs?.negative ?? false,
      analytic: attrs?.analytic ?? true,
      parentRewritten,
    };
    assertions.push({
      id,
      fromId,
      toId,
      props,
      edgeProps: { type: wallType, qualifier, status, confidence, seedRelType: r.rel_type ?? '' },
      compare: {
        type: wallType,
        qualifier,
        confidence,
        seedRelType: r.rel_type ?? '',
        seedStatus: r.status ?? '',
        seedConfidence: confidence,
        seedFromId: r.from_id ?? '',
        seedToId: r.to_id ?? '',
        seedDirectionFlipped: flipped,
        seedDate: blankToNull(r.date),
        seedNotes: blankToNull(r.notes),
        fromId,
        toId,
      },
      statusField: { field: 'status', expected: wallStatus, pendingValue: 'suggested' },
    });
  }
  for (const id of relMap.keys()) {
    if (!seenRel.has(id)) errors.push('rel-type-map.csv: ' + id + ' not in relationships.csv');
  }

  // ---- evidence + locators ------------------------------------------------------------------
  const locById = indexBy(inputs.evidenceLocators, 'evidence_id', 'evidence-locators.csv', errors);
  const evidenceIds = new Set<string>();
  const evidence: PlannedRow[] = [];
  const supportsAssertion: SeedLink[] = [];
  const supportsNode: SeedLink[] = [];
  const citations: SeedCitation[] = [];
  const bestReliability = new Map<string, number>();
  const sourceTypes: string[] = [];
  const seenEv = new Set<string>();

  for (const e of inputs.evidence) {
    const id = e.id ?? '';
    if (seenEv.has(id)) errors.push('evidence.csv: duplicate id ' + id);
    seenEv.add(id);
    const hit = findExclusion({
      id,
      sourceKey: e.source_key,
      independenceGroup: e.independence_group,
      sourceUrl: e.source_url,
      sourceTitle: e.source_title,
    });
    if (hit) exclusions.push({ kind: 'evidence', id, field: 'source', hit });
    scanText(exclusions, 'evidence', id, 'claim', e.claim);
    if (!EntityId.safeParse(id).success) errors.push('evidence.csv: bad id ' + id);
    const reliability = Number(e.reliability);
    if (!(reliability >= 0 && reliability <= 1)) errors.push(id + ': reliability out of range');
    if (!(SOURCE_TYPES as readonly string[]).includes(e.source_type ?? '')) {
      errors.push(id + ': unknown source_type ' + e.source_type);
    }
    sourceTypes.push(e.source_type ?? '');
    const loc = locById.get(id);
    if (!loc) {
      errors.push('evidence-locators.csv: no row for ' + id);
      continue;
    }
    if (
      !eq(loc.source_key, e.source_key) ||
      !eq(loc.independence_group, e.independence_group) ||
      !eq(loc.source_type, e.source_type) ||
      Number(loc.reliability) !== reliability ||
      !eq(loc.locator_raw, e.page_locator)
    ) {
      errors.push(id + ': evidence-locators.csv disagrees with evidence.csv');
    }
    const sectionIds = splitList(loc.section_ids);
    if (sectionIds.join(';') !== splitList(e.section).join(';')) {
      errors.push(id + ': section_ids differ from evidence.csv section');
    }
    const hasLocator = loc.has_locator === 'true';
    let pages: number[] | null = null;
    let scanPages: number[] | null = null;
    try {
      pages = splitInts(loc.pages);
      scanPages = splitInts(loc.scan_pages);
    } catch (err) {
      errors.push(id + ': ' + (err instanceof Error ? err.message : String(err)));
    }
    const documentId = blankToNull(loc.document);
    if (hasLocator !== (documentId !== null || sectionIds.length > 0)) {
      errors.push(id + ': has_locator inconsistent with document/section_ids');
    }
    for (const d of [documentId, ...sectionIds]) {
      if (d && !documentIds.has(d))
        errors.push(id + ': cited document ' + d + ' is not a Document');
    }
    if (documentId) {
      citations.push({ evidenceId: id, documentId, role: 'primary', pages, scanPages });
    }
    for (const sec of sectionIds) {
      citations.push({ evidenceId: id, documentId: sec, role: 'section', pages, scanPages });
    }

    const supports = splitList(e.supports);
    for (const raw of supports) {
      if (retired.has(raw)) {
        exclusions.push({ kind: 'evidence', id, field: 'supports', hit: 'retired_id:' + raw });
        continue;
      }
      const target = DROPPED_DUPLICATES[raw] ?? raw;
      if (target !== raw) warnings.push(id + ': support ' + raw + ' remapped to ' + target);
      if (target.startsWith('R')) {
        if (!seenRel.has(target)) errors.push(id + ': supports unknown link ' + target);
        supportsAssertion.push({ sourceId: id, targetId: target });
      } else {
        if (!entityById.has(target)) errors.push(id + ': supports unknown entity ' + target);
        supportsNode.push({ sourceId: id, targetId: target });
        if (reliability > (bestReliability.get(target) ?? -1))
          bestReliability.set(target, reliability);
      }
    }
    const src = mapSource(e.source_url ?? '', e.source_key ?? '');
    const date = parseSeedDate(e.source_date ?? '');
    evidenceIds.add(id);
    const identity: SeedProps = {
      claim: e.claim ?? '',
      sourceTitle: blankToNull(e.source_title),
      sourceUrl: src.sourceUrl,
      sourceRef: src.sourceRef,
      sourceAccess: src.sourceAccess,
      sourceNote: src.sourceNote,
      isbn: src.isbn,
      sourceDate: date.start,
      sourceDateRaw: blankToNull(e.source_date),
      sourceType: e.source_type ?? '',
      reliability,
      sourceKey: blankToNull(e.source_key),
      independenceGroup: blankToNull(e.independence_group),
      locatorDocumentId: documentId,
      locatorPages: pages,
      locatorScanPages: scanPages,
      locatorRaw: blankToNull(loc.locator_raw),
      locatorSectionIds: sectionIds.length ? sectionIds : null,
      seedSourceUrl: src.seedSourceUrl,
      seedSupports: supports,
    };
    evidence.push({ id, props: identity, compare: { ...identity } });
  }
  for (const id of locById.keys()) {
    if (!seenEv.has(id)) errors.push('evidence-locators.csv: ' + id + ' not in evidence.csv');
  }

  // ---- nodes (after evidence: entity status uses supporting reliability) ----------------------
  const nodes: PlannedRow[] = [];
  const misfits: PlanFindings['misfits'] = [];
  const privateWitnesses: PlanFindings['privateWitnesses'] = [];
  const publicRoleOnly: string[] = [];
  const downgradedNodes: string[] = [];
  let needsNodes = 0;
  for (const e of inputs.entities) {
    const id = e.id ?? '';
    const wallType = SEED_TYPE_TO_WALL[e.type ?? ''];
    if (!wallType || retired.has(id)) continue;
    const parsed = parseProperties(e.properties ?? '');
    const properties: Record<string, string> = { ...parsed };
    if (e.type === 'Object') properties.seedType = 'Object';
    const misfit = OBJECT_MISFITS[id];
    if (misfit) {
      properties.misfit = misfit;
      misfits.push({ id, misfit });
    }
    const p = decidePrivacy(e.type ?? '', e.name ?? '', e.notes ?? '', parsed);
    if (p.privacy === 'private_witness') {
      privateWitnesses.push({
        id,
        displayName: p.displayName ?? '',
        basis: p.basis ?? '',
        legalNameGated: p.legalName !== null,
      });
    } else if (p.privacy === 'public_role_only') publicRoleOnly.push(id);
    const isPrivate = p.privacy === 'private_witness';
    // Proposed rule (seed-mapping §4 [PROPOSED], ADR-016 proposed): confirmed if any supporting
    // evidence has reliability >= 0.6, else suggested. Confirmed still needs the sign-off.
    const derived: 'confirmed' | 'suggested' =
      (bestReliability.get(id) ?? -1) >= 0.6 ? 'confirmed' : 'suggested';
    if (derived === 'confirmed') needsNodes++;
    const pending = downgrade && derived === 'confirmed';
    if (pending) downgradedNodes.push(id);
    const label = isPrivate ? (p.displayName ?? id) : (e.name ?? '').trim();
    const nameKey = isPrivate ? 'seedNameSha256' : 'seedName';
    const nameValue = isPrivate ? sha256(e.name ?? '') : (e.name ?? '');
    const props: SeedProps = {
      type: wallType,
      label,
      displayName: isPrivate ? p.displayName : null,
      legalName: isPrivate ? p.legalName : null,
      privacy: p.privacy,
      privacyBasis: p.basis,
      nameRevealDefault: isPrivate ? false : null,
      aliases: p.aliases.length ? p.aliases : null,
      aliasKinds: p.aliasKinds.length ? p.aliasKinds : null,
      properties: JSON.stringify(properties),
      notes: blankToNull(e.notes),
      status: pending ? 'suggested' : derived,
      signOffPending: pending,
      seedWallStatus: derived,
      statusRule: 'supporting_evidence_reliability_gte_0.6',
      seedType: e.type ?? '',
      [nameKey]: nameValue,
      seedProperties: e.properties ?? '',
      seedNotes: blankToNull(e.notes),
    };
    nodes.push({
      id,
      props,
      compare: {
        type: wallType,
        seedType: e.type ?? '',
        [nameKey]: nameValue,
        seedProperties: e.properties ?? '',
        seedNotes: blankToNull(e.notes),
        privacy: p.privacy,
      },
      statusField: { field: 'status', expected: derived, pendingValue: 'suggested' },
      redactCompare: isPrivate,
    });
  }

  // ---- contradiction topics -----------------------------------------------------------------
  const seedTopics = indexBy(inputs.contradictions, 'id', 'contradictions.csv', errors);
  const topicMap = indexBy(
    inputs.topicsMap,
    'contradiction_id',
    'contradiction-topics.csv',
    errors,
  );
  const pairsByTopic = new Map<string, CsvRecord[]>();
  for (const p of inputs.pairsMap) {
    const k = p.contradiction_id ?? '';
    pairsByTopic.set(k, [...(pairsByTopic.get(k) ?? []), p]);
  }
  const states = new Set<string>(CONTRADICTION_STATES);
  const topics: PlannedRow[] = [];
  const concernsNode: SeedLink[] = [];
  const concernsAssertion: SeedLink[] = [];
  const settles: SeedSettle[] = [];
  const downgradedTopics: string[] = [];
  let needsTopics = 0;
  for (const t of inputs.topicsMap) {
    const id = t.contradiction_id ?? '';
    const seed = seedTopics.get(id);
    const wallState = t.wall_state ?? '';
    let seedStatus = t.seed_status ?? '';
    let seedStatusLabel = blankToNull(t.seed_topic_state);
    if (!seed) errors.push('contradiction-topics.csv: ' + id + ' not in contradictions.csv');
    else {
      if (!eq(seed.title, t.title)) errors.push(id + ': title differs from contradictions.csv');
      if (!eq(seed.status, t.seed_status)) {
        // Post-freeze seed fix (seed README, 2026-12-04): C21 was marked withdrawn in the seed
        // after the mapping CSVs were generated. Tolerated only when the seed label is
        // `withdrawn` and the mapping's wall state already is `withdrawn` (ADR-013 §5).
        if (seed.status === 'withdrawn' && wallState === 'withdrawn') {
          warnings.push(
            id +
              ': seed status is withdrawn but contradiction-topics.csv still says ' +
              t.seed_status +
              ' (stale mapping label; seed value kept, wall state unchanged)',
          );
          seedStatus = 'withdrawn';
          seedStatusLabel = 'withdrawn';
        } else {
          errors.push(id + ': seed_status differs from contradictions.csv');
        }
      }
    }
    if (!states.has(wallState)) {
      errors.push(id + ': unknown wall_state ' + wallState);
      continue;
    }
    const pairs = pairsByTopic.get(id) ?? [];
    if (Number(t.pair_count) !== pairs.length) errors.push(id + ': pair_count differs from pairs');
    const allWithdrawn = pairs.length > 0 && pairs.every((p) => p.wall_pair_state === 'withdrawn');
    if (allWithdrawn && wallState !== 'withdrawn') {
      errors.push(
        id + ': every pair is withdrawn but wall_state is ' + wallState + ' (ADR-013 §5)',
      );
    }
    if (wallState === 'withdrawn' && t.withdrawn_reason !== 'canam_only') {
      errors.push(id + ': withdrawn topic without withdrawn_reason canam_only');
    }
    const needs = wallState === 'resolved' || wallState === 'narrowed';
    if (needs) needsTopics++;
    const pending = downgrade && needs;
    if (pending) downgradedTopics.push(id);
    const concerns = splitList(t.concerns_draft);
    for (const c of concerns) {
      if (c.startsWith('R')) {
        if (!relIds.has(c)) errors.push(id + ': concerns unknown link ' + c);
        concernsAssertion.push({ sourceId: id, targetId: c });
      } else {
        if (!entityById.has(c)) errors.push(id + ': concerns unknown entity ' + c);
        concernsNode.push({ sourceId: id, targetId: c });
      }
    }
    const byEvidence = splitList(t.resolved_by_evidence);
    const byDocuments = splitList(t.resolved_by_documents);
    if (wallState !== 'withdrawn') {
      const relation = wallState === 'resolved' ? 'RESOLVES' : 'NARROWS';
      for (const ev of byEvidence) {
        if (!evidenceIds.has(ev)) errors.push(id + ': resolved_by_evidence unknown ' + ev);
        settles.push({ contradictionId: id, sourceId: ev, sourceKind: 'Evidence', relation });
      }
      for (const d of byDocuments) {
        if (!documentIds.has(d)) errors.push(id + ': resolved_by_documents unknown ' + d);
        settles.push({ contradictionId: id, sourceId: d, sourceKind: 'Document', relation });
      }
    }
    const identity: SeedProps = {
      title: t.title ?? '',
      seedStatus,
      seedStatusLabel,
      withdrawnReason: blankToNull(t.withdrawn_reason),
      withdrawnLabel: blankToNull(t.withdrawn_label),
      seedNotes: blankToNull(t.seed_notes),
      seedConcerns: concerns,
      seedResolvedByEvidence: byEvidence,
      seedResolvedByDocuments: byDocuments,
    };
    topics.push({
      id,
      props: {
        ...identity,
        state: pending ? 'unresolved' : wallState,
        seedWallState: wallState,
        signOffPending: pending,
        resolutionNote: null,
        gaps: null,
      },
      compare: identity,
      statusField: { field: 'state', expected: wallState, pendingValue: 'unresolved' },
    });
  }
  for (const id of seedTopics.keys()) {
    if (!topicMap.has(id))
      errors.push('contradictions.csv: ' + id + ' missing from contradiction-topics.csv');
  }

  // ---- contradiction pairs ------------------------------------------------------------------
  const seedPairs = indexBy(inputs.contradictionPairs, 'id', 'contradiction_pairs.csv', errors);
  const pairIds = new Set<string>();
  const pairs: PlannedPair[] = [];
  const stubCites = new Map<string, string[]>();
  const downgradedPairs: string[] = [];
  let needsPairs = 0;
  let withdrawnPairs = 0;
  for (const p of inputs.pairsMap) {
    const id = p.id ?? '';
    if (pairIds.has(id)) errors.push('contradiction-pairs.csv: duplicate id ' + id);
    pairIds.add(id);
    const seed = seedPairs.get(id);
    let seedTopicState = blankToNull(p.seed_topic_state);
    if (!seed) errors.push('contradiction-pairs.csv: ' + id + ' not in contradiction_pairs.csv');
    else if (
      !eq(seed.contradiction_id, p.contradiction_id) ||
      !eq(seed.evidence_a, p.evidence_a) ||
      !eq(seed.evidence_b, p.evidence_b) ||
      !eq(seed.pair_state, p.seed_pair_state)
    ) {
      errors.push(id + ': contradiction-pairs.csv disagrees with contradiction_pairs.csv');
    } else if (!eq(seed.topic_state, p.seed_topic_state)) {
      // Same post-freeze C21 fix as above; tolerated only for a withdrawn topic.
      if (seed.topic_state === 'withdrawn' && p.wall_topic_state === 'withdrawn') {
        warnings.push(
          id + ': seed topic_state is withdrawn; mapping label is stale (seed value kept)',
        );
        seedTopicState = 'withdrawn';
      } else {
        errors.push(id + ': topic_state differs from contradiction_pairs.csv');
      }
    }
    const topicId = p.contradiction_id ?? '';
    if (!topicMap.has(topicId)) errors.push(id + ': unknown topic ' + topicId);
    const wallPairState = p.wall_pair_state ?? '';
    if (!states.has(wallPairState)) {
      errors.push(id + ': unknown wall_pair_state ' + wallPairState);
      continue;
    }
    const withdrawn = wallPairState === 'withdrawn';
    if (withdrawn) withdrawnPairs++;
    const missing = splitList(p.missing_evidence_ids);
    for (const m of missing) {
      if (!withdrawn) errors.push(id + ': active pair cites missing evidence ' + m + ' (ADR-012)');
      else if (!retired.has(m))
        errors.push(id + ': missing evidence ' + m + ' is not a retired id');
      else stubCites.set(m, [...(stubCites.get(m) ?? []), id]);
    }
    if (withdrawn && p.withdrawn_reason !== 'canam_only') {
      errors.push(id + ': withdrawn pair without withdrawn_reason canam_only');
    }
    let a = p.evidence_a ?? '';
    let b = p.evidence_b ?? '';
    for (const ev of [a, b]) {
      const isStub = missing.includes(ev);
      if (!isStub && !evidenceIds.has(ev)) errors.push(id + ': unknown evidence ' + ev);
      if (!isStub && retired.has(ev))
        errors.push(id + ': retired evidence ' + ev + ' not listed as missing');
    }
    const swapped = a > b;
    if (swapped) [a, b] = [b, a];
    const needs = wallPairState === 'resolved' || wallPairState === 'narrowed';
    if (needs) needsPairs++;
    const pending = downgrade && needs;
    if (pending) downgradedPairs.push(id);
    const identity: SeedProps = {
      aspect: blankToNull(p.aspect),
      seedPairState: p.seed_pair_state ?? '',
      seedTopicState,
      withdrawnReason: blankToNull(p.withdrawn_reason),
      withdrawnLabel: blankToNull(p.withdrawn_label),
      favoredEvidenceId: blankToNull(p.favored_evidence),
      resolutionNote: blankToNull(p.resolution_note),
      resolvedByEvidenceIds: splitList(p.resolved_by_evidence),
      resolvedByDocumentIds: splitList(p.resolved_by_documents),
      missingEvidenceIds: missing,
      inferredPairApproved: p.inferred_pair_approved === 'true',
      seedOrderSwapped: swapped,
    };
    pairs.push({
      id,
      contradictionId: topicId,
      a,
      b,
      props: {
        ...identity,
        pairState: pending ? 'unresolved' : wallPairState,
        seedWallPairState: wallPairState,
        signOffPending: pending,
      },
      compare: { ...identity, contradictionId: topicId, a, b },
      statusField: { field: 'pairState', expected: wallPairState, pendingValue: 'unresolved' },
    });
  }
  for (const id of seedPairs.keys()) {
    if (!pairIds.has(id))
      errors.push('contradiction_pairs.csv: ' + id + ' missing from the mapping');
  }

  // ---- excluded stubs (ADR-012 §3) ----------------------------------------------------------
  const excludedStubs: PlannedRow[] = [];
  const stubFindings: PlanFindings['excludedStubs'] = [];
  for (const [id, cited] of [...stubCites.entries()].sort()) {
    if (evidenceIds.has(id)) errors.push(id + ': retired id present as usable evidence');
    const props: SeedProps = {
      exclusionReason: 'CANAM',
      exclusionLabel: 'withdrawn - CanAm only',
      claim: 'Excluded source (withdrawn - CanAm only). Endpoint for withdrawn pairs only.',
    };
    excludedStubs.push({ id, props, compare: { exclusionReason: 'CANAM' } });
    stubFindings.push({ id, reason: 'CANAM', citedByPairs: cited });
  }

  // ---- media (ADR-008) ----------------------------------------------------------------------
  const media: PlannedRow[] = [];
  const mediaLinks: SeedMediaLink[] = [];
  const missingMedia: string[] = [];
  const sensitiveMedia: string[] = [];
  const seenMedia = new Set<string>();
  for (const m of inputs.media) {
    const filename = m.filename ?? '';
    if (seenMedia.has(filename)) errors.push('media.csv: duplicate ' + filename);
    seenMedia.add(filename);
    if (!EntityId.safeParse(filename).success) errors.push('media.csv: bad filename ' + filename);
    const hit = findExclusion({ sourceUrl: m.source_url, sourceTitle: m.description });
    if (hit) exclusions.push({ kind: 'media', id: filename, field: 'source', hit });
    const sensitive = /^remains-\d+\.jpg$/.test(filename);
    if (sensitive) sensitiveMedia.push(filename);
    const portrait = filename === 'jaryd-atadero.png';
    const present = inputs.mediaPresent[filename] === true;
    if (!present) {
      missingMedia.push(filename);
      warnings.push(
        'media file missing on disk: ' + filename + ' (imported with fileMissing: true)',
      );
    }
    const related = splitList(m.related_entity_ids);
    for (const r of related) {
      if (retired.has(r)) {
        exclusions.push({ kind: 'media', id: filename, field: 'related', hit: 'retired_id' });
        continue;
      }
      const ent = entityById.get(r);
      if (!ent) {
        errors.push('media.csv: ' + filename + ' relates to unknown ' + r);
        continue;
      }
      const relation: SeedMediaLink['relation'] =
        ent.type === 'Organization'
          ? 'CREDITED_TO'
          : ent.type === 'Document'
            ? 'PUBLISHED_IN'
            : 'DEPICTS';
      mediaLinks.push({ mediaId: filename, targetId: r, relation });
    }
    const identity: SeedProps = {
      description: blankToNull(m.description),
      sourceUrl: blankToNull(m.source_url),
      relatedEntityIds: related,
      sensitive,
      displayDefault: sensitive ? 'hidden' : 'shown',
      fileMissing: !present,
    };
    media.push({
      id: filename,
      props: {
        ...identity,
        filename,
        caption: blankToNull(m.description),
        mediaPath: 'seed/atadero/media/' + filename,
        sensitivityReason: sensitive ? 'human_remains_minor' : null,
        contentNote: portrait ? 'minor_victim_portrait' : null,
        thumbnailsAllowed: !sensitive,
        excludeFromExport: sensitive,
        excludeFromAi: sensitive,
        revealRequiresAudit: sensitive,
      },
      compare: identity,
    });
  }

  // ---- counts -------------------------------------------------------------------------------
  const inputCounts = {
    entities: inputs.entities.length,
    relationships: inputs.relationships.length,
    evidence: inputs.evidence.length,
    contradictions: inputs.topicsMap.length,
    pairs: inputs.pairsMap.length,
    activePairs: inputs.pairsMap.length - withdrawnPairs,
    withdrawnPairs,
    assertionSupports: supportsAssertion.length,
    nodeSupports: supportsNode.length,
    media: inputs.media.length,
  };
  const frozenMismatches = checkFrozenCounts(inputCounts);
  if (inputs.contradictions.length !== FROZEN_COUNTS.contradictions) {
    frozenMismatches.push({
      key: 'contradictions.csv',
      expected: FROZEN_COUNTS.contradictions,
      actual: inputs.contradictions.length,
    });
  }
  if (inputs.contradictionPairs.length !== FROZEN_COUNTS.pairs) {
    frozenMismatches.push({
      key: 'contradiction_pairs.csv',
      expected: FROZEN_COUNTS.pairs,
      actual: inputs.contradictionPairs.length,
    });
  }
  const derived: [string, number, number][] = [
    ['assertionSupports', EXPECTED_DERIVED.assertionSupports, supportsAssertion.length],
    ['nodeSupports', EXPECTED_DERIVED.nodeSupports, supportsNode.length],
    ['media', EXPECTED_DERIVED.media, inputs.media.length],
    ['sensitiveMedia', EXPECTED_DERIVED.sensitiveMedia, sensitiveMedia.length],
    ['excludedStubs', EXPECTED_DERIVED.excludedStubs, excludedStubs.length],
  ];
  for (const [key, expected, actual] of derived) {
    if (expected !== actual) frozenMismatches.push({ key, expected, actual });
  }

  const plan: ImportPlan = {
    nodes,
    excludedStubs,
    evidence,
    assertions,
    supportsAssertion,
    supportsNode,
    citations,
    topics,
    concernsNode,
    concernsAssertion,
    settles,
    pairs,
    media,
    mediaLinks,
  };
  const findings: PlanFindings = {
    inputCounts,
    frozenMismatches,
    errors,
    warnings,
    exclusions,
    misfits,
    flippedDirections,
    renamedReservedTypes,
    parentRewrites,
    skippedDuplicates,
    excludedStubs: stubFindings,
    privateWitnesses,
    publicRoleOnly,
    missingMedia,
    sensitiveMedia,
    downgraded: {
      nodes: downgradedNodes,
      assertions: downgradedAssertions,
      topics: downgradedTopics,
      pairs: downgradedPairs,
    },
    needsSignOff: {
      nodes: needsNodes,
      assertions: needsAssertions,
      topics: needsTopics,
      pairs: needsPairs,
    },
    countsByKind: {
      entitiesBySeedType: tally(inputs.entities.map((e) => e.type ?? '')),
      relationshipsByWallStatus: tally(assertions.map((a) => String(a.props.seedWallStatus))),
      relationshipsByImportStatus: tally(assertions.map((a) => String(a.props.status))),
      evidenceBySourceType: tally(sourceTypes),
      topicsByWallState: tally(topics.map((t) => String(t.props.seedWallState))),
      pairsByWallState: tally(pairs.map((p) => String(p.props.seedWallPairState))),
      nodesByStatus: tally(nodes.map((n) => String(n.props.status))),
      mediaByDisplayDefault: tally(media.map((m) => String(m.props.displayDefault))),
    },
  };
  return { plan, findings };
}

/** Compare counts with the frozen seed. Pure. */
export function checkFrozenCounts(
  counts: FrozenCounts,
): { key: string; expected: number; actual: number }[] {
  return (Object.keys(FROZEN_COUNTS) as (keyof typeof FROZEN_COUNTS)[])
    .filter((k) => counts[k] !== FROZEN_COUNTS[k])
    .map((k) => ({ key: k, expected: FROZEN_COUNTS[k], actual: counts[k] }));
}

export function isContradictionState(v: string): v is ContradictionState {
  return (CONTRADICTION_STATES as readonly string[]).includes(v);
}

export const ALL_NODE_TYPES = NODE_TYPES;
