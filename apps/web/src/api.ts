import type {
  ApiError,
  AuditEvent,
  Case,
  Contradiction,
  EvidenceSummary,
  GraphPayload,
  LinkDetail,
  LinkStatus,
  NodeDetail,
  Relationship,
  WallLayout,
  WallNode,
} from '@crw/shared';

/**
 * Thin client for the wall API (apps/api). The UI never runs Cypher; every read and write goes
 * through these endpoints. In dev and preview, Vite proxies /api to the API server.
 */
const BASE = '/api';

export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal) {
  const res = await fetch(BASE + path, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const e = (json ?? {}) as Partial<ApiError>;
    throw new ApiRequestError(
      res.status,
      e.code ?? 'HTTP_' + res.status,
      e.message ?? res.statusText,
      e.details,
    );
  }
  return json as T;
}

const enc = encodeURIComponent;

export interface ContradictionsResponse {
  caseId: string;
  contradictions: Contradiction[];
  evidence: EvidenceSummary[];
}

export interface LinkStatusResponse {
  relationship: Relationship;
  audit: AuditEvent;
  unsourced: boolean;
}

export interface NodeStatusResponse {
  node: WallNode;
  audit: AuditEvent;
}

/** Body for a review status change. `reason` is required for rejected / disputed (ADR-018 §2). */
export interface StatusChangeBody {
  actor: string;
  to: LinkStatus;
  expectedFrom?: LinkStatus;
  reason?: string | null;
}

export interface CardEditResponse {
  audit: AuditEvent;
  label: string;
  investigatorNotes: string | null;
}

export const api = {
  listCases: (signal?: AbortSignal) =>
    request<{ cases: Case[] }>('GET', '/cases', undefined, signal),
  graph: (caseId: string, signal?: AbortSignal) =>
    request<GraphPayload>('GET', '/cases/' + enc(caseId) + '/graph', undefined, signal),
  layout: (caseId: string, signal?: AbortSignal) =>
    request<WallLayout>('GET', '/cases/' + enc(caseId) + '/layout', undefined, signal),
  contradictions: (caseId: string, signal?: AbortSignal) =>
    request<ContradictionsResponse>(
      'GET',
      '/cases/' + enc(caseId) + '/contradictions',
      undefined,
      signal,
    ),
  nodeDetail: (caseId: string, id: string, signal?: AbortSignal) =>
    request<NodeDetail>('GET', '/cases/' + enc(caseId) + '/nodes/' + enc(id), undefined, signal),
  linkDetail: (caseId: string, id: string, signal?: AbortSignal) =>
    request<LinkDetail>('GET', '/cases/' + enc(caseId) + '/links/' + enc(id), undefined, signal),
  savePositions: (
    caseId: string,
    actor: string,
    positions: { nodeId: string; x: number; y: number; pinned?: boolean }[],
  ) => request<{ saved: number }>('PUT', '/cases/' + enc(caseId) + '/layout', { actor, positions }),
  savePosition: (
    caseId: string,
    nodeId: string,
    actor: string,
    x: number,
    y: number,
    pinned: boolean,
  ) =>
    request<{ saved: number }>(
      'PATCH',
      '/cases/' + enc(caseId) + '/nodes/' + enc(nodeId) + '/layout',
      {
        actor,
        x,
        y,
        pinned,
      },
    ),
  editCard: (
    caseId: string,
    nodeId: string,
    body: { actor: string; label?: string; notes?: string },
  ) => request<CardEditResponse>('PATCH', '/cases/' + enc(caseId) + '/nodes/' + enc(nodeId), body),
  changeLinkStatus: (caseId: string, linkId: string, body: StatusChangeBody) =>
    request<LinkStatusResponse>(
      'POST',
      '/cases/' + enc(caseId) + '/links/' + enc(linkId) + '/status',
      body,
    ),
  changeNodeStatus: (caseId: string, nodeId: string, body: StatusChangeBody) =>
    request<NodeStatusResponse>(
      'POST',
      '/cases/' + enc(caseId) + '/nodes/' + enc(nodeId) + '/status',
      body,
    ),
};
