import type { Config, Mode, System } from './config.ts';
import type { Db } from './db.ts';
import type { Clock } from './time.ts';
import type { Ports } from '../integrations/ports.ts';

/** Everything a step needs. There is one context for each execution. */
export type Context = {
  config: Config; db: Db; clock: Clock; ports: Ports;
  executionId: string; correlationId: string;
  /** The line is for people. The running service writes the record instead, as one line of JSON. */
  log: (line: string, record?: object) => void;
  /** Set by a scenario: true while a script answers, false while a real person does. */
  scripted?: boolean;
};

/** A step run by the service itself counts as live only if every integration is live. */
export function modeOf(ctx: Context, system: System | 'service'): Mode {
  if (system !== 'service') return ctx.config.modes[system];
  return Object.values(ctx.config.modes).every((m) => m === 'live') ? 'live' : 'simulated';
}
