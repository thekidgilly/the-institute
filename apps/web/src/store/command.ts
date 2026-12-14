/** Which tab of the Command Center is open. */
import { create } from 'zustand';

export type CommandTab = 'overview' | 'cameras' | 'log' | 'controls';

export const useCommand = create<{ tab: CommandTab; setTab(t: CommandTab): void }>((set) => ({
  tab: 'overview',
  setTab: (tab) => set({ tab }),
}));
