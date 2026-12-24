import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { proposeMeeting, send } from '../../agents/communication/agent.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { watch } from '../../agents/observability/watch.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { taskIdFor } from '../../agents/project-management/agent.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import { dashboardPage } from '../../observability/dashboards/dashboard.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { userById } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** One test for each gap of the third check of every section of the brief (Review 10). */
const [PM, LEAD, ARCHITECT, OWNER, FRONTEND, QA, DEV] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-05', 'USR-06', 'USR-07'] as const;
let ctx: Context;
let id: string;
const time = (t: string) => new Date(`2027-01-${t}:00+05:30`);
const at = (t: string) => ctx.clock.moveTo(time(t));
const drain = async () => { while (await work(ctx)); };
const say = async (kind: string, user: string, more: object = {}) => { await handleInput(ctx, { kind, user, text: 'x', ...more } as any); await drain(); };
const onTask = (kind: string, user: string, more: object = {}) => say(kind, user, { task_id: id, ...more });
const messages = (where: string) => ctx.db.q(`SELECT * FROM communication_event WHERE ${where} ORDER BY sent_at, id`);
const task = async (of = id) => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [of]))[0]!;
const kinds = async () => (await findAnomalies(ctx)).filter((a) => !a.expected).map((a) => a.kind);
async function until(t: string) {
  for (let next = await nextJobAt(ctx); next && next <= time(t); next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  at(t);
}
async function read(meeting: string, content?: string) {
  await handleInput(ctx, content ? { kind: 'transcript_delivered', content, source_ref: 'test' } : { kind: 'transcript_available', meeting_id: meeting });
  await drain();
}
async function assigned(details: object = {}, more: object = {}) {
  at('04T15:36');
  await read('MTG-002');
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }], ...more });
}
const accepted = async (details: object = {}) => { await assigned(details); await onTask('task_acknowledged', OWNER); };
/** Replaces the model for one reply. */
const reply = (user: string, text: string, triage: object = {}) => {
  ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false, ...triage }, model: 'stub' }) };
  return onTask('chat_reply', user, { text });
};
/** Somebody edits the task on its page in the task platform. */
const inPlatform = async (change: Record<string, unknown>) => ctx.ports.tasks.update((await task()).external_ref, change);
const plan = (people: string[], description = 'Settle the retry rule', more: object = {}, source = 'MTG-001', index = 5) => proposeMeeting(ctx, source, index, { description, required_participants: people.map((p) => userById(p).name), duration_minutes: 30, ...more });
const open = async () => (await ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event' AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false) ORDER BY requested_at`)).map((r) => r.payload);
beforeEach(async () => { ctx = await testContext(); });
afterEach(async () => { await dispose(ctx); });

describe('changes that somebody makes in the task platform', () => {
  test('nobody can set work to accepted without the work and the reviewer', async () => {
    await accepted();
    await inPlatform({ status: 'accepted' });
    await watch(ctx); // The hourly check alone does not touch tasks.
    await handleInput(ctx, { kind: 'task_acknowledged', user: OWNER, task_id: id, text: 'x' });
    expect((await task()).status).toBe('acknowledged');
    expect((await ctx.ports.tasks.read((await task()).external_ref)).status).toBe('acknowledged');
    expect((await messages(`id LIKE '%status-kept%'`)).map((m) => m.responder_id).sort()).toEqual([LEAD, OWNER]);
  });
  test('a new owner is asked to accept, the old one is told, and the check finds it without a message', async () => {
    await accepted();
    at('04T15:50');
    await inPlatform({ owner: userById(DEV).id });
    await ctx.db.q(`INSERT INTO job (id, type, payload, status, run_after) VALUES ('watch:t', 'watch', '{}', 'ready', $1)`, [ctx.clock.now()]);
    await drain();
    expect(await task()).toMatchObject({ status: 'assigned', owner_id: DEV });
    expect(await messages(`type = 'delegation' AND responder_id = '${DEV}'`)).toHaveLength(1);
    expect((await messages(`id LIKE '%owner-moved%'`)).map((m) => m.responder_id).sort()).toEqual([LEAD, OWNER]);
    await until('05T15:00');
    expect(await messages(`responder_id = '${DEV}' AND body LIKE 'Reminder:%'`)).toHaveLength(1);
  });
});

describe('questions', () => {
  test('a question of the owner reaches the lead, stops the reminder, and the answer becomes a note', async () => {
    await assigned();
    await reply(OWNER, 'Which of the two payment providers is meant here?');
    const [q] = await messages(`id LIKE 'COM-question:%'`);
    expect(q).toMatchObject({ responder_id: LEAD, asked_by: OWNER });
    await until('04T18:59');
    expect(await messages(`id LIKE '%:reminder%'`)).toHaveLength(0);
    await expect(say('message_answered', OWNER, { request: q!.id })).rejects.toThrow('Only Rohan Desai');
    await say('message_answered', LEAD, { request: q!.id, text: 'Only SamplePay.' });
    expect(JSON.stringify((await task()).details.notes)).toContain('Only SamplePay.');
    expect((await messages(`responder_id = '${OWNER}' AND body LIKE '%Only SamplePay.%'`))).toHaveLength(1);
    await until('05T18:00');
    expect((await messages(`id LIKE '%:reminder%'`)).length).toBeGreaterThan(0); // The task itself still needs an answer.
  });
  test('a short "OK?" and a real update with a question mark are not passed on', async () => {
    await accepted();
    await reply(OWNER, 'OK?');
    await reply(OWNER, 'The failure table is finished in SPEC-PAY-001, the retry times are left. I will submit it today at 17:00, fine?');
    expect(await messages(`id LIKE 'COM-question:%'`)).toHaveLength(0);
  });
  test('the lead sees the open questions and names who decides', async () => {
    at('04T15:36');
    await read('MTG-007');
    const [report] = await ctx.db.q('SELECT body FROM transcript_report');
    const question = report!.body.unresolved_questions[0].description;
    expect((await messages(`id = 'COM-MTG-007:confirm'`))[0]!.body).toContain(question);
    await expect(say('extraction_confirmed', LEAD, { meeting_id: 'MTG-007', tasks: [], questions: [{ question: 'invented', to: PM }] })).rejects.toThrow('no open question');
    await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-007', tasks: [], questions: [{ question, to: PM }] });
    const [asked] = await messages(`about ? 'question'`);
    expect(asked).toMatchObject({ responder_id: PM, asked_by: LEAD });
    await say('message_answered', PM, { request: asked!.id, text: 'We take the first option, because it is reversible.' });
    expect(await dashboardPage(ctx, 'communication', new URLSearchParams())).toContain('because it is reversible');
  });
  test('an unanswered question goes to the lead and then to the Product Manager, never to the late person', async () => {
    await accepted();
    await send(ctx, { key: 'q1', type: 'clarification', action: 'send_request', to: ARCHITECT, taskId: id, meetingId: 'MTG-002', expected: 'Answer the question', text: 'Which limit?' });
    await send(ctx, { key: 'q2', type: 'clarification', action: 'send_request', to: LEAD, taskId: id, meetingId: 'MTG-002', expected: 'Answer the question', text: 'Which limit?' });
    for (const t of ['05T12:00', '05T13:00', '05T17:00', '06T12:00', '06T18:00', '07T12:00']) { at(t); await watch(ctx); await watch(ctx); }
    const told = async (q: string) => (await messages(`id LIKE '%COM-${q}%level%'`)).map((m) => m.responder_id);
    expect(await told('q1')).toEqual([LEAD, PM]);
    expect(await told('q2')).toEqual([PM]);
  });
});

describe('meetings', () => {
  beforeEach(async () => { at('04T10:05'); await read('MTG-001'); await ctx.db.q(`UPDATE approval SET payload = payload || '{"expired": true}' WHERE action = 'create_calendar_event'`); });
  test('two shared people and one subject are one meeting, and everyone is asked again', async () => {
    await plan([LEAD, OWNER]);
    await plan([OWNER, LEAD, ARCHITECT], 'Settle the retry rule of the provider', {}, 'MTG-001', 6);
    const [p, ...others] = await open();
    expect(others).toEqual([]);
    expect(p.people.sort()).toEqual([LEAD, ARCHITECT, OWNER].sort());
  });
  test('a booked meeting is not changed. The organiser is asked, and the new person is included when it moves', async () => {
    await plan([LEAD, OWNER]);
    const [{ target }] = await open();
    for (const user of [LEAD, OWNER]) await say('proposal_response', user, { response: 'accept', proposal: target });
    await plan([OWNER, LEAD, ARCHITECT], 'Settle the retry rule of the provider', {}, 'MTG-001', 6);
    expect(await open()).toEqual([]);
    expect(await messages(`id LIKE '%:include' AND responder_id = '${LEAD}'`)).toHaveLength(1);
    await say('meeting_cancelled', OWNER, { proposal: target, reschedule: true });
    expect((await open())[0].people).toContain(ARCHITECT);
  });
  test('the lead names the people that the meeting did not name', async () => {
    await plan([], 'Agree on the error texts');
    const [ask] = await messages(`id LIKE '%:people'`);
    await say('message_answered', LEAD, { request: ask!.id, text: 'Priya and Farah', people: [FRONTEND, QA] });
    expect((await open())[0]).toMatchObject({ people: [FRONTEND, QA], title: 'Agree on the error texts' });
  });
  test('"not needed" ends a follow-up, and it is not reported as forgotten', async () => {
    await plan([], 'Agree on the error texts');
    await say('message_answered', LEAD, { request: (await messages(`id LIKE '%:people'`))[0]!.id, text: 'Not needed any more.' });
    expect(await count(ctx, `execution_event WHERE type = 'follow_up_identified' AND new_state = 'settled_by_message'`)).toBe(1);
  });
  test('one answer settles a short question for both, and a meeting can still follow', async () => {
    await plan([OWNER, FRONTEND], 'Name of the error field', { duration_minutes: 10 });
    const [first] = await messages(`id LIKE '%:message:${OWNER}'`);
    await say('message_answered', OWNER, { request: first!.id, text: 'It is error_code. Can we still talk?', meeting: true });
    expect(await count(ctx, `communication_event WHERE id LIKE '%:message:%' AND responded_at IS NULL`)).toBe(0);
    expect((await open())[0].people).toEqual([OWNER, FRONTEND]);
  });
  test('after the deadline each missing person gets one reminder, and somebody who answered can name another time', async () => {
    await plan([LEAD, OWNER, ARCHITECT]);
    const [p] = await open();
    await say('proposal_response', OWNER, { response: 'accept', proposal: p.target });
    await until('04T13:00');
    expect((await messages(`id LIKE '%:deadline:%'`)).map((m) => m.responder_id).sort()).toEqual([LEAD, ARCHITECT].sort());
    const [told] = await messages(`id LIKE '%:deadline'`);
    expect(told!.responder_id).toBe(OWNER);
    await say('message_answered', OWNER, { request: told!.id, text: 'Tomorrow then.', time: '2027-01-05T15:00:00+05:30' });
    const now = await open();
    expect(now).toHaveLength(1);
    expect(now[0]).toMatchObject({ from: '2027-01-05T15:00:00+05:30', accepted: [] });
    expect(now[0].target).not.toBe(p.target);
  });
  test('a person can ask for a meeting that no report names', async () => {
    await say('meeting_requested', DEV, { meeting_id: 'MTG-001', text: 'Walk through the upload code', people: [QA] });
    expect((await open())[0]).toMatchObject({ people: [DEV, QA], title: 'Walk through the upload code' });
    await expect(say('meeting_requested', DEV, { meeting_id: 'MTG-001', people: [DEV] })).rejects.toThrow('at least one other');
  });
});

describe('drafts and finished work', () => {
  test('a dismissed draft closes with its reason, releases waiting work and cannot be assigned later', async () => {
    const review = async () => findAction(ctx, 'MTG-002-A3');
    at('04T15:36');
    await read('MTG-002');
    const action = await review();
    await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [], dismissed_actions: [action], text: 'The review belongs to the draft.' });
    expect(await task(taskIdFor(action))).toMatchObject({ status: 'closed' });
    expect(await count(ctx, `execution_event WHERE type = 'task_closed' AND evidence LIKE '%The review belongs to the draft.%'`)).toBe(1);
    expect(await count(ctx, `dependency WHERE needs_task_id = '${taskIdFor(action)}' AND resolved_at IS NULL`)).toBe(0);
    await expect(say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [{ action_id: action, details: scenarioTask() }] })).rejects.toThrow('closed as not needed');
  });
  test('drafts that the lead left open are reported once for the meeting', async () => {
    await assigned();
    at('05T18:00');
    expect((await kinds()).filter((k) => k === 'Drafts without a decision')).toHaveLength(1);
    await watch(ctx); await watch(ctx);
    expect(await messages(`id LIKE 'COM-finding:Drafts%'`)).toHaveLength(1);
  });
  test('work that waits for a draft is not forgotten', async () => {
    await accepted();
    const other = taskIdFor(await findAction(ctx, 'MTG-002-A3'));
    await ctx.db.q(`DELETE FROM dependency`);
    await ctx.db.q(`INSERT INTO dependency (id, task_id, needs_task_id, description, raised_at) VALUES ('DEP-d', $1, $2, 'the review', $3)`, [id, other, ctx.clock.now()]);
    expect(await kinds()).not.toContain('Dependency overdue');
    at('05T17:00');
    await watch(ctx);
    expect((await messages(`id LIKE 'COM-finding:Dependency overdue:DEP-d%'`)).map((m) => m.responder_id)).toEqual([LEAD]);
  });
  test('"blocked" without anything that blocks it is watched like running work', async () => {
    await accepted();
    await inPlatform({ status: 'blocked' });
    at('07T18:00');
    await handleInput(ctx, { kind: 'task_acknowledged', user: OWNER, task_id: id, text: 'x' });
    expect(await kinds()).toContain('No update');
  });
  test('a change that waits for an answer ends with the work', async () => {
    await accepted();
    await onTask('change_requested', OWNER, { change: { scope: 'Only the table' }, text: 'Less time' });
    await onTask('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001' });
    await onTask('validation_result', ARCHITECT, { result: 'accepted' });
    expect(await count(ctx, `approval WHERE action = 'change_task_scope' AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`)).toBe(0);
    expect(await count(ctx, `communication_event WHERE id LIKE '%:change:%' AND responded_at IS NULL`)).toBe(0);
    expect(await messages(`responder_id = '${OWNER}' AND body LIKE '%ended without a decision%'`)).toHaveLength(1);
    await expect(onTask('change_answered', PM, { accepted: true })).rejects.toThrow('No change of this task');
  });
  test('two corrections of the same kind become an improvement', async () => {
    await assigned({ owner: DEV });
    expect(await messages(`id LIKE '%:correction:%'`)).toHaveLength(1);
    expect(await count(ctx, `improvement_proposal WHERE id LIKE 'IMP-repeated%'`)).toBe(0);
    await read('MTG-001');
    await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-001', tasks: [{ action_id: await findAction(ctx, 'MTG-001-A1'), details: { ...scenarioTask(), owner: DEV } }] });
    expect(await count(ctx, `improvement_proposal WHERE id = 'IMP-repeated-changed-owners'`)).toBe(1);
  });
});

test('one finding that cannot be sent does not stop the others, and nobody is written to twice', async () => {
  await assigned();
  at('06T18:00');
  const { send: real } = ctx.ports.chat;
  let broken = true;
  ctx.ports.chat = { send: (key, to, text) => (broken && key.startsWith('finding:Drafts') ? Promise.reject(new Error('chat is down')) : real(key, to, text)) };
  await expect(watch(ctx)).rejects.toThrow('chat is down');
  const before = await count(ctx, `communication_event WHERE id LIKE 'COM-finding:%'`);
  expect(before).toBeGreaterThan(0);
  broken = false;
  at('06T18:05');
  await watch(ctx);
  expect(await count(ctx, `communication_event WHERE id LIKE 'COM-finding:%'`)).toBe(before + 1);
});

test('the words of a confidential meeting are not copied anywhere', async () => {
  at('04T15:36');
  const { complete } = ctx.ports.ai;
  // The recorded answer belongs to the text without the new line.
  ctx.ports.ai = { complete: (p) => complete({ ...p, user: p.user.replace('Confidential: yes\n', '') }) };
  await read('MTG-002', readProjectFile(transcriptFile('MTG-002')).replace(/^(Recording consent: .+\n)/m, '$1Confidential: yes\n'));
  await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [] });
  expect(await count(ctx, 'transcript_report')).toBe(1);
  expect(await count(ctx, 'document_change')).toBe(0);
  expect(await count(ctx, `simulated_record WHERE system IN ('drive', 'github')`)).toBe(0);
  const quote = (await ctx.db.q(`SELECT body->'decisions'->0->'citations'->0->>'quote' AS q FROM transcript_report`))[0]!.q;
  for (const view of ['report', 'workspace', 'communication'] as const) expect(await dashboardPage(ctx, view, new URLSearchParams())).not.toContain(quote);
  for (const name of ['get_transcript_report', 'follow_meeting']) await expect(TOOLS.find((t) => t.name === name)!.run(ctx, { meeting_id: 'MTG-002' })).rejects.toThrow('confidential');
});

test('no variable of the example file gets a comment as its value', () => {
  const lines = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8').split('\n');
  expect(lines.filter((l) => /^[A-Z_]+=.*#/.test(l))).toEqual([]);
});
