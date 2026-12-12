import { loadConfig } from './config';
import { openDatabase } from './db/database';
import { WorldRepository } from './db/worldRepository';
import { SimHost } from './host';
import { buildApp } from './app';
import { buildScheduler, providerCatalogue } from './providers';

async function main() {
  const cfg = loadConfig();
  const db = openDatabase(cfg.databasePath);
  const repo = new WorldRepository(db);
  const host = new SimHost(repo, () => providerCatalogue(cfg), (m) => console.log(`[institute] ${m}`), (local, spent, onUsage) => buildScheduler(cfg, local, spent, onUsage));
  const app = await buildApp(cfg, host, repo);
  host.start();
  await app.listen({ port: cfg.port, host: cfg.host });
  const configured = providerCatalogue(cfg).filter((p) => p.configured && p.id !== 'local').map((p) => p.name);
  console.log(`[institute] Server on http://${cfg.host}:${cfg.port}  (database: ${cfg.databasePath})`);
  console.log(`[institute] AI providers configured: ${configured.length ? configured.join(', ') : 'none (local behaviour only)'}`);
  const shutdown = async () => {
    host.stop();
    await app.close();
    db.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[institute] Failed to start:', err);
  process.exit(1);
});
