import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { proposeMeeting } from '../../agents/communication/agent.ts';
import { bottlenecks, findAnomalies } from '../../agents/observability/anomalies.ts';
import { latencies } from '../../agents/observability/agent.ts';
import { watch } from '../../agents/observability/watch.ts';
import { documentFor, searchDocuments } from '../../agents/documentation/search.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { platformFields, taskIdFor, wrongFields } from '../../agents/project-management/agent.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { iso } from '../../src/time.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** What the check of every section of the brief added. */
const [PM, LEAD, ARCHITECT, OWNER, FRONT, QA, DEV] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-05', 'USR-06', 'USR-07'];
const full = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, `about ${p}`]));
let ctx: Context;
let id: string;
const at = (time: string) => ctx.clock.moveTo(new Date(`2027-01-${time}:00+05:30`));
const input = (kind: string, more: object = {}) => handleInput(ctx, { kind, task_id: id, text: 'x', ...more } as any);
const task = async () => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]!;
const kinds = async () => (await findAnomalies(ctx)).filter((a) => a.taskId === id && !a.expected).map((a) => a.kind);
async function until(time: string) {
  const end = new Date(`2027-01-${time}:00+05:30`);
  for (let next = await nextJobAt(ctx); next && next <= end; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(end);
}
async function assigned(details: object = {}) {
  at('04T15:36');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  while (await work(ctx));
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] });
  while (await work(ctx));
}
beforeEach(async () => { ctx = await testContext(); });
afterEach(() => dispose(ctx));

describe('a change of a commitment', () => {
  test('the date moves only when the lead agrees, and the old check does nothing', async () => {
    await assigned();
    await input('task_acknowledged', { user: OWNER });
    await input('change_requested', { user: OWNER, change: { due: '2027-01-06T19:00:00+05:30' }, text: 'SamplePay answers tomorrow' });
    expect(iso((await task()).due_at)).toBe('2027-01-05T19:00:00+05:30');
    await expect(input('change_answered', { user: OWNER, accepted: true })).rejects.toThrow('Only Rohan Desai');
    await expect(input('change_requested', { user: OWNER, change: { scope: 'less' } })).rejects.toThrow('still waits');
    await input('change_answered', { user: LEAD, accepted: true, text: 'Agreed' });
    expect(iso((await task()).due_at)).toBe('2027-01-06T19:00:00+05:30');
    expect(iso(new Date((await ctx.ports.tasks.read((await task()).external_ref)).due!))).toBe('2027-01-06T19:00:00+05:30');
    // The owner of the waiting review and the reviewer rely on the date, so they are told.
    expect(await count(ctx, `communication_event WHERE responder_id = '${ARCHITECT}' AND body LIKE '%Due date:%'`)).toBe(1);
    await until('05T19:00');
    expect(await count(ctx, `execution_event WHERE evidence LIKE 'Overdue%'`)).toBe(0);
    await until('06T19:00');
    expect(await count(ctx, `execution_event WHERE evidence LIKE 'Overdue%'`)).toBe(1);
  });
  test('a refused change changes nothing, and the past or a stranger is refused', async () => {
    await assigned();
    await expect(input('change_requested', { user: OWNER, change: { due: '2027-01-04T10:00:00+05:30' } })).rejects.toThrow('future');
    await expect(input('change_requested', { user: DEV, change: { scope: 'more' } })).rejects.toThrow('Only the owner of the task');
    await input('change_requested', { user: OWNER, change: { scope: 'Only the table' } });
    await expect(input('change_answered', { user: LEAD, accepted: false })).rejects.toThrow('Only'); // Scope belongs to the Product Manager.
    await input('change_answered', { user: PM, accepted: false, text: 'We need all of it' });
    expect((await task()).details.scope).toBe(scenarioTask().scope);
    expect(await count(ctx, `execution_event WHERE type = 'task_changed'`)).toBe(0);
  });
  test('the lead can name another owner, who has to accept and gets an own reminder', async () => {
    await assigned();
    await expect(input('change_requested', { user: OWNER, change: { owner: DEV } })).rejects.toThrow('handoff');
    await expect(input('change_requested', { user: LEAD, change: { owner: ARCHITECT } })).rejects.toThrow('cannot be the reviewer');
    at('04T15:50');
    await input('change_requested', { user: LEAD, change: { owner: DEV }, text: 'Karan is ill' });
    expect([(await task()).owner_id, (await task()).status]).toEqual([DEV, 'assigned']);
    await until('04T16:15'); // The check for the first owner would be at 16:06.
    expect(await count(ctx, `execution_event WHERE type = 'reminder_sent'`)).toBe(0);
    await until('04T16:20');
    expect(await count(ctx, `communication_event WHERE responder_id = '${DEV}' AND body LIKE 'Reminder:%'`)).toBe(1);
    await input('task_acknowledged', { user: DEV });
    expect((await task()).status).toBe('acknowledged');
  });
  test('a change made by a person in the task platform is taken over', async () => {
    await assigned();
    const { external_ref: ref } = await task();
    await ctx.ports.tasks.update(ref, { owner: DEV, due: '2027-01-07T12:00:00+05:30' });
    await input('task_acknowledged', { user: DEV });
    expect([(await task()).owner_id, iso((await task()).due_at)]).toEqual([DEV, '2027-01-07T12:00:00+05:30']);
    await ctx.ports.tasks.update(ref, { owner: ARCHITECT }); // The reviewer cannot become the owner.
    await input('deliverable_submitted', { user: DEV, document: 'SPEC-PAY-001' });
    expect((await task()).owner_id).toBe(DEV);
  });
});

describe('what the regular check finds', () => {
  test('work that was accepted and never started, then no word, then nothing to look at', async () => {
    await assigned({ due: '2027-01-20T19:00:00+05:30', milestones: [{ title: 'First draft', due: '2027-01-19T19:00:00+05:30' }] });
    await input('task_acknowledged', { user: OWNER });
    expect(await kinds()).toEqual([]);
    at('05T11:00');
    expect(await kinds()).toEqual(['Accepted but not started']);
    await watch(ctx); await watch(ctx);
    expect(await count(ctx, `execution_event WHERE type = 'anomaly_found' AND evidence LIKE 'Accepted but not started%'`)).toBe(1);
    expect(await count(ctx, `communication_event WHERE id LIKE 'COM-finding:Accepted%' AND responder_id = '${OWNER}'`)).toBe(1);
    await ctx.db.q(`UPDATE task SET status = 'in_progress' WHERE id = $1`, [id]);
    expect(await kinds()).toEqual([]); // A critical task may be silent for one working day.
    at('05T16:00');
    expect(await kinds()).toEqual(['No update']);
    await ctx.db.q(`INSERT INTO execution_event (id, execution_id, type, occurred_at, actor, source_system, task_id, correlation_id, status, mode) VALUES ('e1',$1,'progress_reported',$2,'Karan Malhotra','chat',$3,'c','ok','simulated')`, [ctx.executionId, ctx.clock.now(), id]);
    expect(await kinds()).toEqual([]);
    at('08T17:00');
    expect(await kinds()).toEqual(['No update', 'Progress without a work product']);
  });
  test('a date at risk reaches the owner, the lead and the person they wait for', async () => {
    await assigned();
    await ctx.db.q(`INSERT INTO dependency (id, task_id, description, owner_id, raised_at) VALUES ('DEP-x', $1, 'the answer of SamplePay', '${QA}', $2)`, [id, new Date('2027-01-05T16:45:00+05:30')]);
    await input('task_acknowledged', { user: OWNER });
    at('05T17:30');
    expect(await kinds()).toContain('Deadline at risk');
    await watch(ctx);
    const told = await ctx.db.q(`SELECT responder_id FROM communication_event WHERE id LIKE 'COM-finding:Deadline%' ORDER BY 1`);
    expect(told.map((t) => t.responder_id)).toEqual([LEAD, OWNER, QA]);
  });
  test('two moves of the date and two failed reviews are findings', async () => {
    await assigned();
    await input('task_acknowledged', { user: OWNER });
    for (const day of ['07', '08']) await input('change_requested', { user: LEAD, change: { due: `2027-01-${day}T19:00:00+05:30` } });
    expect(await kinds()).toEqual(['Completion date moves repeatedly']);
    for (let i = 0; i < 2; i++) { await input('deliverable_submitted', { user: OWNER, document: 'd' }); await input('validation_result', { user: ARCHITECT, result: 'failed' }); }
    expect(await kinds()).toContain('Repeated validation failure');
  });
  test('late work after a change of scope is counted separately', async () => {
    await assigned();
    await input('change_requested', { user: PM, change: { scope: 'Also the refunds' } });
    at('05T19:30');
    expect(await kinds()).toEqual(expect.arrayContaining(['Late after a change of scope']));
    expect(await kinds()).not.toContain('Missing deliverable');
  });
  test('a finding that went away and came back is reported again', async () => {
    await assigned({ due: '2027-01-20T19:00:00+05:30', milestones: [{ title: 'First draft', due: '2027-01-19T19:00:00+05:30' }] });
    at('04T16:30'); await watch(ctx);
    await ctx.db.q(`UPDATE task SET status = 'acknowledged' WHERE id = $1`, [id]); await watch(ctx);
    await ctx.db.q(`UPDATE task SET status = 'assigned' WHERE id = $1`, [id]); at('04T17:30'); await watch(ctx);
    expect(await count(ctx, `execution_event WHERE type = 'anomaly_found' AND evidence LIKE 'Not acknowledged%'`)).toBe(2);
  });
  test('open questions, an unbooked follow-up and a missing transcript', async () => {
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' });
    while (await work(ctx));
    await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at, consent_recorded) VALUES ('MTG-090','TEAM-01','T','T',$1,true)`, [ctx.clock.now()]);
    at('08T12:00');
    expect((await findAnomalies(ctx)).map((a) => a.kind)).toEqual(expect.arrayContaining(['Questions from a meeting still open', 'Follow-up meeting not scheduled', 'Meeting not processed']));
  });
  test('a handoff without an answer reaches the lead and the sender after the reminder', async () => {
    await assigned();
    await input('task_acknowledged', { user: OWNER });
    await input('handoff_started', { user: OWNER, to: FRONT, package: full });
    await until('05T12:00');
    expect(await count(ctx, `communication_event WHERE id LIKE 'COM-HOF-%:escalation' AND responder_id = '${LEAD}'`)).toBe(1);
    expect(await count(ctx, `communication_event WHERE id LIKE 'COM-HOF-%:sender' AND responder_id = '${OWNER}'`)).toBe(1);
  });
  test('recurring bottlenecks name causes and roles, and no person', async () => {
    await assigned();
    for (const [n, hours] of [['1', '12:00'], ['2', '13:00']]) await ctx.db.q(`INSERT INTO dependency (id, task_id, description, owner_id, raised_at, resolved_at) VALUES ('DEP-' || $1, $2, 'x', '${QA}', $3, $4)`, [n, id, new Date('2027-01-05T11:00:00+05:30'), new Date(`2027-01-05T${hours}:00+05:30`)]);
    const found = await bottlenecks(ctx);
    expect(found).toContainEqual({ cause: 'A blocker', role: 'QA Engineer', times: 2, minutes: 180 });
    expect(JSON.stringify(found)).not.toMatch(/Rohan|Karan|Ananya/);
  });
});

test('seven kinds of delay are measured for one task', async () => {
  await assigned();
  at('04T15:50'); await input('task_acknowledged', { user: OWNER });
  await input('handoff_started', { user: OWNER, to: DEV, package: full });
  at('04T16:00'); await input('handoff_answered', { user: DEV, accepted: true });
  at('05T11:00'); await input('deliverable_submitted', { user: DEV, document: 'SPEC-PAY-001' });
  at('05T12:00'); await input('validation_result', { user: ARCHITECT, result: 'accepted' });
  const found = Object.fromEntries((await latencies(ctx, id)).map((l) => [l.metric, l.minutes]));
  expect(found).toMatchObject({ acknowledgement: 14, handoff: 10, execution: 250, validation: 60, approval: 0 });
});

describe('meetings', () => {
  const ask = (index: number, people: string[], minutes = 30) => proposeMeeting(ctx, 'MTG-001', index, { description: `Topic ${index}`, required_participants: people, duration_minutes: minutes });
  const TEAM = ['Karan Malhotra', 'Rohan Desai', 'Ananya Iyer'];
  const say = (user: string, response: string, more: object = {}) => handleInput(ctx, { kind: 'proposal_response', user, response, text: response, ...more } as any);
  beforeEach(async () => { await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' }); await ctx.db.q(`DELETE FROM job`); });
  test('two people who need the same colleagues get one meeting', async () => {
    await ask(0, TEAM); await ask(1, TEAM.slice(0, 2));
    expect(await count(ctx, `approval WHERE action = 'create_calendar_event'`)).toBe(1);
    for (const user of [LEAD, ARCHITECT, OWNER]) await say(user, 'accept');
    while (await work(ctx));
    const [event] = await ctx.db.q(`SELECT body FROM simulated_record WHERE system = 'calendar'`);
    expect(event!.body.description).toContain('Topic 1 (from MTG-001)');
    expect(event!.body.description).toContain('Expected outcome:');
  });
  test('ten minutes between two people become a message', async () => {
    await ask(0, TEAM.slice(0, 2), 10);
    expect(await count(ctx, 'approval')).toBe(0);
    expect(await count(ctx, `communication_event WHERE expected_outcome = 'Settle it by message'`)).toBe(2);
  });
  test('a suggested time is used, and it cannot be in the past', async () => {
    await ask(0, TEAM);
    await expect(say(LEAD, 'reject', { suggested: '2027-01-03T10:00:00+05:30' })).rejects.toThrow('future');
    await say(LEAD, 'reject', { suggested: '2027-01-06T12:00:00+05:30' });
    const [next] = await ctx.db.q(`SELECT payload FROM approval WHERE decision IS NULL`);
    expect(iso(new Date(next!.payload.from))).toBe('2027-01-06T12:00:00+05:30');
  });
  test('a private word in a running meeting is not written down', async () => {
    const ai = ctx.ports.ai;
    ctx.ports.ai = { complete: async (p) => (p.id === 'meeting-classification' ? { model: 'm', output: { type: 'stand_up', confidence: 'high', purpose: 'p', reason: 'r' } } : p.id === 'live-context' ? { model: 'm', output: { topic: 't', open_points: [], signals: [{ timestamp: '00:00:24', kind: 'private_matter', summary: 'her family', for_person: 'Priya Nair', handled: false }] } } : ai.complete(p)) };
    await handleInput(ctx, { kind: 'meeting_started', user: LEAD, meeting_id: 'MTG-001' });
    ctx.clock.moveTo(new Date(ctx.clock.now().getTime() + 60_000));
    await ctx.db.q(`UPDATE live_meeting SET heard = 0`);
    await work(ctx);
    expect(await count(ctx, `moderation_note WHERE summary LIKE '%family%' OR text LIKE '%family%'`)).toBe(0);
    expect(await count(ctx, `execution_event WHERE evidence LIKE '%family%'`)).toBe(0);
    expect(await count(ctx, `communication_event WHERE id LIKE 'COM-NOTE-%' AND responder_id = '${FRONT}'`)).toBe(1);
  });
});

describe('knowledge', () => {
  test('the library is searched, and a requirement without a document name finds its document', async () => {
    const [first] = await searchDocuments(ctx, 'who retries a failed payment');
    expect(first!.document).toMatch(/PRD-ONB-001|SPEC-PAY-001/);
    expect(await documentFor(ctx, 'The backend retries a failed payment, not the provider', 'PRD-')).toBe('PRD-ONB-001');
    expect((await searchDocuments(ctx, 'escalation level after a missing acknowledgement')).some((s) => s.document.startsWith('SOP-'))).toBe(true);
  });
  test('a meeting without a firm action still reaches the lead', async () => {
    const ai = ctx.ports.ai;
    ctx.ports.ai = { complete: async (p) => { const r = await ai.complete(p); return { ...r, output: { ...r.output, action_items: r.output.action_items.filter((a: any) => a.commitment !== 'firm'), dependencies: [], follow_up_meetings: [], documentation_impact: [{ destination: 'new_sop', document: null, section: null, change: 'Describe who looks after the test cards', citations: r.output.unresolved_questions[0].citations }] } }; } };
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-006' });
    while (await work(ctx));
    const [asked] = await ctx.db.q(`SELECT body FROM communication_event WHERE id = 'COM-MTG-006:confirm'`);
    expect(asked!.body).toContain('no owner or no firm promise');
    expect(asked!.body).toContain('look after'.slice(0, 4));
  });
  test('an outside client can draft a task, and an earlier confirmation does not cover it', async () => {
    await assigned();
    const tool = TOOLS.find((t) => t.name === 'create_draft_task')!;
    const made: any = await tool.run(ctx, { meeting_id: 'MTG-002', title: 'Tell the support team', owner: 'Dev Bhatt' });
    expect(await tool.run(ctx, { meeting_id: 'MTG-002', title: 'tell the support team', owner: 'Dev Bhatt' })).toEqual({ ...made, created: false });
    expect(await count(ctx, `approval WHERE action = 'create_and_assign_task' AND decision IS NULL AND payload->'covers' ? '${made.task_id}'`)).toBe(1);
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: made.task_id.slice(4), details: { ...scenarioTask(), title: 'Tell the support team', owner: DEV } }] });
    while (await work(ctx));
    expect(await count(ctx, `task WHERE id = '${made.task_id}' AND status = 'assigned'`)).toBe(1);
  });
  test('the page of a task carries every field, the work and the result of the review', async () => {
    await assigned({ out_of_scope: 'Refunds', required_inputs: ['The answer of SamplePay'], contributors: [DEV], start_date: '2027-01-04' });
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await input('validation_result', { user: ARCHITECT, result: 'accepted', text: 'All covered' });
    const page = JSON.stringify(await platformFields(ctx, await task()));
    for (const part of ['Refunds', 'The answer of SamplePay', 'SPEC-PAY-001', 'accepted by Ananya Iyer. All covered', 'MTG-002']) expect(page).toContain(part);
    expect(wrongFields({ ...scenarioTask(), contributors: ['nobody'], start_date: '2027-02-01', context: 'party' }, new Date('2027-01-09T10:00:00+05:30')).sort()).toEqual(['context', 'contributors', 'due', 'start_date']);
  });
});
void PM;
