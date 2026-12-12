import type { AIProvider, CommandResult, DirectorCommand, Incident, IncidentQuery, RenderFrame, WorldView } from '@institute/shared';

export type HostMode = 'server' | 'browser';
export type ConnectionState = 'connecting' | 'online' | 'offline';

export interface HostListener {
  init(world: WorldView, providers: AIProvider[]): void;
  view(world: WorldView): void;
  frame(frame: RenderFrame): void;
  incidents(incidents: Incident[]): void;
  speech(characterId: string, text: string, source: string): void;
  connection(state: ConnectionState, detail?: string): void;
}

/**
 * The Director interface never touches the simulation directly. It talks to a host, which is
 * either the Node server (RemoteHost, over WebSocket) or an engine running in this browser tab
 * (LocalHost, local behaviour only). Both speak the same commands and events.
 */
export interface SimulationHost {
  readonly mode: HostMode;
  start(listener: HostListener): void;
  stop(): void;
  command(cmd: DirectorCommand): Promise<CommandResult>;
  /** Search the full incident archive (the store only keeps the newest few hundred). */
  searchIncidents(q: IncidentQuery): Promise<Incident[]>;
}
