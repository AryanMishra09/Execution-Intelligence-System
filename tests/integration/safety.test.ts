import { afterEach, beforeEach, expect, test } from 'vitest';
import { send } from '../../agents/communication/agent.ts';
import { receiveTranscript } from '../../agents/meeting-intelligence/agent.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { simulatedMeet } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act, decide, Refused, requestApproval } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { claim, enqueue, nextJobAt } from '../../src/jobs.ts';
import { userById } from '../../src/organisation.ts';
import { addMinutes } from '../../src/time.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import { count, dispose, START, testContext } from '../helpers.ts';

let ctx: Context;
beforeEach(async () => {
  ctx = await testContext();
  await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at) VALUES ('MTG-900','TEAM-01','T','T',$1)`, [START]);
});
afterEach(() => dispose(ctx));
const on = { meetingId: 'MTG-900', itemId: 'A1', target: 'tasks' };
const find = (key: string) => ctx.ports.tasks.findByKey(key);
const create = (key: string) => ctx.ports.tasks.create(key, {});

test('twenty-five simultaneous requests create one task', async () => {
  // The delay makes the requests overlap, as they would with a real service.
  const slowCreate = async (key: string) => { await new Promise((r) => setTimeout(r, 50)); return create(key); };
  const results = await Promise.all(Array.from({ length: 25 }, () => once(ctx, on, find, slowCreate)));
  expect(results.filter((r) => r.created)).toHaveLength(1);
  expect(new Set(results.map((r) => r.ref)).size).toBe(1);
  expect(await count(ctx, 'simulated_record')).toBe(1);
});
test('a task whose reply was lost is found again, not created twice', async () => {
  await expect(once(ctx, on, find, async (key) => { await create(key); throw new Error('connection lost'); })).rejects.toThrow('connection lost');
  expect(await once(ctx, on, find, create)).toMatchObject({ created: false });
  expect(await count(ctx, 'simulated_record')).toBe(1);
});

test('an unknown action and an agent without the permission are refused and logged', async () => {
  let ran = false;
  const fn = async () => { ran = true; };
  await expect(act(ctx, 'documentation', 'force_push', 'x', fn)).rejects.toThrow(Refused);
  await expect(act(ctx, 'communication', 'create_draft_task', 'x', fn)).rejects.toThrow(Refused);
  expect(ran).toBe(false);
  expect(await count(ctx, `audit_log WHERE outcome = 'refused'`)).toBe(2);
});
test('a merge is never executed, even after a person approved the request', async () => {
  let ran = false;
  const first = await act(ctx, 'documentation', 'merge_pull_request', 'PR-1', async () => { ran = true; });
  const id = (first as { approvalId: string }).approvalId;
  await decide(ctx, id, userById('USR-01'), 'approved', 'merge_pull_request');
  await act(ctx, 'documentation', 'merge_pull_request', 'PR-1', async () => { ran = true; }, id);
  expect(ran).toBe(false);
});
test('an approval counts only for its own action and target, only once it is given, and only once', async () => {
  let ran = 0;
  const close = (id: string, target: string) => act(ctx, 'project-management', 'close_task', target, async () => { ran++; }, id);
  const id = await requestApproval(ctx, 'project-management', 'close_task', 'T1');
  await close(id, 'T1');
  expect(ran).toBe(0);
  await decide(ctx, id, userById('USR-03'), 'approved', 'close_task');
  await close(id, 'T2');
  expect(ran).toBe(0);
  await close(id, 'T1');
  await close(id, 'T1');
  expect(ran).toBe(1);
});
test('the audit log cannot be changed or emptied', async () => {
  await act(ctx, 'orchestration', 'retry_transcript', 'x', async () => undefined);
  for (const sql of ['UPDATE audit_log SET action = $$x$$', 'DELETE FROM audit_log', 'TRUNCATE audit_log']) await expect(ctx.db.q(sql)).rejects.toThrow('append-only');
});

test('one job is given to one worker, and an expired lease is taken again', async () => {
  await enqueue(ctx, 'j1', 'x', {});
  await enqueue(ctx, 'j1', 'x', {});
  const taken = await Promise.all([claim(ctx), claim(ctx), claim(ctx)]);
  expect(taken.filter(Boolean)).toHaveLength(1);
  ctx.clock.moveTo(addMinutes(START, 31));
  expect(await claim(ctx)).toMatchObject({ id: 'j1', attempts: 2 });
});
test('a job whose worker crashes every time stops, and a person is told', async () => {
  await enqueue(ctx, 'j1', 'x', {});
  for (let i = 0; i < 4; i++) { expect(await claim(ctx)).toBeDefined(); ctx.clock.moveTo(addMinutes(ctx.clock.now(), 31)); }
  expect(await claim(ctx)).toBeUndefined();
  await work(ctx);
  expect(await count(ctx, `job WHERE status = 'dead_letter'`)).toBe(1);
  expect(await count(ctx, `communication_event WHERE responder_id = 'USR-02'`)).toBe(1);
});
test('a transcript that never arrives stops after three retries and a person is told', async () => {
  ctx.ports.meet = simulatedMeet(ctx.db, () => {}, Array(9).fill('not_found'));
  await handleInput(ctx, { kind: 'meeting_completed', meeting_id: 'MTG-008' });
  for (let at = await nextJobAt(ctx); at; at = await nextJobAt(ctx)) { ctx.clock.moveTo(at); await work(ctx); }
  expect(await count(ctx, `job WHERE status = 'dead_letter' AND attempts = 4`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE status = 'error'`)).toBe(4);
  expect(await count(ctx, `communication_event WHERE responder_id = 'USR-02'`)).toBe(1);
});

const transcript = () => readProjectFile(transcriptFile('MTG-008'));
test('a transcript without consent is not stored', async () => {
  const received = await receiveTranscript(ctx, transcript().replace('recorded for all participants', 'not recorded for Dev Bhatt'), 'x');
  expect(received.status).toBe('no_consent');
  expect(await count(ctx, 'transcript')).toBe(0);
});
test('a corrected transcript waits for a person', async () => {
  expect((await receiveTranscript(ctx, transcript(), 'x')).status).toBe('new');
  expect((await receiveTranscript(ctx, transcript(), 'x')).status).toBe('repeat');
  expect((await receiveTranscript(ctx, transcript().replace('Morning.', 'Good morning.'), 'x')).status).toBe('changed');
  expect(await count(ctx, 'transcript')).toBe(1);
});
test('an event that breaks the schema is not stored', async () => {
  await expect(emit(ctx, { type: 'made_up', actor: 'x' })).rejects.toThrow('Invalid execution event');
  expect(await count(ctx, 'execution_event')).toBe(0);
});
test('a message goes only to team members, and a repeated send is one message', async () => {
  const message = { key: 'k', type: 'delegation', action: 'send_reminder', to: 'USR-04', text: 'x', expected: 'x' };
  await expect(send(ctx, { ...message, to: 'outsider@example.com' })).rejects.toThrow('Unknown user');
  await send(ctx, message);
  await send(ctx, message);
  expect(await count(ctx, 'communication_event')).toBe(1);
});
