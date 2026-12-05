import type { DatabaseInfo } from '@crw/cypher';
import type { ApiError } from '@crw/shared';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { toHttpError } from './errors';
import { registerWallRoutes } from './routes/wall';
import type { WallService } from './wall-service';

export interface AppDeps {
  /** Returns server and GDS versions; throws if the database is unreachable. */
  checkDatabase: () => Promise<DatabaseInfo>;
  /** Wall routes (cases, graph, layout, details, edits). Omitted: only health routes exist. */
  wall?: WallService;
  logLevel?: string;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const app = Fastify({
    logger: {
      level: deps.logLevel ?? 'info',
      // Log request metadata only: never credentials, evidence text or personal data.
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
  });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    const mapped = toHttpError(err);
    if (mapped) return reply.status(mapped.statusCode).send(mapped.body());
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, 'request failed');
    const body: ApiError =
      status >= 500
        ? { code: 'INTERNAL', message: 'Internal server error' }
        : { code: err.code ?? 'BAD_REQUEST', message: err.message };
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((req, reply) => {
    const body: ApiError = { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.url}` };
    return reply.status(404).send(body);
  });

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/health/db', async (req, reply) => {
    try {
      const info = await deps.checkDatabase();
      return { status: 'ok', ...info };
    } catch (err) {
      req.log.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'database check failed',
      );
      const body: ApiError = { code: 'DB_UNAVAILABLE', message: 'Neo4j or GDS is not reachable' };
      return reply.status(503).send(body);
    }
  });

  if (deps.wall) registerWallRoutes(app, deps.wall);

  return app;
}
