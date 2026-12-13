/**
 * A guest's view of someone else's meeting room. It speaks the same host interface as the local
 * engine, but everything comes from the room's host over the room channel; the only things a
 * guest can do are walk their own character and chat.
 */
import { newId, type CommandResult, type DirectorCommand, type Incident, type RenderFrame, type WorldView } from '@institute/shared';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { HostListener, SimulationHost } from '../host/types';
import { addChat, useShare, type ChatLine } from './store';
import { guestSignal, guestVoiceOff } from './voice';
import { BigReader, openChannel, send } from './wire';

export class GuestHost implements SimulationHost {
  readonly mode = 'browser' as const;
  private ch?: RealtimeChannel;
  private listener?: HostListener;
  private got = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly code: string,
    private readonly gid: string,
    private readonly name: string,
    private readonly preset: string,
  ) {}

  async searchIncidents(): Promise<Incident[]> {
    return [];
  }

  start(listener: HostListener): void {
    this.listener = listener;
    listener.connection('connecting');
    const ch = openChannel(this.code, this.gid);
    this.ch = ch;
    const reader = new BigReader(this.gid, (kind, value) => {
      const w = value as WorldView;
      if (kind === 'init' || !this.got) {
        this.got = true;
        listener.init(w, []);
        listener.connection('online');
        send(ch, 'join', { gid: this.gid, name: this.name, preset: this.preset });
      } else listener.view(w);
    });
    ch.on('broadcast', { event: 'big' }, ({ payload }) => reader.take(payload as Parameters<BigReader['take']>[0]));
    ch.on('broadcast', { event: 'frame' }, ({ payload }) => this.got && listener.frame(payload.f as RenderFrame));
    ch.on('broadcast', { event: 'joined' }, ({ payload }) => {
      if (payload.to !== this.gid) return;
      if (payload.error) listener.connection('offline', String(payload.error));
      else useShare.setState({ myCharId: String(payload.charId) });
    });
    ch.on('broadcast', { event: 'chat' }, ({ payload }) => {
      const line = { id: String(payload.id), name: String(payload.name ?? 'Guest').slice(0, 24), text: String(payload.text ?? '').slice(0, 400), at: Date.now(), host: !!payload.host };
      if (line.text) addChat(line);
    });
    ch.on('broadcast', { event: 'chat-log' }, ({ payload }) => {
      if (payload.to !== this.gid) return;
      for (const l of (payload.chat as ChatLine[]) ?? []) addChat(l);
    });
    ch.on('broadcast', { event: 'closed' }, () => this.end('The host ended this meeting.'));
    for (const ev of ['rtc-offer', 'rtc-ice', 'rtc-end']) ch.on('broadcast', { event: ev }, ({ payload }) => void guestSignal(ch, this.gid, ev, payload));
    ch.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      void ch.track({ gid: this.gid, name: this.name });
      send(ch, 'hello', { gid: this.gid });
      // No answer: the meeting is over or the host's app is closed.
      this.timer = setTimeout(() => {
        if (!this.got) this.end("This meeting room isn't open right now. The host's app may be closed, or they stopped sharing.");
      }, 12_000);
    });
  }

  private end(why: string): void {
    useShare.setState({ ended: why });
    this.listener?.connection('offline', why);
    guestVoiceOff();
    this.stop();
  }

  chat(text: string): void {
    const t = text.trim().slice(0, 400);
    if (!t || !this.ch) return;
    const id = newId();
    addChat({ id, name: this.name, text: t, at: Date.now() });
    send(this.ch, 'chat', { id, gid: this.gid, name: this.name, text: t });
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.ch) void this.ch.unsubscribe();
    this.ch = undefined;
  }

  async command(cmd: DirectorCommand): Promise<CommandResult> {
    const mine = useShare.getState().myCharId;
    if (cmd.type === 'moveTo' && mine && cmd.id === mine && this.ch) {
      send(this.ch, 'move', { gid: this.gid, tile: cmd.tile });
      return { ok: true };
    }
    return { ok: false, error: 'Guests can walk their character and chat.' };
  }
}

let current: GuestHost | null = null;
export const setGuestHost = (h: GuestHost) => (current = h);
export const guestChat = (text: string) => current?.chat(text);
