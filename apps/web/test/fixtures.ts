import type { Contradiction, GraphEdge, GraphNode, GraphPayload } from '@crw/shared';

export function node(id: string, over: Partial<GraphNode> = {}): GraphNode {
  return {
    id,
    type: 'Person',
    label: 'Label ' + id,
    status: 'suggested',
    privacy: null,
    evidenceCount: 1,
    contested: null,
    ...over,
  };
}

export function edge(
  id: string,
  source: string,
  target: string,
  over: Partial<GraphEdge> = {},
): GraphEdge {
  return {
    id,
    source,
    target,
    type: 'SEEN_AT',
    qualifier: null,
    status: 'confirmed',
    confidence: 0.9,
    createdBy: 'investigator',
    evidenceCount: 1,
    unsourced: false,
    contested: null,
    ...over,
  };
}

export const payload: GraphPayload = {
  caseId: 'test-case',
  nodes: [
    node('P001', { contested: { state: 'unresolved', contradictionIds: ['C01'] } }),
    node('P029', { label: 'Witness – group member', privacy: 'private_witness' }),
    node('L001', { type: 'Location', label: 'Trail' }),
    node('E001', { type: 'Event', label: 'Disappearance' }),
    node('D002', { type: 'Document', label: 'Report' }),
  ],
  edges: [
    edge('R1', 'P001', 'L001', { status: 'confirmed' }),
    edge('R2', 'P029', 'L001', { status: 'suggested' }),
    edge('R3', 'P001', 'E001', {
      status: 'disputed',
      contested: { state: 'narrowed', contradictionIds: ['C02'] },
    }),
    edge('R4', 'E001', 'D002', { status: 'rejected' }),
  ],
};

export function topic(
  id: string,
  state: Contradiction['state'],
  over: Partial<Contradiction> = {},
): Contradiction {
  return {
    id,
    caseId: 'test-case',
    title: 'Topic ' + id,
    state,
    seedStatusLabel: null,
    resolutionNote: null,
    gaps: null,
    withdrawnReason: state === 'withdrawn' ? 'canam_only' : null,
    withdrawnLabel: null,
    createdAt: null,
    concerns: [],
    pairs: [],
    settledBy: [],
    ...over,
  };
}
