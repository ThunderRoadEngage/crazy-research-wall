import { describe, expect, it } from 'vitest';
import { ApiError, ContradictionState, CreatedBy, LinkStatus } from '../src';

describe('shared enums', () => {
  it('link status matches ADR-002', () => {
    expect(LinkStatus.options).toEqual(['suggested', 'confirmed', 'disputed', 'rejected']);
    expect(LinkStatus.safeParse('speculative').success).toBe(false);
  });

  it('createdBy matches CLAUDE.md', () => {
    expect(CreatedBy.options).toEqual(['investigator', 'ai', 'analytics']);
  });

  it('contradiction state includes withdrawn (ADR-013)', () => {
    expect(ContradictionState.options).toEqual(['unresolved', 'narrowed', 'resolved', 'withdrawn']);
  });

  it('ApiError requires a code', () => {
    expect(ApiError.safeParse({ code: 'X', message: 'm' }).success).toBe(true);
    expect(ApiError.safeParse({ message: 'm' }).success).toBe(false);
  });
});
