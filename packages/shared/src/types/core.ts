/**
 * Core entity types for THE INSTITUTE.
 *
 * These types are the contract shared by the simulation engine, the AI engine,
 * the server (database models mirror them) and the Director interface.
 * They contain no logic.
 */

export type ID = string;

/** Simulated time, in minutes since the start of simulated day 1 at 00:00. */
export type SimMinutes = number;

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Facing = 'up' | 'down' | 'left' | 'right';

/** Clearance levels. Characters need clearance >= a room's access level to enter. */
export type Clearance = 0 | 1 | 2 | 3;
export const CLEARANCE_LABELS: Record<Clearance, string> = {
  0: 'Subject',
  1: 'Staff',
  2: 'Senior Staff',
  3: 'Director',
};

/** Where a piece of behaviour came from. Shown in the UI so local fallback is never mistaken for model output. */
export type DecisionSource = 'local' | 'ai' | 'director' | 'experiment' | 'system';
