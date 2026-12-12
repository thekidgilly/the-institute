/**
 * Saves and loads the whole simulation world. Characters, memories, relationships and the
 * smaller collections are rewritten in one transaction on each save (they are small);
 * incidents and Director actions are append-only and only new rows are written.
 */
import { matchIncident, WORLD_SCHEMA_VERSION, type ArchiveContext, type Incident, type IncidentQuery, type WorldState } from '@institute/shared';
import { transaction, type Db } from './database';

const j = (v: unknown) => JSON.stringify(v);

export class WorldRepository {
  private savedIncidentNumber = 0;
  private savedActionIds = new Set<string>();

  constructor(private readonly db: Db) {}

  hasWorld(): boolean {
    return !!this.db.prepare("SELECT value FROM meta WHERE key = 'world'").get();
  }

  load(): WorldState | null {
    const metaRow = this.db.prepare("SELECT value FROM meta WHERE key = 'world'").get() as { value: string } | undefined;
    if (!metaRow) return null;
    const meta = JSON.parse(metaRow.value) as Pick<WorldState, 'schemaVersion' | 'settings' | 'clock' | 'nextIncidentNumber' | 'activeEvents' | 'aiUsage'>;
    if (meta.schemaVersion !== WORLD_SCHEMA_VERSION) throw new Error(`Saved world has schema ${meta.schemaVersion}, expected ${WORLD_SCHEMA_VERSION}`);
    const all = <T>(sql: string) => (this.db.prepare(sql).all() as { data: string }[]).map((r) => JSON.parse(r.data) as T);
    const facilityRow = this.db.prepare("SELECT data FROM facility WHERE id = 'main'").get() as { data: string } | undefined;
    if (!facilityRow) return null;
    const incidents = all<Incident>('SELECT data FROM incidents ORDER BY number');
    const world: WorldState = {
      ...meta,
      facility: JSON.parse(facilityRow.data),
      characters: all('SELECT data FROM characters ORDER BY rowid'),
      memories: all('SELECT data FROM memories ORDER BY sim_time'),
      relationships: all('SELECT data FROM relationships'),
      incidents,
      directorLog: all('SELECT data FROM director_actions ORDER BY sim_time, rowid'),
      experiments: all('SELECT data FROM experiments'),
      experimentEvents: all('SELECT data FROM experiment_events ORDER BY rowid'),
      templates: all('SELECT data FROM experiment_templates ORDER BY rowid'),
      recordings: all('SELECT data FROM recordings'),
    };
    this.savedIncidentNumber = incidents.at(-1)?.number ?? 0;
    this.savedActionIds = new Set(world.directorLog.map((a) => a.id));
    return world;
  }

  save(world: WorldState): void {
    const now = new Date().toISOString();
    transaction(this.db, () => {
      const meta = {
        schemaVersion: world.schemaVersion,
        settings: world.settings,
        clock: world.clock,
        nextIncidentNumber: world.nextIncidentNumber,
        activeEvents: world.activeEvents,
        aiUsage: world.aiUsage,
      };
      this.db.prepare("INSERT INTO meta (key, value) VALUES ('world', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(j(meta));
      this.db.prepare("INSERT INTO facility (id, data) VALUES ('main', ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data").run(j(world.facility));

      this.db.exec('DELETE FROM characters; DELETE FROM memories; DELETE FROM relationships; DELETE FROM experiments; DELETE FROM experiment_events; DELETE FROM experiment_templates; DELETE FROM recordings;');
      const ch = this.db.prepare('INSERT INTO characters (id, status, kind, data, updated_at) VALUES (?, ?, ?, ?, ?)');
      for (const c of world.characters) ch.run(c.id, c.status, c.kind, j(c), now);
      const mem = this.db.prepare('INSERT INTO memories (id, character_id, category, sim_time, data) VALUES (?, ?, ?, ?, ?)');
      for (const m of world.memories) mem.run(m.id, m.characterId, m.category, m.simTime, j(m));
      const rel = this.db.prepare('INSERT INTO relationships (from_id, to_id, data) VALUES (?, ?, ?)');
      for (const r of world.relationships) rel.run(r.fromId, r.toId, j(r));
      const ex = this.db.prepare('INSERT INTO experiments (id, data) VALUES (?, ?)');
      for (const e of world.experiments) ex.run(e.id, j(e));
      const ee = this.db.prepare('INSERT INTO experiment_events (id, experiment_id, data) VALUES (?, ?, ?)');
      for (const e of world.experimentEvents) ee.run(e.id, e.experimentId, j(e));
      const tp = this.db.prepare('INSERT INTO experiment_templates (id, data) VALUES (?, ?)');
      for (const t of world.templates) tp.run(t.id, j(t));
      const rc = this.db.prepare('INSERT INTO recordings (id, data) VALUES (?, ?)');
      for (const r of world.recordings) rc.run(r.id, j(r));

      // Append-only collections.
      const inc = this.db.prepare('INSERT OR IGNORE INTO incidents (id, number, sim_time, real_time, category, room_id, data) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const i of world.incidents) {
        if (i.number <= this.savedIncidentNumber) continue;
        inc.run(i.id, i.number, i.simTime, i.realTime, i.category, i.roomId ?? null, j(i));
        this.savedIncidentNumber = i.number;
      }
      const act = this.db.prepare('INSERT INTO director_actions (id, sim_time, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data');
      for (const a of world.directorLog) {
        // Actions can later be marked undone, so recent ones are upserted.
        if (this.savedActionIds.has(a.id) && !a.undone) continue;
        act.run(a.id, a.simTime, j(a));
        this.savedActionIds.add(a.id);
      }
    });
  }

  /** Wipe everything (used by Reset Simulation before saving the fresh world). */
  clear(): void {
    transaction(this.db, () => {
      this.db.exec(
        'DELETE FROM meta; DELETE FROM facility; DELETE FROM characters; DELETE FROM memories; DELETE FROM relationships; DELETE FROM incidents; DELETE FROM director_actions; DELETE FROM experiments; DELETE FROM experiment_events; DELETE FROM experiment_templates; DELETE FROM recordings;',
      );
    });
    this.savedIncidentNumber = 0;
    this.savedActionIds.clear();
  }

  incidents(opts: { limit: number; before?: number; category?: string }): Incident[] {
    return this.searchIncidents({ limit: opts.limit, before: opts.before, category: opts.category as IncidentQuery['category'] });
  }

  /**
   * Archive search. Cheap filters run in SQL; text, people and experiments are matched on the
   * stored records, page by page, until enough are found.
   */
  searchIncidents(q: IncidentQuery, ctx?: ArchiveContext): Incident[] {
    const limit = Math.min(2000, Math.max(1, q.limit ?? 100));
    const where: string[] = [];
    const args: (string | number)[] = [];
    if (q.category && q.category !== 'notable') {
      where.push('category = ?');
      args.push(q.category);
    }
    if (q.roomId) {
      where.push('room_id = ?');
      args.push(q.roomId);
    }
    if (q.fromSim !== undefined) {
      where.push('sim_time >= ?');
      args.push(q.fromSim);
    }
    if (q.toSim !== undefined) {
      where.push('sim_time <= ?');
      args.push(q.toSim);
    }
    const out: Incident[] = [];
    let before = q.before ?? Number.MAX_SAFE_INTEGER;
    const page = 500;
    for (;;) {
      const sql = `SELECT data FROM incidents WHERE ${[...where, 'number < ?'].join(' AND ')} ORDER BY number DESC LIMIT ?`;
      const rows = this.db.prepare(sql).all(...args, before, page) as { data: string }[];
      for (const r of rows) {
        const i = JSON.parse(r.data) as Incident;
        before = i.number;
        if (matchIncident(i, { ...q, before: undefined }, ctx)) out.push(i);
        if (out.length >= limit) return out;
      }
      if (rows.length < page) return out;
    }
  }
}
