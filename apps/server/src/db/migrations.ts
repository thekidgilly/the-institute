/**
 * Numbered schema migrations. Each runs once, in order, inside a transaction, and is recorded
 * in schema_migrations. The schema is deliberately plain SQL (TEXT JSON documents keyed by id
 * plus a few indexed columns) so it can be moved to Supabase/Postgres later without redesign.
 */
export interface Migration {
  id: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS facility (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS characters (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        kind TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        character_id TEXT NOT NULL,
        category TEXT NOT NULL,
        sim_time REAL NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS memories_character ON memories(character_id);
      CREATE TABLE IF NOT EXISTS relationships (
        from_id TEXT NOT NULL,
        to_id TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (from_id, to_id)
      );
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        number INTEGER NOT NULL UNIQUE,
        sim_time REAL NOT NULL,
        real_time TEXT NOT NULL,
        category TEXT NOT NULL,
        room_id TEXT,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS incidents_time ON incidents(sim_time);
      CREATE INDEX IF NOT EXISTS incidents_category ON incidents(category);
      CREATE TABLE IF NOT EXISTS director_actions (id TEXT PRIMARY KEY, sim_time REAL NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS experiments (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS experiment_events (id TEXT PRIMARY KEY, experiment_id TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS experiment_templates (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS recordings (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_providers (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    `,
  },
];
