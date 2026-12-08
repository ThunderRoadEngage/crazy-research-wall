import type { Actor } from './relationships';
import type { ContradictionState, CreatedBy, LinkStatus } from './status';

// ---------------------------------------------------------------------------------------------
// Link status machine (CLAUDE.md hard rules, ADR-001, ADR-002)
// ---------------------------------------------------------------------------------------------

/**
 * Allowed link status transitions. Conservative by design:
 * - `suggested` is the review queue; a human confirms, disputes or rejects.
 * - `confirmed` and `disputed` can move between each other or to `rejected`.
 * - `rejected` is terminal. ADR-001 §4: to "move" or revive a link, create a new one.
 * - Nothing moves back to `suggested`; that state is reserved for unreviewed output.
 */
export const LINK_STATUS_TRANSITIONS: Readonly<Record<LinkStatus, readonly LinkStatus[]>> = {
  suggested: ['confirmed', 'disputed', 'rejected'],
  confirmed: ['disputed', 'rejected'],
  disputed: ['confirmed', 'rejected'],
  rejected: [],
};

/**
 * Entity (node) status transitions (ADR-018 §1): the same machine as links. Entities import as
 * `suggested` (ADR-016 §6) and only a named human confirms, disputes or rejects them; `rejected`
 * is terminal. Kept as its own name so call sites say which kind they mean.
 */
export const NODE_STATUS_TRANSITIONS: Readonly<Record<LinkStatus, readonly LinkStatus[]>> =
  LINK_STATUS_TRANSITIONS;

export type TransitionErrorCode =
  'NO_OP_TRANSITION' | 'INVALID_TRANSITION' | 'HUMAN_ACTOR_REQUIRED' | 'STALE_STATUS';

export type TransitionDecision =
  { ok: true } | { ok: false; code: TransitionErrorCode; message: string };

export interface TransitionRequest {
  /** Current status, read inside the same transaction as the write. */
  from: LinkStatus;
  to: LinkStatus;
  /** Who created the link or entity. */
  createdBy: CreatedBy;
  actor: Actor;
  /** Optional optimistic check supplied by the caller. */
  expectedFrom?: LinkStatus;
}

/** Shared core of the review status machine for links and entities. Pure; no I/O. */
function evaluateReviewTransition(
  noun: 'link' | 'entity',
  transitions: Readonly<Record<LinkStatus, readonly LinkStatus[]>>,
  req: TransitionRequest,
): TransitionDecision {
  if (req.expectedFrom !== undefined && req.expectedFrom !== req.from) {
    return {
      ok: false,
      code: 'STALE_STATUS',
      message: noun + ' status is ' + req.from + ', not ' + req.expectedFrom,
    };
  }
  if (req.actor.kind !== 'human' || req.actor.id.trim() === '') {
    const autoConfirm =
      req.from === 'suggested' &&
      req.to === 'confirmed' &&
      (req.createdBy === 'ai' || req.createdBy === 'analytics');
    return {
      ok: false,
      code: 'HUMAN_ACTOR_REQUIRED',
      message: autoConfirm
        ? req.createdBy +
          ' suggestions are never confirmed automatically; a human actor id is required'
        : noun + ' status changes require a human actor id',
    };
  }
  if (req.from === req.to) {
    return { ok: false, code: 'NO_OP_TRANSITION', message: noun + ' is already ' + req.to };
  }
  if (!transitions[req.from].includes(req.to)) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message:
        'cannot move ' +
        (noun === 'link' ? 'a link' : 'an entity') +
        ' from ' +
        req.from +
        ' to ' +
        req.to,
    };
  }
  return { ok: true };
}

/**
 * Decide whether a link status change is allowed. Pure; no I/O.
 *
 * Every status change is a review decision, so it needs a human actor with a non-empty id.
 * In particular an `ai` or `analytics` link can never be moved `suggested -> confirmed` except by
 * a named human (no auto-confirm).
 */
export function evaluateLinkStatusTransition(req: TransitionRequest): TransitionDecision {
  return evaluateReviewTransition('link', LINK_STATUS_TRANSITIONS, req);
}

/**
 * Decide whether an entity (node) status change is allowed (ADR-018 §1). Same rules as links:
 * human actor only, no auto-confirm, `rejected` terminal, nothing back to `suggested`.
 */
export function evaluateNodeStatusTransition(req: TransitionRequest): TransitionDecision {
  return evaluateReviewTransition('entity', NODE_STATUS_TRANSITIONS, req);
}

// ---------------------------------------------------------------------------------------------
// Review reasons (ADR-018 §2)
// ---------------------------------------------------------------------------------------------

/** Statuses that need a written reason, for links and entities alike. */
export const REASON_REQUIRED_STATUSES: readonly LinkStatus[] = ['rejected', 'disputed'];

/** Maximum length of a review reason, after trimming. */
export const REVIEW_REASON_MAX = 1000;

/** True when moving to `to` needs a non-empty reason (rejected or disputed). */
export function reasonRequiredFor(to: LinkStatus): boolean {
  return REASON_REQUIRED_STATUSES.includes(to);
}

// ---------------------------------------------------------------------------------------------
// Contradiction ordering (ADR-006 §8, ADR-013 §3)
// ---------------------------------------------------------------------------------------------

/** Default panel order: unresolved, narrowed, resolved, then withdrawn last. */
export const CONTRADICTION_STATE_ORDER: readonly ContradictionState[] = [
  'unresolved',
  'narrowed',
  'resolved',
  'withdrawn',
];

/** Rank for sorting; unknown states sort after every known state rather than disappearing. */
export function contradictionStateRank(state: string): number {
  const i = (CONTRADICTION_STATE_ORDER as readonly string[]).indexOf(state);
  return i === -1 ? CONTRADICTION_STATE_ORDER.length : i;
}

/** Natural compare so `C2` sorts before `C10`. */
function compareIds(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true });
}

/**
 * Sort contradictions for the default panel. Returns a new array; filters nothing, because
 * no state may be hidden by default.
 */
export function sortContradictions<T extends { id: string; state: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      contradictionStateRank(a.state) - contradictionStateRank(b.state) || compareIds(a.id, b.id),
  );
}

/**
 * Badge state for a node or link from the topics that CONCERN it (ADR-006 §6, ADR-013 §4):
 * `unresolved` wins over `narrowed`; resolved and withdrawn never badge.
 */
export function contestedStateFor(states: readonly string[]): 'unresolved' | 'narrowed' | null {
  if (states.includes('unresolved')) return 'unresolved';
  if (states.includes('narrowed')) return 'narrowed';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Withdrawn label (ADR-013 §2) and corroboration (ADR-010)
// ---------------------------------------------------------------------------------------------

/** Display label for a withdrawn topic or pair; the label follows the reason (ADR-013 §2). */
export function withdrawnLabelFor(reason: string | null | undefined): string {
  if (reason === 'canam_only') return 'withdrawn - CanAm only';
  return reason ? 'withdrawn - ' + reason.replace(/_/g, ' ') : 'withdrawn';
}

export interface CorroborationRow {
  reliability: number | null;
  independenceGroup: string | null;
  sourceKey: string | null;
  sourceUrl: string | null;
  excluded?: boolean;
}

/**
 * Corroboration computed on read (ADR-010 and its 2026-12-04 amendment): a noisy-OR over
 * distinct independence groups, using the best reliability in each group. The group is the
 * seed's `independenceGroup`, falling back to `coalesce(independenceGroup, sourceKey, sourceUrl)`.
 * Excluded stubs never count (ADR-012). Never stored. Pure.
 */
export function corroborate(rows: readonly CorroborationRow[]): {
  independentSources: number;
  score: number;
  groups: { group: string; bestReliability: number; rows: number }[];
} {
  const groups = new Map<string, { best: number; rows: number }>();
  for (const r of rows) {
    if (r.excluded) continue;
    const g = r.independenceGroup ?? r.sourceKey ?? r.sourceUrl;
    if (!g) continue;
    const rel = typeof r.reliability === 'number' ? Math.min(1, Math.max(0, r.reliability)) : 0;
    const cur = groups.get(g);
    if (cur) {
      cur.best = Math.max(cur.best, rel);
      cur.rows += 1;
    } else groups.set(g, { best: rel, rows: 1 });
  }
  let miss = 1;
  for (const { best } of groups.values()) miss *= 1 - best;
  return {
    independentSources: groups.size,
    score: Math.round((1 - miss) * 1000) / 1000,
    groups: [...groups.entries()]
      .map(([group, v]) => ({ group, bestReliability: v.best, rows: v.rows }))
      .sort((a, b) => a.group.localeCompare(b.group)),
  };
}
