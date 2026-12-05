import { describe, expect, it } from 'vitest';
import {
  CaseId,
  CreateNodeInput,
  EditNodeCardInput,
  SavePositionsInput,
  CreateRelationshipInput,
  GraphEdge,
  NON_ANALYTIC_REL_TYPES,
  REL_TYPES,
  RESERVED_SCHEMA_LABELS,
  RelType,
} from '../src';

describe('vocabulary (ADR-003)', () => {
  it('has the 85 approved types plus reserved KNOWS and MENTIONED_IN', () => {
    expect(REL_TYPES).toHaveLength(87);
    expect(REL_TYPES).toContain('KNOWS');
    expect(REL_TYPES).toContain('MENTIONED_IN');
    expect(REL_TYPES).toContain('CONFLICTS_WITH');
  });

  it('never accepts a schema label as a type', () => {
    for (const label of RESERVED_SCHEMA_LABELS)
      expect(RelType.safeParse(label).success).toBe(false);
  });

  it('excludes PART_OF and negative types from analytics', () => {
    expect([...NON_ANALYTIC_REL_TYPES].sort()).toEqual([
      'NOT_BELONGING_TO',
      'NOT_RECOVERED_IN',
      'PART_OF',
    ]);
  });
});

describe('CaseId', () => {
  it('accepts slugs and rejects empty or odd values', () => {
    expect(CaseId.safeParse('atadero-1999').success).toBe(true);
    for (const bad of ['', ' ', 'Atadero', 'a b', 'x;MATCH (n) DETACH DELETE n', 'a--b']) {
      expect(CaseId.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe('CreateNodeInput', () => {
  it('requires a role-first displayName for private witnesses (ADR-009)', () => {
    const base = {
      caseId: 'c-1',
      type: 'Person',
      label: 'hiking-group member',
      privacy: 'private_witness',
    };
    expect(CreateNodeInput.safeParse(base).success).toBe(false);
    expect(CreateNodeInput.safeParse({ ...base, displayName: 'hiking-group member' }).success).toBe(
      true,
    );
  });

  it('defaults to suggested and refuses creating as rejected', () => {
    expect(CreateNodeInput.parse({ caseId: 'c-1', type: 'Item', label: 'jacket' }).status).toBe(
      'suggested',
    );
    expect(
      CreateNodeInput.safeParse({ caseId: 'c-1', type: 'Item', label: 'x', status: 'rejected' })
        .success,
    ).toBe(false);
  });
});

describe('CreateRelationshipInput', () => {
  const base = { caseId: 'c-1', fromId: 'P001', toId: 'L001', type: 'SEEN_AT' };

  it('lets an investigator create a confirmed link', () => {
    expect(
      CreateRelationshipInput.safeParse({ ...base, createdBy: 'investigator', status: 'confirmed' })
        .success,
    ).toBe(true);
  });

  it('forces AI suggestions to start as suggested with full provenance', () => {
    const provenance = {
      model: 'm',
      promptVersion: 'p1',
      score: 0.7,
      suggestedAt: '2026-12-04T00:00:00Z',
    };
    expect(
      CreateRelationshipInput.safeParse({ ...base, createdBy: 'ai', provenance }).success,
    ).toBe(true);
    expect(
      CreateRelationshipInput.safeParse({
        ...base,
        createdBy: 'ai',
        provenance,
        status: 'confirmed',
      }).success,
    ).toBe(false);
    expect(CreateRelationshipInput.safeParse({ ...base, createdBy: 'ai' }).success).toBe(false);
  });

  it('requires algorithm and run id for analytics', () => {
    const r = CreateRelationshipInput.safeParse({
      ...base,
      createdBy: 'analytics',
      provenance: { score: 0.2, suggestedAt: '2026-12-04T00:00:00Z', algorithm: 'adamicAdar' },
    });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues.map((i) => i.path.join('.'))).toEqual(['provenance.runId']);
  });

  it('rejects self-links and reserved types', () => {
    expect(
      CreateRelationshipInput.safeParse({ ...base, toId: 'P001', createdBy: 'investigator' })
        .success,
    ).toBe(false);
    expect(
      CreateRelationshipInput.safeParse({ ...base, type: 'CONTRADICTS', createdBy: 'investigator' })
        .success,
    ).toBe(false);
  });
});

describe('graph payload DTOs', () => {
  it('carry no view-library fields', () => {
    const keys = Object.keys(GraphEdge.shape);
    for (const forbidden of ['position', 'sourceHandle', 'targetHandle', 'style', 'data']) {
      expect(keys).not.toContain(forbidden);
    }
  });
});

describe('wall inputs (ADR-017)', () => {
  it('requires a non-empty single-line actor for hand edits', () => {
    const base = { caseId: 'atadero-1999', positions: [{ nodeId: 'P001', x: 1, y: 2 }] };
    expect(SavePositionsInput.safeParse({ ...base, actor: 'mystic' }).success).toBe(true);
    expect(SavePositionsInput.safeParse({ ...base, actor: '  ' }).success).toBe(false);
    expect(SavePositionsInput.safeParse({ ...base, actor: 'a\nb' }).success).toBe(false);
    expect(SavePositionsInput.safeParse(base).success).toBe(false);
  });

  it('refuses non-finite coordinates', () => {
    const r = SavePositionsInput.safeParse({
      caseId: 'atadero-1999',
      actor: 'mystic',
      positions: [{ nodeId: 'P001', x: Number.NaN, y: 0 }],
    });
    expect(r.success).toBe(false);
  });

  it('needs a label or notes to edit a card', () => {
    const base = { caseId: 'atadero-1999', id: 'P001', actor: 'mystic' };
    expect(EditNodeCardInput.safeParse(base).success).toBe(false);
    expect(EditNodeCardInput.safeParse({ ...base, notes: '' }).success).toBe(true);
    expect(EditNodeCardInput.safeParse({ ...base, label: ' ' }).success).toBe(false);
  });
});
