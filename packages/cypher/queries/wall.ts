import {
  CaseId,
  EditNodeCardInput,
  EntityId,
  SavePositionsInput,
  corroborate,
  withdrawnLabelFor,
  type AuditEvent,
  type ContradictionRef,
  type EntityRef,
  type EvidenceDetail,
  type EvidenceSummary,
  type AuditEntry,
  type IncidentLink,
  type LinkDetail,
  type MediaMeta,
  type NodeDetail,
  type SectionRef,
  type WallLayout,
} from '@crw/shared';
import type { ManagedTransaction } from 'neo4j-driver';
import { z } from 'zod';
import { QueryError, parseInput } from '../src/errors';
import { uuidv7 } from '../src/ids';
import { type Db, executeRead, executeWrite } from '../src/tx';
import { CaseScoped } from './common';
import { toEvidence } from './evidence';
import { isRestrictedLocalPath } from './excluded';
import { RELATIONSHIP_CYPHER, toRelationship } from './relationships';

/**
 * Wall read models and hand edits (CLAUDE.md "Start here" steps 5 and 6, ADR-014, ADR-017).
 *
 * - Every query is scoped by $caseId on every case-data pattern.
 * - Default reads never return `legalName` or the hashed seed name of a private witness
 *   (ADR-009, ADR-016 §7): labels are role-first via `displayName`.
 * - Media is metadata only; nothing here returns a file path or thumbnail (ADR-008).
 * - Layout is stored in (:WallLayout) nodes, not on :Node (ADR-017), so a drag never touches an
 *   entity, its seed fields or its updatedAt.
 */

/** Role-first display label for a bound :Node variable (ADR-009). */
function displayLabel(v: string): string {
  return (
    'CASE WHEN ' +
    v +
    ".privacy = 'private_witness' THEN coalesce(" +
    v +
    '.displayName, ' +
    v +
    '.label) ELSE ' +
    v +
    '.label END'
  );
}

/** Evidence row with ADR-007 citations; excluded stubs are filtered by the caller's WHERE. */
const EVIDENCE_DETAIL_PROJECTION = `e {
  .id, .caseId, .claim, .sourceTitle, .sourceUrl, .sourceDate, .sourceDateRaw, .sourceType,
  .reliability, .sourceKey, .independenceGroup, .locatorDocumentId, .locatorPages,
  .locatorScanPages, .locatorRaw, .createdBy, .sourceRef, .sourceAccess, .sourceNote, .isbn,
  excluded: coalesce(e.excluded, false),
  revisionOf: head(COLLECT { MATCH (e)-[:REVISION_OF {caseId: $caseId}]->(prev:Evidence {caseId: $caseId}) RETURN prev.id }),
  citations: COLLECT {
    MATCH (e)-[c:CITES_DOCUMENT {caseId: $caseId}]->(d:Node {caseId: $caseId})
    RETURN {id: d.id, label: d.label, role: c.role, pages: c.pages}
  },
  createdAt: toString(e.createdAt)
} AS e`;

const CONTRADICTION_REF = `{id: k.id, title: k.title, state: k.state, withdrawnReason: k.withdrawnReason, withdrawnLabel: k.withdrawnLabel}`;

export const WALL_CYPHER = {
  listWallLayout: `
MATCH (w:WallLayout {caseId: $caseId})
RETURN w.nodeId AS nodeId, w.x AS x, w.y AS y, coalesce(w.pinned, false) AS pinned,
       toString(w.updatedAt) AS updatedAt, w.updatedBy AS updatedBy
ORDER BY nodeId`,

  /** Pre-check inside the save transaction: every node must exist in this case. */
  missingNodes: `
UNWIND $ids AS nid
OPTIONAL MATCH (n:Node {caseId: $caseId, id: nid})
WITH nid, n
WHERE n IS NULL
RETURN collect(nid) AS missing`,

  savePositions: `
UNWIND $positions AS p
MATCH (n:Node {caseId: $caseId, id: p.nodeId})
MERGE (w:WallLayout {caseId: $caseId, nodeId: p.nodeId})
  ON CREATE SET w.createdAt = datetime(), w.pinned = false
SET w.x = p.x, w.y = p.y, w.pinned = coalesce(p.pinned, w.pinned),
    w.updatedAt = datetime(), w.updatedBy = $actor
MERGE (n)-[:HAS_LAYOUT {caseId: $caseId}]->(w)
RETURN count(w) AS saved`,

  readNodeForEdit:
    `
MATCH (n:Node {caseId: $caseId, id: $id})
RETURN ` +
    displayLabel('n') +
    ` AS label, n.investigatorNotes AS notes`,

  /**
   * Human card edit (ADR-017). Only label / displayName (private witnesses keep label and
   * displayName equal, ADR-016 §7), investigatorNotes, originalLabel and updatedAt/By are set.
   * seed* fields, `notes` (the seed copy), status and privacy are never written here. The
   * AuditEvent is created in the same transaction.
   */
  applyNodeCardEdit:
    `
MATCH (n:Node {caseId: $caseId, id: $id})
WITH n, ` +
    displayLabel('n') +
    ` AS current
SET n.originalLabel = CASE WHEN $label IS NULL THEN n.originalLabel ELSE coalesce(n.originalLabel, current) END,
    n.label = coalesce($label, n.label),
    n.displayName = CASE WHEN $label IS NOT NULL AND n.privacy = 'private_witness' THEN $label ELSE n.displayName END,
    n.investigatorNotes = CASE WHEN $setNotes THEN $notes ELSE n.investigatorNotes END,
    n.updatedAt = datetime(), n.updatedBy = $actor
CREATE (n)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId, id: $auditId,
        action: 'node.card_edit', targetKind: 'Node', targetId: $id, actorKind: 'human',
        actorId: $actor, from: CASE WHEN $label IS NULL THEN null ELSE current END, to: $label,
        fields: $fields, reason: $reason, at: datetime()})
RETURN ev {.id, .caseId, .action, .targetKind, .targetId, .actorKind, .actorId, .from, .to, .reason,
           at: toString(ev.at)} AS audit`,

  /**
   * Node detail. Explicit projection: never `legalName`, never `seedNameSha256`, and `seedName`
   * only for non-private nodes.
   */
  getNodeDetail:
    `
MATCH (n:Node {caseId: $caseId, id: $id})
RETURN n {
  .id, .type, .status, .privacy, .privacyBasis, .aliases, .aliasKinds, .properties,
  .seedNotes, .investigatorNotes, .originalLabel, .updatedBy,
  .seedType, .seedProperties, .importSource, .statusRule, .seedDrift, .nameRevealDefault,
  seedName: CASE WHEN n.privacy = 'private_witness' THEN null ELSE n.seedName END,
  label: ` +
    displayLabel('n') +
    `,
  createdAt: toString(n.createdAt), updatedAt: toString(n.updatedAt)
} AS n,
COLLECT {
  MATCH (n)-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId})-[:LINK_TO {caseId: $caseId}]->(o:Node {caseId: $caseId})
  RETURN {id: a.id, type: a.type, qualifier: a.qualifier, status: a.status, direction: 'out',
          otherId: o.id, otherType: o.type, otherLabel: ` +
    displayLabel('o') +
    `}
} AS outLinks,
COLLECT {
  MATCH (o:Node {caseId: $caseId})-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId})-[:LINK_TO {caseId: $caseId}]->(n)
  RETURN {id: a.id, type: a.type, qualifier: a.qualifier, status: a.status, direction: 'in',
          otherId: o.id, otherType: o.type, otherLabel: ` +
    displayLabel('o') +
    `}
} AS inLinks,
COLLECT {
  MATCH (k:Contradiction {caseId: $caseId})-[:CONCERNS {caseId: $caseId}]->(n)
  RETURN ` +
    CONTRADICTION_REF +
    `
} AS contradictions,
COLLECT {
  MATCH (m:Media {caseId: $caseId})-[r:DEPICTS|PUBLISHED_IN|CREDITED_TO {caseId: $caseId}]->(n)
  RETURN {id: m.id, relation: type(r), caption: m.caption, sensitive: coalesce(m.sensitive, false),
          displayDefault: m.displayDefault, sensitivityReason: m.sensitivityReason,
          contentNote: m.contentNote, fileMissing: coalesce(m.fileMissing, false)}
} AS media,
COLLECT {
  MATCH (n)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId})
  RETURN ev {.id, .action, .actorKind, .actorId, .from, .to, .reason, at: toString(ev.at)}
} AS audit`,

  /** Link detail extras: endpoints, seed fields, contradictions it concerns, status audit. */
  getLinkExtras:
    `
MATCH (s:Node {caseId: $caseId})-[:LINK_FROM {caseId: $caseId}]->(a:Assertion {caseId: $caseId, id: $id})
      -[:LINK_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
RETURN {id: s.id, type: s.type, label: ` +
    displayLabel('s') +
    `} AS source,
       {id: t.id, type: t.type, label: ` +
    displayLabel('t') +
    `} AS target,
       a {.seedRelType, .seedStatus, .seedWallStatus, .seedConfidence, .seedDate, .seedNotes,
          .seedDirectionFlipped, .seedFromId, .seedToId, .signOffPending, .importSource,
          .seedDrift, .parentRewritten, .dateCirca, .updatedBy} AS seed,
       COLLECT {
         MATCH (k:Contradiction {caseId: $caseId})-[:CONCERNS {caseId: $caseId}]->(a)
         RETURN ` +
    CONTRADICTION_REF +
    `
       } AS contradictions,
       COLLECT {
         MATCH (a)-[:HAS_AUDIT_EVENT {caseId: $caseId}]->(ev:AuditEvent {caseId: $caseId})
         RETURN ev {.id, .action, .actorKind, .actorId, .from, .to, .reason, at: toString(ev.at)}
       } AS audit`,

  /** Default evidence panel for a node: excluded stubs are omitted (ADR-012). */
  evidenceDetailForNode:
    `
MATCH (x:Node {caseId: $caseId, id: $targetId})-[:SUPPORTED_BY {caseId: $caseId}]->(e:Evidence {caseId: $caseId})
WHERE coalesce(e.excluded, false) = false
RETURN ` +
    EVIDENCE_DETAIL_PROJECTION +
    `
ORDER BY e.id`,

  evidenceDetailForAssertion:
    `
MATCH (x:Assertion {caseId: $caseId, id: $targetId})-[:SUPPORTED_BY {caseId: $caseId}]->(e:Evidence {caseId: $caseId})
WHERE coalesce(e.excluded, false) = false
RETURN ` +
    EVIDENCE_DETAIL_PROJECTION +
    `
ORDER BY e.id`,

  /**
   * Pair sides for the contradictions panel. Excluded stubs (EV041) return no claim, only the
   * exclusion label (ADR-012).
   */
  listEvidenceSummaries: `
MATCH (e:Evidence {caseId: $caseId})
WHERE e.id IN $ids
RETURN e {.id, .sourceKey, .independenceGroup, .reliability, .locatorRaw,
          .exclusionLabel,
          claim: CASE WHEN coalesce(e.excluded, false) THEN null ELSE e.claim END,
          sourceTitleSafe: CASE WHEN coalesce(e.excluded, false) THEN null ELSE e.sourceTitle END,
          excluded: coalesce(e.excluded, false)} AS e
ORDER BY e.id`,
} as const;

// ---------------------------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------------------------

export async function getWallLayout(
  db: Db,
  input: z.input<typeof CaseScoped>,
): Promise<WallLayout> {
  const v = parseInput(CaseScoped, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(WALL_CYPHER.listWallLayout, v);
    return {
      caseId: v.caseId,
      positions: res.records.map((r) => ({
        nodeId: r.get('nodeId') as string,
        x: Number(r.get('x')),
        y: Number(r.get('y')),
        pinned: Boolean(r.get('pinned')),
        updatedAt: (r.get('updatedAt') as string | null) ?? null,
        updatedBy: (r.get('updatedBy') as string | null) ?? null,
      })),
    };
  });
}

/**
 * Save card positions (and optionally pin state) for one case. Fails closed with NOT_FOUND and
 * writes nothing if any node id is not in the case. Later duplicates of a node id win.
 */
export async function saveWallPositions(
  db: Db,
  input: SavePositionsInput,
): Promise<{ saved: number }> {
  const v = parseInput(SavePositionsInput, input);
  const byId = new Map<string, { nodeId: string; x: number; y: number; pinned: boolean | null }>();
  for (const p of v.positions) byId.set(p.nodeId, { ...p, pinned: p.pinned ?? null });
  const positions = [...byId.values()];
  return executeWrite(db, async (tx) => {
    const check = await tx.run(WALL_CYPHER.missingNodes, {
      caseId: v.caseId,
      ids: positions.map((p) => p.nodeId),
    });
    const missing = (check.records[0]?.get('missing') as string[] | undefined) ?? [];
    if (missing.length > 0) {
      throw new QueryError('NOT_FOUND', 'Node not found in this case', { ids: missing });
    }
    const res = await tx.run(WALL_CYPHER.savePositions, {
      caseId: v.caseId,
      actor: v.actor,
      positions,
    });
    return { saved: Number(res.records[0]?.get('saved') ?? 0) };
  });
}

// ---------------------------------------------------------------------------------------------
// Card edits
// ---------------------------------------------------------------------------------------------

export interface NodeCardEditResult {
  audit: AuditEvent;
  label: string;
  investigatorNotes: string | null;
}

/** Human edit of a card's label and/or investigator notes, audited (ADR-017). */
export async function editNodeCard(db: Db, input: EditNodeCardInput): Promise<NodeCardEditResult> {
  const v = parseInput(EditNodeCardInput, input);
  const fields = [
    ...(v.label !== undefined ? ['label'] : []),
    ...(v.notes !== undefined ? ['notes'] : []),
  ];
  return executeWrite(db, async (tx) => {
    const applied = await tx.run(WALL_CYPHER.applyNodeCardEdit, {
      caseId: v.caseId,
      id: v.id,
      actor: v.actor,
      label: v.label ?? null,
      setNotes: v.notes !== undefined,
      notes: v.notes === undefined || v.notes === '' ? null : v.notes,
      fields,
      reason: v.reason,
      auditId: uuidv7(),
    });
    const rec = applied.records[0];
    if (!rec) throw new QueryError('NOT_FOUND', 'Node not found', { id: v.id });
    const after = await tx.run(WALL_CYPHER.readNodeForEdit, { caseId: v.caseId, id: v.id });
    return {
      audit: rec.get('audit') as AuditEvent,
      label: after.records[0]?.get('label') as string,
      investigatorNotes: (after.records[0]?.get('notes') as string | null) ?? null,
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Detail views
// ---------------------------------------------------------------------------------------------

interface CitationRow {
  id: string;
  label: string | null;
  role: string;
  pages: number[] | null;
}

export function toEvidenceDetail(raw: unknown): EvidenceDetail {
  const e = raw as Record<string, unknown>;
  const base = toEvidence(e);
  const s = (k: string) => (e[k] as string | null | undefined) ?? null;
  const citations = ((e.citations as CitationRow[] | undefined) ?? []).slice();
  citations.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const primary = citations.find((c) => c.role === 'primary') ?? null;
  return {
    ...base,
    // Defence in depth: a local _raw/ path is never returned as a resolvable URL (CLAUDE.md).
    sourceUrl: isRestrictedLocalPath(base.sourceUrl) ? null : base.sourceUrl,
    sourceRef: s('sourceRef'),
    sourceAccess: s('sourceAccess'),
    sourceNote: s('sourceNote'),
    sourceDateRaw: s('sourceDateRaw'),
    isbn: s('isbn'),
    document: primary
      ? { id: primary.id, label: primary.label ?? null, pages: primary.pages ?? null }
      : null,
    sections: citations
      .filter((c) => c.role === 'section')
      .map((c) => ({ id: c.id, label: c.label ?? null, pages: c.pages ?? null })),
  };
}

/** Distinct documents cited by a list of evidence rows (primary first, then sections). */
export function documentsCited(evidence: readonly EvidenceDetail[]): SectionRef[] {
  const out = new Map<string, SectionRef>();
  for (const e of evidence) {
    for (const d of [e.document, ...e.sections]) {
      if (d && !out.has(d.id)) out.set(d.id, { id: d.id, label: d.label, pages: null });
    }
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

function toContradictionRefs(rows: unknown): ContradictionRef[] {
  const list = ((rows as Record<string, unknown>[] | undefined) ?? []).map((k) => ({
    id: k.id as string,
    title: k.title as string,
    state: k.state as ContradictionRef['state'],
    withdrawnLabel:
      (k.withdrawnLabel as string | null) ??
      (k.state === 'withdrawn' ? withdrawnLabelFor(k.withdrawnReason as string | null) : null),
  }));
  const rank = ['unresolved', 'narrowed', 'resolved', 'withdrawn'];
  return list.sort(
    (a, b) =>
      rank.indexOf(a.state) - rank.indexOf(b.state) ||
      a.id.localeCompare(b.id, 'en', { numeric: true }),
  );
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || raw === '') return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function dropNulls(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
}

async function evidenceDetailIn(
  tx: ManagedTransaction,
  caseId: string,
  kind: 'Node' | 'Assertion',
  targetId: string,
): Promise<EvidenceDetail[]> {
  const res = await tx.run(
    kind === 'Node' ? WALL_CYPHER.evidenceDetailForNode : WALL_CYPHER.evidenceDetailForAssertion,
    { caseId, targetId },
  );
  return res.records.map((r) => toEvidenceDetail(r.get('e')));
}

/**
 * Audit rows for a detail panel, newest first. Older rows written before a field existed read
 * back as null (e.g. `reason` on link changes made before ADR-018), so they stay readable.
 */
export function toAuditEntries(rows: unknown): AuditEntry[] {
  return ((rows as Partial<AuditEntry>[] | undefined) ?? [])
    .map((a) => ({
      id: String(a.id),
      action: String(a.action),
      actorKind: String(a.actorKind),
      actorId: String(a.actorId),
      from: a.from ?? null,
      to: a.to ?? null,
      reason: a.reason ?? null,
      at: String(a.at),
    }))
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

const DetailInput = CaseScoped.extend({ id: EntityId });

export async function getNodeDetail(
  db: Db,
  input: z.input<typeof DetailInput>,
): Promise<NodeDetail | null> {
  const v = parseInput(DetailInput, input);
  return executeRead(db, async (tx) => {
    const res = await tx.run(WALL_CYPHER.getNodeDetail, v);
    const rec = res.records[0];
    if (!rec) return null;
    const n = rec.get('n') as Record<string, unknown>;
    const evidence = await evidenceDetailIn(tx, v.caseId, 'Node', v.id);
    const aliases = ((n.aliases as string[] | null) ?? []).map((alias, i) => ({
      alias,
      kind: ((n.aliasKinds as string[] | null) ?? [])[i] ?? null,
    }));
    const links: IncidentLink[] = [
      ...((rec.get('outLinks') as Record<string, unknown>[]) ?? []),
      ...((rec.get('inLinks') as Record<string, unknown>[]) ?? []),
    ]
      .map((l) => ({
        id: l.id as string,
        type: l.type as string,
        qualifier: (l.qualifier as string | null) ?? null,
        status: l.status as IncidentLink['status'],
        direction: l.direction as IncidentLink['direction'],
        other: {
          id: l.otherId as string,
          type: l.otherType as EntityRef['type'],
          label: l.otherLabel as string,
        },
      }))
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    const media: MediaMeta[] = ((rec.get('media') as Record<string, unknown>[]) ?? [])
      .map((m) => {
        const sensitive = Boolean(m.sensitive);
        return {
          id: m.id as string,
          relation: m.relation as string,
          caption: (m.caption as string | null) ?? null,
          sensitive,
          // ADR-008: sensitive media is always hidden by default, whatever the stored value says.
          displayDefault: sensitive || m.displayDefault !== 'shown' ? 'hidden' : 'shown',
          sensitivityReason: (m.sensitivityReason as string | null) ?? null,
          contentNote: (m.contentNote as string | null) ?? null,
          fileMissing: Boolean(m.fileMissing),
          thumbnailUrl: null,
        } satisfies MediaMeta;
      })
      .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    return {
      caseId: v.caseId,
      node: {
        id: n.id as string,
        type: n.type as NodeDetail['node']['type'],
        label: n.label as string,
        status: n.status as NodeDetail['node']['status'],
        privacy: (n.privacy as NodeDetail['node']['privacy']) ?? null,
        privacyBasis: (n.privacyBasis as string | null) ?? null,
        aliases,
        properties: parseJsonObject(n.properties),
        seedNotes: (n.seedNotes as string | null) ?? null,
        investigatorNotes: (n.investigatorNotes as string | null) ?? null,
        originalLabel: (n.originalLabel as string | null) ?? null,
        seed: dropNulls({
          seedType: n.seedType,
          seedName: n.seedName,
          seedProperties: n.seedProperties,
          importSource: n.importSource,
          statusRule: n.statusRule,
          seedDrift: n.seedDrift,
          nameRevealDefault: n.nameRevealDefault,
        }),
        createdAt: (n.createdAt as string | null) ?? null,
        updatedAt: (n.updatedAt as string | null) ?? null,
        updatedBy: (n.updatedBy as string | null) ?? null,
      },
      evidence,
      corroboration: corroborate(evidence),
      documents: documentsCited(evidence),
      contradictions: toContradictionRefs(rec.get('contradictions')),
      media,
      links,
      audit: toAuditEntries(rec.get('audit')),
    };
  });
}

export async function getLinkDetail(
  db: Db,
  input: z.input<typeof DetailInput>,
): Promise<LinkDetail | null> {
  const v = parseInput(DetailInput, input);
  return executeRead(db, async (tx) => {
    const relRes = await tx.run(RELATIONSHIP_CYPHER.getRelationship, v);
    const relRec = relRes.records[0];
    if (!relRec) return null;
    const link = toRelationship(relRec.get('rel'));
    const extra = (await tx.run(WALL_CYPHER.getLinkExtras, v)).records[0];
    if (!extra) return null;
    const evidence = await evidenceDetailIn(tx, v.caseId, 'Assertion', v.id);
    const audit = toAuditEntries(extra.get('audit'));
    return {
      caseId: v.caseId,
      link: { ...link, unsourced: link.status === 'confirmed' && link.evidenceCount === 0 },
      source: extra.get('source') as EntityRef,
      target: extra.get('target') as EntityRef,
      seed: dropNulls(extra.get('seed') as Record<string, unknown>),
      evidence,
      corroboration: corroborate(evidence),
      documents: documentsCited(evidence),
      contradictions: toContradictionRefs(extra.get('contradictions')),
      audit,
    };
  });
}

const SummariesInput = CaseScoped.extend({ ids: z.array(EntityId).max(2000) });

/** Short summaries for the evidence rows on each side of contradiction pairs. */
export async function listEvidenceSummaries(
  db: Db,
  input: z.input<typeof SummariesInput>,
): Promise<EvidenceSummary[]> {
  const v = parseInput(SummariesInput, input);
  if (v.ids.length === 0) return [];
  return executeRead(db, async (tx) => {
    const res = await tx.run(WALL_CYPHER.listEvidenceSummaries, {
      caseId: CaseId.parse(v.caseId),
      ids: [...new Set(v.ids)],
    });
    return res.records.map((r) => {
      const e = r.get('e') as Record<string, unknown>;
      const excluded = Boolean(e.excluded);
      return {
        id: e.id as string,
        claim: (e.claim as string | null) ?? null,
        sourceTitle: excluded ? null : ((e.sourceTitleSafe as string | null) ?? null),
        sourceKey: excluded ? null : ((e.sourceKey as string | null) ?? null),
        independenceGroup: excluded ? null : ((e.independenceGroup as string | null) ?? null),
        reliability: excluded ? null : ((e.reliability as number | null) ?? null),
        locatorRaw: excluded ? null : ((e.locatorRaw as string | null) ?? null),
        excluded,
        exclusionLabel: excluded
          ? ((e.exclusionLabel as string | null) ?? withdrawnLabelFor('canam_only'))
          : null,
      };
    });
  });
}
