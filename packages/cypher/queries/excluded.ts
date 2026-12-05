/**
 * Excluded sources (ADR-012). CanAm (David Paulides / Missing 411) must never be used. Matching
 * is case-insensitive on keys, aliases, titles and hostnames. Adding or removing an entry is a
 * human decision recorded as an amendment to ADR-012.
 *
 * ADR-012 describes the list as case-scoped. Until a per-case list is stored, this default list
 * applies to every case (it can only make the guard stricter).
 */
export const EXCLUDED_SOURCES = {
  /** Keys and aliases, compared case-insensitively against sourceKey and independenceGroup. */
  keys: ['canam', 'missing 411', 'missing411', 'canammissing'],
  /** Hostnames; subdomains match too. */
  hostnames: ['canammissing.com'],
  /** Retired seed ids that must not re-enter as usable graph objects. */
  retiredIds: ['EV041', 'P027', 'O013', 'D014', 'R132', 'R133', 'R134'],
} as const;

/** Title aliases, matched as whole words anywhere in a title. */
const TITLE_ALIASES = [/\bcan\s?am\b/i, /\bmissing\s?411\b/i, /canammissing/i];

export interface ExclusionCandidate {
  id?: string | null;
  sourceKey?: string | null;
  independenceGroup?: string | null;
  sourceUrl?: string | null;
  sourceTitle?: string | null;
}

export type ExclusionHit = 'retired_id' | 'source_key' | 'independence_group' | 'url' | 'title';

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Return why a row matches an excluded source, or null if it is usable. Pure. */
export function findExclusion(row: ExclusionCandidate): ExclusionHit | null {
  const keys: readonly string[] = EXCLUDED_SOURCES.keys;
  if (row.id && (EXCLUDED_SOURCES.retiredIds as readonly string[]).includes(row.id.toUpperCase())) {
    return 'retired_id';
  }
  if (row.sourceKey && keys.includes(row.sourceKey.trim().toLowerCase())) return 'source_key';
  if (row.independenceGroup && keys.includes(row.independenceGroup.trim().toLowerCase())) {
    return 'independence_group';
  }
  if (row.sourceUrl) {
    const host = hostOf(row.sourceUrl);
    const lowered = row.sourceUrl.toLowerCase();
    for (const h of EXCLUDED_SOURCES.hostnames) {
      if (host === h || host?.endsWith('.' + h) || (!host && lowered.includes(h))) return 'url';
    }
  }
  if (row.sourceTitle && TITLE_ALIASES.some((re) => re.test(row.sourceTitle as string))) {
    return 'title';
  }
  return null;
}

/**
 * CLAUDE.md: never load or serve anything under seed/atadero/_raw/. Evidence pointing at a local
 * `_raw/` path is refused. Pure.
 */
export function isRestrictedLocalPath(url: string | null | undefined): boolean {
  if (!url) return false;
  const u = url.replace(/\\/g, '/').toLowerCase();
  return /(^|[/:])_raw\//.test(u);
}
