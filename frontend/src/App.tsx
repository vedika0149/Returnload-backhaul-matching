import { useEffect, useState } from 'react';

interface HealthResponse {
  status: string;
  database: string;
  postgisVersion?: string;
  message?: string;
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health', { credentials: 'include' })
      .then(async (res) => {
        const data = (await res.json()) as HealthResponse;
        if (!res.ok) {
          throw new Error(data.message ?? `HTTP ${res.status}`);
        }
        setHealth(data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to reach API');
      });
  }, []);

  return (
    <main className="container">
      <h1>ReturnLoad — Phase 1</h1>
      <p>Backend &amp; PostGIS connectivity check via <code>/api/health</code>.</p>

      {!health && !error && (
        <div className="status-box">Checking backend health...</div>
      )}

      {health && (
        <div className="status-box status-ok">
          <strong>Status:</strong> {health.status} <br />
          <strong>Database:</strong> {health.database} <br />
          <strong>PostGIS:</strong> {health.postgisVersion}
        </div>
      )}

      {error && (
        <div className="status-box status-err">
          <strong>Error:</strong> {error}
        </div>
      )}
    </main>
  );
}
