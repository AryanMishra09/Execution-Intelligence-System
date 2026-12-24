import { afterEach, expect, test, vi } from 'vitest';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { agentCost, kpis } from '../../agents/observability/reporting.ts';
import { proposeRetention } from '../../agents/orchestration/retention.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { taskIdFor } from '../../agents/project-management/agent.ts';
import { googleCalendar } from '../../integrations/google-workspace/calendar.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import type { Simulation } from '../../src/setup.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** One test for each defect of the second review that could come back. See docs/day2/03-review.md. */
let ctx: Context;
let id: string;
afterEach(async () => { vi.unstubAllGlobals(); await dispose(ctx); });
const [PM, LEAD, REVIEWER, OWNER, OTHER, THIRD] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-05', 'USR-06'];
const full = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, `about ${p}`]));
const at = (time: string) => ctx.clock.moveTo(new Date(`${time}:00+05:30`));
const drain = async () => { while (await work(ctx)); };
async function until(time: string) {
  const end = new Date(`${time}:00+05:30`);
  for (let next = await nextJobAt(ctx); next && next <= end; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(end);
}
const say = async (kind: string, user: string, more: object = {}) => { await handleInput(ctx, { kind, user, task_id: id, text: 'x', ...more } as any); await drain(); };
const row = async () => (await ctx.db.q('SELECT status, owner_id FROM task WHERE id = $1', [id]))[0]!;
const kinds = async (target: string) => (await findAnomalies(ctx)).filter((a) => a.taskId === target).map((a) => a.kind);
const kpi = async (n: number) => (await kpis(ctx)).find((k) => k.id === n)!;

async function drafts(simulation?: Simulation) {
  ctx = await testContext(simulation);
  at('2027-01-04T15:36');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await drain();
  id = taskIdFor(await findAction(ctx, 'MTG-002-A2'));
}
const confirm = (details: object = {}, action = id.slice(4)) => say('extraction_confirmed', LEAD, { meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] });
async function assigned() { await drafts(); await confirm(); }
async function accepted() { await assigned(); await say('task_acknowledged', OWNER); }
/** Replaces the model for one reply. */
const reply = (user: string, triage: object, text = 'x') => {
  ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false, ...triage }, model: 'stub' }) };
  return say('chat_reply', user, { text });
};

test('an answer about a deletion cannot decide another approval', async () => {
  await drafts();
  const [open] = await ctx.db.q(`SELECT id FROM approval WHERE action = 'create_and_assign_task'`);
  await expect(say('deletion_answered', PM, { approval_id: open!.id, accepted: true })).rejects.toThrow('not an open request to delete');
  expect(await count(ctx, 'approval WHERE decision IS NOT NULL')).toBe(0);
  await confirm();
  expect((await row()).status).toBe('assigned');
});
test('old transcripts lead to one request and one message, and a rejection is final', async () => {
  await drafts();
  for (const day of ['03', '04', '05']) { at(`2027-05-${day}T10:00`); await proposeRetention(ctx); }
  const open = await ctx.db.q(`SELECT id FROM approval WHERE action = 'delete_stored_data'`);
  expect(open).toHaveLength(1);
  expect(await count(ctx, `communication_event WHERE responder_id = '${PM}' AND body LIKE '%delete their text%'`)).toBe(1);
  await say('deletion_answered', PM, { approval_id: open[0]!.id, accepted: false });
  expect(await proposeRetention(ctx)).toBeUndefined();
  expect(await count(ctx, `transcript WHERE content LIKE '[Deleted%'`)).toBe(0);
});
test('a new handoff replaces the open one, and only running work can be handed over', async () => {
  await assigned();
  await expect(say('handoff_started', OWNER, { to: OTHER, package: full })).rejects.toThrow('assigned cannot be handed over');
  await say('task_acknowledged', OWNER);
  await say('handoff_started', OWNER, { to: OTHER, package: full });
  await expect(say('handoff_started', OWNER, { to: OTHER, package: full })).rejects.toThrow('still open');
  await say('handoff_started', OWNER, { to: THIRD, package: full });
  expect(await count(ctx, `communication_event WHERE responder_id = '${OTHER}' AND body LIKE '%do not need to answer%'`)).toBe(1);
  await expect(say('handoff_answered', OTHER, { accepted: true })).rejects.toThrow('no open handoff');
  await say('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001' });
  await say('validation_result', REVIEWER, { result: 'accepted' });
  await expect(say('handoff_answered', THIRD, { accepted: true })).rejects.toThrow('no open handoff');
  await until('2027-01-05T12:00');
  expect(await kinds(id)).toEqual([]);
  expect(await count(ctx, `communication_event WHERE id LIKE '%HOF%:reminder'`)).toBe(0);
  expect(await row()).toEqual({ status: 'closed', owner_id: OWNER });
});
test('a task detail with a wrong value stops before the task platform is changed', async () => {
  await drafts();
  await confirm({ priority: 'urgent', due: '2027-01-05' });
  expect((await row()).status).toBe('draft');
  expect(await count(ctx, `simulated_record WHERE system = 'fibery' AND body->>'status' = 'assigned'`)).toBe(0);
  expect(await count(ctx, `communication_event WHERE responder_id = '${LEAD}' AND body LIKE '%priority, due%'`)).toBe(1);
  at('2027-01-04T15:40');
  await confirm();
  expect((await row()).status).toBe('assigned');
});
test('a confirmation cannot touch the actions of another meeting', async () => {
  await drafts();
  await expect(confirm({}, 'MTG-001-A1')).rejects.toThrow('no open action MTG-001-A1');
  expect(await count(ctx, 'approval WHERE decision IS NOT NULL')).toBe(0);
});
test('a transcript whose job was lost is processed when it arrives again', async () => {
  ctx = await testContext();
  const real = ctx.db.q.bind(ctx.db);
  let fail = true;
  ctx.db.q = ((sql: string, params: any) => { if (fail && sql.startsWith('INSERT INTO job')) { fail = false; return Promise.reject(new Error('connection lost')); } return real(sql, params); }) as typeof ctx.db.q;
  const deliver = () => handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' });
  await expect(deliver()).rejects.toThrow('connection lost');
  await deliver();
  await drain();
  expect(await count(ctx, 'transcript_report')).toBe(1);
});
test('a reply is kept when the model is not available, and read later', async () => {
  await assigned();
  let calls = 0;
  ctx.ports.ai = { complete: async () => { if (++calls === 1) throw new Error('503'); return { output: { acknowledges: true, blocker: null, resolves_dependency: false, resumes_work: false }, model: 'stub' }; } };
  await say('chat_reply', OWNER, { text: 'I take it' });
  expect((await row()).status).toBe('assigned');
  await until('2027-01-04T15:50');
  expect((await row()).status).toBe('acknowledged');
});
test('a credential in a reply reaches neither the model nor the database', async () => {
  await accepted();
  let seen = '';
  ctx.ports.ai = { complete: async (p: any) => { seen = p.user; return { output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false }, model: 'stub' }; } };
  await say('chat_reply', OWNER, { text: 'the password: hunter22 and card 4111 1111 1111 1111 123' });
  expect(seen).toContain('[credential removed]');
  for (const where of ['execution_event WHERE evidence', 'task WHERE details::text', 'job WHERE payload::text', 'communication_event WHERE body']) for (const secret of ['hunter22', '4111 1111']) expect(await count(ctx, `${where} LIKE '%${secret}%'`), where).toBe(0);
  expect(seen).not.toMatch(/hunter22|4111 1111/);
});
test('a refused message does not count as an answer', async () => {
  await assigned();
  await expect(say('validation_result', OWNER, { result: 'accepted' })).rejects.toThrow('Only');
  const answered = () => count(ctx, `communication_event WHERE id LIKE '%:assigned' AND responded_at IS NOT NULL`);
  expect(await answered()).toBe(0);
  await say('task_acknowledged', OWNER);
  expect(await answered()).toBe(1);
});
test('submitting work without a separate acknowledgement also accepts the task', async () => {
  await assigned();
  await say('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001' });
  expect((await row()).status).toBe('in_validation');
  expect(await count(ctx, `execution_event WHERE task_id = '${id}' AND type = 'task_acknowledged'`)).toBe(1);
});
test('times are measured for each handoff and each blocker', async () => {
  await accepted();
  at('2027-01-04T16:00'); await say('handoff_started', OWNER, { to: OTHER, package: full });
  at('2027-01-04T16:10'); await say('handoff_answered', OTHER, { accepted: false });
  at('2027-01-05T12:00'); await say('handoff_started', OWNER, { to: OTHER, package: full });
  at('2027-01-05T12:10'); await say('handoff_answered', OTHER, { accepted: true });
  expect(await kpi(11)).toMatchObject({ value: 10, cases: 1 });
  at('2027-01-05T13:00'); await reply(OTHER, { blocker: { description: 'A', needed_from: 'Ananya Iyer' } });
  at('2027-01-05T13:20'); await reply(OTHER, { blocker: { description: 'B', needed_from: 'Farah Khan' } });
  at('2027-01-05T13:30'); await reply(REVIEWER, { resolves_dependency: true });
  expect(await kpi(12)).toMatchObject({ value: 30, cases: 1 });
});
test('the time to detect a missing transcript is right at the end of a working day', async () => {
  ctx = await testContext({ failures: Array(9).fill('not ready') });
  at('2027-01-04T18:55');
  await handleInput(ctx, { kind: 'meeting_completed', meeting_id: 'MTG-008' });
  await until('2027-01-04T19:12');
  expect((await kpi(14)).value).toBe(0);
});
test('a late review is a finding about the reviewer, and a closed task has no findings', async () => {
  await accepted();
  await reply(OWNER, { blocker: { description: 'keys', needed_from: 'Rohan Desai' } });
  await say('deliverable_submitted', OWNER, { document: 'SPEC-PAY-001' });
  await until('2027-01-05T18:00');
  expect(await kinds(id)).toEqual(['Review overdue']);
  expect((await agentCost(ctx)).remindersSent).toBe(1);
  await say('validation_result', REVIEWER, { result: 'accepted' });
  await reply('USR-02', { resolves_dependency: true }); // An open dependency would keep the task open.
  await until('2027-01-06T12:00');
  expect(await kinds(id)).toEqual([]);
  expect(await count(ctx, `communication_event WHERE task_id = '${id}' AND id LIKE '%:overdue%'`)).toBe(0);
});
test('a task that waits for another task is not blamed for the delay', async () => {
  await accepted();
  const [waiting] = await ctx.db.q('SELECT task_id FROM dependency WHERE needs_task_id = $1', [id]);
  const [draft] = await ctx.db.q('SELECT owner_id FROM task WHERE id = $1', [waiting!.task_id]);
  await confirm({ title: 'Review it', owner: draft!.owner_id, reviewer: LEAD, due: '2027-01-05T12:00:00+05:30' }, waiting!.task_id.slice(4));
  await until('2027-01-05T12:30');
  expect(await kinds(waiting!.task_id)).toContain('Late because of a dependency');
  expect(await kinds(waiting!.task_id)).not.toContain('Missing deliverable');
  expect(await count(ctx, `execution_event WHERE task_id = '${waiting!.task_id}' AND evidence LIKE '%does not belong to the task owner%'`)).toBe(1);
});
test('after rework the chain shows the newest result, and the rework can be late too', async () => {
  await accepted();
  await say('deliverable_submitted', OWNER, { document: 'draft-1' });
  await say('validation_result', REVIEWER, { result: 'failed' });
  await until('2027-01-06T19:00');
  expect(await count(ctx, `communication_event WHERE task_id = '${id}' AND responder_id = '${OWNER}' AND id LIKE '%:overdue%'`)).toBe(1);
  await say('deliverable_submitted', OWNER, { document: 'draft-2' });
  await say('validation_result', REVIEWER, { result: 'accepted' });
  expect(await ctx.db.q('SELECT deliverable_url, validation_result FROM task_chain WHERE task_id = $1', [id])).toEqual([{ deliverable_url: 'draft-2', validation_result: 'accepted' }]);
});
test('a status that was changed in the task platform is taken over', async () => {
  await accepted();
  await ctx.db.q(`UPDATE simulated_record SET body = jsonb_set(body, '{status}', '"in_progress"') WHERE system = 'fibery' AND ref = (SELECT external_ref FROM task WHERE id = $1)`, [id]);
  await say('task_acknowledged', OWNER);
  expect((await row()).status).toBe('in_progress');
  expect(await count(ctx, `execution_event WHERE type = 'status_synchronised'`)).toBe(1);
});
test('an improvement cannot overwrite another one', async () => {
  ctx = await testContext();
  const tool = TOOLS.find((t) => t.name === 'propose_improvement')!;
  await tool.run(ctx, { id: 'IMP-1', level: 'skill', reason: 'first' });
  await expect(tool.run(ctx, { id: 'IMP-1', level: 'sop', reason: 'second' })).rejects.toThrow('already exists');
});
test('leave blocks the calendar, and a cancelled event is not reported as booked', async () => {
  ctx = await testContext();
  const calendar = googleCalendar(async () => 't', 'c', 'r');
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ items: [{ start: { date: '2027-01-04' }, end: { date: '2027-01-05' }, extendedProperties: { private: { people: LEAD } } }] })));
  expect((await calendar.busy(LEAD, '2027-01-04')).map((b) => b.to.getTime() - b.from.getTime())).toEqual([24 * 3_600_000]);
  vi.stubGlobal('fetch', async (_: string, init: RequestInit = {}) => (init.method === 'GET' ? new Response('{"status":"cancelled"}') : new Response('{}', { status: 409 })));
  await expect(calendar.createEvent('k', { title: 'T', description: '', from: new Date(), to: new Date(), attendees: [] })).rejects.toThrow('cancelled');
});

/** A task platform outside the database. When a step is undone in the database, the platform keeps what it received. */
function outsidePlatform() {
  const held: Record<string, unknown> = {};
  const { tasks } = ctx.ports;
  let broken = 0;
  ctx.ports.tasks = { ...tasks, update: async (_, fields) => { if (broken-- > 0) throw new Error('Fibery 503'); Object.assign(held, fields); }, read: async (ref) => ({ ...(await tasks.read(ref)), ...(held.status ? { status: held.status as string } : {}) }) };
  return { held, breakNext: () => { broken = 1; } };
}
/** Fails once, at the copy of this status in the database. */
function loseCopyOf(status: string) {
  const real = ctx.db.q;
  ctx.db.q = ((sql: string, params: any) => { if (sql.startsWith('UPDATE task SET status') && params[1] === status) { ctx.db.q = real; return Promise.reject(new Error('connection lost')); } return real.call(ctx.db, sql, params); }) as typeof ctx.db.q;
}
test('a submission that stopped half-way is complete after it is sent again', async () => {
  await accepted();
  outsidePlatform();
  loseCopyOf('in_validation');
  await expect(say('deliverable_submitted', OWNER, { document: 'D' })).rejects.toThrow('connection lost');
  expect(await count(ctx, 'deliverable')).toBe(0);
  await say('deliverable_submitted', OWNER, { document: 'D' });
  expect((await row()).status).toBe('in_validation');
  expect(await count(ctx, `communication_event WHERE id LIKE '%:review' AND responder_id = '${REVIEWER}'`)).toBe(1);
  expect(await count(ctx, `job WHERE type = 'check_validation'`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'status_synchronised'`)).toBe(0);
  loseCopyOf('accepted');
  await expect(say('validation_result', REVIEWER, { result: 'accepted' })).rejects.toThrow('connection lost');
  await say('validation_result', REVIEWER, { result: 'accepted' });
  expect((await row()).status).toBe('closed');
  expect(await count(ctx, `dependency WHERE needs_task_id = '${id}' AND resolved_at IS NULL`)).toBe(0);
});
test('a task that a person closed in the platform is closed here with everything around it', async () => {
  await accepted();
  const { held } = outsidePlatform();
  await say('deliverable_submitted', OWNER, { document: 'D' });
  held.status = 'closed';
  await until('2027-01-06T12:00');
  expect((await row()).status).toBe('closed');
  expect(await kinds(id)).toEqual([]);
  expect(await count(ctx, `communication_event WHERE id LIKE 'COM-DLV%:reminder'`)).toBe(0);
  expect(await count(ctx, `dependency WHERE needs_task_id = '${id}' AND resolved_at IS NULL`)).toBe(0);
});
test('a blocker is not lost when the task platform fails once', async () => {
  await accepted();
  outsidePlatform().breakNext();
  await reply(OWNER, { blocker: { description: 'keys', needed_from: 'Rohan Desai' } });
  expect(await count(ctx, 'dependency WHERE needs_task_id IS NULL')).toBe(0);
  expect(await count(ctx, `audit_log WHERE outcome = 'failed' AND target_ref = '${id}'`)).toBe(1);
  await until('2027-01-04T15:50');
  expect((await row()).status).toBe('blocked');
  expect(await count(ctx, 'dependency WHERE needs_task_id IS NULL')).toBe(1);
  expect(await count(ctx, `communication_event WHERE id LIKE '%:notify:%'`)).toBe(1);
});
test('replies are read in their order, also when the first one has to be tried again', async () => {
  await accepted();
  let calls = 0;
  ctx.ports.ai = { complete: async (p: any) => { if (++calls === 1) throw new Error('503'); return { output: { acknowledges: false, resolves_dependency: false, ...(p.user.includes('FIRST') ? { blocker: { description: 'keys', needed_from: 'Rohan Desai' }, resumes_work: false } : { blocker: null, resolves_dependency: true, resumes_work: true }) }, model: 'stub' }; } };
  await handleInput(ctx, { kind: 'chat_reply', user: OWNER!, task_id: id, text: 'FIRST blocked' });
  await handleInput(ctx, { kind: 'chat_reply', user: LEAD!, task_id: id, text: 'SECOND solved' });
  await drain();
  await until('2027-01-04T16:00');
  expect((await ctx.db.q(`SELECT type FROM execution_event WHERE type IN ('dependency_raised','dependency_resolved') ORDER BY seq`)).map((e) => e.type)).toEqual(['dependency_raised', 'dependency_resolved']);
  expect(await count(ctx, `job WHERE type = 'read_reply' AND status = 'done'`)).toBe(2);
});
test('"OK?" does not answer a request, and a clear reply does', async () => {
  await assigned();
  const answered = () => count(ctx, `communication_event WHERE id LIKE '%:assigned' AND responded_at IS NOT NULL`);
  await reply(OWNER, {}, 'ok?');
  expect(await answered()).toBe(0);
  await reply(OWNER, { acknowledges: true }, 'I take it');
  expect(await answered()).toBe(1);
});
test('the same incomplete answer twice gets an answer twice', async () => {
  await drafts();
  for (const minute of ['40', '50']) { at(`2027-01-04T15:${minute}`); await confirm({ priority: 'urgent' }); }
  expect(await count(ctx, `communication_event WHERE type = 'clarification' AND body LIKE '%priority%'`)).toBe(2);
  await confirm({ acceptance_criteria: 'All failures listed' });
  expect((await row()).status).toBe('draft');
});
test('rework has one due check, counted from the newest failure', async () => {
  await accepted();
  for (const [submit, fail] of [['2027-01-05T10:00', '2027-01-05T18:00'], ['2027-01-05T18:30', '2027-01-06T17:55']]) {
    await until(submit!); await say('deliverable_submitted', OWNER, { document: 'D' });
    await until(fail!); await say('validation_result', REVIEWER, { result: 'failed' });
  }
  const overdue = () => count(ctx, `communication_event WHERE id LIKE '%:overdue:%' AND responder_id = '${OWNER}'`);
  await until('2027-01-06T18:30');
  expect(await overdue()).toBe(0);
  await until('2027-01-07T18:00');
  expect(await overdue()).toBe(1);
});
test('a report stays readable after its transcript was deleted, and stored reasons hold no credential', async () => {
  await drafts();
  at('2027-05-03T10:00');
  await say('deletion_answered', PM, { approval_id: await proposeRetention(ctx), accepted: true });
  const run = (name: string, args: object) => TOOLS.find((t) => t.name === name)!.run(ctx, args);
  expect(await run('get_transcript_report', { meeting_id: 'MTG-002' })).toHaveProperty('decisions');
  await run('propose_improvement', { id: 'IMP-9', level: 'skill', reason: 'password: hunter22' });
  expect(await count(ctx, `improvement_proposal WHERE reason LIKE '%hunter22%'`)).toBe(0);
});
