import { randomUUID } from 'node:crypto';
import { loadConfig, type Config } from '../src/config.ts';
import type { Context } from '../src/context.ts';
import { createContext, type Simulation } from '../src/setup.ts';

/** Tests never use a live service, whatever .env says. */
export function testConfig(): Config {
  const config = loadConfig();
  for (const name of Object.keys(config.modes) as (keyof Config['modes'])[]) config.modes[name] = 'simulated';
  return { ...config, clockScale: 1, maxWaitSeconds: 0, retryWaitMs: 1 };
}
export const START = new Date('2027-01-04T10:05:00+05:30');
export const testContext = (simulation?: Simulation): Promise<Context> =>
  createContext(testConfig(), `test_${randomUUID().replaceAll('-', '').slice(0, 12)}`, null, START, () => {}, simulation);
export async function dispose(ctx: Context): Promise<void> { await ctx.db.drop(); await ctx.db.close(); }
export const count = async (ctx: Context, from: string): Promise<number> => (await ctx.db.q(`SELECT count(*)::int AS n FROM ${from}`))[0]!.n;
