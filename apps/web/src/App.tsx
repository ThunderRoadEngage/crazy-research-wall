import type { ApiError } from '@crw/shared';
import { useEffect, useState } from 'react';

type Health =
  | { state: 'loading' }
  | { state: 'ok'; neo4jVersion: string; gdsVersion: string }
  | { state: 'error'; message: string };

/** Scaffold placeholder: confirms web → API → Neo4j/GDS. The React Flow wall replaces this in step 5. */
export function App() {
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health/db', { signal: controller.signal })
      .then(async (res) => {
        const body: unknown = await res.json();
        if (!res.ok) throw new Error((body as ApiError).message ?? `HTTP ${res.status}`);
        const { neo4jVersion, gdsVersion } = body as { neo4jVersion: string; gdsVersion: string };
        setHealth({ state: 'ok', neo4jVersion, gdsVersion });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setHealth({ state: 'error', message: err instanceof Error ? err.message : String(err) });
      });
    return () => controller.abort();
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: 640 }}>
      <h1>Crazy Research Wall</h1>
      <p>Scaffold only. The graph wall arrives in a later PR.</p>
      <section aria-live="polite">
        <strong>Backend: </strong>
        {health.state === 'loading' && 'checking…'}
        {health.state === 'ok' && `Neo4j ${health.neo4jVersion}, GDS ${health.gdsVersion}`}
        {health.state === 'error' && `unavailable (${health.message})`}
      </section>
    </main>
  );
}
