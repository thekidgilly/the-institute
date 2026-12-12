/**
 * Provider and model choice for one character (or one experiment participant). Lists every
 * provider the server knows; unconfigured ones are marked, and characters on them run on local
 * behaviour until a key is set.
 */
import type { AIProvider } from '@institute/shared';
import { useStore } from '../../store/store';

export function ModelPicker({ providerId, modelId, onChange, compact }: { providerId: string; modelId: string; onChange: (providerId: string, modelId: string) => void; compact?: boolean }) {
  const providers = useStore((s) => s.providers);
  const mode = useStore((s) => s.mode);
  const p = providers.find((x) => x.id === providerId);
  const models = p?.models ?? [];
  const pick = (next: AIProvider | undefined) => onChange(next?.id ?? 'local', next?.models[0]?.id ?? '');
  return (
    <div className={compact ? 'grid2' : 'grid2'} style={{ marginBottom: compact ? 0 : 6 }}>
      <label className="field">
        {!compact && <span>Provider</span>}
        <select value={providerId} onChange={(e) => pick(providers.find((x) => x.id === e.target.value))} aria-label="AI provider">
          {providers.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
              {x.id !== 'local' && !x.configured ? ' (no key)' : ''}
            </option>
          ))}
          {!p && <option value={providerId}>{providerId}</option>}
        </select>
      </label>
      <label className="field">
        {!compact && <span>Model</span>}
        <select value={modelId} onChange={(e) => onChange(providerId, e.target.value)} disabled={!models.length} aria-label="AI model">
          {!models.some((m) => m.id === modelId) && <option value={modelId}>{modelId || 'default'}</option>}
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {!compact && providerId !== 'local' && (!p?.configured || mode === 'browser') && (
        <p className="small muted" style={{ gridColumn: '1 / -1', margin: 0 }}>
          {mode === 'browser' ? 'Preview mode runs everyone on local behaviour; run the server with a key to use this model.' : `${p?.name ?? providerId} has no key on the server, so this character runs on local behaviour (labelled LOCAL) until one is set.`}
        </p>
      )}
    </div>
  );
}
