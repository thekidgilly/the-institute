/** WebSocket protocol between the server host and the Director interface. */
import type { CommandResult, DirectorCommand } from './commands';
import type { AIProvider, Incident } from './types/records';
import type { RenderFrame, WorldState } from './types/world';

export type ClientMessage =
  | { type: 'hello'; client: string }
  | { type: 'command'; requestId: string; command: DirectorCommand };

/** The world as sent to clients. Identical to WorldState; kept as a separate name so it can be trimmed later. */
export type WorldView = WorldState;

export type ServerMessage =
  | { type: 'init'; world: WorldView; providers: AIProvider[] }
  | { type: 'view'; world: WorldView }
  | { type: 'frame'; frame: RenderFrame }
  | { type: 'incidents'; incidents: Incident[] }
  | { type: 'speech'; characterId: string; text: string; source: string }
  | { type: 'commandResult'; requestId: string; result: CommandResult }
  | { type: 'providers'; providers: AIProvider[] }
  | { type: 'error'; message: string };
