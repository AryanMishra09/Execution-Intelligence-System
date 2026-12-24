import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { proposeMeeting, send } from '../../agents/communication/agent.ts';
import { listen, startListening } from '../../agents/communication/moderation.ts';
import { searchDocuments } from '../../agents/documentation/search.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { measureRelease } from '../../agents/observability/improvement.ts';
import { watch } from '../../agents/observability/watch.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { platformFields, taskIdFor } from '../../agents/project-management/agent.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { isOneToOne } from '../../agents/meeting-intelligence/agent.ts';
import { googleDrive } from '../../integrations/google-workspace/drive.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { DOCUMENTS } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { iso } from '../../src/time.ts';
import { count, dispose, START, testContext } from '../helpers.ts';

/** What the second check of every section of the brief added (review 8). */
const [PM, LEAD, ARCHITECT, OWNER, QA, DEV, HELPER] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-06', 'USR-07', 'USR-08'] as const;
const full = Object.fromEntries(HANDOFF_PARTS.map((p) => [p, `about ${p}`]));
let ctx: Context;
let id: string;
const time = (t: string) => new Date(`2027-01-${t}:00+05:30`);
const at = (t: string) => ctx.clock.moveTo(time(t));
const input = (kind: string, more: object = {}) => handleInput(ctx, { kind, task_id: id, text: 'x', ...more } as any);
const task = async () => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]!;
const messages = (where: string) => ctx.db.q(`SELECT * FROM communication_event WHERE ${where} ORDER BY sent_at, id`);
const problems = async () => (await findAnomalies(ctx)).filter((a) => !a.expected);
const drain = async () => { while (await work(ctx)); };
async function until(t: string) {
  for (let next = await nextJobAt(ctx); next && next <= time(t); next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  at(t);
}
async function read(meeting: string) { await handleInput(ctx, { kind: 'transcript_available', meeting_id: meeting }); await drain(); }
async function assigned(details: object = {}, more: object = {}) {
  at('04T15:36');
  await read('MTG-002');
  const action = await findAction(ctx, 'MTG-002-A2');
  id = taskIdFor(action);
  await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }], ...more });
  await drain();
}
const accepted = async (details: object = {}) => { await assigned(details); await input('task_acknowledged', { user: OWNER }); };
const blocked = () => ctx.db.q(`INSERT INTO dependency (id, task_id, description, owner_id, raised_at) VALUES ('DEP-x', $1, 'the answer of SamplePay', $2, $3)`, [id, QA, ctx.clock.now()]);
beforeEach(async () => { ctx = await testContext(); });
afterEach(async () => { vi.unstubAllGlobals(); await dispose(ctx); });

describe('meetings and their records', () => {
  test('the headings of a report survive the way through the database', async () => {
    at('04T15:36');
    await read('MTG-003');
    const [d] = await ctx.db.q(`SELECT body FROM simulated_record WHERE system = 'drive'`);
    const text = JSON.stringify(d!.body);
    expect(text).toContain('Proposed by an AI agent and not approved');
    expect(text).not.toMatch(/\[object Object\]|undefined|### null/);
  });
  test('a one-to-one is not kept, and only its two people hear about it', async () => {
    const content = readProjectFile(transcriptFile('MTG-001')).replace('Meeting ID: MTG-001', 'Meeting ID: MTG-050').replace(/^Title: .*/m, 'Title: Salary of Karan').replace(/^Meeting type: .*/m, 'Meeting type: One-to-one').replace(/^Participants: .*/m, 'Participants: Rohan Desai (Technical Lead), Karan Malhotra (Backend Developer)');
    for (let i = 0; i < 2; i++) await handleInput(ctx, { kind: 'transcript_delivered', content, source_ref: 'x' });
    await drain();
    expect([await count(ctx, 'transcript'), await count(ctx, 'transcript_report')]).toEqual([0, 0]);
    expect((await ctx.db.q('SELECT title, classified_type FROM meeting'))[0]).toEqual({ title: 'One-to-one', classified_type: 'one_to_one' });
    expect((await messages('true')).map((m) => m.responder_id).sort()).toEqual([LEAD, OWNER]);
    expect(JSON.stringify([await ctx.db.q('SELECT * FROM execution_event'), await messages('true')])).not.toContain('Salary');
    at('06T11:00');
    expect(await problems()).toEqual([]);
  });
  test('a second document shows what the lead rejected, and the first one stays', async () => {
    at('04T15:36');
    await read('MTG-002');
    const [first] = await ctx.db.q(`SELECT id FROM decision WHERE id LIKE 'MTG-002-D%' ORDER BY id`);
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'Not the first one', meeting_id: 'MTG-002', tasks: [], rejected_decisions: [first!.id] });
    await drain();
    expect((await ctx.db.q('SELECT knowledge_state FROM decision WHERE id = $1', [first!.id]))[0]!.knowledge_state).toBe('rejected');
    const saved = (await ctx.db.q(`SELECT body FROM simulated_record WHERE system = 'drive'`)).map((r) => JSON.stringify(r.body));
    expect(saved).toHaveLength(2);
    expect(saved.filter((s) => s.includes('rejected'))).toHaveLength(1);
    const [change] = await ctx.db.q('SELECT proposal FROM document_change');
    expect(JSON.stringify(change?.proposal ?? {})).not.toContain(`"${first!.id}"`);
    await expect(handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'x', meeting_id: 'MTG-002', tasks: [], rejected_decisions: ['MTG-001-D1'] })).rejects.toThrow('no open decision');
  });
  test('the lead can give an owner to an action that nobody promised, or say that it is not needed', async () => {
    at('04T15:36');
    await read('MTG-006');
    const loose = await ctx.db.q(`SELECT id FROM action_item WHERE commitment <> 'firm' ORDER BY id`);
    expect(loose.length).toBeGreaterThan(1);
    const [take, drop] = loose.map((a) => a.id);
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'Karan takes it', meeting_id: 'MTG-006', tasks: [{ action_id: take, details: scenarioTask() }], dismissed_actions: [drop] });
    await drain();
    const [t] = await ctx.db.q('SELECT status, owner_id FROM task WHERE id = $1', [taskIdFor(take)]);
    expect(t).toEqual({ status: 'assigned', owner_id: OWNER });
    at('08T12:00');
    const open = (await problems()).filter((p) => p.kind === 'Action without an owner').map((p) => p.target);
    expect(open).toEqual(loose.map((a) => a.id).filter((a) => a !== take && a !== drop));
  });
  test('the search finds a report in Drive and says that it is not approved', async () => {
    at('04T15:36');
    await read('MTG-002');
    const found = await searchDocuments(ctx, 'SamplePay retry idempotency key', 40);
    expect(new Set(found.map((f) => f.state))).toEqual(new Set(['approved source', 'working document, not approved']));
  });
  test('the live search in Drive returns only documents of this run', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(decodeURIComponent(String(url))); return new Response(JSON.stringify(String(url).includes('/export') ? 'Retries wait' : { files: [{ id: 'a', name: 'Mine', appProperties: { key: 'run1:x' } }, { id: 'b', name: 'Other', appProperties: { key: 'run2:x' } }] })); });
    const found = await googleDrive(async () => 't', undefined, 'run1').search(['retry', "o'clock"]);
    expect(found.map((f) => f.title)).toEqual(['Mine']);
    expect(urls[0]).not.toContain("o'clock");
  });
  test('in an incident the assistant asks once for the severity', async () => {
    const lines = ['Payments fail for everybody since ten.', 'I look at the logs.', 'The provider answers with errors.'].map((text, i) => ({ timestamp: `00:0${i}:10`, speaker: 'Rohan Desai', text }));
    let heard = 0;
    ctx.ports.meet.captions = async () => ({ people: ['Rohan Desai', 'Karan Malhotra'], lines: lines.slice(0, heard), ended: false });
    ctx.ports.ai = { complete: async (p: any) => ({ model: 'fake', output: p.user.includes('new_lines') || /signals/.test(JSON.stringify(p.schema)) ? { topic: 't', open_points: [], signals: [] } : { type: 'incident', confidence: 'high', purpose: 'p', reason: 'r' } }) } as any;
    await startListening(ctx, 'INC-1', LEAD);
    for (heard = 1; heard <= 3; heard++) await listen(ctx, 'INC-1', heard);
    expect(await count(ctx, `audit_log WHERE action = 'speak_in_meeting' AND target_ref LIKE '%severity'`)).toBe(1);
  });
});

test('every event reaches the log as a complete record', async () => {
  const seen: any[] = [];
  ctx.log = (_line, record) => { seen.push(record); };
  await read('MTG-001');
  expect(seen.filter(Boolean).length).toBeGreaterThan(3);
  expect(seen.find((r) => r?.event_type === 'report_generated')).toMatchObject({ correlation_id: expect.any(String), mode: 'simulated', prompt_version: 'transcript-report@1.1.0' });
});

describe('follow-up meetings', () => {
  const [A, B] = ['Rohan Desai', 'Ananya Iyer'];
  const people = [A, B, 'Karan Malhotra'];
  const follow = (i: number, description: string, more: object = {}) => proposeMeeting(ctx, 'MTG-001', i, { description, required_participants: people, duration_minutes: 30, ...more });
  const proposals = () => ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event' AND NOT coalesce((payload->>'expired')::boolean, false) ORDER BY requested_at`);
  beforeEach(() => ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at) VALUES ('MTG-001','TEAM-01','T','T',$1)`, [START]));
  test('the same people with another subject get their own meeting', async () => {
    await follow(0, 'Ownership of payment retries');
    await follow(1, 'Design of the document upload');
    expect(await proposals()).toHaveLength(2);
    await follow(2, 'Who owns the payment retries');
    expect(await proposals()).toHaveLength(2);
  });
  test('a longer topic on the same subject moves the proposal to a slot that is long enough', async () => {
    await follow(0, 'Ownership of payment retries');
    await follow(1, 'Payment retries and their ownership in detail', { duration_minutes: 60 });
    const [p, ...others] = await proposals();
    expect(others).toEqual([]);
    expect([p!.payload.minutes, p!.payload.also.length]).toEqual([60, 1]);
  });
  test('a date that was named in the meeting is used, and a free text is not', async () => {
    await follow(0, 'Ownership of payment retries', { preferred_date: '2027-01-07' });
    await follow(1, 'Design of the document upload', { preferred_date: 'some day next week' });
    const days = (await proposals()).map((p) => iso(new Date(p.payload.from)).slice(0, 10));
    expect(days).toEqual(['2027-01-07', '2027-01-04']);
  });
});

describe('tasks', () => {
  test('the time to answer follows the priority of the task, and the message says it', async () => {
    await accepted();
    await send(ctx, { key: 'q', type: 'reporting', action: 'send_request', to: OWNER, taskId: id, expected: 'Answer', text: 'How far is it?' });
    await ctx.db.q(`UPDATE task SET priority = 'low' WHERE id = $1`, [id]);
    await send(ctx, { key: 'r', type: 'reporting', action: 'send_request', to: OWNER, taskId: id, expected: 'Answer', text: 'How far is it?' });
    const [q, r] = await messages(`id IN ('COM-q','COM-r')`);
    expect(q!.response_due_at < r!.response_due_at).toBe(true);
    expect(q!.body).toContain('Please answer by 2027-01-');
  });
  test('the person behind a request is stored', async () => {
    await accepted();
    await input('handoff_started', { user: OWNER, to: DEV, package: full });
    expect((await messages(`type = 'handoff' AND responder_id = '${DEV}'`))[0]!.asked_by).toBe(OWNER);
  });
  test('waiting for a promised date is no problem, and after the date it is', async () => {
    await accepted({ due: '2027-01-08T19:00:00+05:30' });
    await blocked();
    await expect(input('dependency_scheduled', { user: DEV, date: '2027-01-06T12:00:00+05:30' })).rejects.toThrow('no open dependency');
    await expect(input('dependency_scheduled', { user: QA, date: '2027-01-06' })).rejects.toThrow('time zone');
    await input('dependency_scheduled', { user: QA, date: '2027-01-06T12:00:00+05:30', text: 'They answer on Wednesday' });
    expect((await messages(`responder_id = '${OWNER}' AND body LIKE '%They answer on Wednesday%'`))).toHaveLength(1);
    await until('06T11:30');
    expect((await problems()).map((p) => p.kind)).not.toContain('Dependency overdue');
    expect(await messages(`id LIKE 'COM-DEP-x:overdue%'`)).toHaveLength(0);
    await until('06T12:05');
    expect((await problems()).map((p) => p.kind)).toContain('Dependency overdue');
    expect((await messages(`id LIKE 'COM-DEP-x:overdue%'`)).map((m) => m.responder_id).sort()).toEqual([OWNER, QA]);
  });
  test('accepted work with an open dependency stays open until the dependency is settled', async () => {
    await accepted();
    await blocked();
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await input('validation_result', { user: ARCHITECT, result: 'accepted' });
    expect((await task()).status).toBe('accepted');
    expect((await messages(`id LIKE '%:still-open'`))[0]).toMatchObject({ responder_id: LEAD, responded_at: null });
    ctx.ports.ai = { complete: async () => ({ model: 'fake', output: { acknowledges: false, blocker: null, resolves_dependency: true, resumes_work: false } }) } as any;
    await input('chat_reply', { user: LEAD, text: 'SamplePay has answered' });
    await drain();
    expect((await task()).status).toBe('closed');
  });
  test('the chain of a task lists every handoff and every submission', async () => {
    await accepted();
    for (const [from, to] of [[OWNER, DEV], [DEV, HELPER]] as const) { ctx.clock.moveTo(new Date(ctx.clock.now().getTime() + 60_000)); await input('handoff_started', { user: from, to, package: full }); await input('handoff_answered', { user: to, accepted: true }); }
    for (const result of ['failed', 'accepted']) { ctx.clock.moveTo(new Date(ctx.clock.now().getTime() + 60_000)); await input('deliverable_submitted', { user: HELPER, document: `SPEC-PAY-001, ${result}` }); await input('validation_result', { user: ARCHITECT, result }); }
    const [c] = await ctx.db.q('SELECT handoffs, deliverables FROM task_chain WHERE task_id = $1', [id]);
    expect([c!.handoffs.map((h: any) => h.to), c!.deliverables.map((d: any) => d.validation)]).toEqual([['Dev Bhatt', 'Nikhil Rao'], ['failed', 'accepted']]);
  });
  test('the page of a task links the report and a booked follow-up', async () => {
    await assigned();
    await ctx.db.q(`INSERT INTO approval (id, action, autonomy_level, payload, requested_at, decided_at, decided_by, decision) VALUES ('APR-z','create_calendar_event',3,$1,$2,$2,$3,'approved')`, [{ target: 'MTG-002-F1', source_meeting: 'MTG-002', title: 'Retry times', from: '2027-01-06T15:00:00+05:30', event_ref: 'cal-1' }, ctx.clock.now(), LEAD]);
    const { meetings } = await platformFields(ctx, await task()) as { meetings: string[] };
    expect(meetings[1]).toMatch(/^Meeting report: sim-document/);
    expect(meetings[2]).toContain('Follow-up booked: Retry times');
  });
  test('the Product Manager decides about the scope, and the lead about the date', async () => {
    await accepted();
    await input('change_requested', { user: OWNER, change: { scope: 'Only the table' } });
    await expect(input('change_answered', { user: LEAD, accepted: true })).rejects.toThrow('Only Meera Kulkarni');
    await input('change_answered', { user: PM, accepted: true, text: 'Agreed' });
    expect((await task()).details.scope).toBe('Only the table');
    expect((await messages(`responder_id = '${LEAD}' AND body LIKE '%Scope:%'`)).length).toBeGreaterThan(0);
  });
});

describe('what others change', () => {
  test('a document that a person changed on GitHub leads to a question to the owners of open work', async () => {
    await accepted();
    await watch(ctx);
    const real = ctx.ports.github.readFile;
    const { path } = DOCUMENTS['SPEC-PAY-001']!;
    ctx.ports.github.readFile = async (p) => `${await real(p)}${p === path ? '\nA new line.' : ''}`;
    await watch(ctx); await watch(ctx);
    const asked = await messages(`id LIKE '%:outside-change:%'`);
    expect(asked.map((m) => m.responder_id)).toEqual([OWNER]);
  });
  test('work with private data is escalated only after somebody agreed, and a no is respected', async () => {
    for (const yes of [true, false]) {
      await accepted({ context: 'privacy_risk' });
      await until('05T19:05');
      const outside = () => messages(`body LIKE 'Level 3%'`);
      expect(await outside()).toEqual([]);
      const open = await ctx.db.q(`SELECT id FROM approval WHERE action = 'escalate_sensitive' AND decision IS NULL`);
      expect(open).toHaveLength(1);
      await expect(input('escalation_answered', { user: DEV, approval_id: open[0]!.id, accepted: true })).rejects.toThrow('Only Rohan Desai');
      await handleInput(ctx, { kind: 'escalation_answered', user: LEAD, approval_id: open[0]!.id, accepted: yes });
      expect((await outside()).map((m) => m.responder_id)).toEqual(yes ? [PM, ARCHITECT] : []);
      await until('06T19:05');
      expect((await outside()).length).toBe(yes ? 2 : 0);
      if (yes) { await dispose(ctx); ctx = await testContext(); }
    }
  });
  test('a better version leads to a request to make it the default', async () => {
    await ctx.db.q(`INSERT INTO improvement_proposal (id, level, reason, status, from_version, to_version) VALUES ('IMP-1','skill','r','implemented','1.1.0','1.2.0')`);
    at('04T15:36');
    await read('MTG-002');
    await ctx.db.q(`INSERT INTO feedback (id, provided_by, capability, details, created_at, confirmed, prompt_version) VALUES ('FB-1','USR-01','c','{}',$1,true,'transcript-report@1.1.0')`, [ctx.clock.now()]);
    const [r] = await ctx.db.q('SELECT * FROM transcript_report');
    for (let i = 0; i < 5; i++) {
      await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at) VALUES ($1,'TEAM-01','T','T',$2)`, [`M-${i}`, START]);
      await ctx.db.q(`INSERT INTO transcript SELECT (jsonb_populate_record(t, jsonb_build_object('id', $1::text, 'meeting_id', $1::text, 'content_hash', $1::text))).* FROM transcript t WHERE id = $2`, [`M-${i}`, r!.transcript_id]);
      await ctx.db.q(`INSERT INTO transcript_report SELECT (jsonb_populate_record(t, jsonb_build_object('id', $1::text, 'transcript_id', $1::text, 'prompt_version', 'transcript-report@1.2.0'))).* FROM transcript_report t WHERE id = $2`, [`M-${i}`, r!.id]);
    }
    await measureRelease(ctx, 'IMP-1', 1);
    expect((await messages(`id LIKE '%:standard'`))[0]).toMatchObject({ responder_id: LEAD });
  });
});

/** What the check of these repairs found (review 9). */
describe('repairs of the repairs', () => {
  test.each(['one_to_one', '1-on-1', '1on1', '1-1', '1 to 1', '1:1', 'one–to–one', 'One-to-One'])('"%s" is a one-to-one', (type) => { expect(isOneToOne(type, 'Weekly', 3)).toBe(true); });
  test('a technical title is no one-to-one, and a title of two people is', () => {
    expect([isOneToOne('Technical discussion', 'One-to-one field mapping', 4), isOneToOne('Meeting', '1:1 Rohan and Karan', 2), isOneToOne('Stand-up', 'Release 11 plan', 2)]).toEqual([false, true, false]);
  });
  test('nobody but the person who was asked hears about a private matter or decides about it', async () => {
    await accepted({ context: 'privacy_risk' });
    await until('05T19:05');
    await until('08T19:00');
    for (let i = 0; i < 2; i++) await watch(ctx);
    const told = await messages(`body LIKE 'A decision is waiting for you: escalate sensitive%'`);
    expect(told.map((m) => m.responder_id)).toEqual([LEAD]);
    const [open] = await ctx.db.q(`SELECT id FROM approval WHERE action = 'escalate_sensitive'`);
    await expect(input('escalation_answered', { user: PM, approval_id: open!.id, accepted: true })).rejects.toThrow('Only Rohan Desai');
  });
  test('a dependency of an accepted task is asked about again', async () => {
    await accepted();
    await blocked();
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await input('validation_result', { user: ARCHITECT, result: 'accepted' });
    await until('08T19:00');
    const again = await messages(`id LIKE 'COM-DEP-x:overdue:accepted%'`);
    expect(again.map((m) => m.responder_id).sort()).toEqual([OWNER, QA]);
    expect((await problems()).map((p) => p.kind)).toContain('Dependency overdue');
    expect((await messages(`id LIKE 'COM-DEP-x:resolution::accepted%' OR id LIKE 'COM-DEP-x:resolution:accepted%'`)).length).toBeGreaterThan(0);
  });
  test('a document step that fails for good does not keep an accepted task open', async () => {
    const real = ctx.ports.github;
    ctx.ports.github = { ...real, readFile: async () => { throw new Error('GitHub is down'); } };
    at('04T15:36'); await read('MTG-002');
    const action = await findAction(ctx, 'MTG-002-A2'); id = taskIdFor(action);
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: scenarioTask() }] });
    await drain();
    await input('task_acknowledged', { user: OWNER });
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await input('validation_result', { user: ARCHITECT, result: 'accepted' });
    expect((await task()).status).toBe('accepted');
    await until('05T10:30');
    expect(await count(ctx, `job WHERE type = 'propose_document' AND status = 'dead_letter'`)).toBeGreaterThan(0);
    expect((await task()).status).toBe('closed');
  });
  test('a decision in an open pull request cannot be rejected, and after its end the tasks follow', async () => {
    await assigned();
    const [c] = await ctx.db.q(`SELECT id, proposal FROM document_change WHERE pull_request_url IS NOT NULL`);
    const d = c!.proposal.edits[0].decision_ids[0];
    const reject = () => handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'no', meeting_id: 'MTG-002', tasks: [], rejected_decisions: [d] } as any);
    await expect(reject()).rejects.toThrow('close');
    await ctx.db.q(`UPDATE document_change SET state = 'rejected' WHERE id = $1`, [c!.id]);
    await reject();
    const t = await task();
    expect(t.details.decision_ids).not.toContain(d);
    expect(t.decision_id).not.toBe(d);
    expect((await messages(`id LIKE '%:decision-rejected:%'`)).map((m) => m.responder_id)).toEqual([OWNER]);
  });
  test('a direct change of a document is noticed while a pull request for it is open', async () => {
    await accepted();
    await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{scope}', '"Follow PRD-ONB-001"') WHERE id = $1`, [id]);
    await watch(ctx);
    const real = ctx.ports.github.readFile;
    const { path } = DOCUMENTS['PRD-ONB-001']!;
    ctx.ports.github.readFile = async (p) => `${await real(p)}${p === path ? '\nA new line.' : ''}`;
    await watch(ctx);
    expect((await messages(`id LIKE '%:outside-change:%'`)).map((m) => m.responder_id)).toEqual([OWNER]);
  });
  test('a longer topic does not end a proposal that somebody has accepted, and it counts as settled', async () => {
    await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at) VALUES ('MTG-001','TEAM-01','T','T',$1), ('MTG-002','TEAM-01','T','T',$1)`, [START]);
    const follow = (meeting: string, description: string, minutes: number) => proposeMeeting(ctx, meeting, 0, { description, required_participants: ['Rohan Desai', 'Ananya Iyer', 'Karan Malhotra'], duration_minutes: minutes });
    await follow('MTG-001', 'Ownership of payment retries', 30);
    await handleInput(ctx, { kind: 'proposal_response', user: LEAD, response: 'accept', text: 'ok' } as any);
    await follow('MTG-002', 'Payment retries and their ownership in detail', 60);
    const open = await ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event'`);
    expect(open).toHaveLength(1);
    expect([open[0]!.payload.accepted, open[0]!.payload.expired, open[0]!.payload.also.length]).toEqual([[LEAD], undefined, 1]);
    at('08T18:00');
    expect((await problems()).filter((p) => p.kind === 'Follow-up meeting not scheduled').map((p) => p.target)).toEqual(['MTG-001']);
  });
  test('a failure of the task platform does not lose the event of a saved report', async () => {
    at('04T15:36');
    const real = ctx.ports.tasks;
    let failed = false;
    ctx.ports.tasks = { ...real, update: async (ref, fields) => { if (!failed && 'meetings' in fields && Object.keys(fields).length === 1) { failed = true; throw new Error('Fibery is down'); } return real.update(ref, fields); } };
    await read('MTG-002');
    await until('04T16:00');
    expect(failed).toBe(true);
    expect(await count(ctx, `execution_event WHERE type = 'working_document_saved'`)).toBe(1);
  });
  test('an action that was not needed and is taken later is needed again', async () => {
    at('04T10:05');
    await read('MTG-006');
    const [loose] = await ctx.db.q(`SELECT id FROM action_item WHERE commitment <> 'firm'`);
    expect(loose).toBeDefined();
    const confirm = (more: object) => handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'x', meeting_id: 'MTG-006', tasks: [], ...more } as any);
    await confirm({ dismissed_actions: [loose!.id] });
    await confirm({ tasks: [{ action_id: loose!.id, details: scenarioTask() }] });
    expect((await ctx.db.q('SELECT dismissed_at FROM action_item WHERE id = $1', [loose!.id]))[0]!.dismissed_at).toBeNull();
  });
});
