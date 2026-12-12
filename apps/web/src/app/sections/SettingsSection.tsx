import { AccountSettings } from '../Account';
import { useStore } from '../../store/store';

const DISPLAY: { key: 'cinematic' | 'motes' | 'labels'; label: string; sub: string }[] = [
  { key: 'cinematic', label: 'Cinematic grade', sub: 'Bloom, vignette, scanlines and film grain. Included in recordings. Needs WebGL.' },
  { key: 'motes', label: 'Dust in the light', sub: 'Particles drifting through lamp light in every room.' },
  { key: 'labels', label: 'Room plates', sub: 'Room codes and names on the map.' },
];

function DisplaySettings() {
  const visuals = useStore((s) => s.visuals);
  const setVisual = useStore((s) => s.setVisual);
  return (
    <div className="list">
      {DISPLAY.map((d) => (
        <label key={d.key} className="toggle">
          <input type="checkbox" checked={visuals[d.key]} onChange={(e) => setVisual(d.key, e.target.checked)} />
          <span className="grow">
            {d.label}
            <span className="sub">{d.sub}</span>
          </span>
        </label>
      ))}
      <div className="field" style={{ marginTop: 6 }}>
        <span>Thought bubbles</span>
        <div className="btn-row">
          {(
            [
              ['experiments', 'In experiments'],
              ['all', 'Everyone'],
              ['off', 'Off'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={`btn ${visuals.thoughts === k ? 'on' : ''}`} onClick={() => setVisual('thoughts', k)}>
              {label}
            </button>
          ))}
        </div>
        <span className="sub small muted" style={{ textTransform: 'none' }}>
          What people are thinking, in clouds over their heads. Speech always shows. The building view, speed and these options are also in the menu (☰) at the top right.
        </span>
      </div>
    </div>
  );
}
import { useEffect, useState } from 'react';
import { SectionTitle } from '../components/ui';

export function SettingsSection() {
  const providers = useStore((s) => s.providers);
  const mode = useStore((s) => s.mode);
  const world = useStore((s) => s.world);
  return (
    <>
      <AccountSettings />
      <SectionTitle>Display</SectionTitle>
      <DisplaySettings />
      <SectionTitle>Where the simulation runs</SectionTitle>
      {mode === 'browser' ? (
        <div className="note">
          <b>On this device.</b> The whole simulation runs here with local behaviour only. No AI provider is called and no keys are needed. Progress is kept on this device and, when you are signed in, in your account. Run the Node server to use real AI models and the SQLite database.
        </div>
      ) : (
        <p>Connected to the Institute server. The simulation runs there, saves to SQLite every few seconds, and keeps all API keys on the server.</p>
      )}
      <SectionTitle>AI providers</SectionTitle>
      <div className="list">
        {providers.map((p) => (
          <div key={p.id} className="row" style={{ cursor: 'default' }}>
            <span className="grow">
              <div className="name">{p.name}</div>
              <div className="sub">{p.models.length ? p.models.map((m) => m.id).join(', ') : 'No models listed'}</div>
            </span>
            <span className={`tag ${p.configured ? 'ok' : ''}`}>{p.configured ? 'Key on server' : 'Not configured'}</span>
          </div>
        ))}
      </div>
      <p className="muted small">Keys are set in the server's .env file and never reach this page. This page only learns whether a key exists.</p>
      {mode === 'server' ? <AIStatus /> : <p className="small muted">In preview mode nobody calls a provider. Run the server with keys in .env to use real models.</p>}
      {world && (
        <>
          <SectionTitle>Simulation</SectionTitle>
          <dl className="kv">
            <dt>Seed</dt>
            <dd className="mono">{world.settings.seed}</dd>
            <dt>Schema</dt>
            <dd className="mono">v{world.schemaVersion}</dd>
            <dt>AI usage</dt>
            <dd className="mono">
              {world.aiUsage.requests} requests · {world.aiUsage.failures} failed · {world.aiUsage.fallbacks} local fallbacks · {world.aiUsage.inputTokens + world.aiUsage.outputTokens} tokens · ${world.aiUsage.costUsd.toFixed(4)} (estimated)
            </dd>
          </dl>
          {world.aiUsage.byModel && Object.keys(world.aiUsage.byModel).length > 0 && (
            <table className="usage">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Req</th>
                  <th>Fail</th>
                  <th>Tokens in / out</th>
                  <th>Avg</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(world.aiUsage.byModel).map(([k, u]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{u.requests}</td>
                    <td>{u.failures}</td>
                    <td>
                      {u.inputTokens} / {u.outputTokens}
                    </td>
                    <td>{Math.round(u.avgMs)} ms</td>
                    <td>${u.costUsd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <p className="small muted" style={{ marginTop: 16 }}>
        Art credits: vehicles by @MinZiin_ (minzinn.itch.io), CC BY 4.0. Furniture, kitchen and shelter art by
        0-mem0ry; forest, crystals and guild hall by Craftpix; stone pieces by Cainos; laboratory by LandOfPixels; World Build environment by Anokolisa; special effects from PVFX Foundry (CC0).
      </p>
    </>
  );
}

interface AIStatusReply {
  enabled: boolean;
  limits: { maxConcurrent: number; requestsPerMinute: number; perCharacterPerHour: number; timeoutMs: number; maxRetries: number; spendCapUsd: number };
  recentErrors: { at: number; providerId: string; message: string }[];
}

/** Server mode: limits, recent errors and a live "test the key" call per provider. */
function AIStatus() {
  const providers = useStore((s) => s.providers);
  const [status, setStatus] = useState<AIStatusReply | null>(null);
  const [tests, setTests] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch('/api/ai/status')
        .then((r) => r.json())
        .then((s: AIStatusReply) => live && setStatus(s))
        .catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  const test = async (providerId: string) => {
    setTests((t) => ({ ...t, [providerId]: 'Testing…' }));
    try {
      const r = await fetch('/api/ai/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ providerId }) });
      const j = (await r.json()) as { ok: boolean; error?: string; modelId?: string; ms?: number };
      setTests((t) => ({ ...t, [providerId]: j.ok ? `Works · ${j.modelId} answered in ${j.ms} ms` : `Failed · ${j.error}` }));
    } catch (e) {
      setTests((t) => ({ ...t, [providerId]: `Failed · ${(e as Error).message}` }));
    }
  };
  return (
    <>
      <div className="btn-row" style={{ marginTop: 8 }}>
        {providers
          .filter((p) => p.id !== 'local' && p.configured)
          .map((p) => (
            <button key={p.id} className="btn" onClick={() => void test(p.id)}>
              Test {p.name}
            </button>
          ))}
      </div>
      {Object.entries(tests).map(([k, v]) => (
        <p key={k} className="small mono">
          {k}: {v}
        </p>
      ))}
      {status && (
        <p className="small muted">
          Limits: {status.limits.maxConcurrent} at once · {status.limits.requestsPerMinute}/min · {status.limits.perCharacterPerHour}/character/hour · {status.limits.timeoutMs / 1000}s timeout · {status.limits.maxRetries} retries · spending cap{' '}
          {status.limits.spendCapUsd > 0 ? `$${status.limits.spendCapUsd.toFixed(2)}` : 'off'}.
        </p>
      )}
      {status?.recentErrors.length ? (
        <div className="note" style={{ borderLeftColor: 'var(--red)' }}>
          <b>Recent provider errors.</b>
          {status.recentErrors.slice(0, 4).map((e) => (
            <div key={e.at + e.message} className="small mono">
              {e.providerId}: {e.message}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
