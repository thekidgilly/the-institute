import { LocalBrain } from '@institute/ai/local';
import {
  createSeedWorld,
  searchIncidents,
  SPEED_MULTIPLIER,
  WORLD_SCHEMA_VERSION,
  type AIProvider,
  type CommandResult,
  type DirectorCommand,
  type Incident,
  type IncidentQuery,
  type WorldState,
  type WorldView,
} from '@institute/shared';
import { Simulation } from '@institute/sim';
import type { HostListener, SimulationHost } from './types';

const STORAGE_KEY = 'institute.world.v1';
const SAVED_AT_KEY = 'institute.world.savedAt';
const TICK_MS = 100;

/** Providers as seen in browser mode: only local behaviour can run here (no keys in a browser). */
export const BROWSER_PROVIDERS: AIProvider[] = [
  { id: 'local', name: 'Local behaviour (no AI)', kind: 'local', configured: true, models: [{ id: 'local', providerId: 'local', name: 'Rule-based', inputCostPerMTok: 0, outputCostPerMTok: 0 }] },
  { id: 'anthropic', name: 'Anthropic Claude', kind: 'anthropic', configured: false, models: [] },
  { id: 'openai', name: 'OpenAI', kind: 'openai', configured: false, models: [] },
  { id: 'gemini', name: 'Google Gemini', kind: 'gemini', configured: false, models: [] },
  { id: 'compatible', name: 'OpenAI-compatible', kind: 'openai-compatible', configured: false, models: [] },
];

/**
 * Runs the full simulation engine inside this browser tab with local behaviour only.
 * Saves to localStorage when the browser allows it (some embedded previews do not).
 */
export class LocalHost implements SimulationHost {
  readonly mode = 'browser' as const;
  sim!: Simulation;
  private listener?: HostListener;
  private timer?: ReturnType<typeof setInterval>;
  private sentVersion = -1;
  private lastView = 0;
  private lastSave = 0;
  private pending: Incident[] = [];
  storageAvailable = true;

  start(listener: HostListener): void {
    this.listener = listener;
    const world = this.loadSaved() ?? createSeedWorld();
    const brain = new LocalBrain(world.settings.seed);
    this.sim = new Simulation(world, {
      brain,
      fallback: brain,
      maxIncidents: 1500,
      onEvent: (e) => {
        if (e.type === 'incident') this.pending.push(e.incident);
        else if (e.type === 'speech') this.listener?.speech(e.characterId, e.text, e.source);
        else if (e.type === 'reset') {
          this.pending = [];
          this.save();
        }
      },
    });
    listener.connection('online');
    listener.init(this.view(), BROWSER_PROVIDERS);
    this.timer = setInterval(() => this.loop(), TICK_MS);
    window.addEventListener('beforeunload', this.save);
    // Phones rarely fire beforeunload: save whenever the app goes to the background.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.save();
    });
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    window.removeEventListener('beforeunload', this.save);
    this.save();
  }

  private loop(): void {
    const s = this.sim.world.settings;
    if (!s.paused) {
      const steps = SPEED_MULTIPLIER[s.speed] ?? 1;
      for (let i = 0; i < steps; i++) this.sim.tick();
    }
    const l = this.listener!;
    l.frame(this.sim.frame(1));
    if (this.pending.length) {
      l.incidents(this.pending);
      this.pending = [];
    }
    const now = performance.now();
    if (this.sim.version !== this.sentVersion && now - this.lastView > 400) {
      this.sentVersion = this.sim.version;
      this.lastView = now;
      l.view(this.view());
    }
    if (now - this.lastSave > 10000) this.save();
  }

  private view(): WorldView {
    const w = this.sim.world;
    return { ...w, incidents: w.incidents.slice(-300), directorLog: w.directorLog.slice(-200) };
  }

  async searchIncidents(q: IncidentQuery): Promise<Incident[]> {
    const w = this.sim.world;
    return searchIncidents(w.incidents, q, { characters: w.characters, rooms: w.facility.rooms });
  }

  async command(cmd: DirectorCommand): Promise<CommandResult> {
    const r = this.sim.apply(cmd);
    this.sentVersion = -1;
    this.lastView = 0;
    return r;
  }

  private loadSaved(): WorldState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const w = JSON.parse(raw) as WorldState;
      return w.schemaVersion === WORLD_SCHEMA_VERSION ? w : null;
    } catch {
      this.storageAvailable = false;
      return null;
    }
  }

  save = (): void => {
    if (!this.sim) return;
    this.lastSave = performance.now();
    try {
      const w = this.sim.world;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...w, incidents: w.incidents.slice(-500) }));
      window.localStorage.setItem(SAVED_AT_KEY, String(Date.now()));
    } catch {
      this.storageAvailable = false;
    }
  };
}
