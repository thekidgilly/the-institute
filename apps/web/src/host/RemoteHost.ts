import { newId, type CommandResult, type DirectorCommand, type Incident, type IncidentQuery, type ServerMessage } from '@institute/shared';
import type { HostListener, SimulationHost } from './types';

export class RemoteHost implements SimulationHost {
  readonly mode = 'server' as const;
  private ws?: WebSocket;
  private listener?: HostListener;
  private pending = new Map<string, (r: CommandResult) => void>();
  private retry = 0;
  private stopped = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly url = defaultUrl()) {}

  async searchIncidents(q: IncidentQuery): Promise<Incident[]> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') params.set(k, String(v));
    const res = await fetch(`${httpBase(this.url)}/api/incidents?${params}`);
    if (!res.ok) throw new Error(`Archive search failed (${res.status})`);
    return (await res.json()) as Incident[];
  }

  start(listener: HostListener): void {
    this.listener = listener;
    this.stopped = false;
    this.connect();
  }

  private connect(): void {
    this.listener?.connection('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify({ type: 'hello', client: 'director-ui' }));
      this.listener?.connection('online');
    };
    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const l = this.listener;
      if (!l) return;
      switch (msg.type) {
        case 'init':
          return l.init(msg.world, msg.providers);
        case 'view':
          return l.view(msg.world);
        case 'frame':
          return l.frame(msg.frame);
        case 'incidents':
          return l.incidents(msg.incidents);
        case 'speech':
          return l.speech(msg.characterId, msg.text, msg.source);
        case 'commandResult': {
          const cb = this.pending.get(msg.requestId);
          this.pending.delete(msg.requestId);
          return cb?.(msg.result);
        }
        case 'error':
          console.warn('Server error:', msg.message);
          return;
      }
    };
    ws.onclose = () => {
      for (const cb of this.pending.values()) cb({ ok: false, error: 'Connection to the server was lost' });
      this.pending.clear();
      if (this.stopped) return;
      this.retry++;
      this.listener?.connection('offline', `Cannot reach the Institute server at ${this.url}. Retrying…`);
      this.timer = setTimeout(() => this.connect(), Math.min(10000, 800 * this.retry));
    };
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
  }

  command(cmd: DirectorCommand): Promise<CommandResult> {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.resolve({ ok: false, error: 'Not connected to the server' });
    const requestId = newId();
    return new Promise((resolve) => {
      this.pending.set(requestId, resolve);
      ws.send(JSON.stringify({ type: 'command', requestId, command: cmd }));
      setTimeout(() => {
        if (this.pending.delete(requestId)) resolve({ ok: false, error: 'The server did not answer in time' });
      }, 15000);
    });
  }
}

function defaultUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

/** The HTTP origin that serves the WebSocket URL. */
export function httpBase(wsUrl: string): string {
  const u = new URL(wsUrl);
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  return u.origin;
}
