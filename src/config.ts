export type Mode = 'live' | 'simulated';
export type System = 'meet' | 'chat' | 'calendar' | 'drive' | 'github' | 'fibery' | 'ai' | 'approver';
export type Config = { databaseUrl: string; modes: Record<System, Mode>; clockScale: number; maxWaitSeconds: number; /** Real time before a scenario tries a failed step again. */ retryWaitMs: number; model: string; host: string; port: number };

/** Chosen on Day 2: a dated snapshot, so the same version answers every run. */
const DEFAULT_MODEL = 'gpt-5.4-2026-03-05';

function mode(name: string): Mode {
  const value = process.env[name]?.trim() || 'simulated';
  if (value !== 'live' && value !== 'simulated') throw new Error(`${name} must be "live" or "simulated"`);
  return value;
}

export function loadConfig(): Config {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is not set. See .env.example');
  const clockScale = Number(process.env.DEMO_CLOCK_SCALE || 1);
  if (!(clockScale >= 1)) throw new Error('DEMO_CLOCK_SCALE must be 1 or more');
  return {
    databaseUrl,
    clockScale,
    maxWaitSeconds: Number(process.env.DEMO_MAX_WAIT_SECONDS || 0), retryWaitMs: 2000,
    model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 3000),
    modes: {
      meet: mode('MEET_MODE'), chat: mode('CHAT_MODE'), calendar: mode('CALENDAR_MODE'), drive: mode('DRIVE_MODE'),
      github: mode('GITHUB_MODE'), fibery: mode('TASKS_MODE'), ai: mode('AI_MODE'), approver: mode('APPROVER_MODE'),
    },
  };
}
