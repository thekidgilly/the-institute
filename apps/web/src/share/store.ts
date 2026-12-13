import { create } from 'zustand';

export interface ChatLine {
  id: string;
  name: string;
  text: string;
  at: number;
  host?: boolean;
}

export interface Guest {
  gid: string;
  name: string;
  charId: string;
}

export interface ShareState {
  /** none: a normal session; host: this device shares its map; guest: joined through a link. */
  role: 'none' | 'host' | 'guest';
  code: string | null;
  /** Guest: who I am and the character I walk. */
  me: { gid: string; name: string } | null;
  myCharId: string | null;
  guests: Guest[];
  chat: ChatLine[];
  chatOpen: boolean;
  unread: number;
  micOn: boolean;
  /** Guest: the host's voice is coming through. */
  hearing: boolean;
  ended: string | null;
}

export const useShare = create<ShareState>(() => ({
  role: 'none',
  code: null,
  me: null,
  myCharId: null,
  guests: [],
  chat: [],
  chatOpen: true,
  unread: 0,
  micOn: false,
  hearing: false,
  ended: null,
}));

export function addChat(line: ChatLine): void {
  useShare.setState((s) => (s.chat.some((c) => c.id === line.id) ? s : { chat: [...s.chat, line].slice(-200), unread: s.chatOpen ? 0 : s.unread + 1 }));
}

export const guestCharacterId = () => (useShare.getState().role === 'guest' ? useShare.getState().myCharId : null);
