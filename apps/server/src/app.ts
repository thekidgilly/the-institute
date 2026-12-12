import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { displayName, newId, type ClientMessage, type DirectorCommand } from '@institute/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from './config';
import type { WorldRepository } from './db/worldRepository';
import type { SimHost } from './host';
import { buildAdapters, providerCatalogue } from './providers';

const COMMAND_TYPES = [
  'setPaused', 'setSpeed', 'advanceTime', 'resetSimulation', 'setFacilityFrozen', 'setAIEnabled',
  'createCharacter', 'updateCharacter', 'deleteCharacter', 'duplicateCharacter', 'archiveCharacter', 'restoreCharacter',
  'setAutonomy', 'teleport', 'moveTo', 'issueObjective', 'clearObjective', 'overrideActivity', 'restoreCharacterSnapshot',
  'addMemory', 'updateMemory', 'deleteMemory', 'restoreMemory', 'setRelationship',
  'setDoorLocked', 'setRoomAccess', 'triggerEvent', 'clearEvents', 'undo',
  'saveExperiment', 'deleteExperiment', 'startExperiment', 'pauseExperiment', 'resumeExperiment', 'endExperiment', 'restartExperiment', 'saveTemplate', 'deleteTemplate',
] as const;

/** Shape check at the boundary; the engine does the semantic validation. */
export const CommandSchema = z.looseObject({ type: z.enum(COMMAND_TYPES) });
const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), client: z.string().max(100) }),
  z.object({ type: z.literal('command'), requestId: z.string().max(100), command: CommandSchema }),
]);

export async function buildApp(cfg: ServerConfig, host: SimHost, repo: WorldRepository): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, bodyLimit: 1_000_000 });
  await app.register(cors, { origin: cfg.corsOrigin.split(',').map((s) => s.trim()) });
  await app.register(websocket, { options: { maxPayload: 1_000_000 } });

  const providers = () => providerCatalogue(cfg);
  const run = (command: DirectorCommand) => host.apply(command);

  app.get('/api/health', async () => ({
    ok: true,
    simMinutes: host.sim.now,
    paused: host.sim.world.settings.paused,
    characters: host.sim.activeCharacters().length,
  }));
  app.get('/api/world', async () => host.view());
  app.get('/api/providers', async () => providers());
  // Usage, limits and recent errors (never keys).
  app.get('/api/ai/status', async () => ({
    enabled: host.sim.world.settings.aiEnabled,
    usage: host.sim.world.aiUsage,
    limits: cfg.limits,
    recentErrors: host.scheduler?.recentErrors ?? [],
    providers: providers().map((p) => ({ id: p.id, name: p.name, configured: p.configured })),
  }));
  // One small live request, to check a key works. Counts toward usage like any other call.
  app.post<{ Body: { providerId?: string; modelId?: string } }>('/api/ai/test', async (req, reply) => {
    const providerId = String(req.body?.providerId ?? '');
    const catalogue = providers().find((p) => p.id === providerId);
    const adapter = buildAdapters(cfg)[providerId];
    if (!catalogue || !adapter) return reply.code(400).send({ ok: false, error: `${providerId || 'That provider'} is not configured on the server` });
    const modelId = String(req.body?.modelId || catalogue.models[0]?.id || '');
    if (!modelId) return reply.code(400).send({ ok: false, error: 'No model given' });
    const started = Date.now();
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), cfg.limits.timeoutMs);
      const res = await adapter.call({ model: modelId, system: 'Reply with a JSON object only.', user: 'Return {"status":"ok"}.', maxTokens: 30, temperature: 0, json: true, signal: ctl.signal });
      clearTimeout(t);
      const model = catalogue.models.find((m) => m.id === modelId);
      const cost = ((model?.inputCostPerMTok ?? 0) * res.inputTokens + (model?.outputCostPerMTok ?? 0) * res.outputTokens) / 1e6;
      host.recordUsage({ requests: 1, failures: 0, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: cost, providerId, modelId, ok: true, ms: Date.now() - started });
      return { ok: true, modelId, ms: Date.now() - started, reply: res.text.slice(0, 200), inputTokens: res.inputTokens, outputTokens: res.outputTokens };
    } catch (e) {
      return reply.code(502).send({ ok: false, error: (e as Error).message });
    }
  });

  app.get('/api/characters', async () =>
    host.sim.world.characters.map((c) => ({ id: c.id, name: displayName(c), subjectNumber: c.subjectNumber, kind: c.kind, status: c.status, autonomy: c.autonomy })),
  );
  app.get<{ Params: { id: string } }>('/api/characters/:id', async (req, reply) => {
    const c = host.sim.character(req.params.id);
    if (!c) return reply.code(404).send({ error: 'Character not found' });
    return {
      character: c,
      memories: host.sim.world.memories.filter((m) => m.characterId === c.id),
      relationships: host.sim.world.relationships.filter((r) => r.fromId === c.id || r.toId === c.id),
    };
  });
  app.post<{ Body: { draft?: unknown; roomId?: string } }>('/api/characters', async (req, reply) => {
    const body = req.body ?? {};
    const r = run({ type: 'createCharacter', draft: (body.draft ?? {}) as never, roomId: body.roomId });
    return reply.code(r.ok ? 201 : 400).send(r);
  });
  app.patch<{ Params: { id: string }; Body: unknown }>('/api/characters/:id', async (req, reply) => {
    const r = run({ type: 'updateCharacter', id: req.params.id, patch: (req.body ?? {}) as never });
    return reply.code(r.ok ? 200 : 400).send(r);
  });
  app.delete<{ Params: { id: string } }>('/api/characters/:id', async (req, reply) => {
    const r = run({ type: 'deleteCharacter', id: req.params.id });
    return reply.code(r.ok ? 200 : 400).send(r);
  });

  const IncidentQuerySchema = z.object({
    text: z.string().max(200).optional(),
    category: z.string().max(40).optional(),
    characterId: z.string().max(100).optional(),
    roomId: z.string().max(100).optional(),
    experimentId: z.string().max(100).optional(),
    fromSim: z.coerce.number().optional(),
    toSim: z.coerce.number().optional(),
    minSeverity: z.coerce.number().optional(),
    limit: z.coerce.number().optional(),
    before: z.coerce.number().optional(),
  });
  const archiveContext = () => ({ characters: host.sim.world.characters, rooms: host.sim.world.facility.rooms });
  app.get<{ Querystring: Record<string, string> }>('/api/incidents', async (req, reply) => {
    const parsed = IncidentQuerySchema.safeParse(req.query ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid query' });
    host.save(true); // make sure the newest incidents are on disk
    const q = parsed.data;
    return repo.searchIncidents({ ...q, category: (q.category || undefined) as never, limit: Math.min(2000, Math.max(1, q.limit ?? 100)) }, archiveContext());
  });

  app.post<{ Body: unknown }>('/api/commands', async (req, reply) => {
    const parsed = z.object({ command: CommandSchema }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ ok: false, error: 'Invalid command' });
    const r = run(parsed.data.command as unknown as DirectorCommand);
    return reply.code(r.ok ? 200 : 400).send(r);
  });

  app.get('/ws', { websocket: true }, (socket) => {
    const remove = host.addClient({ send: (msg) => socket.readyState === 1 && socket.send(JSON.stringify(msg)) });
    socket.on('message', (raw: Buffer) => {
      let msg: ClientMessage;
      try {
        const parsed = ClientMessageSchema.safeParse(JSON.parse(raw.toString()));
        if (!parsed.success) throw new Error('Invalid message');
        msg = parsed.data as unknown as ClientMessage;
      } catch (err) {
        socket.send(JSON.stringify({ type: 'error', message: (err as Error).message }));
        return;
      }
      if (msg.type === 'command') {
        const result = run(msg.command);
        socket.send(JSON.stringify({ type: 'commandResult', requestId: msg.requestId || newId(), result }));
      }
    });
    socket.on('close', remove);
  });

  // In production the server also serves the built Director interface.
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = cfg.webDist
    ? [resolve(cfg.webDist)]
    : [resolve(here, '../../web/dist'), resolve(process.cwd(), '../web/dist'), resolve(process.cwd(), 'apps/web/dist')];
  const webDist = candidates.find((d) => existsSync(resolve(d, 'index.html')));
  if (webDist) {
    await app.register(fastifyStatic, { root: webDist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/ws')) return reply.code(404).send({ error: 'Not found' });
      return reply.sendFile('index.html');
    });
  }
  return app;
}
