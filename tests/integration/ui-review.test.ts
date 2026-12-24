import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { listen, startListening } from '../../agents/communication/moderation.ts';
import type { Context } from '../../src/context.ts';
import { act } from '../../src/governance.ts';
import { userByName } from '../../src/organisation.ts';
import { runScenario, type ScenarioRun } from '../../src/scenario.ts';
import { createService } from '../../src/server.ts';
import { addMinutes } from '../../src/time.ts';
import { count, dispose, START, testConfig, testContext } from '../helpers.ts';

/** Findings of the review of the demonstration page. */
const open: Context[] = [];
afterEach(async () => { for (const c of open.splice(0)) await dispose(c); });
const asked = () => { const c = testConfig(); return { ...c, modes: { ...c.modes, approver: 'live' as const } }; };
const run = async (...args: Parameters<typeof runScenario>): Promise<ScenarioRun> => { const r = await runScenario(...args); open.push(r.ctx); return r; };

test('only what a person was asked counts as answered by a person', async () => {
  const questions: string[] = [];
  const { ctx } = await run('a', asked(), () => {}, { approve: async (q) => { questions.push(q); return true; } });
  expect(questions).toHaveLength(3);
  const rows = await ctx.db.q('SELECT action, simulated FROM approval WHERE decision IS NOT NULL ORDER BY requested_at, action');
  expect(rows.filter((r) => r.action === 'create_calendar_event')).toEqual([{ action: 'create_calendar_event', simulated: true }]);
  expect(rows.filter((r) => !r.simulated).length).toBeGreaterThan(1);
  expect(await count(ctx, `execution_event WHERE type = 'approval_recorded' AND evidence LIKE 'create_calendar_event%by a simulated approver%'`)).toBe(1);
});
test('a no is stored with the name of the person', async () => {
  const { ctx, stopped } = await run('c', asked(), () => {}, { approve: async () => false });
  expect(stopped).toContain('You said no');
  expect(await count(ctx, `execution_event WHERE type = 'approval_recorded' AND new_state = 'rejected' AND actor = 'Rohan Desai'`)).toBe(1);
  expect(await count(ctx, `execution_instance WHERE status = 'failed'`)).toBe(1);
});
test('a lost connection while a person answers does not end the run', async () => {
  let broken = false;
  const r = await run('a', testConfig(), () => {}, { started: (ctx) => {
    const read = ctx.ports.tasks.read.bind(ctx.ports.tasks);
    ctx.ports.tasks.read = async (ref) => { if (!broken) { broken = true; throw new Error('fetch failed'); } return read(ref); };
  } });
  expect(broken).toBe(true);
  expect(r.checks.filter((c) => !c.passed)).toEqual([]);
  expect(await count(r.ctx, `execution_event WHERE type = 'step_failed' AND error = 'fetch failed'`)).toBe(1);
});
test('a service that stays away gives failed checks and not a crash', async () => {
  const r = await run('a', testConfig(), () => {}, { started: (ctx) => { ctx.ports.github.openPullRequest = async () => { throw new Error('GitHub is away'); }; } });
  expect(r.checks.some((c) => !c.passed && c.found === 'GitHub is away')).toBe(true);
  expect(await count(r.ctx, `execution_instance WHERE status = 'failed'`)).toBe(1);
});
test('every attempt to merge is in the audit log', async () => {
  const ctx = await testContext(); open.push(ctx);
  for (let i = 0; i < 2; i++) expect((await act(ctx, 'documentation', 'merge_pull_request', 'pr-1', async () => 1)).done).toBe(false);
  expect(await count(ctx, 'approval')).toBe(1);
  expect(await count(ctx, `audit_log WHERE action = 'merge_pull_request' AND outcome = 'queued'`)).toBe(2);
});

async function oneToOne(): Promise<Context> {
  const ctx = await testContext(); open.push(ctx);
  const line = { timestamp: '00:00:10', speaker: 'Karan Malhotra', text: 'I feel tired and I want to lead something.' };
  ctx.ports.meet.captions = async (_id, until) => ({ people: ['Rohan Desai', 'Karan Malhotra'], lines: until > START ? [line] : [], ended: until > START });
  ctx.ports.ai = { complete: async (p: any) => ({ model: 'test', output: JSON.stringify(p).includes('meeting-classification')
    ? { type: 'one_to_one', confidence: 'high', purpose: 'Karan is tired', reason: 'Karan is tired' }
    : { topic: 'Karan is tired', open_points: ['Karan is tired'], signals: [{ timestamp: '00:00:10', kind: 'blocker', summary: 'Karan is tired', for_person: 'Rohan Desai', handled: false }] } }) } as any;
  return ctx;
}
test('nothing that was said in a one-to-one is stored', async () => {
  const ctx = await oneToOne();
  await startListening(ctx, 'ONE-1', userByName('Rohan Desai')!.id);
  ctx.clock.moveTo(addMinutes(START, 1));
  await listen(ctx, 'ONE-1', 1);
  expect(await count(ctx, 'moderation_note')).toBe(1);
  expect(await count(ctx, 'communication_event')).toBe(1);
  for (const table of ['live_meeting', 'moderation_note', 'communication_event', 'execution_event', 'meeting', 'job']) expect(JSON.stringify(await ctx.db.q(`SELECT * FROM ${table}`)), table).not.toMatch(/tired/);
});
test('somebody who is not in the meeting cannot switch the assistant on', async () => {
  const ctx = await oneToOne();
  await expect(startListening(ctx, 'ONE-1', userByName('Meera Kulkarni')!.id)).rejects.toThrow('takes part');
  expect(await count(ctx, 'live_meeting')).toBe(0);
});
test('a tunnel that changes the host name does not publish the pages', async () => {
  const ctx = await testContext(); open.push(ctx);
  const server = createService(ctx, {});
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  const status = (headers: Record<string, string>, path = '/runs', method = 'GET') => new Promise((done) => httpRequest({ port, host: '127.0.0.1', path, method, headers }, (r) => { r.resume(); done(r.statusCode); }).end());
  expect(await status({ host: `localhost:${port}` })).toBe(200);
  expect(await status({ host: `localhost:${port}`, 'x-forwarded-host': 'demo.example' })).toBe(403);
  expect(await status({ host: `localhost:${port}`, 'x-demo': '1', origin: 'null' }, '/demo/do', 'POST')).toBe(403);
  await new Promise((r) => server.close(r));
});
