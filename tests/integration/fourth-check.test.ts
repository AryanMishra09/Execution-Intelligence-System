import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { proposeMeeting } from '../../agents/communication/agent.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { taskIdFor } from '../../agents/project-management/agent.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import { dashboardPage } from '../../observability/dashboards/dashboard.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { userById } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** One test for each point that the review of the repairs found (Review 11). */
const [PM, LEAD, ARCHITECT, OWNER, FRONTEND, DEV] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-05', 'USR-07'] as const;
let ctx: Context;
let id: string;
const time = (t: string) => new Date(`2027-01-${t}:00+05:30`);
const at = (t: string) => ctx.clock.moveTo(time(t));
const drain = async () => { while (await work(ctx)); };
const say = async (kind: string, user: string, more: object = {}) => { await handleInput(ctx, { kind, user, text: 'x', ...more } as any); await drain(); };
const onTask = (kind: string, user: string, more: object = {}) => say(kind, user, { task_id: id, ...more });
const messages = (where: string) => ctx.db.q(`SELECT * FROM communication_event WHERE ${where} ORDER BY sent_at, id`);
const sent = (like: string) => count(ctx, `simulated_record WHERE system = 'chat' AND key LIKE '${like}'`);
const task = async () => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]!;
const inPlatform = async (change: Record<string, unknown>) => ctx.ports.tasks.update((await task()).external_ref, change);
async function until(t: string) {
  for (let next = await nextJobAt(ctx); next && next <= time(t); next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  at(t);
}
async function assigned(details: object = {}, run = true) {
  at('04T15:36');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await drain();
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'x', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] } as any);
  if (run) await drain();
  return action;
}
const accepted = async (details: object = {}) => { await assigned(details); await onTask('task_acknowledged', OWNER); };
const reply = (user: string, text: string, triage: object = {}) => {
  ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false, ...triage }, model: 'stub' }) };
  return onTask('chat_reply', user, { text });
};
/** The chat refuses one message, once. */
function breakOnce(part: string) {
  const real = ctx.ports.chat.send;
  let broken = true;
  ctx.ports.chat = { send: (key, to, text) => { if (broken && key.includes(part)) { broken = false; return Promise.reject(new Error('chat is down')); } return real(key, to, text); } };
}
const pack = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, 'x']));
const plan = (people: string[], description = 'Settle the retry rule', more: object = {}, source = 'MTG-001', index = 5) => proposeMeeting(ctx, source, index, { description, required_participants: people.map((p) => userById(p).name), duration_minutes: 30, ...more });
const open = async () => (await ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event' AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false) ORDER BY requested_at`)).map((r) => r.payload);
const standUp = async () => { at('04T10:05'); await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' }); await drain(); await ctx.db.q(`UPDATE approval SET payload = payload || '{"expired": true}' WHERE action = 'create_calendar_event'`); };
beforeEach(async () => { ctx = await testContext(); });
afterEach(async () => { await dispose(ctx); });

describe('the owner of a task', () => {
  test('1: a handoff can be accepted again after a message failed', async () => {
    await accepted();
    await onTask('handoff_started', OWNER, { to: DEV, package: pack });
    breakOnce(':knowledge');
    await expect(onTask('handoff_answered', DEV, { accepted: true })).rejects.toThrow('chat is down');
    await onTask('handoff_answered', DEV, { accepted: true });
    expect((await task()).owner_id).toBe(DEV);
    expect(await count(ctx, `execution_event WHERE type = 'handoff_accepted'`)).toBe(1);
    expect(await sent('%owner-moved%')).toBe(0);
  });
  test('1: the lead can name another owner again after a message failed', async () => {
    await accepted();
    breakOnce(`:assigned:${DEV}`);
    await expect(onTask('change_requested', LEAD, { change: { owner: DEV } })).rejects.toThrow('chat is down');
    await onTask('change_requested', LEAD, { change: { owner: DEV } });
    expect(await task()).toMatchObject({ owner_id: DEV, status: 'assigned' });
    expect(await sent('%owner-moved%')).toBe(0);
  });
  test('2: a refused message does not repeat the news about a new owner', async () => {
    await accepted();
    await inPlatform({ owner: DEV });
    for (const t of ['04T15:50', '04T15:55']) { at(t); await expect(onTask('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001' })).rejects.toThrow('Only Dev Bhatt'); }
    await onTask('task_acknowledged', DEV);
    expect(await sent(`%:assigned:${DEV}%`)).toBe(1);
    expect(await sent('%owner-moved%')).toBe(2);
    expect(await messages(`responder_id = '${DEV}' AND type = 'delegation' AND responded_at IS NULL`)).toHaveLength(0);
  });
  test('12: a new owner during the review is told, and has to accept the rework', async () => {
    await accepted();
    await onTask('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001', text: 'All 14 tests passed.' });
    await inPlatform({ owner: DEV });
    await onTask('validation_result', (await task()).reviewer_id, { result: 'failed', text: 'The retry times are missing.' });
    expect(await task()).toMatchObject({ owner_id: DEV, status: 'assigned' });
    expect((await messages(`id LIKE '%owner-moved%'`)).map((m) => m.responder_id).sort()).toEqual([LEAD, OWNER, DEV].sort());
    expect(await messages(`type = 'delegation' AND responder_id = '${DEV}'`)).toHaveLength(1);
    await onTask('task_acknowledged', DEV);
    expect((await task()).status).toBe('acknowledged');
  });
  test('9 and 13: a dismissed draft is not announced, and stays closed if somebody opens it in the platform', async () => {
    const action = await assigned({}, false);
    await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [], dismissed_actions: [action] });
    expect((await task()).status).toBe('closed');
    expect(await sent(`${id}:assigned%`)).toBe(0);
    await inPlatform({ status: 'assigned' });
    await onTask('chat_reply', LEAD).catch(() => undefined);
    expect((await ctx.ports.tasks.read((await task()).external_ref)).status).toBe('closed');
    expect((await messages(`id LIKE '%status-kept%'`))[0]!.body).toContain('not needed');
  });
});

describe('questions', () => {
  test('7: a date for a dependency does not answer the question of the owner', async () => {
    await accepted();
    await reply(OWNER, 'I need the sandbox key.', { blocker: { description: 'Sandbox key', needed_from: userById(LEAD).name } });
    await reply(OWNER, 'Which of the two payment providers is meant here?');
    at('04T16:00');
    await onTask('dependency_scheduled', LEAD, { date: '2027-01-05T12:00:00+05:30' });
    expect((await messages(`id LIKE 'COM-question:%'`))[0]!.responded_at).toBeNull();
  });
  test('8: nobody hears "has not accepted" while the owner waits for an answer', async () => {
    await assigned({ priority: 'critical' });
    await until('04T16:30');
    expect(await sent(`${id}:escalation%`)).toBe(1);
    await reply(OWNER, 'Which of the two payment providers is meant here?');
    await until('04T18:59');
    expect(await messages(`responder_id = '${PM}' AND body LIKE '%has not accepted it%'`)).toHaveLength(0);
    expect((await findAnomalies(ctx)).find((a) => a.kind === 'Not acknowledged')).toMatchObject({ expected: true });
    await say('message_answered', LEAD, { request: (await messages(`id LIKE 'COM-question:%'`))[0]!.id });
    await until('05T12:00');
    expect(await messages(`responder_id = '${PM}' AND body LIKE '%has not accepted it%'`)).toHaveLength(1);
  });
  test('10: a question in the same reply as the acceptance is passed on', async () => {
    await assigned();
    await reply(OWNER, 'Yes, I take it. Which of the two payment providers is meant here?', { acknowledges: true });
    expect((await task()).status).toBe('acknowledged');
    expect(await messages(`id LIKE 'COM-question:%'`)).toHaveLength(1);
  });
  test('6: a meeting with nothing but open questions can be answered', async () => {
    at('04T15:36');
    const { complete } = ctx.ports.ai;
    ctx.ports.ai = { complete: async (p) => { const r = await complete(p); const o = r.output as any; return { ...r, output: o.unresolved_questions ? { ...o, decisions: [], action_items: [], follow_up_meetings: [], documentation_impact: [] } : o }; } };
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-007' });
    await drain();
    const question = (await ctx.db.q('SELECT body FROM transcript_report'))[0]!.body.unresolved_questions[0].description;
    await say('extraction_confirmed', LEAD, { meeting_id: 'MTG-007', tasks: [], questions: [{ question, to: PM }] });
    expect(await messages(`about ? 'question' AND responder_id = '${PM}'`)).toHaveLength(1);
    expect(await messages(`id = 'COM-MTG-007:confirm' AND responded_at IS NULL`)).toHaveLength(0);
  });
  test('13: a question about feedback keeps its own form', async () => {
    await standUp();
    await say('feedback_given', LEAD, { meeting_id: 'MTG-001', expected: 'Nothing else.', happened: 'It works very well.' });
    const [q] = await messages(`id LIKE 'COM-FB-%:questions'`);
    await expect(say('message_answered', LEAD, { request: q!.id })).rejects.toThrow('own answer');
  });
});

describe('meetings', () => {
  beforeEach(standUp);
  test('3: two people who both ask for a meeting get one', async () => {
    await plan([OWNER, FRONTEND], 'Name of the error field', { duration_minutes: 10 });
    const asked = await messages(`id LIKE '%:message:%'`);
    await Promise.all(asked.map((m) => handleInput(ctx, { kind: 'message_answered', user: m.responder_id, request: m.id, text: 'We need a meeting', meeting: true } as any)));
    const [p, ...more] = await open();
    expect(more).toHaveLength(0);
    for (const user of [OWNER, FRONTEND]) await say('proposal_response', user, { response: 'accept', proposal: p.target });
    expect(await count(ctx, `simulated_record WHERE system = 'calendar'`)).toBe(1);
  });
  test('5: a failed message does not lose the first of two topics', async () => {
    await plan([LEAD, OWNER, FRONTEND]);
    breakOnce(':joined:');
    const second = () => plan([OWNER, LEAD, ARCHITECT], 'Settle the retry rule of the provider', {}, 'MTG-001', 6);
    await expect(second()).rejects.toThrow('chat is down');
    await second();
    await second(); // The job runs again after a failure of a later step.
    const found = await open();
    expect(found).toHaveLength(1);
    expect([...found[0].people].sort()).toEqual([LEAD, ARCHITECT, OWNER, FRONTEND].sort());
    expect(await count(ctx, `execution_event WHERE type = 'follow_up_identified' AND evidence LIKE 'Settle the retry rule of the provider%'`)).toBe(1);
  });
  test('11: a short question that became a meeting does not hide a forgotten one', async () => {
    await ctx.db.q(`UPDATE execution_event SET new_state = 'test' WHERE type = 'follow_up_identified'`).catch(() => undefined);
    const before = await count(ctx, `execution_event WHERE type = 'follow_up_identified' AND new_state IS NULL`);
    await plan([OWNER, FRONTEND], 'Name of the error field', { duration_minutes: 10 });
    await say('message_answered', OWNER, { request: (await messages(`id LIKE '%:message:${OWNER}'`))[0]!.id, meeting: true });
    const [p] = await open();
    for (const user of [OWNER, FRONTEND]) await say('proposal_response', user, { response: 'accept', proposal: p.target });
    await plan([LEAD, ARCHITECT, DEV], 'Choose the storage of the uploads', {}, 'MTG-001', 6);
    at('11T12:00');
    const found = (await findAnomalies(ctx)).find((a) => a.kind === 'Follow-up meeting not scheduled');
    expect(found?.detail).toContain(`needed ${before + 2} follow-ups, and 1 is settled`);
  });
});

test('4: the words of a confidential meeting stay out of the calendar, the dashboard, MCP and the backlog', async () => {
  await assigned();
  await ctx.db.q('UPDATE meeting SET confidential = true');
  const SECRET = 'Purple giraffe acquisition';
  await plan([LEAD, OWNER], `${SECRET} plan`, {}, 'MTG-002');
  await ctx.db.q(`UPDATE decision SET statement = $1`, [SECRET]);
  const [p] = await open();
  for (const user of [LEAD, OWNER]) await say('proposal_response', user, { response: 'accept', proposal: p.target, text: SECRET });
  const outside = await ctx.db.q(`SELECT body FROM simulated_record WHERE system IN ('calendar', 'drive', 'github', 'fibery')`);
  expect(outside.length).toBeGreaterThan(0);
  expect(JSON.stringify(outside)).not.toContain('giraffe');
  for (const view of ['overview', 'report', 'communication', 'dependencies', 'chronology', 'latency', 'workspace', 'kpis', 'events'] as const) expect(await dashboardPage(ctx, view, new URLSearchParams({ task: id })), view).not.toContain('giraffe');
  for (const [name, args] of [['get_task_chain', { task_id: id }], ['get_chronology', { task_id: id }], ['find_anomalies', {}]] as const) expect(JSON.stringify(await TOOLS.find((t) => t.name === name)!.run(ctx, args as any)), name).not.toContain('giraffe');
  expect(await count(ctx, `communication_event WHERE body LIKE '%giraffe%'`)).toBeGreaterThan(0); // The people themselves can read it.
});
test('4: a confidential topic never joins the meeting of other people', async () => {
  await standUp();
  await plan([LEAD, OWNER, ARCHITECT]);
  await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at, confidential) SELECT 'MTG-900', team_id, 'x', 'x', starts_at, true FROM meeting LIMIT 1`);
  await plan([LEAD, OWNER], 'Settle the retry rule', {}, 'MTG-900', 0);
  expect(await open()).toHaveLength(2);
});
