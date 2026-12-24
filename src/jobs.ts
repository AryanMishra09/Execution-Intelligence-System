import type { Context } from './context.ts';
import { addMinutes } from './time.ts';

export type Job = { id: string; type: string; payload: any; attempts: number; max_attempts: number };
export type Handler = (payload: any, job: Job) => Promise<void>;
/** Longer than the slowest live model step, including its repeated attempts. */
const LEASE_MINUTES = 30;
const BACKOFF_MINUTES = [5, 10, 20];

/** An error that another attempt cannot fix. The job stops at once and a person is told. */
export class PermanentError extends Error {}

/** The work has to wait for something else. This is not a failure, so the attempts are counted from the start again. */
export class Later extends Error { readonly at: Date; constructor(at: Date) { super('Waits for earlier work'); this.at = at; } }

/** The ID names the work, so asking for the same work twice adds one job. */
export async function enqueue(ctx: Context, id: string, type: string, payload: object, runAfter: Date = ctx.clock.now()): Promise<void> {
  await ctx.db.q(`INSERT INTO job (id, type, payload, status, run_after) VALUES ($1,$2,$3,'ready',$4) ON CONFLICT DO NOTHING`, [id, type, payload, runAfter]);
}

export async function nextJobAt(ctx: Context): Promise<Date | undefined> {
  return (await ctx.db.q(`SELECT min(run_after) AS at FROM job WHERE status = 'ready'`))[0]?.at ?? undefined;
}

/** Takes one due job. SKIP LOCKED stops two workers from taking the same one. An expired lease is taken again. */
export async function claim(ctx: Context): Promise<Job | undefined> {
  const now = ctx.clock.now();
  const [job] = await ctx.db.q<Job>(
    `UPDATE job SET status = 'leased', attempts = attempts + 1, leased_until = $2 WHERE id = (
       SELECT id FROM job WHERE (status = 'ready' AND run_after <= $1) OR (status = 'leased' AND leased_until < $1 AND attempts < max_attempts)
       ORDER BY run_after, id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING id, type, payload, attempts, max_attempts`, [now, addMinutes(now, LEASE_MINUTES)]);
  return job;
}

export async function runOne(ctx: Context, handlers: Record<string, Handler>, onFailure: (job: Job, error: Error, final: boolean) => Promise<void>): Promise<boolean> {
  // A job whose worker crashed on every attempt also has to stop.
  const [crashed] = await ctx.db.q<Job>(
    `UPDATE job SET status = 'dead_letter', leased_until = NULL, last_error = 'The worker stopped during every attempt' WHERE id = (
       SELECT id FROM job WHERE status = 'leased' AND leased_until < $1 AND attempts >= max_attempts LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id, type, payload, attempts, max_attempts`, [ctx.clock.now()]);
  if (crashed) { await onFailure(crashed, new Error('The worker stopped during every attempt'), true); return true; }
  const job = await claim(ctx);
  if (!job) return false;
  try {
    const handler = handlers[job.type];
    if (!handler) throw new PermanentError(`No handler for job type ${job.type}`);
    await handler(job.payload, job);
    await ctx.db.q(`UPDATE job SET status = 'done', leased_until = NULL WHERE id = $1`, [job.id]);
  } catch (caught) {
    if (caught instanceof Later) {
      await ctx.db.q(`UPDATE job SET status = 'ready', attempts = 0, run_after = $2, leased_until = NULL WHERE id = $1`, [job.id, caught.at]);
      return true;
    }
    const error = caught instanceof Error ? caught : new Error(String(caught));
    const final = error instanceof PermanentError || job.attempts >= job.max_attempts;
    const retryAt = addMinutes(ctx.clock.now(), BACKOFF_MINUTES[Math.min(job.attempts, BACKOFF_MINUTES.length) - 1]!);
    await ctx.db.q('UPDATE job SET status = $2, run_after = $3, leased_until = NULL, last_error = $4 WHERE id = $1',
      [job.id, final ? 'dead_letter' : 'ready', retryAt, error.message]);
    await onFailure(job, error, final);
  }
  return true;
}
