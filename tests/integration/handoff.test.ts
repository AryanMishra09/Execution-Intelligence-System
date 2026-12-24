import { afterEach, beforeEach, expect, test } from 'vitest';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { recordFeedback } from '../../agents/observability/feedback.ts';
import { proposeRetention } from '../../agents/orchestration/retention.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { taskIdFor } from '../../agents/project-management/agent.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { count, dispose, testContext } from '../helpers.ts';

let ctx: Context;
let id: string;
const [OWNER, RECEIVER, REVIEWER] = ['USR-04', 'USR-05', 'USR-03'];
const full = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, `about ${p}`]));
const input = (kind: string, more: object) => handleInput(ctx, { kind, task_id: id, text: 'x', ...more } as any);
const owner = async () => (await ctx.db.q('SELECT owner_id FROM task WHERE id = $1', [id]))[0]!.owner_id;
async function until(at: string) {
  const end = new Date(at);
  for (let next = await nextJobAt(ctx); next && next <= end; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(end);
}
beforeEach(async () => {
  ctx = await testContext();
  ctx.clock.moveTo(new Date('2027-01-04T15:36:00+05:30'));
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  while (await work(ctx));
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: 'USR-02', text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: scenarioTask() }] });
  while (await work(ctx));
  await input('task_acknowledged', { user: OWNER });
});
afterEach(() => dispose(ctx));

test('an incomplete handoff is not sent, and the sender learns what is missing', async () => {
  await input('handoff_started', { user: OWNER, to: RECEIVER, package: { done: 'half' } });
  expect(await count(ctx, 'handoff')).toBe(0);
  expect(await count(ctx, `communication_event WHERE type = 'handoff' AND responder_id = '${OWNER}' AND body LIKE '%test evidence%'`)).toBe(1);
});
test('the owner changes only when the receiver accepts, here and in the task platform', async () => {
  await input('handoff_started', { user: OWNER, to: RECEIVER, package: full });
  expect(await owner()).toBe(OWNER);
  await expect(input('handoff_answered', { user: REVIEWER, accepted: true })).rejects.toThrow('no open handoff');
  expect(await owner()).toBe(OWNER);
  await input('handoff_answered', { user: RECEIVER, accepted: true });
  expect(await owner()).toBe(RECEIVER);
  expect(await count(ctx, `simulated_record WHERE system = 'fibery' AND body->>'owner' = '${RECEIVER}'`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'handoff_accepted' AND skill_version LIKE 'handoff-validation@%'`)).toBe(1);
});
test('a rejected handoff leaves the owner, and a new one can follow', async () => {
  await input('handoff_started', { user: OWNER, to: RECEIVER, package: full });
  await input('handoff_answered', { user: RECEIVER, accepted: false, text: 'The test evidence is missing' });
  expect(await owner()).toBe(OWNER);
  expect(await count(ctx, `execution_event WHERE type = 'handoff_rejected'`)).toBe(1);
  await input('handoff_started', { user: OWNER, to: RECEIVER, package: full });
  await input('handoff_answered', { user: RECEIVER, accepted: true });
  expect(await owner()).toBe(RECEIVER);
});
test('the reviewer cannot receive the work, and only the owner can hand it over', async () => {
  await expect(input('handoff_started', { user: OWNER, to: REVIEWER, package: full })).rejects.toThrow('cannot be the reviewer');
  await expect(input('handoff_started', { user: RECEIVER, to: OWNER, package: full })).rejects.toThrow('current owner');
});
test('a handoff without an answer becomes a finding after its limit', async () => {
  await input('handoff_started', { user: OWNER, to: RECEIVER, package: full });
  expect((await findAnomalies(ctx)).some((a) => a.kind === 'Handoff not accepted')).toBe(false);
  await until('2027-01-04T17:40:00+05:30');
  expect((await findAnomalies(ctx)).some((a) => a.kind === 'Handoff not accepted')).toBe(true);
  expect(await count(ctx, `execution_event WHERE evidence LIKE 'Handoff:%'`)).toBe(1);
});
test('a dependency is an expected delay first and a problem after its limit', async () => {
  await ctx.db.q(`INSERT INTO dependency (id, task_id, description, owner_id, raised_at) VALUES ('DEP-x', $1, 'an answer from SamplePay', 'USR-03', $2)`, [id, ctx.clock.now()]);
  const kinds = async () => (await findAnomalies(ctx)).filter((a) => a.target === 'DEP-x').map((a) => [a.kind, a.expected]);
  expect(await kinds()).toEqual([['Waiting for a dependency', true]]);
  ctx.clock.moveTo(new Date('2027-01-05T12:00:00+05:30'));
  expect(await kinds()).toEqual([['Dependency overdue', false]]);
});
test('old transcripts are deleted only after the Product Manager approves', async () => {
  expect(await proposeRetention(ctx)).toBeUndefined();
  ctx.clock.moveTo(new Date('2027-05-01T10:00:00+05:30'));
  const approval = (await proposeRetention(ctx))!;
  await expect(handleInput(ctx, { kind: 'deletion_answered', user: OWNER, approval_id: approval, accepted: true })).rejects.toThrow('Only Meera');
  expect(await count(ctx, `transcript WHERE content LIKE '[Deleted%'`)).toBe(0);
  await handleInput(ctx, { kind: 'deletion_answered', user: 'USR-01', approval_id: approval, accepted: true });
  expect(await count(ctx, `transcript WHERE content LIKE '[Deleted%'`)).toBe(1);
  expect(await proposeRetention(ctx)).toBeUndefined();
});
test('a feedback record needs all fourteen fields', async () => {
  await expect(recordFeedback(ctx, 'FB-1', { provided_by: 'USR-02' } as any)).rejects.toThrow('Invalid feedback');
});
