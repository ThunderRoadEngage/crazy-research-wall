import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';

const info = { neo4jVersion: '5.26.0', neo4jEdition: 'community', gdsVersion: '2.13.0' };

describe('health routes', () => {
  it('GET /health returns ok without touching the database', async () => {
    const app = buildApp({
      checkDatabase: () => Promise.reject(new Error('must not be called')),
      logLevel: 'silent',
    });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('GET /health/db reports Neo4j and GDS versions', async () => {
    const app = buildApp({ checkDatabase: async () => info, logLevel: 'silent' });
    const res = await app.inject({ method: 'GET', url: '/health/db' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', ...info });
  });

  it('GET /health/db returns a structured 503 when the database is down', async () => {
    const app = buildApp({
      checkDatabase: () => Promise.reject(new Error('connection refused')),
      logLevel: 'silent',
    });
    const res = await app.inject({ method: 'GET', url: '/health/db' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      code: 'DB_UNAVAILABLE',
      message: 'Neo4j or GDS is not reachable',
    });
  });

  it('unknown routes return a structured 404', async () => {
    const app = buildApp({ checkDatabase: async () => info, logLevel: 'silent' });
    const res = await app.inject({ method: 'GET', url: '/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('error handler', () => {
  it('hides internal error messages behind a structured 500', async () => {
    const app = buildApp({ checkDatabase: async () => info, logLevel: 'silent' });
    app.get('/boom', async () => {
      throw new Error('secret evidence text');
    });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ code: 'INTERNAL', message: 'Internal server error' });
  });
});

describe('loadConfig', () => {
  const base = { NEO4J_URI: 'bolt://localhost:7687', NEO4J_USER: 'neo4j', NEO4J_PASSWORD: 'x' };

  it('applies defaults', () => {
    expect(loadConfig(base)).toMatchObject({ API_PORT: 3001, NEO4J_DATABASE: 'neo4j' });
  });

  it('fails closed without leaking values', () => {
    expect(() => loadConfig({ NEO4J_URI: 'bolt://localhost:7687' })).toThrow(
      /NEO4J_USER, NEO4J_PASSWORD/,
    );
  });
});
