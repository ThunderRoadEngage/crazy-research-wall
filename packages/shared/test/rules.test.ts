import { describe, expect, it } from 'vitest';
import {
  CONTRADICTION_STATES,
  LINK_STATUSES,
  LINK_STATUS_TRANSITIONS,
  NODE_STATUS_TRANSITIONS,
  REASON_REQUIRED_STATUSES,
  contestedStateFor,
  evaluateNodeStatusTransition,
  reasonRequiredFor,
  corroborate,
  withdrawnLabelFor,
  contradictionStateRank,
  evaluateLinkStatusTransition,
  sortContradictions,
  type Actor,
} from '../src';

const human: Actor = { kind: 'human', id: 'mystic' };

describe('evaluateLinkStatusTransition', () => {
  it('lets a human confirm an AI suggestion', () => {
    expect(
      evaluateLinkStatusTransition({
        from: 'suggested',
        to: 'confirmed',
        createdBy: 'ai',
        actor: human,
      }),
    ).toEqual({ ok: true });
  });

  it.each(['ai', 'analytics'] as const)('never auto-confirms %s suggestions', (createdBy) => {
    for (const actor of [
      { kind: 'ai', id: 'model-x' },
      { kind: 'analytics', id: 'run-1' },
      { kind: 'human', id: '   ' },
    ] as Actor[]) {
      const d = evaluateLinkStatusTransition({
        from: 'suggested',
        to: 'confirmed',
        createdBy,
        actor,
      });
      expect(d.ok).toBe(false);
      if (!d.ok) {
        expect(d.code).toBe('HUMAN_ACTOR_REQUIRED');
        expect(d.message).toMatch(/never confirmed automatically/);
      }
    }
  });

  it('requires a human for every status change, not only confirm', () => {
    const d = evaluateLinkStatusTransition({
      from: 'suggested',
      to: 'rejected',
      createdBy: 'investigator',
      actor: { kind: 'analytics', id: 'run-1' },
    });
    expect(d).toMatchObject({ ok: false, code: 'HUMAN_ACTOR_REQUIRED' });
  });

  it('enforces the transition table exactly', () => {
    for (const from of LINK_STATUSES) {
      for (const to of LINK_STATUSES) {
        const d = evaluateLinkStatusTransition({
          from,
          to,
          createdBy: 'investigator',
          actor: human,
        });
        const allowed = LINK_STATUS_TRANSITIONS[from].includes(to);
        expect(d.ok, from + ' -> ' + to).toBe(allowed);
        if (!d.ok) expect(d.code).toBe(from === to ? 'NO_OP_TRANSITION' : 'INVALID_TRANSITION');
      }
    }
  });

  it('treats rejected as terminal and never returns to suggested', () => {
    expect(LINK_STATUS_TRANSITIONS.rejected).toEqual([]);
    for (const from of LINK_STATUSES)
      expect(LINK_STATUS_TRANSITIONS[from]).not.toContain('suggested');
  });

  it('reports a stale expected status before anything else', () => {
    const d = evaluateLinkStatusTransition({
      from: 'confirmed',
      to: 'disputed',
      createdBy: 'ai',
      actor: { kind: 'ai', id: 'x' },
      expectedFrom: 'suggested',
    });
    expect(d).toMatchObject({ ok: false, code: 'STALE_STATUS' });
  });
});

describe('evaluateNodeStatusTransition (ADR-018 §1)', () => {
  it('uses exactly the link transition table', () => {
    expect(NODE_STATUS_TRANSITIONS).toEqual(LINK_STATUS_TRANSITIONS);
    for (const from of LINK_STATUSES) {
      for (const to of LINK_STATUSES) {
        const d = evaluateNodeStatusTransition({
          from,
          to,
          createdBy: 'investigator',
          actor: human,
        });
        expect(d.ok, from + ' -> ' + to).toBe(NODE_STATUS_TRANSITIONS[from].includes(to));
        if (!d.ok) expect(d.code).toBe(from === to ? 'NO_OP_TRANSITION' : 'INVALID_TRANSITION');
      }
    }
  });

  it('keeps rejected terminal for entities', () => {
    for (const to of LINK_STATUSES) {
      const d = evaluateNodeStatusTransition({
        from: 'rejected',
        to,
        createdBy: 'investigator',
        actor: human,
      });
      expect(d.ok).toBe(false);
    }
  });

  it.each(['ai', 'analytics'] as const)('refuses %s actors for every entity change', (kind) => {
    for (const to of ['confirmed', 'disputed', 'rejected'] as const) {
      const d = evaluateNodeStatusTransition({
        from: 'suggested',
        to,
        createdBy: 'investigator',
        actor: { kind, id: 'bot' },
      });
      expect(d).toMatchObject({ ok: false, code: 'HUMAN_ACTOR_REQUIRED' });
      if (!d.ok) expect(d.message).toMatch(/entity status changes require a human/);
    }
  });

  it('reports a stale expected status', () => {
    expect(
      evaluateNodeStatusTransition({
        from: 'confirmed',
        to: 'disputed',
        createdBy: 'investigator',
        actor: human,
        expectedFrom: 'suggested',
      }),
    ).toMatchObject({
      ok: false,
      code: 'STALE_STATUS',
      message: 'entity status is confirmed, not suggested',
    });
  });
});

describe('reasonRequiredFor (ADR-018 §2)', () => {
  it('requires a reason for rejected and disputed only', () => {
    expect([...REASON_REQUIRED_STATUSES].sort()).toEqual(['disputed', 'rejected']);
    expect(LINK_STATUSES.filter(reasonRequiredFor).sort()).toEqual(['disputed', 'rejected']);
  });
});

describe('contradiction ordering (ADR-006, ADR-013)', () => {
  it('ranks unresolved, narrowed, resolved, withdrawn', () => {
    expect(
      [...CONTRADICTION_STATES].sort(
        (a, b) => contradictionStateRank(a) - contradictionStateRank(b),
      ),
    ).toEqual(['unresolved', 'narrowed', 'resolved', 'withdrawn']);
  });

  it('sorts by state then natural id, and hides nothing', () => {
    const input = [
      { id: 'C25', state: 'withdrawn' },
      { id: 'C10', state: 'resolved' },
      { id: 'C2', state: 'narrowed' },
      { id: 'C40', state: 'unresolved' },
      { id: 'C9', state: 'unresolved' },
      { id: 'C99', state: 'mystery' },
    ];
    const out = sortContradictions(input);
    expect(out.map((c) => c.id)).toEqual(['C9', 'C40', 'C2', 'C10', 'C25', 'C99']);
    expect(out).toHaveLength(input.length);
    expect(input[0]?.id).toBe('C25'); // input not mutated
  });

  it('badges only unresolved or narrowed topics', () => {
    expect(contestedStateFor(['narrowed', 'unresolved'])).toBe('unresolved');
    expect(contestedStateFor(['narrowed', 'resolved'])).toBe('narrowed');
    expect(contestedStateFor(['resolved', 'withdrawn'])).toBeNull();
    expect(contestedStateFor([])).toBeNull();
  });
});

describe('withdrawnLabelFor (ADR-013 §2)', () => {
  it('labels CanAm-only withdrawals exactly', () => {
    expect(withdrawnLabelFor('canam_only')).toBe('withdrawn - CanAm only');
    expect(withdrawnLabelFor(null)).toBe('withdrawn');
  });
});

describe('corroborate (ADR-010)', () => {
  it('counts distinct independence groups, not rows, and ignores excluded stubs', () => {
    const r = corroborate([
      { reliability: 0.6, independenceGroup: 'BOOK', sourceKey: 'BOOK', sourceUrl: null },
      { reliability: 0.7, independenceGroup: 'BOOK', sourceKey: 'BOOK2', sourceUrl: null },
      { reliability: 0.9, independenceGroup: 'SR', sourceKey: 'SR', sourceUrl: null },
      {
        reliability: 1,
        independenceGroup: 'CANAM',
        sourceKey: null,
        sourceUrl: null,
        excluded: true,
      },
    ]);
    expect(r.independentSources).toBe(2);
    // 1 - (1 - 0.7) * (1 - 0.9) = 0.97
    expect(r.score).toBeCloseTo(0.97, 3);
    expect(r.groups).toEqual([
      { group: 'BOOK', bestReliability: 0.7, rows: 2 },
      { group: 'SR', bestReliability: 0.9, rows: 1 },
    ]);
  });

  it('falls back to sourceKey then sourceUrl, and is 0 with no evidence', () => {
    expect(
      corroborate([{ reliability: 0.5, independenceGroup: null, sourceKey: null, sourceUrl: 'u' }])
        .groups[0]?.group,
    ).toBe('u');
    expect(corroborate([])).toEqual({ independentSources: 0, score: 0, groups: [] });
  });
});
