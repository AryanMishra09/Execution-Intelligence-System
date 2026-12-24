import { afterEach, expect, test } from 'vitest';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import type { GitHub } from '../../integrations/ports.ts';
import type { Context } from '../../src/context.ts';
import { Db } from '../../src/db.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { taskIdFor } from '../../agents/project-management/agent.ts';
import { count, dispose, testContext } from '../helpers.ts';

let ctx: Context;
afterEach(() => dispose(ctx));
const OWNER = 'USR-04';
const REVIEWER = 'USR-03';
const drain = async () => { while (await work(ctx)); };
/** Runs every job up to a time. */
async function until(at: string) {
  const end = new Date(at);
  for (let next = await nextJobAt(ctx); next && next <= end; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(end);
}
async function confirm(details: object = {}, github?: (real: GitHub) => Partial<GitHub>): Promise<string> {
  ctx = await testContext();
  ctx.clock.moveTo(new Date('2027-01-04T15:36:00+05:30'));
  if (github) ctx.ports.github = { ...ctx.ports.github, ...github(ctx.ports.github) };
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await drain();
  const action = await findAction(ctx, 'MTG-002-A2');
  await handleInput(ctx, { kind: 'extraction_confirmed', user: 'USR-02', text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] });
  await drain();
  return taskIdFor(action);
}
const status = async (id: string) => (await ctx.db.q('SELECT status FROM task WHERE id = $1', [id]))[0]!.status;
const input = (kind: string, task_id: string, more: object) => handleInput(ctx, { kind, task_id, text: 'x', ...more } as any);

test('a GitHub failure during the confirmation is retried and does not stop the task', async () => {
  let calls = 0;
  const id = await confirm({}, (real) => ({ openPullRequest: async (...a) => { if (++calls === 1) throw new Error('503'); return real.openPullRequest(...a); } }));
  expect(await status(id)).toBe('assigned');
  await until('2027-01-04T15:42:00+05:30');
  expect(await count(ctx, `document_change WHERE pull_request_url IS NOT NULL`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'document_change_proposed'`)).toBe(1);
});
test('a pull request whose reply was lost is still recorded', async () => {
  let calls = 0;
  await confirm({}, (real) => ({ openPullRequest: async (...a) => { const ref = await real.openPullRequest(...a); if (++calls === 1) throw new Error('connection lost'); return ref; } }));
  await until('2027-01-04T15:42:00+05:30');
  expect(calls).toBe(1);
  expect(await count(ctx, `simulated_record WHERE system = 'github'`)).toBe(1);
  expect(await count(ctx, `document_change WHERE pull_request_url IS NOT NULL`)).toBe(1);
});
test('a task with missing fields stays a draft, and the lead is told which ones', async () => {
  const id = await confirm({ acceptance_criteria: [] });
  expect(await status(id)).toBe('draft');
  expect(await count(ctx, `communication_event WHERE responder_id = 'USR-02' AND body LIKE '%acceptance_criteria%'`)).toBe(1);
});
test('a submission after closure changes nothing', async () => {
  const id = await confirm();
  await input('task_acknowledged', id, { user: OWNER });
  await input('deliverable_submitted', id, { user: OWNER, document: 'D' });
  await input('validation_result', id, { user: REVIEWER, result: 'accepted' });
  await input('deliverable_submitted', id, { user: OWNER, document: 'D' });
  expect(await status(id)).toBe('closed');
  expect(await count(ctx, 'deliverable')).toBe(1);
});
test('rework: the owner is told, and each submission has its own review timer', async () => {
  const id = await confirm();
  await input('task_acknowledged', id, { user: OWNER });
  await until('2027-01-05T10:00:00+05:30');
  await input('deliverable_submitted', id, { user: OWNER, document: 'D' });
  await until('2027-01-05T11:00:00+05:30');
  await input('validation_result', id, { user: REVIEWER, result: 'failed' });
  expect(await status(id)).toBe('in_progress');
  expect(await count(ctx, `communication_event WHERE id LIKE '%:failed:%' AND responder_id = '${OWNER}'`)).toBe(1);
  await until('2027-01-05T13:55:00+05:30');
  await input('deliverable_submitted', id, { user: OWNER, document: 'D2' });
  await until('2027-01-05T14:30:00+05:30');
  expect(await count(ctx, `execution_event WHERE evidence LIKE 'Validation:%'`)).toBe(0);
  await until('2027-01-05T18:00:00+05:30');
  expect(await count(ctx, `execution_event WHERE evidence LIKE 'Validation:%'`)).toBe(1);
});
test('an overdue task is detected, and submitted work is not reported as overdue', async () => {
  const id = await confirm();
  await input('task_acknowledged', id, { user: OWNER });
  await until('2027-01-05T19:00:00+05:30');
  expect(await count(ctx, `execution_event WHERE type = 'threshold_exceeded' AND evidence LIKE 'Overdue%'`)).toBe(1);
  await dispose(ctx);
  const second = await confirm();
  await input('task_acknowledged', second, { user: OWNER });
  await input('deliverable_submitted', second, { user: OWNER, document: 'D' });
  await until('2027-01-05T19:00:00+05:30');
  expect(await count(ctx, `execution_event WHERE evidence LIKE 'Overdue%'`)).toBe(0);
});
test('nobody answers: one reminder, then the lead, then the Product Manager, and no one twice', async () => {
  await confirm();
  await until('2027-01-04T18:59:00+05:30');
  expect(await count(ctx, `execution_event WHERE type = 'reminder_sent'`)).toBe(1);
  expect((await ctx.db.q(`SELECT stakeholder FROM execution_event WHERE type = 'escalation_sent' ORDER BY seq`)).map((e) => e.stakeholder)).toEqual(['USR-02', 'USR-01']);
});
test('a transcript that is pushed before the retry still counts as recovered', async () => {
  ctx = await testContext({ failures: ['not_found'] });
  await handleInput(ctx, { kind: 'meeting_completed', meeting_id: 'MTG-008' });
  await until('2027-01-04T10:21:00+05:30');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-008' });
  await until('2027-01-04T10:40:00+05:30');
  expect(await count(ctx, `execution_event WHERE type = 'recovery_verified'`)).toBe(1);
});
test('a lost database connection does not stop the service', async () => {
  ctx = await testContext();
  const other = new Db(ctx.config.databaseUrl, 'service');
  const pid = async () => (await ctx.db.q('SELECT pg_backend_pid() AS pid'))[0]!.pid as number;
  const lose = async (p: number) => { await other.q('SELECT pg_terminate_backend($1)', [p]); await new Promise((r) => setTimeout(r, 100)); };
  const idle = await pid();
  await lose(idle);
  expect(await pid()).not.toBe(idle);
  // Lost in the middle of a transaction: the caller gets the error, nothing is kept, and the next call works.
  await expect(ctx.db.tx(async (t) => {
    await t.q(`CREATE TABLE half_done (id INT)`);
    await lose((await t.q('SELECT pg_backend_pid() AS pid'))[0]!.pid);
    await t.q('SELECT 1');
  })).rejects.toThrow();
  expect((await ctx.db.q(`SELECT to_regclass('half_done') AS found`))[0]!.found).toBeNull();
  await other.close();
});
