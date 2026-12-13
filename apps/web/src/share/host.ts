/**
 * Sharing this map as a meeting room. The game keeps running on this device; guests who open the
 * link get the map live (world when it changes, positions several times a second), walk their own
 * character, and chat. The link works until "Stop sharing".
 */
import { CHARACTER_PRESETS, newId, type WorldView } from '@institute/shared';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { frameBus, useStore } from '../store/store';
import { addChat, useShare, type Guest } from './store';
import { callGuest, dropGuest, hostSignal, micOff, micOn } from './voice';
import { newCode, openChannel, roomLink, send, sendBig } from './wire';

const CODE_KEY = 'institute.share.code';
let ch: RealtimeChannel | null = null;
let unsub: (() => void)[] = [];

/** What guests get: the map and the people, none of the research records. */
export function guestWorld(w: WorldView): WorldView {
  return { ...w, memories: [], relationships: [], incidents: [], directorLog: [], experiments: [], experimentEvents: [], templates: [], recordings: [] };
}

const hostName = () => {
  const d = useStore.getState().world?.characters.find((c) => c.kind === 'director');
  return d ? `${d.title ? d.title + ' ' : ''}${d.lastName}` : 'Host';
};

export function shareLink(): string | null {
  const c = useShare.getState().code;
  return c ? roomLink(c) : null;
}

/** Start (or resume after a restart) sharing this map. */
export function startSharing(): string {
  if (ch) return shareLink()!;
  let code: string | null = null;
  try {
    code = localStorage.getItem(CODE_KEY);
  } catch {
    /* no storage */
  }
  code ??= newCode();
  try {
    localStorage.setItem(CODE_KEY, code);
  } catch {
    /* no storage */
  }
  useShare.setState({ role: 'host', code, guests: [], ended: null });
  const c = openChannel(code, 'host');
  ch = c;

  c.on('broadcast', { event: 'hello' }, ({ payload }) => {
    const w = useStore.getState().world;
    if (w) void sendBig(c, 'init', guestWorld(w), String(payload.gid ?? ''));
    send(c, 'chat-log', { to: payload.gid, chat: useShare.getState().chat.slice(-50) });
  });
  c.on('broadcast', { event: 'join' }, ({ payload }) => void join(c, payload as { gid: string; name: string; preset: string }));
  c.on('broadcast', { event: 'move' }, ({ payload }) => {
    const g = useShare.getState().guests.find((x) => x.gid === payload.gid);
    const t = payload.tile as { x: number; y: number } | undefined;
    if (g && t && Number.isFinite(t.x) && Number.isFinite(t.y)) void useStore.getState().run({ type: 'moveTo', id: g.charId, tile: { x: Math.round(t.x), y: Math.round(t.y) } });
  });
  c.on('broadcast', { event: 'chat' }, ({ payload }) => {
    const g = useShare.getState().guests.find((x) => x.gid === payload.gid);
    const text = String(payload.text ?? '').slice(0, 400);
    if (!text) return;
    addChat({ id: String(payload.id), name: g?.name ?? String(payload.name ?? 'Guest').slice(0, 24), text, at: Date.now() });
    if (g) useStore.setState((st) => ({ speech: [...st.speech, { characterId: g.charId, text, source: 'chat', at: Date.now() }].slice(-60) }));
  });
  for (const ev of ['rtc-answer', 'rtc-ice']) c.on('broadcast', { event: ev }, ({ payload }) => void hostSignal(ev, payload));
  c.on('presence', { event: 'leave' }, ({ leftPresences }) => {
    for (const p of leftPresences) {
      const gid = String((p as { gid?: string }).gid ?? '');
      if (gid) void leave(gid);
    }
  });
  c.subscribe((status) => {
    if (status === 'SUBSCRIBED') void c.track({ host: true });
  });

  // The world when it changes (at most every 1.5 s), positions six times a second.
  let pending: ReturnType<typeof setTimeout> | null = null;
  unsub.push(
    useStore.subscribe((s, prev) => {
      if (s.world === prev.world || !s.world || pending) return;
      pending = setTimeout(() => {
        pending = null;
        const w = useStore.getState().world;
        if (w && ch) void sendBig(ch, 'view', guestWorld(w));
      }, 1500);
    }),
  );
  let last = 0;
  unsub.push(
    frameBus.subscribe((f) => {
      const now = performance.now();
      if (now - last < 160 || !ch) return;
      last = now;
      send(ch, 'frame', { f });
    }),
  );
  unsub.push(() => pending && clearTimeout(pending));
  return roomLink(code);
}

async function join(c: RealtimeChannel, p: { gid: string; name: string; preset: string }): Promise<void> {
  const gid = String(p.gid ?? '').slice(0, 40);
  const name = String(p.name ?? '').trim().slice(0, 24) || 'Guest';
  if (!gid) return;
  const have = useShare.getState().guests.find((g) => g.gid === gid);
  if (have) {
    send(c, 'joined', { to: gid, charId: have.charId });
    return;
  }
  const preset = CHARACTER_PRESETS.find((x) => x.id === p.preset) ?? CHARACTER_PRESETS[0];
  const st = useStore.getState();
  const rooms = st.world?.facility.rooms ?? [];
  const room = rooms.find((r) => !r.outdoor) ?? rooms[0];
  const charId = `guest-${newId()}`;
  const r = await st.run({
    type: 'createCharacter',
    id: charId,
    roomId: room?.id,
    draft: { ...preset.draft, kind: 'subject', firstName: name, lastName: 'Guest', title: undefined, occupation: 'Guest', autonomy: 'controlled' },
  });
  if (!r.ok) {
    send(c, 'joined', { to: gid, error: r.error ?? 'Could not add your character' });
    return;
  }
  const g: Guest = { gid, name, charId };
  useShare.setState((s) => ({ guests: [...s.guests, g] }));
  send(c, 'joined', { to: gid, charId });
  addChat({ id: newId(), name: 'Room', text: `${name} joined.`, at: Date.now(), host: true });
  if (useShare.getState().micOn) void callGuest(c, gid);
}

async function leave(gid: string): Promise<void> {
  const g = useShare.getState().guests.find((x) => x.gid === gid);
  if (!g) return;
  dropGuest(gid);
  useShare.setState((s) => ({ guests: s.guests.filter((x) => x.gid !== gid) }));
  await useStore.getState().run({ type: 'deleteCharacter', id: g.charId });
  addChat({ id: newId(), name: 'Room', text: `${g.name} left.`, at: Date.now(), host: true });
}

export function hostChat(text: string): void {
  const t = text.trim().slice(0, 400);
  if (!t || !ch) return;
  const id = newId();
  const name = hostName();
  addChat({ id, name, text: t, at: Date.now(), host: true });
  send(ch, 'chat', { id, name, text: t, host: true });
  const d = useStore.getState().world?.characters.find((c) => c.kind === 'director');
  if (d) useStore.setState((st) => ({ speech: [...st.speech, { characterId: d.id, text: t, source: 'chat', at: Date.now() }].slice(-60) }));
}

export async function toggleMic(): Promise<void> {
  if (!ch) return;
  if (useShare.getState().micOn) return micOff(ch);
  try {
    await micOn(ch, useShare.getState().guests.map((g) => g.gid));
  } catch {
    useStore.getState().toast('Microphone not available. Allow it for Artificial Kontrol in your settings.', 'error');
  }
}

/** End the meeting: guests are told, their characters leave, and the link stops working. */
export async function stopSharing(): Promise<void> {
  const c = ch;
  ch = null;
  micOff(c ?? undefined);
  if (c) {
    send(c, 'closed', {});
    await new Promise((r) => setTimeout(r, 300));
    void c.unsubscribe();
  }
  unsub.forEach((u) => u());
  unsub = [];
  useShare.setState({ guests: [] });
  await clearStrayGuests();
  try {
    localStorage.removeItem(CODE_KEY);
  } catch {
    /* no storage */
  }
  useShare.setState({ role: 'none', code: null, guests: [], chat: [], micOn: false });
}

/** Guest characters nobody is walking any more (after a restart, or once sharing stops). */
async function clearStrayGuests(): Promise<void> {
  const live = new Set(useShare.getState().guests.map((g) => g.charId));
  const st = useStore.getState();
  for (const c of st.world?.characters ?? []) if (c.id.startsWith('guest-') && !live.has(c.id)) await st.run({ type: 'deleteCharacter', id: c.id });
}

/** Sharing survives a restart until it is stopped. */
export function resumeSharing(): void {
  let code: string | null = null;
  try {
    code = localStorage.getItem(CODE_KEY);
  } catch {
    /* no storage */
  }
  // Once the game is loaded: tidy up guests from last time, then reopen the room.
  const go = () => {
    void clearStrayGuests();
    if (code) startSharing();
  };
  if (useStore.getState().world) return go();
  const off = useStore.subscribe((s) => {
    if (!s.world) return;
    off();
    go();
  });
}
