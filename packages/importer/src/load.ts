import { parseCsv, type CsvRecord } from './csv';
import { SEED_FILES, mediaFilePresent, readSeedFile, type SeedFileKey } from './paths';

/** Required columns per input file (seed README and docs/seed-mapping/). */
export const REQUIRED_COLUMNS: Record<SeedFileKey, readonly string[]> = {
  entities: ['id', 'type', 'name', 'properties', 'notes'],
  relationships: ['id', 'from_id', 'to_id', 'rel_type', 'date', 'status', 'confidence', 'notes'],
  evidence: [
    'id',
    'claim',
    'supports',
    'source_title',
    'source_url',
    'source_date',
    'source_type',
    'reliability',
    'source_key',
    'page_locator',
    'section',
    'independence_group',
  ],
  media: ['filename', 'description', 'source_url', 'related_entity_ids'],
  contradictions: ['id', 'title', 'status', 'notes'],
  contradictionPairs: [
    'id',
    'contradiction_id',
    'topic_state',
    'evidence_a',
    'evidence_b',
    'pair_state',
  ],
  relTypeMap: [
    'relationship_id',
    'seed_rel_type',
    'wall_type',
    'qualifier',
    'symmetric',
    'negative',
    'analytic',
    'direction_flipped',
    'from_id',
    'to_id',
    'seed_status',
    'wall_status',
    'confidence',
    'seed_date',
    'seed_notes',
  ],
  evidenceLocators: [
    'evidence_id',
    'source_key',
    'independence_group',
    'source_type',
    'reliability',
    'locator_raw',
    'document',
    'pages',
    'scan_pages',
    'section_ids',
    'has_locator',
  ],
  topicsMap: [
    'contradiction_id',
    'title',
    'seed_status',
    'seed_topic_state',
    'wall_state',
    'withdrawn_reason',
    'withdrawn_label',
    'seed_notes',
    'pair_count',
    'resolved_by_evidence',
    'resolved_by_documents',
    'concerns_draft',
  ],
  pairsMap: [
    'id',
    'contradiction_id',
    'seed_topic_state',
    'wall_topic_state',
    'evidence_a',
    'evidence_b',
    'aspect',
    'seed_pair_state',
    'wall_pair_state',
    'withdrawn_reason',
    'withdrawn_label',
    'favored_evidence',
    'resolved_by_evidence',
    'resolved_by_documents',
    'resolution_note',
    'missing_evidence_ids',
    'inferred_pair_approved',
  ],
};

export type SeedInputs = Record<SeedFileKey, CsvRecord[]> & {
  /** filename -> present on disk (lstat only). */
  mediaPresent: Record<string, boolean>;
};

/** Parse CSV text for every input (no file access). Used by tests and by loadSeedInputs. */
export function parseSeedTexts(
  texts: Record<SeedFileKey, string>,
  mediaPresent: Record<string, boolean>,
): SeedInputs {
  const out = { mediaPresent } as SeedInputs;
  for (const key of Object.keys(SEED_FILES) as SeedFileKey[]) {
    out[key] = parseCsv(texts[key], REQUIRED_COLUMNS[key], SEED_FILES[key]);
  }
  return out;
}

/** Read the ten named CSV files and lstat each media file listed in media.csv. */
export function loadSeedInputs(root: string): SeedInputs {
  const texts = {} as Record<SeedFileKey, string>;
  for (const key of Object.keys(SEED_FILES) as SeedFileKey[]) texts[key] = readSeedFile(root, key);
  const media = parseCsv(texts.media, REQUIRED_COLUMNS.media, SEED_FILES.media);
  const present: Record<string, boolean> = {};
  for (const m of media) present[m.filename ?? ''] = mediaFilePresent(root, m.filename ?? '');
  return parseSeedTexts(texts, present);
}
