import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { proposeMeeting } from '../../agents/communication/agent.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { agentCost, kpis } from '../../agents/observability/reporting.ts';
import { watch } from '../../agents/observability/watch.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { refreshMeetingLinks, startWrite, taskIdFor } from '../../agents/project-management/agent.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { dashboardPage } from '../../observability/dashboards/dashboard.ts';
import type { Context } from '../../src/context.ts';
import { act, requestApproval } from '../../src/governance.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { organisation, userById } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { createService, sign } from '../../src/server.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** One test for each point of Review 12. */
const [LEAD, ARCHITECT, OWNER, FRONTEND, DEV] = ['USR-02', 'USR-03', 'USR-04', 'USR-05', 'USR-07'] as const;
const LONG = { due: '2027-01-20T19:00:00+05:30', milestones: [{ title: 'First draft', due: '2027-01-19T19:00:00+05:30' }] };
let ctx: Context;
let id: string;
const at = (t: string) => ctx.clock.moveTo(new Date(`2027-01-${t}:00+05:30`));
const drain = async () => { while (await work(ctx)); };
const onTask = async (kind: string, user: string, more: object = {}) => { await handleInput(ctx, { kind, user, text: 'x', task_id: id, ...more } as any); await drain(); };
const problems = async () => (await findAnomalies(ctx)).filter((a) => !a.expected);
async function accepted(details: object = {}) {
  at('04T15:36');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await drain();
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'x', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] } as any);
  await drain();
  await onTask('task_acknowledged', OWNER);
  expect((await ctx.db.q('SELECT status FROM task WHERE id = $1', [id]))[0]!.status).toBe('acknowledged');
}
beforeEach(async () => { ctx = await testContext(); });
afterEach(async () => { await dispose(ctx); });

describe('rules that had no test', () => {
  test('two updates that say nothing new are a finding, one is not', async () => {
    await accepted();
    ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false }, model: 'stub' }) };
    await onTask('chat_reply', OWNER, { text: 'Work is in progress' });
    expect((await problems()).map((a) => a.kind)).not.toContain('Updates without progress');
    await onTask('chat_reply', OWNER, { text: 'Almost complete' });
    expect((await problems()).map((a) => a.kind)).toContain('Updates without progress');
  });
  test('a decision becomes a finding only after its limit, and reaches a person who decides', async () => {
    await accepted(LONG);
    await requestApproval(ctx, 'project-management', 'change_task_scope', id, { change: { due: '2027-01-21T19:00:00+05:30' }, requested_by: OWNER });
    const decision = async () => (await findAnomalies(ctx)).find((a) => a.kind.startsWith('Decision pending') && a.taskId === id)!;
    expect(await decision()).toMatchObject({ kind: 'Decision pending', expected: true });
    at('08T17:00');
    expect(await decision()).toMatchObject({ kind: 'Decision pending too long', expected: false });
    await watch(ctx);
    expect(await count(ctx, `communication_event WHERE id LIKE 'COM-finding:Decision pending too long%' AND responder_id = '${LEAD}'`)).toBeGreaterThan(0);
  });
  test('a document that keeps its old text goes to the owner of the document', async () => {
    await accepted(LONG);
    const [change] = await ctx.db.q('SELECT document_id FROM document_change WHERE pull_request_url IS NOT NULL');
    const found = async (kind: string) => (await findAnomalies(ctx)).some((a) => a.kind === kind);
    expect(await found('Document not updated')).toBe(false);
    at('15T17:00');
    expect(await found('Document not updated')).toBe(true);
    await watch(ctx);
    const told = await ctx.db.q(`SELECT responder_id FROM communication_event WHERE id LIKE 'COM-finding:Document not updated%'`);
    expect(told.map((t) => t.responder_id)).toEqual([organisation.document_owners[change!.document_id]]);
  });
  test('work is slow only when three finished tasks of the same kind show the usual time', async () => {
    await accepted(LONG);
    const start = ctx.clock.now();
    const slow = async () => (await problems()).some((a) => a.kind === 'Slower than similar work' && a.taskId === id);
    const finish = async (n: number) => {
      await ctx.db.q(`INSERT INTO task (id, execution_id, title, category, status, meeting_id, owner_id, reviewer_id, due_at, priority, details) SELECT $1, execution_id, 'Old ' || $1, category, 'closed', meeting_id, owner_id, reviewer_id, due_at, priority, details FROM task WHERE id = $2`, [`OLD-${n}`, id]);
      await ctx.db.q(`INSERT INTO execution_event (id, execution_id, type, occurred_at, actor, source_system, task_id, correlation_id, status, mode) VALUES ($1,$2,'task_acknowledged',$3,'x','chat',$4,'c','ok','simulated')`, [`old-${n}`, ctx.executionId, start, `OLD-${n}`]);
      await ctx.db.q(`INSERT INTO deliverable (id, task_id, url, submitted_by, submitted_at) VALUES ($1,$2,'d','USR-04',$3)`, [`DEL-${n}`, `OLD-${n}`, new Date(start.getTime() + 60 * 60_000)]);
    };
    await finish(1); await finish(2);
    at('05T15:00');
    expect(await slow()).toBe(false);
    await finish(3);
    expect(await slow()).toBe(true);
  });
});

test('Fibery replaces the whole task page, so new meeting links are written together with the scope', async () => {
  await accepted();
  const pages: Record<string, unknown>[] = [];
  const real = ctx.ports.tasks.update;
  ctx.ports.tasks.update = (ref, fields) => { pages.push(fields); return real(ref, fields); };
  await refreshMeetingLinks(ctx, 'MTG-002');
  const { scope, acceptance_criteria } = scenarioTask();
  expect(pages).toContainEqual(expect.objectContaining({ scope, acceptance_criteria, meetings: expect.arrayContaining([expect.stringContaining('MTG-002')]) }));
});

describe('figures', () => {
  test('a date that was moved does not make late work punctual', async () => {
    await accepted();
    await onTask('change_requested', LEAD, { change: { due: '2027-01-07T19:00:00+05:30' } });
    at('06T12:00');
    await onTask('deliverable_submitted', OWNER, { document: 'd' });
    await onTask('validation_result', ARCHITECT, { result: 'accepted' });
    expect((await kpis(ctx)).find((k) => k.id === 9)).toMatchObject({ value: 0, cases: 1 });
  });
  test('every message that needs an answer counts as work for a person', async () => {
    await accepted();
    expect((await agentCost(ctx)).peopleAsked).toBe(await count(ctx, `communication_event WHERE expected_outcome <> 'None'`));
  });
  test('the figure of each person opens their messages, and every message opens its events', async () => {
    await accepted();
    const show = async (query: Record<string, string>) => String(await dashboardPage(ctx, 'communication', new URLSearchParams(query)));
    const rows = (html: string) => html.split('id="all"')[1]!.match(/<tr><td.*?<\/tr>/gs)!;
    const all = await show({}), one = await show({ person: OWNER });
    expect(all).toContain(`/communication?person=${OWNER}#all`);
    expect(rows(all)).toHaveLength(await count(ctx, 'communication_event'));
    expect(rows(one)).toHaveLength(await count(ctx, `communication_event WHERE responder_id = '${OWNER}'`));
    expect(rows(one).length).toBeLessThan(rows(all).length);
    for (const row of rows(all)) expect(row).toMatch(/\/events\?(task|meeting)=\w/);
  });
  test('a refused merge is in the events of its meeting, and the audit log opens from the figures', async () => {
    await accepted();
    const [change] = await ctx.db.q('SELECT pull_request_url AS ref FROM document_change WHERE pull_request_url IS NOT NULL');
    expect((await act(ctx, 'documentation', 'merge_pull_request', change!.ref, async () => 'never')).done).toBe(false);
    expect(await count(ctx, `execution_event WHERE type = 'action_queued_for_approval' AND evidence LIKE 'merge_pull_request%' AND meeting_id = 'MTG-002'`)).toBe(1);
    const html = String(await dashboardPage(ctx, 'kpis' as any, new URLSearchParams()));
    expect(html).toContain('id="audit"');
    expect(html).toContain('merge pull request');
  });
});

const messages = (where: string) => ctx.db.q(`SELECT * FROM communication_event WHERE ${where} ORDER BY sent_at, id`);
const row = async () => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]!;
const reply = (user: string, text: string, triage: object = {}) => {
  ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false, ...triage }, model: 'stub' }) };
  return onTask('chat_reply', user, { text });
};
async function until(t: string) {
  const end = new Date(`2027-01-${t}:00+05:30`);
  for (let next = await nextJobAt(ctx); next && next <= end; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(end);
}
/** The chat refuses the first message whose key contains this part. */
function breakOnce(part: string) {
  const real = ctx.ports.chat.send;
  let broken = true;
  ctx.ports.chat = { send: (key, to, text) => { if (broken && key.includes(part)) { broken = false; return Promise.reject(new Error('chat is down')); } return real(key, to, text); } };
}
const inPlatform = async (change: Record<string, unknown>) => ctx.ports.tasks.update((await row()).external_ref, change);
const pack = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, 'x']));

describe('requests that nobody has to answer any more', () => {
  test('finished work leaves no reminder about "Can you continue?" or about a question of the owner', async () => {
    await accepted();
    await reply(OWNER, 'I need the sandbox credentials from Ananya', { blocker: { description: 'Sandbox credentials', needed_from: 'Ananya Iyer' } });
    await reply(ARCHITECT, 'They are in the vault', { resolves_dependency: true });
    expect(await messages(`expected_outcome = 'Continue the task' AND responded_at IS NULL`)).toHaveLength(1);
    await reply(OWNER, 'Which of the two retry tables should I follow?');
    await onTask('deliverable_submitted', OWNER, { document: 'd' });
    expect(await messages(`expected_outcome = 'Continue the task' AND responded_at IS NULL`)).toHaveLength(0);
    await onTask('validation_result', ARCHITECT, { result: 'accepted' });
    for (const day of ['06', '07', '08', '11']) { at(`${day}T12:00`); await watch(ctx); at(`${day}T18:00`); await watch(ctx); }
    expect(await messages(`task_id = '${id}' AND id LIKE 'COM-finding:Clarification pending:COM-question:%'`)).toHaveLength(0);
    expect(await messages(`task_id = '${id}' AND id LIKE 'COM-finding:Clarification pending:%continue%'`)).toHaveLength(0);
  });
  test('an open question of the owner is still followed up while the work runs', async () => {
    await accepted(LONG);
    await reply(OWNER, 'Which of the two retry tables should I follow?');
    at('06T12:00'); await watch(ctx);
    expect(await messages(`id LIKE 'COM-finding:Clarification pending:COM-question:%'`)).toHaveLength(1);
  });
  test('nobody is escalated before the time that the reminder named', async () => {
    await accepted(LONG);
    await ctx.db.q(`UPDATE task SET priority = 'normal' WHERE id = $1`, [id]); // With a critical task, the hourly check hides the difference.
    await reply(OWNER, 'I need the sandbox credentials from Ananya', { blocker: { description: 'Sandbox credentials', needed_from: 'Ananya Iyer' } });
    await reply(ARCHITECT, 'They are in the vault', { resolves_dependency: true }); // The owner is asked whether the work can continue, and stays silent.
    for (const day of ['05', '06', '07', '08']) for (let h = 10; h < 19; h++) { at(`${day}T${h}:00`); await watch(ctx); }
    const [reminder] = await ctx.db.q(`SELECT response_due_at FROM communication_event WHERE responder_id = $1 AND body LIKE 'Reminder:%continue%' ORDER BY sent_at LIMIT 1`, [OWNER]);
    const [next] = await ctx.db.q(`SELECT sent_at FROM communication_event WHERE body LIKE 'Level 1:%' AND body LIKE '%continue%' ORDER BY sent_at LIMIT 1`);
    expect(next!.sent_at.getTime()).toBeGreaterThanOrEqual(reminder!.response_due_at.getTime());
  });
  test('the receiver of a withdrawn handoff is told, and the request is closed', async () => {
    await accepted();
    await onTask('handoff_started', OWNER, { to: FRONTEND, package: pack });
    await inPlatform({ owner: DEV });
    await onTask('chat_reply', LEAD, { text: 'Noted' });
    expect(await messages(`id LIKE 'COM-HOF-%:request' AND responded_at IS NULL`)).toHaveLength(0);
    expect(await messages(`id LIKE 'COM-HOF-%:withdrawn' AND responder_id = '${FRONTEND}'`)).toHaveLength(1);
  });
});

test('the lead answers a question of the owner with a normal message', async () => {
  await accepted();
  await reply(OWNER, 'Which of the two retry tables should I follow?');
  await reply(LEAD, 'The one from SamplePay');
  expect((await messages(`id LIKE 'COM-question:%:answer'`))[0]).toMatchObject({ responder_id: OWNER, body: expect.stringContaining('The one from SamplePay') });
  expect((await messages(`id LIKE 'COM-question:%' AND expected_outcome <> 'None'`))[0]!.responded_at).not.toBeNull();
});

test('a refused message over HTTP keeps what was found in the task platform', async () => {
  await accepted();
  await inPlatform({ status: 'accepted' });
  const service = createService(ctx, { webhook: 's' });
  await new Promise<void>((done) => service.listen(0, '127.0.0.1', done));
  try {
    const body = JSON.stringify({ kind: 'deliverable_submitted', user: FRONTEND, task_id: id, document: 'd', text: 'x' });
    const stamp = String(Date.now());
    const answer = await fetch(`http://127.0.0.1:${(service.address() as AddressInfo).port}/inputs`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-timestamp': stamp, 'x-signature': sign('s', stamp, body) } });
    expect(answer.status).toBe(422);
  } finally { await new Promise((done) => service.close(done)); }
  expect(await count(ctx, `execution_event WHERE type = 'status_synchronised' AND evidence LIKE 'Not taken over%'`)).toBe(1);
  expect((await messages(`id LIKE '%:status-kept:%'`)).length).toBeGreaterThan(0);
});

test('a write that nobody repeated is found after an hour, and not before', async () => {
  await accepted();
  breakOnce(`:assigned:${DEV}`);
  await expect(onTask('change_requested', LEAD, { change: { owner: DEV } })).rejects.toThrow('chat is down');
  expect((await row()).owner_id).toBe(OWNER);
  at('04T16:30'); await handleInput(ctx, { kind: 'chat_reply', user: LEAD, task_id: id, text: 'x' } as any);
  expect((await row()).owner_id).toBe(OWNER);
  at('04T17:00'); await handleInput(ctx, { kind: 'chat_reply', user: LEAD, task_id: id, text: 'x' } as any);
  expect(await row()).toMatchObject({ owner_id: DEV, status: 'assigned' });
});

test('a repeated proposal names the same time to everybody', async () => {
  at('04T10:12');
  await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at, consent_recorded) VALUES ('MTG-050','TEAM-01','T','T',$1,true)`, [ctx.clock.now()]);
  const plan = () => proposeMeeting(ctx, 'MTG-050', 0, { description: 'Settle the retry rule', required_participants: [LEAD, ARCHITECT, OWNER].map((p) => userById(p).name), duration_minutes: 30 });
  breakOnce(`:proposal:${OWNER}`);
  await expect(plan()).rejects.toThrow('chat is down');
  at('04T10:17');
  await plan();
  const delivered = await ctx.db.q(`SELECT body::text AS text FROM simulated_record WHERE system = 'chat' AND key LIKE 'MTG-050-F1:proposal:%'`);
  expect(delivered).toHaveLength(3);
  expect(new Set(delivered.map((d) => d.text.match(/Proposed: [^(]+/)![0])).size).toBe(1);
});

test('a meeting that a person asks for does not take the number of a follow-up', async () => {
  await accepted();
  await handleInput(ctx, { kind: 'meeting_requested', user: OWNER, meeting_id: 'MTG-002', text: 'Look at the vault together', people: [DEV] } as any);
  expect(await count(ctx, `execution_event WHERE type = 'meeting_proposed' AND evidence LIKE 'MTG-002-P%'`)).toBe(1);
  await proposeMeeting(ctx, 'MTG-002', 8, { description: 'Compare the invoices', required_participants: [LEAD, FRONTEND].map((p) => userById(p).name), duration_minutes: 30 });
  expect(await count(ctx, `execution_event WHERE type = 'meeting_proposed' AND evidence LIKE 'MTG-002-F9%'`)).toBe(1);
});

test('a person who gets a task a second time is reminded a second time', async () => {
  await accepted(LONG);
  await onTask('change_requested', LEAD, { change: { owner: DEV } });
  await until('05T10:30');
  const first = (await messages(`id LIKE 'COM-${id}:reminder:${DEV}%'`)).length;
  expect(first).toBe(1);
  await onTask('change_requested', LEAD, { change: { owner: FRONTEND } });
  at('05T10:40');
  await onTask('change_requested', LEAD, { change: { owner: DEV } });
  await until('06T12:00');
  expect(await messages(`id LIKE 'COM-${id}:reminder:${DEV}%'`)).toHaveLength(2);
  expect((await messages(`id LIKE 'COM-${id}:escalation:${DEV}%'`)).length).toBeGreaterThan(0);
});

test('a dismissed task is not offered to its owner when its dependency ends', async () => {
  await accepted();
  const [draft] = await ctx.db.q(`SELECT id, action_item_id FROM task WHERE meeting_id = 'MTG-002' AND status = 'draft' ORDER BY id LIMIT 1`);
  await ctx.db.q(`UPDATE task SET owner_id = '${DEV}' WHERE id = $1`, [draft!.id]);
  await ctx.db.q(`INSERT INTO dependency (id, task_id, needs_task_id, description, raised_at) VALUES ('DEP-y', $1, $2, 'x', $3)`, [draft!.id, id, ctx.clock.now()]);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'Not needed', meeting_id: 'MTG-002', tasks: [], dismissed_actions: [draft!.action_item_id] } as any);
  await drain();
  await onTask('deliverable_submitted', OWNER, { document: 'd' });
  await onTask('validation_result', ARCHITECT, { result: 'accepted' });
  expect(await messages(`id LIKE '%:ready:%'`)).toHaveLength(0);
});

describe('the repairs of these repairs', () => {
  const answers = () => messages(`id LIKE 'COM-question:%:answer'`);
  const openQuestions = () => messages(`id LIKE 'COM-question:%' AND expected_outcome <> 'None' AND responded_at IS NULL`);
  test('a question back, a short "OK" and a message for two open questions are no answers', async () => {
    await accepted();
    await reply(OWNER, 'Which of the two retry tables should I follow?');
    await reply(LEAD, 'OK, thanks');
    await reply(LEAD, 'Could you tell me which two tables you mean?');
    expect(await answers()).toHaveLength(0);
    expect((await messages(`id LIKE '%:thread:%'`))[0]).toMatchObject({ responder_id: OWNER, body: expect.stringContaining('stays open') });
    at('04T15:50');
    await reply(OWNER, 'And who gives me access to the vault?');
    at('04T15:55');
    await reply(LEAD, 'The one from SamplePay');
    expect(await answers()).toHaveLength(0);
    expect(await openQuestions()).toHaveLength(2);
    expect((await messages(`id LIKE '%:thread:%' AND responder_id = '${LEAD}'`))[0]!.body).toContain('2 open questions');
  });
  test('what the lead wrote before the question is not its answer', async () => {
    await accepted();
    ctx.ports.ai = { complete: async () => ({ output: { acknowledges: false, blocker: null, resolves_dependency: false, resumes_work: false }, model: 'stub' }) };
    await handleInput(ctx, { kind: 'chat_reply', user: LEAD, task_id: id, text: 'Please remember the demo on Friday' } as any);
    await handleInput(ctx, { kind: 'chat_reply', user: OWNER, task_id: id, text: 'Which of the two retry tables should I follow?' } as any);
    at('04T15:40');
    await drain();
    expect(await openQuestions()).toHaveLength(1);
    expect(await answers()).toHaveLength(0);
  });
  test('an acceptance that stopped half-way goes back to the review, and the reviewer can repeat it', async () => {
    await accepted(LONG);
    await onTask('deliverable_submitted', OWNER, { document: 'd', text: 'All 14 tests passed', test_evidence: '14 of 14 tests passed in CI' });
    breakOnce(':verify');
    const accept = () => onTask('validation_result', ARCHITECT, { result: 'accepted' });
    if ((await row()).category === 'engineering') await expect(accept()).rejects.toThrow('chat is down');
    else { await startWrite(ctx, id); await inPlatform({ status: 'closed' }); }
    expect((await row()).status).toBe('in_validation');
    at('04T17:30');
    await accept();
    expect(await count(ctx, `validation WHERE result = 'accepted'`)).toBe(1);
    expect(await count(ctx, `execution_event WHERE type = 'task_accepted' AND task_id = '${id}'`)).toBe(1);
  });
  test('the receiver of an open handoff who becomes the owner gets one message, and either answer accepts the task', async () => {
    await accepted();
    await onTask('handoff_started', OWNER, { to: FRONTEND, package: pack });
    await onTask('change_requested', LEAD, { change: { owner: FRONTEND } });
    expect(await messages(`id LIKE 'COM-HOF-%:withdrawn'`)).toHaveLength(0);
    await onTask('handoff_answered', FRONTEND, { accepted: true });
    expect(await row()).toMatchObject({ owner_id: FRONTEND, status: 'acknowledged' });
    expect(await messages(`task_id = '${id}' AND responder_id = '${FRONTEND}' AND expected_outcome <> 'None' AND responded_at IS NULL`)).toHaveLength(0);
  });
  test('a repeated request with another date gets that date', async () => {
    await accepted();
    const ask = (date: string) => handleInput(ctx, { kind: 'meeting_requested', user: OWNER, meeting_id: 'MTG-002', text: 'Look at the vault together', people: [DEV], date } as any);
    breakOnce(':proposal:');
    await expect(ask('2027-01-07')).rejects.toThrow('chat is down');
    await ask('2027-01-11');
    expect(await count(ctx, `approval WHERE payload->>'target' LIKE 'MTG-002-P%' AND payload->>'from' LIKE '2027-01-11%'`)).toBe(1);
  });
  test('a missed milestone is named by its number in the audit log', async () => {
    await accepted({ due: '2027-01-20T19:00:00+05:30', milestones: [{ title: 'Secret partner agreed', due: '2027-01-05T12:00:00+05:30' }] });
    at('06T12:00'); await watch(ctx);
    expect(await count(ctx, `audit_log WHERE target_ref LIKE 'finding:Milestone missed:%'`)).toBeGreaterThan(0);
    expect(await count(ctx, `audit_log WHERE target_ref LIKE '%Secret partner%'`)).toBe(0);
  });
  test('nobody is reminded about a question of a former owner', async () => {
    await accepted(LONG);
    await reply(OWNER, 'Which of the two retry tables should I follow?');
    await onTask('change_requested', LEAD, { change: { owner: LEAD } });
    at('06T12:00'); await watch(ctx);
    expect(await messages(`id LIKE 'COM-finding:Clarification pending:COM-question:%'`)).toHaveLength(0);
  });
  test('a former owner is not asked again for an update', async () => {
    await accepted(LONG);
    await reply(OWNER, 'Work is in progress');
    expect(await messages(`expected_outcome = 'Give a specific update'`)).toHaveLength(1);
    const asked = async () => (await problems()).filter((a) => a.kind === 'Clarification pending' && a.detail.includes('specific update'));
    at('04T17:55');
    expect(await asked()).toHaveLength(1);
    await onTask('change_requested', LEAD, { change: { owner: DEV } });
    at('07T12:00');
    expect(await asked()).toHaveLength(0);
  });
  test.each(['Which two tables?', 'Do you mean the tables in SPEC-ONB-002?', 'Can we talk about it tomorrow?', 'Let me check, I will tell you this afternoon', '👍'])('"%s" does not close the question, and the real answer still arrives', async (text) => {
    await accepted();
    await reply(OWNER, 'Which of the two retry tables should I follow?');
    await reply(LEAD, text);
    expect((await messages(`id LIKE 'COM-question:%' AND expected_outcome <> 'None'`))[0]!.responded_at).toBeNull();
    at('04T15:50');
    await reply(LEAD, 'The one from SamplePay');
    expect((await messages(`id LIKE 'COM-question:%:answer'`))[0]).toMatchObject({ responder_id: OWNER, body: expect.stringContaining('The one from SamplePay') });
  });
});
