/**
 * Meeting rooms: the guest's join screen (a one-time guest: a name and a ready-made look), and the
 * room's community chat (host and guests). Only the host can talk on the microphone.
 */
import { CHARACTER_PRESETS } from '@institute/shared';
import { useEffect, useRef, useState } from 'react';
import { characterPreview } from '../game/iso/isoCharacters';
import { guestChat } from '../share/GuestHost';
import { hostChat, toggleMic } from '../share/host';
import { useShare } from '../share/store';
import { useStore } from '../store/store';
import { focusMap } from '../game/PhaserGame';
import { BRAND } from '../brand/assets';

export function GuestJoin({ onJoin }: { onJoin: (name: string, preset: string) => void }) {
  const [name, setName] = useState('');
  const [preset, setPreset] = useState(CHARACTER_PRESETS[0]?.id ?? '');
  const ok = name.trim().length > 0 && !!preset;
  return (
    <div className="guest-join">
      <div className="gj-card">
        <img className="gj-logo" src={BRAND.header} alt="Artificial Kontrol" />
        <h1>You're invited to a meeting room</h1>
        <p className="muted small">Join as a guest. Your guest pass lasts for this visit only. No account or password needed.</p>
        <label className="field">
          <span>Your name</span>
          <input className="text" value={name} maxLength={24} placeholder="What should people call you?" onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="small muted">Pick your character</div>
        <div className="look-gallery gj-gallery">
          {CHARACTER_PRESETS.map((p) => (
            <button key={p.id} className={preset === p.id ? 'on' : ''} onClick={() => setPreset(p.id)} title={p.label}>
              <img src={characterPreview(p.draft.appearance!, p.draft.kind ?? 'subject', 'down', 0, 2)} alt="" />
              <span className="name">{p.label}</span>
            </button>
          ))}
        </div>
        <button className="btn primary gj-go" disabled={!ok} onClick={() => onJoin(name.trim(), preset)}>
          Join the room
        </button>
      </div>
    </div>
  );
}

export function ChatBox() {
  const role = useShare((s) => s.role);
  const chat = useShare((s) => s.chat);
  const open = useShare((s) => s.chatOpen);
  const unread = useShare((s) => s.unread);
  const mic = useShare((s) => s.micOn);
  const hearing = useShare((s) => s.hearing);
  const guests = useShare((s) => s.guests.length);
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  // A guest's camera goes to their own character once it arrives.
  const myId = useShare((s) => s.myCharId);
  const mine = useStore((s) => (myId ? s.world?.characters.find((c) => c.id === myId) : undefined));
  const focused = useRef(false);
  useEffect(() => {
    if (!mine || focused.current) return;
    focused.current = true;
    focusMap(mine.position.x, mine.position.y, 3);
    useStore.getState().toast('Tap the floor to walk there.', 'info');
  }, [mine]);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [chat.length, open]);
  if (role === 'none') return null;
  const sendIt = () => {
    if (!text.trim()) return;
    if (role === 'host') hostChat(text);
    else guestChat(text);
    setText('');
  };
  if (!open)
    return (
      <button className="chat-fab" onClick={() => useShare.setState({ chatOpen: true, unread: 0 })}>
        💬 Chat{unread ? <b>{unread}</b> : null}
      </button>
    );
  return (
    <div className="chat-box">
      <div className="chat-head">
        <span className="grow">
          Room chat
          <span className="sub">{role === 'host' ? `${guests} guest${guests === 1 ? '' : 's'}` : hearing ? '🔊 Host is talking' : 'Text chat'}</span>
        </span>
        {role === 'host' && (
          <button className={`btn mic ${mic ? 'on' : ''}`} onClick={() => void toggleMic()} title="Only you can talk; guests listen">
            {mic ? '🎙 Mic on' : '🎙 Mic off'}
          </button>
        )}
        <button className="btn" aria-label="Hide chat" onClick={() => useShare.setState({ chatOpen: false })}>
          ▾
        </button>
      </div>
      <div className="chat-list" ref={list}>
        {chat.length === 0 && <div className="muted small">No messages yet. Say hello.</div>}
        {chat.map((c) => (
          <div key={c.id} className={`chat-line ${c.name === 'Room' ? 'sys' : ''} ${c.host ? 'host' : ''}`}>
            {c.name !== 'Room' && <b>{c.name}</b>}
            <span>{c.text}</span>
          </div>
        ))}
      </div>
      <form
        className="chat-send"
        onSubmit={(e) => {
          e.preventDefault();
          sendIt();
        }}
      >
        <input className="text" value={text} maxLength={400} placeholder="Message the room" onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" type="submit" disabled={!text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

export function MeetingEnded() {
  const ended = useShare((s) => s.ended);
  if (!ended) return null;
  return (
    <div className="guest-join">
      <div className="gj-card">
        <img className="gj-logo" src={BRAND.header} alt="Artificial Kontrol" />
        <h1>Meeting closed</h1>
        <p className="muted">{ended}</p>
        <button className="btn primary gj-go" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    </div>
  );
}
