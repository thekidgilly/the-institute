import { LocalBrain } from '@institute/ai/local';
import { AIScheduler, KIMI, RelayAdapter, type FocusCheck, type UsageDelta } from '@institute/ai';
import { KIMI_RELAY_URL, OLD_WORLD_KEY, relayAvailable, relayHeaders, SAVED_AT_KEY, WORLD_KEY } from '../cloud/cloud';
import { packWorld, unpackWorld } from '../store/packing';
import {
  createSeedWorld,
  searchIncidents,
  SPEED_MULTIPLIER,
  WORLD_SCHEMA_VERSION,
  type AIProvider,
  type CharacterAppearance,
  type CommandResult,
  type DirectorCommand,
  type Incident,
  type IncidentQuery,
  type WorldState,
  type WorldView,
} from '@institute/shared';
import { Simulation, trimMapSnapshots } from '@institute/sim';
import { ROBE_DEFAULT } from '../game/art/doctorRobe';
import type { HostListener, SimulationHost } from './types';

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
 * Kimi runs from the phone through the Supabase relay, so it is available whenever the player is
 * signed in. Prices are per million tokens; set them in KIMI_PRICES once known (cost tracking and
 * the spending cap use them).
 */
const KIMI_PRICES: Record<string, [number, number]> = {};
function browserProviders(): AIProvider[] {
  return [
    ...BROWSER_PROVIDERS,
    {
      id: 'kimi',
      name: 'Kimi (Moonshot AI)',
      kind: 'kimi',
      configured: relayAvailable(),
      models: KIMI.models.map(([id, name]) => ({ id, providerId: 'kimi', name, inputCostPerMTok: KIMI_PRICES[id]?.[0] ?? 0, outputCostPerMTok: KIMI_PRICES[id]?.[1] ?? 0 })),
    },
  ];
}

/** Who the Director is working with right now (selected, followed, filmed). Set by the app. */
let focusSource: FocusCheck = () => false;
export function setFocusSource(fn: FocusCheck): void {
  focusSource = fn;
}

/** Characters move to Kimi once, the first time this version runs with a save. */
const KIMI_DEFAULT_KEY = 'institute.ai.kimiDefault.v1';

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
  scheduler?: AIScheduler;
  private lastView = 0;
  private lastSave = 0;
  private pending: Incident[] = [];
  storageAvailable = true;
  private saveFailed = false;

  start(listener: HostListener): void {
    this.listener = listener;
    const world = this.loadSaved() ?? createSeedWorld();
    // Older saves can hold many whole maps for undo: keep the last few (see trimMapSnapshots).
    trimMapSnapshots(world.directorLog);
    const local = new LocalBrain(world.settings.seed);
    this.useKimiByDefault(world);
    this.everydayClothes(world);
    this.doctorRobe(world);
    this.scheduler = new AIScheduler({
      adapters: { kimi: new RelayAdapter('kimi', KIMI_RELAY_URL, relayHeaders) },
      fallback: local,
      limits: { maxConcurrent: 2, requestsPerMinute: 30, perCharacterPerHour: 60, timeoutMs: 25000, maxRetries: 2, spendCapUsd: 5 },
      pricing: (_p, m) => ({ input: KIMI_PRICES[m]?.[0] ?? 0, output: KIMI_PRICES[m]?.[1] ?? 0 }),
      defaultModel: () => KIMI.ambient,
      tierModels: (p) => (p === 'kimi' ? { focus: KIMI.focus, ambient: KIMI.ambient } : undefined),
      isFocused: (id) => focusSource(id),
      spent: () => this.sim?.world.aiUsage.costUsd ?? 0,
      onUsage: (u) => this.recordUsage(u),
    });
    const brain = this.scheduler;
    this.sim = new Simulation(world, {
      brain,
      fallback: local,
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
    listener.init(this.view(), browserProviders());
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

  /** Point every character still on local behaviour at Kimi (automatic tier), once per device. */
  private useKimiByDefault(world: WorldState): void {
    try {
      if (localStorage.getItem(KIMI_DEFAULT_KEY)) return;
      for (const c of world.characters) if (c.ai.providerId === 'local') c.ai = { ...c.ai, providerId: 'kimi', modelId: 'auto' };
      localStorage.setItem(KIMI_DEFAULT_KEY, '1');
    } catch {
      /* storage unavailable: try again next start */
    }
  }

  /**
   * Once per device: everyone moves into everyday clothes (the new mini sprites) and the Head
   * Doctor into his hooded robe. Later changes in the character screen stick.
   */
  /**
   * The Head Doctor has one look, the hooded robe; only its colour changes. Every load keeps him in
   * it (no other outfits, masks or uploaded sprites), and once per device his robe starts blue.
   */
  private doctorRobe(world: WorldState): void {
    const KEY = 'institute.looks.doctor-robe.v1';
    let first = false;
    try {
      first = !localStorage.getItem(KEY);
      if (first) localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable */
    }
    for (const c of world.characters) {
      if (c.kind !== 'director') continue;
      const { spriteUrl: _s, portraitUrl: _p, ...rest } = c.appearance;
      void _s;
      void _p;
      c.appearance = { ...rest, clothing: 'robe', mask: 'none', clothingColor: first ? ROBE_DEFAULT : c.appearance.clothingColor };
    }
  }

  private everydayClothes(world: WorldState): void {
    const KEY = 'institute.looks.everyday.v2';
    try {
      if (localStorage.getItem(KEY)) return;
      const everyday: CharacterAppearance['clothing'][] = ['jacket', 'hoodie', 'casual', 'sweater'];
      const colours = ['#4a4438', '#6a3a4a', '#3a5a6a', '#7a8a6a', '#4a5a6a', '#2a2e34'];
      const uniform = new Set(['jumpsuit', 'gown', 'scrubs', 'security', 'uniform', 'lab-coat', 'overalls']);
      // The Doctor's staff wear the orange hazmat suits, and the new staff join the facility.
      for (const seed of createSeedWorld().characters) if (seed.kind === 'staff' && !world.characters.some((c) => c.id === seed.id)) world.characters.push(seed);
      world.characters.forEach((c, i) => {
        if (c.kind === 'staff') {
          c.appearance = { ...c.appearance, clothing: 'hazmat', clothingColor: '#e8862a' };
          return;
        }
        if (c.kind === 'director') {
          c.appearance = { ...c.appearance, clothing: 'robe', clothingColor: ROBE_DEFAULT, mask: 'none', accessories: c.appearance.accessories.filter((x) => x !== 'glasses' && x !== 'badge') };
        } else if (uniform.has(c.appearance.clothing)) {
          c.appearance = { ...c.appearance, clothing: everyday[i % everyday.length], clothingColor: colours[i % colours.length] };
        }
      });
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable: try again next start */
    }
  }

  private recordUsage(u: UsageDelta): void {
    const a = this.sim.world.aiUsage;
    a.requests += u.requests;
    a.failures += u.failures;
    a.inputTokens += u.inputTokens;
    a.outputTokens += u.outputTokens;
    a.costUsd += u.costUsd;
    const by = (a.byModel ??= {});
    const m = (by[`${u.providerId}/${u.modelId}`] ??= { requests: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, avgMs: 0 });
    m.avgMs = (m.avgMs * m.requests + u.ms) / (m.requests + 1);
    m.requests += u.requests;
    m.failures += u.failures;
    m.inputTokens += u.inputTokens;
    m.outputTokens += u.outputTokens;
    m.costUsd += u.costUsd;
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
      // The packed save wins: an unpacked one beside it can only be from an older version of the app
      // that started over (it cannot read the packed save).
      const raw = window.localStorage.getItem(WORLD_KEY) ?? window.localStorage.getItem(OLD_WORLD_KEY);
      if (!raw) return null;
      const w = JSON.parse(raw) as WorldState;
      return w.schemaVersion === WORLD_SCHEMA_VERSION ? unpackWorld(w) : null;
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
      const json = JSON.stringify(packWorld({ ...w, incidents: w.incidents.slice(-500) }));
      window.localStorage.removeItem(OLD_WORLD_KEY);
      window.localStorage.setItem(WORLD_KEY, json);
      window.localStorage.setItem(SAVED_AT_KEY, String(Date.now()));
      this.saveFailed = false;
    } catch {
      this.storageAvailable = false;
      // Say so once (main.tsx shows it), rather than losing edits without a word.
      if (!this.saveFailed) window.dispatchEvent(new Event('institute-save-failed'));
      this.saveFailed = true;
    }
  };
}
