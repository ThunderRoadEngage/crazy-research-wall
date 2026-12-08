import {
  ActorKind,
  ActorName,
  CaseId,
  EntityId,
  LINK_STATUSES,
  LinkStatus,
  ReviewReason,
  WallPosition,
  reasonRule,
} from '@crw/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HttpError, parseOr400 } from '../errors';
import type { WallService } from '../wall-service';

/**
 * Wall API (CLAUDE.md "Start here" step 5). Every route is case-scoped with `:caseId` in the
 * path and validates params, query and body with zod. Writes carry an explicit `actor` (there
 * is no auth yet; see apps/api/README.md) and are delegated to named queries in packages/cypher.
 */

const CaseParams = z.object({ caseId: CaseId });
const NodeParams = CaseParams.extend({ nodeId: EntityId });
const LinkParams = CaseParams.extend({ linkId: EntityId });

const GraphQuery = z.object({
  /** Comma-separated statuses; default is every status (rejected links are kept for audit). */
  statuses: z
    .string()
    .optional()
    .transform((s, ctx) => {
      if (s === undefined || s === '') return undefined;
      const parts = s.split(',').map((p) => p.trim());
      for (const p of parts) {
        if (!(LINK_STATUSES as readonly string[]).includes(p)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'unknown status ' + p });
          return z.NEVER;
        }
      }
      return parts as LinkStatus[];
    }),
});

const SaveLayoutBody = z.object({
  actor: ActorName,
  positions: z
    .array(
      z.object({
        nodeId: EntityId,
        x: WallPosition.shape.x,
        y: WallPosition.shape.y,
        pinned: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(2000),
});

const SavePositionBody = z.object({
  actor: ActorName,
  x: WallPosition.shape.x,
  y: WallPosition.shape.y,
  pinned: z.boolean().optional(),
});

const EditCardBody = z
  .object({
    actor: ActorName,
    label: z.string().trim().min(1).max(300).optional(),
    notes: z.string().max(10_000).optional(),
    reason: z.string().max(2000).nullable().optional(),
  })
  .strict()
  .refine((v) => v.label !== undefined || v.notes !== undefined, {
    message: 'nothing to update: give label and/or notes',
  });

/**
 * Body for a review status change on a link or an entity (ADR-017 §5, ADR-018). `reason` is
 * trimmed and must be non-empty for `rejected` and `disputed` (max 1000 characters).
 */
const StatusBody = z
  .object({
    actor: ActorName,
    /**
     * Who is acting. Defaults to `human`. AI and analytics callers must say so and are refused:
     * only a human changes a review status (no auto-confirm; `rejected` is human-only).
     */
    actorKind: ActorKind.default('human'),
    to: LinkStatus,
    expectedFrom: LinkStatus.optional(),
    reason: ReviewReason,
  })
  .strict()
  .superRefine(reasonRule);

/** Fail early on a non-human actor; the query layer enforces the same rule again. */
function requireHuman(actorKind: string, noun: 'link' | 'entity'): void {
  if (actorKind !== 'human') {
    throw new HttpError(
      403,
      'HUMAN_ACTOR_REQUIRED',
      'Only a human actor may change ' +
        (noun === 'link' ? 'a link' : 'an entity') +
        ' status (no auto-confirm)',
      { actorKind },
    );
  }
}

/**
 * Parse a status body, refusing ai / analytics before the reason or transition is looked at, so
 * a non-human caller always gets 403 rather than a validation hint.
 */
function parseStatusBody(raw: unknown, noun: 'link' | 'entity'): z.output<typeof StatusBody> {
  const kind = ActorKind.safeParse((raw as { actorKind?: unknown } | null)?.actorKind);
  if (kind.success) requireHuman(kind.data, noun);
  const body = parseOr400(StatusBody, raw, 'body');
  requireHuman(body.actorKind, noun);
  return body;
}

export function registerWallRoutes(app: FastifyInstance, wall: WallService): void {
  async function requireCase(caseId: string) {
    const c = await wall.getCase(caseId);
    if (!c) throw new HttpError(404, 'CASE_NOT_FOUND', 'Case not found', { caseId });
    return c;
  }

  app.get('/cases', async () => ({ cases: await wall.listCases() }));

  app.get('/cases/:caseId', async (req) => {
    const { caseId } = parseOr400(CaseParams, req.params, 'path parameters');
    return { case: await requireCase(caseId) };
  });

  /** The library-agnostic {nodes, edges} payload, unchanged (ADR-014). */
  app.get('/cases/:caseId/graph', async (req) => {
    const { caseId } = parseOr400(CaseParams, req.params, 'path parameters');
    const { statuses } = parseOr400(GraphQuery, req.query, 'query string');
    await requireCase(caseId);
    return wall.getGraph(caseId, statuses);
  });

  app.get('/cases/:caseId/layout', async (req) => {
    const { caseId } = parseOr400(CaseParams, req.params, 'path parameters');
    await requireCase(caseId);
    return wall.getLayout(caseId);
  });

  app.put('/cases/:caseId/layout', async (req) => {
    const { caseId } = parseOr400(CaseParams, req.params, 'path parameters');
    const body = parseOr400(SaveLayoutBody, req.body, 'body');
    await requireCase(caseId);
    return wall.savePositions({ caseId, actor: body.actor, positions: body.positions });
  });

  app.patch('/cases/:caseId/nodes/:nodeId/layout', async (req) => {
    const { caseId, nodeId } = parseOr400(NodeParams, req.params, 'path parameters');
    const body = parseOr400(SavePositionBody, req.body, 'body');
    await requireCase(caseId);
    return wall.savePositions({
      caseId,
      actor: body.actor,
      positions: [{ nodeId, x: body.x, y: body.y, pinned: body.pinned }],
    });
  });

  /**
   * Every topic in panel order (unresolved, narrowed, resolved, withdrawn last; ADR-006, ADR-013),
   * with pairs, what each topic concerns, and a summary of each pair's evidence rows.
   */
  app.get('/cases/:caseId/contradictions', async (req) => {
    const { caseId } = parseOr400(CaseParams, req.params, 'path parameters');
    await requireCase(caseId);
    const contradictions = await wall.listContradictions(caseId);
    const ids = [...new Set(contradictions.flatMap((c) => c.pairs.flatMap((p) => [p.a, p.b])))];
    const evidence = await wall.listEvidenceSummaries(caseId, ids);
    return { caseId, contradictions, evidence };
  });

  app.get('/cases/:caseId/nodes/:nodeId', async (req) => {
    const { caseId, nodeId } = parseOr400(NodeParams, req.params, 'path parameters');
    await requireCase(caseId);
    const detail = await wall.getNodeDetail(caseId, nodeId);
    if (!detail) throw new HttpError(404, 'NOT_FOUND', 'Node not found', { id: nodeId });
    return detail;
  });

  app.patch('/cases/:caseId/nodes/:nodeId', async (req) => {
    const { caseId, nodeId } = parseOr400(NodeParams, req.params, 'path parameters');
    const body = parseOr400(EditCardBody, req.body, 'body');
    await requireCase(caseId);
    return wall.editNodeCard({
      caseId,
      id: nodeId,
      actor: body.actor,
      label: body.label,
      notes: body.notes,
      reason: body.reason ?? null,
    });
  });

  app.get('/cases/:caseId/links/:linkId', async (req) => {
    const { caseId, linkId } = parseOr400(LinkParams, req.params, 'path parameters');
    await requireCase(caseId);
    const detail = await wall.getLinkDetail(caseId, linkId);
    if (!detail) throw new HttpError(404, 'NOT_FOUND', 'Link not found', { id: linkId });
    return detail;
  });

  app.post('/cases/:caseId/links/:linkId/status', async (req) => {
    const { caseId, linkId } = parseOr400(LinkParams, req.params, 'path parameters');
    const body = parseStatusBody(req.body, 'link');
    await requireCase(caseId);
    return wall.changeLinkStatus({
      caseId,
      id: linkId,
      to: body.to,
      actor: { kind: 'human', id: body.actor },
      expectedFrom: body.expectedFrom,
      reason: body.reason,
    });
  });

  /** Entity review (ADR-018): same status machine, reason rule and audit as links. */
  app.post('/cases/:caseId/nodes/:nodeId/status', async (req) => {
    const { caseId, nodeId } = parseOr400(NodeParams, req.params, 'path parameters');
    const body = parseStatusBody(req.body, 'entity');
    await requireCase(caseId);
    return wall.changeNodeStatus({
      caseId,
      id: nodeId,
      to: body.to,
      actor: { kind: 'human', id: body.actor },
      expectedFrom: body.expectedFrom,
      reason: body.reason,
    });
  });
}
