/**
 * Host-only voice: the host's microphone goes to every guest over WebRTC (signalled through the
 * room channel). Guests only listen; they never send audio.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { send } from './wire';
import { useShare } from './store';

const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };

// ---- Host ----
let mic: MediaStream | null = null;
const peers = new Map<string, RTCPeerConnection>();

export async function micOn(ch: RealtimeChannel, guests: string[]): Promise<void> {
  mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  useShare.setState({ micOn: true });
  for (const g of guests) void callGuest(ch, g);
}

export function micOff(ch?: RealtimeChannel): void {
  mic?.getTracks().forEach((t) => t.stop());
  mic = null;
  for (const [g, pc] of peers) {
    pc.close();
    if (ch) send(ch, 'rtc-end', { to: g });
  }
  peers.clear();
  useShare.setState({ micOn: false });
}

export async function callGuest(ch: RealtimeChannel, gid: string): Promise<void> {
  if (!mic) return;
  peers.get(gid)?.close();
  const pc = new RTCPeerConnection(ICE);
  peers.set(gid, pc);
  mic.getTracks().forEach((t) => pc.addTrack(t, mic!));
  pc.onicecandidate = (e) => e.candidate && send(ch, 'rtc-ice', { to: gid, from: 'host', c: e.candidate.toJSON() });
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  send(ch, 'rtc-offer', { to: gid, sdp: offer.sdp ?? '' });
}

export function dropGuest(gid: string): void {
  peers.get(gid)?.close();
  peers.delete(gid);
}

export async function hostSignal(event: string, p: { from?: string; sdp?: string; c?: RTCIceCandidateInit }): Promise<void> {
  const pc = p.from ? peers.get(p.from) : undefined;
  if (!pc) return;
  if (event === 'rtc-answer' && p.sdp) await pc.setRemoteDescription({ type: 'answer', sdp: p.sdp });
  if (event === 'rtc-ice' && p.c) await pc.addIceCandidate(p.c).catch(() => undefined);
}

// ---- Guest ----
let listen: RTCPeerConnection | null = null;
let audio: HTMLAudioElement | null = null;

/** Made on the Join tap, so the browser lets it play sound later. */
export function primeAudio(): void {
  audio ??= Object.assign(new Audio(), { autoplay: true });
  audio.play().catch(() => undefined);
}

export async function guestSignal(ch: RealtimeChannel, me: string, event: string, p: { to?: string; sdp?: string; c?: RTCIceCandidateInit }): Promise<void> {
  if (p.to !== me) return;
  if (event === 'rtc-end') {
    listen?.close();
    listen = null;
    useShare.setState({ hearing: false });
    return;
  }
  if (event === 'rtc-offer' && p.sdp) {
    listen?.close();
    const pc = new RTCPeerConnection(ICE);
    listen = pc;
    pc.onicecandidate = (e) => e.candidate && send(ch, 'rtc-ice', { from: me, c: e.candidate.toJSON() });
    pc.ontrack = (e) => {
      primeAudio();
      audio!.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      audio!.play().catch(() => undefined);
      useShare.setState({ hearing: true });
    };
    await pc.setRemoteDescription({ type: 'offer', sdp: p.sdp });
    const ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    send(ch, 'rtc-answer', { from: me, sdp: ans.sdp ?? '' });
  }
  if (event === 'rtc-ice' && p.c && listen) await listen.addIceCandidate(p.c).catch(() => undefined);
}

export function guestVoiceOff(): void {
  listen?.close();
  listen = null;
}
