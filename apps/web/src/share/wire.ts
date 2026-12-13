/**
 * Meeting rooms travel over Supabase Realtime (broadcast + presence) on the project's public key:
 * no game server. Big messages (the world) are gzipped and sent in pieces small enough for a
 * broadcast; small ones (frames, chat, moves) go as they are.
 */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../cloud/cloud';

/** The web version guests open. */
export const WEB_URL = 'https://thekidgilly.github.io/the-institute/';
export const roomLink = (code: string) => `${WEB_URL}?room=${encodeURIComponent(code)}`;
export const roomFromUrl = (): string | null => {
  try {
    const c = new URLSearchParams(location.search).get('room');
    return c && /^[a-z0-9]{6,32}$/i.test(c) ? c : null;
  } catch {
    return null;
  }
};

export function newCode(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}

export function openChannel(code: string, presenceKey: string): RealtimeChannel {
  const sb: SupabaseClient = supabase();
  return sb.channel(`ak-room-${code}`, { config: { broadcast: { self: false, ack: false }, presence: { key: presenceKey } } });
}

export function send(ch: RealtimeChannel, event: string, payload: Record<string, unknown>): void {
  void ch.send({ type: 'broadcast', event, payload });
}

const PIECE = 60_000;

async function gzip(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

async function gunzip(b64: string): Promise<string> {
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Send a big value as gzipped pieces ('big' events), optionally to one guest. */
export async function sendBig(ch: RealtimeChannel, kind: string, value: unknown, to?: string): Promise<void> {
  const data = await gzip(JSON.stringify(value));
  const id = newCode();
  const n = Math.max(1, Math.ceil(data.length / PIECE));
  for (let i = 0; i < n; i++) send(ch, 'big', { id, kind, to: to ?? '', i, n, data: data.slice(i * PIECE, (i + 1) * PIECE) });
}

/** Puts big messages back together. */
export class BigReader {
  private parts = new Map<string, { kind: string; n: number; got: string[]; count: number; at: number }>();
  constructor(private readonly me: string, private readonly done: (kind: string, value: unknown) => void) {}
  take(p: { id: string; kind: string; to: string; i: number; n: number; data: string }): void {
    if (p.to && p.to !== this.me) return;
    let e = this.parts.get(p.id);
    if (!e) {
      e = { kind: p.kind, n: p.n, got: new Array(p.n), count: 0, at: Date.now() };
      this.parts.set(p.id, e);
    }
    if (e.got[p.i] === undefined) {
      e.got[p.i] = p.data;
      e.count++;
    }
    if (e.count < e.n) return;
    this.parts.delete(p.id);
    for (const [k, v] of this.parts) if (Date.now() - v.at > 30_000) this.parts.delete(k);
    void gunzip(e.got.join('')).then((t) => this.done(e!.kind, JSON.parse(t)));
  }
}
