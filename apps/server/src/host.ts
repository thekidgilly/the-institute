/**
 * Runs the authoritative simulation on the server: fixed-step loop, autosave to SQLite, and
 * fan-out of frames, world views, incidents and speech to connected Director clients.
 */
import { LocalBrain } from '@institute/ai';
import {
  createBlankWorld,
  SPEED_MULTIPLIER,
  type AIProvider,
  type CommandResult,
  type DirectorCommand,
  type Incident,
  type ServerMessage,
  type WorldView,
} from '@institute/shared';
import { Simulation, type SimEvent } from '@institute/sim';
import type { WorldRepository } from './db/worldRepository';
import type { AIScheduler, UsageDelta } from '@institute/ai';

export interface Client {
  send(msg: ServerMessage): void;
}

const TICK_MS = 100;
const VIEW_INCIDENTS = 300;

export class SimHost {
  readonly sim: Simulation;
  private clients = new Set<Client>();
  private timer?: NodeJS.Timeout;
  private savedVersion = -1;
  private sentVersion = -1;
  private lastSave = 0;
  private lastView = 0;
  private pendingIncidents: Incident[] = [];

  /** The AI scheduler, when one is in use (see providers.ts). */
  scheduler?: AIScheduler;

  constructor(
    private readonly repo: WorldRepository,
    private readonly providers: () => AIProvider[],
    log: (msg: string) => void = () => {},
    /** Builds the brain for characters with a real model; defaults to local behaviour. */
    makeBrain?: (fallback: LocalBrain, spent: () => number, onUsage: (u: UsageDelta) => void) => AIScheduler,
  ) {
    let world = null;
    try {
      world = repo.load();
    } catch (err) {
      log(`Could not load saved world (${(err as Error).message}); starting on a blank map.`);
    }
    if (!world) {
      world = createBlankWorld();
      log('No saved world found: started on a blank map.');
    } else log(`Loaded saved world (${world.characters.length} characters, ${world.incidents.length} incidents).`);
    const local = new LocalBrain(world.settings.seed);
    const usage = (u: UsageDelta) => this.recordUsage(u);
    this.scheduler = makeBrain?.(local, () => this.sim?.world.aiUsage.costUsd ?? 0, usage);
    this.sim = new Simulation(world, {
      fallback: local,
      brain: this.scheduler ?? local,
      onEvent: (e) => this.onSimEvent(e),
      maxIncidents: 3000,
      startWorld: createBlankWorld,
    });
    this.save(true);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.loop(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.save(true);
  }

  private loop(): void {
    const s = this.sim.world.settings;
    if (!s.paused) {
      const steps = SPEED_MULTIPLIER[s.speed] ?? 1;
      for (let i = 0; i < steps; i++) this.sim.tick();
    }
    this.broadcast({ type: 'frame', frame: this.sim.frame(1) });
    const now = Date.now();
    if (this.pendingIncidents.length) {
      this.broadcast({ type: 'incidents', incidents: this.pendingIncidents });
      this.pendingIncidents = [];
    }
    if (this.sim.version !== this.sentVersion && now - this.lastView > 500) {
      this.sentVersion = this.sim.version;
      this.lastView = now;
      this.broadcast({ type: 'view', world: this.view() });
    }
    if (now - this.lastSave > 5000) this.save(false);
  }

  /** Add one request's tokens and cost to the persisted totals, overall and per model. */
  recordUsage(u: UsageDelta): void {
    const a = this.sim.world.aiUsage;
    a.requests += u.requests;
    a.failures += u.failures;
    a.inputTokens += u.inputTokens;
    a.outputTokens += u.outputTokens;
    a.costUsd += u.costUsd;
    const key = `${u.providerId}/${u.modelId}`;
    const by = (a.byModel ??= {});
    const m = (by[key] ??= { requests: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, avgMs: 0 });
    m.avgMs = (m.avgMs * m.requests + u.ms) / (m.requests + 1);
    m.requests += u.requests;
    m.failures += u.failures;
    m.inputTokens += u.inputTokens;
    m.outputTokens += u.outputTokens;
    m.costUsd += u.costUsd;
    this.sim.touch();
  }

  save(force: boolean): void {
    if (!force && this.sim.version === this.savedVersion && this.sim.world.settings.paused) return;
    this.repo.save(this.sim.world);
    this.savedVersion = this.sim.version;
    this.lastSave = Date.now();
  }

  view(): WorldView {
    const w = this.sim.world;
    return { ...w, incidents: w.incidents.slice(-VIEW_INCIDENTS), directorLog: w.directorLog.slice(-200) };
  }

  private onSimEvent(e: SimEvent): void {
    if (e.type === 'incident') this.pendingIncidents.push(e.incident);
    else if (e.type === 'speech') this.broadcast({ type: 'speech', characterId: e.characterId, text: e.text, source: e.source });
    else if (e.type === 'reset') {
      this.repo.clear();
      this.pendingIncidents = [];
      this.repo.save(this.sim.world);
    }
  }

  apply(command: DirectorCommand): CommandResult {
    const result = this.sim.apply(command);
    if (result.ok) {
      this.sentVersion = -1;
      this.lastView = 0;
    }
    return result;
  }

  addClient(c: Client): () => void {
    this.clients.add(c);
    c.send({ type: 'init', world: this.view(), providers: this.providers() });
    return () => this.clients.delete(c);
  }

  broadcast(msg: ServerMessage): void {
    for (const c of this.clients) {
      try {
        c.send(msg);
      } catch {
        this.clients.delete(c);
      }
    }
  }
}
