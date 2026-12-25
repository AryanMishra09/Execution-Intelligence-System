import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { proposeMeeting } from '../../agents/communication/agent.ts';
import { ask, CONTRACTS } from '../../agents/communication/contracts.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { watch } from '../../agents/observability/watch.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { proposeRetention } from '../../agents/orchestration/retention.ts';
import { missingFields, platformFields, taskIdFor, wrongFields } from '../../agents/project-management/agent.ts';
import { HANDOFF_PARTS } from '../../agents/project-management/handoff.ts';
import { hasTestEvidence } from '../../agents/project-management/progress.ts';
import { googleCalendar } from '../../integrations/google-workspace/calendar.ts';
import type { Context } from '../../src/context.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { DOCUMENTS } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { count, dispose, testContext } from '../helpers.ts';

/** The rules that were only written in the SOPs before. */
const [PM, LEAD, ARCHITECT, OWNER, QA, DEV] = ['USR-01', 'USR-02', 'USR-03', 'USR-04', 'USR-06', 'USR-07'] as const;
const ENGINEERING = { category: 'engineering', problem_statement: 'p', estimated_effort: 'one day', dependencies: 'none', validation_requirements: 'Pay with a test card that fails once' };
let ctx: Context;
let id: string;
const time = (t: string) => new Date(`2027-01-${t}:00+05:30`);
const at = (t: string) => ctx.clock.moveTo(time(t));
const input = (kind: string, more: object = {}) => handleInput(ctx, { kind, task_id: id, text: 'x', ...more } as any);
const task = async () => (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]!;
const messages = (where: string) => ctx.db.q(`SELECT id, responder_id, type, body, sent_at FROM communication_event WHERE ${where} ORDER BY sent_at, responder_id`);
const levels = async () => (await ctx.db.q(`SELECT evidence, stakeholder FROM execution_event WHERE type = 'escalation_sent' ORDER BY seq`)).map((e) => `${e.evidence.match(/level (\d)/)[1]} ${e.stakeholder}`);
async function until(t: string) {
  for (let next = await nextJobAt(ctx); next && next <= time(t); next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  at(t);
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
const accepted = async (details: object = {}) => { await assigned(details); await input('task_acknowledged', { user: OWNER }); };
beforeEach(async () => { ctx = await testContext(); });
afterEach(async () => { vi.unstubAllGlobals(); await dispose(ctx); });

describe('escalation', () => {
  test('the Product Manager is told one full limit after the lead, and an answer stops it', async () => {
    await assigned(); // Critical: limit 30 minutes, level 1 after 15 more, level 2 after 30 more.
    await until('04T16:22');
    expect(await levels()).toEqual(['1 USR-02']);
    await until('04T17:30');
    expect(await levels()).toEqual(['1 USR-02', '2 USR-01']);
    const [told] = await messages(`responder_id = '${PM}' AND body LIKE 'Level 2%'`);
    expect(told!.sent_at).toEqual(time('04T16:51'));
    expect(told!.body).toContain('Karan Malhotra has not accepted it');
  });
  test('nobody else is told after the owner has answered', async () => {
    await assigned();
    await until('04T16:25');
    await input('task_acknowledged', { user: OWNER });
    await until('05T10:30');
    expect(await levels()).toEqual(['1 USR-02']);
  });
  test('a new owner starts at level 0 again', async () => {
    await assigned();
    await until('04T16:25');
    await input('change_requested', { user: LEAD, change: { owner: DEV }, text: 'Karan is ill' });
    await until('04T17:00');
    expect(await levels()).toEqual(['1 USR-02']);
  });
  test('an incident goes to the Product Manager and the Architect at the first missed limit, once', async () => {
    await assigned({ context: 'incident', reviewer: QA });
    await until('04T17:30');
    expect(await levels()).toEqual(['3 USR-01', '1 USR-02']);
    expect((await messages(`body LIKE 'Level 3%'`)).map((m) => [m.responder_id, m.sent_at])).toEqual([[PM, time('04T16:06')], [ARCHITECT, time('04T16:06')]]);
  });
  test('a blocker in work with a payment risk is told at once', async () => {
    await accepted({ context: 'payment_risk' });
    ctx.ports.ai = { complete: async () => ({ model: 'test', output: { acknowledges: false, blocker: { description: 'the sandbox is down', needed_from: 'Farah Sheikh' }, resolves_dependency: false, resumes_work: false } }) };
    await input('chat_reply', { user: OWNER, text: 'The sandbox is down' });
    await work(ctx);
    expect((await messages(`body LIKE 'Level 3%'`)).map((m) => m.responder_id)).toEqual([PM, ARCHITECT]);
    await until('04T19:00'); // The limit passes as well. Nobody is told twice.
    expect((await messages(`body LIKE 'Level 3%'`))).toHaveLength(2);
  });
  test('a late review goes to the lead and then to the Product Manager', async () => {
    await accepted();
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await until('05T19:00');
    expect(await levels()).toEqual(['1 USR-02', '2 USR-01']);
    expect((await messages(`body LIKE 'Level 1%'`))[0]!.body).toContain('Ananya Iyer has not reviewed');
  });
  test('late work reaches the Product Manager, and a moved date stops it', async () => {
    await accepted();
    await until('05T19:00');
    expect(await levels()).toEqual([]);
    await until('06T11:30');
    expect(await levels()).toEqual(['2 USR-01']);
    await dispose(ctx); ctx = await testContext();
    await accepted();
    await until('05T19:00');
    await input('change_requested', { user: LEAD, change: { due: '2027-01-07T19:00:00+05:30' } });
    await until('06T12:00');
    expect(await levels()).toEqual([]);
  });
});

describe('milestones', () => {
  const long = { due: '2027-01-20T19:00:00+05:30' };
  const milestones = [{ title: 'Failure table', due: '2027-01-08T19:00:00+05:30' }, { title: 'Review copy', due: '2027-01-14T19:00:00+05:30' }];
  test('a larger assignment stays a draft without them, and wrong ones are named', async () => {
    const now = time('04T15:00');
    expect(missingFields({ ...scenarioTask(), ...long }, now)).toEqual(['milestones']);
    expect(missingFields(scenarioTask(), now)).toEqual([]);
    for (const wrong of [[{ title: '', due: milestones[0]!.due }], [{ title: 'x', due: '2027-01-08' }], [{ title: 'x', due: '2027-01-21T10:00:00+05:30' }], [milestones[0]!, milestones[0]!]]) expect(wrongFields({ ...scenarioTask(), ...long, milestones: wrong }, now)).toEqual(['milestones']);
    await assigned(long);
    expect((await task()).status).toBe('draft');
    expect(await messages(`body LIKE '%milestones%'`)).toHaveLength(1);
  });
  test('a missed milestone is reported once, and a reached one is not', async () => {
    await accepted({ ...long, milestones });
    at('07T12:00');
    await expect(input('milestone_reached', { user: DEV, milestone: 'Failure table' })).rejects.toThrow('Only Karan Malhotra');
    await expect(input('milestone_reached', { user: OWNER, milestone: 'Something' })).rejects.toThrow('It has: Failure table, Review copy');
    await input('milestone_reached', { user: OWNER, milestone: 'Failure table', text: 'It is in SPEC-PAY-001' });
    expect((await platformFields(ctx, await task())).milestones).toEqual(['Failure table, due 2027-01-08T19:00, reached 2027-01-07T12:00', 'Review copy, due 2027-01-14T19:00']);
    at('15T10:30');
    await watch(ctx); await watch(ctx);
    expect((await findAnomalies(ctx)).filter((a) => a.kind === 'Milestone missed').map((a) => a.target)).toEqual([expect.stringMatching(new RegExp(`^${id}:M\\d$`))]);
    expect((await messages(`id LIKE 'COM-finding:Milestone%'`)).map((m) => m.responder_id)).toEqual([LEAD, OWNER]);
  });
});

describe('cancelling a meeting', () => {
  const TEAM = ['Karan Malhotra', 'Rohan Desai', 'Ananya Iyer']; // The first one is the organiser.
  const target = 'MTG-001-F1';
  const booked = async () => (await ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event' ORDER BY requested_at, id`)).map((r) => r.payload);
  const drain = async () => { while (await work(ctx)); };
  const cancel = (user: string, more: object = {}) => handleInput(ctx, { kind: 'meeting_cancelled', user, proposal: target, text: 'The question is settled', ...more } as any);
  beforeEach(async () => {
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' });
    await ctx.db.q('DELETE FROM job'); await ctx.db.q('DELETE FROM approval');
    await proposeMeeting(ctx, 'MTG-001', 0, { description: 'Retry rules', required_participants: TEAM, duration_minutes: 30 });
  });
  const everyoneAccepts = async () => { for (const user of [OWNER, LEAD, ARCHITECT]) await handleInput(ctx, { kind: 'proposal_response', user, response: 'accept', text: 'ok' }); await drain(); };
  test('the organiser cancels: the time is free again, and everybody is told once', async () => {
    await everyoneAccepts();
    const [p] = await booked();
    const day = p.from.slice(0, 10);
    expect(p.event_ref).toMatch(/^sim-calendar-event/);
    const before = (await ctx.ports.calendar.busy(OWNER, day)).length;
    await expect(cancel(LEAD)).rejects.toThrow('Only Karan Malhotra can cancel');
    await cancel(OWNER); await cancel(OWNER); await drain();
    expect((await ctx.ports.calendar.busy(OWNER, day)).length).toBe(before - 1);
    expect(await messages(`id LIKE '%:cancelled:%'`)).toHaveLength(3);
    expect(await count(ctx, `execution_event WHERE type = 'meeting_cancelled' AND new_state = 'cancelled'`)).toBe(1);
    expect(await count(ctx, `audit_log WHERE action = 'cancel_calendar_event' AND autonomy_level = 3 AND outcome = 'done' AND approval_id IS NOT NULL`)).toBe(1);
  });
  test('a participant asks for another time, and a new proposal starts', async () => {
    await everyoneAccepts();
    await expect(cancel(QA, { reschedule: true })).rejects.toThrow('Only a participant');
    await cancel(LEAD, { reschedule: true, suggested: '2027-01-06T11:00:00+05:30' }); await drain();
    const fresh = (await booked()).find((p) => p.target === `${target}-R2`);
    expect([fresh.from, fresh.accepted, fresh.event_ref, fresh.cancel]).toEqual(['2027-01-06T11:00:00+05:30', [], undefined, undefined]);
    await everyoneAccepts();
    expect((await booked()).filter((p) => p.event_ref && !p.cancelled).map((p) => p.target)).toEqual([`${target}-R2`]);
  });
  test('an event whose reply was lost is found and cancelled too', async () => {
    const real = ctx.ports.calendar.createEvent;
    ctx.ports.calendar.createEvent = async (...a) => { await real(...a); throw new Error('the reply was lost'); };
    await everyoneAccepts();
    await cancel(OWNER); await drain();
    expect(await count(ctx, `simulated_record WHERE system = 'calendar' AND NOT body ? 'cancelled'`)).toBe(0);
    expect(await count(ctx, `execution_event WHERE type = 'meeting_scheduled'`)).toBe(0);
  });
  test('a topic that joined the meeting moves with it', async () => {
    await ctx.db.q(`UPDATE approval SET payload = payload || '{"also":["Error texts (from MTG-006)"]}' WHERE payload->>'target' = $1`, [target]);
    await everyoneAccepts();
    await cancel(LEAD, { reschedule: true }); await drain();
    expect(await count(ctx, `approval WHERE payload->>'target' = '${target}-R2' AND payload->'also' ? 'Error texts (from MTG-006)'`)).toBe(1);
  });
  test('a proposal can be withdrawn, and a meeting that has started cannot be cancelled', async () => {
    await cancel(OWNER); await drain();
    await handleInput(ctx, { kind: 'proposal_response', user: LEAD, response: 'accept', text: 'ok' });
    expect((await booked())[0]!.accepted).toEqual([]);
    await expect(cancel(OWNER, { proposal: 'MTG-001-F9' })).rejects.toThrow('not a planned meeting');
    await dispose(ctx); ctx = await testContext();
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-001' }); await ctx.db.q('DELETE FROM job'); await ctx.db.q('DELETE FROM approval');
    await proposeMeeting(ctx, 'MTG-001', 0, { description: 'Retry rules', required_participants: TEAM, duration_minutes: 30 });
    await everyoneAccepts();
    at('08T12:00');
    await expect(cancel(OWNER)).rejects.toThrow('already started');
  });
  test('live Google: the event is deleted without a message to anybody, and an event that is gone is no error', async () => {
    const calls: string[] = [];
    let status = 204;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => { calls.push(`${init.method} ${url}`); return new Response(status === 204 ? null : '{}', { status }); });
    const calendar = googleCalendar(async () => 'token', 'c', 'run1', { attempts: 1 } as any);
    await calendar.cancelEvent('google-event-abc');
    expect(calls[0]).toMatch(/^DELETE .*\/events\/abc\?sendUpdates=none$/);
    status = 410; await calendar.cancelEvent('google-event-abc');
    status = 403; await expect(calendar.cancelEvent('google-event-abc')).rejects.toThrow();
  });
});

describe('test evidence', () => {
  test('words about tests count, and an honest "not tested" does not', () => {
    for (const yes of ['All tests pass', 'Letters are refused too, with a test for it.', 'Tested with three cards', '12 of 13 tests pass, one fails. No open points.', 'CI is green']) expect(hasTestEvidence(yes), yes).toBe(true);
    for (const no of ['Done', 'It is not tested yet', 'I have no tests', 'Tests are still missing', 'Finished without running the tests', 'The latest version']) expect(hasTestEvidence(no), no).toBe(false);
  });
  test('engineering work without it is asked for, and the review starts when it is there', async () => {
    await accepted(ENGINEERING);
    await input('deliverable_submitted', { user: OWNER, document: 'PR 7', text: 'Done' });
    expect([(await task()).status, await count(ctx, 'deliverable'), await count(ctx, 'validation')]).toEqual(['acknowledged', 0, 0]);
    expect((await messages(`body LIKE '%Which tests ran%'`)).map((m) => m.responder_id)).toEqual([OWNER]);
    await input('deliverable_submitted', { user: OWNER, document: 'PR 7', text: 'Done', test_evidence: '14 cases pass' });
    expect((await task()).status).toBe('in_validation');
    expect((await messages(`id LIKE '%:review'`)).at(-1)!.body).toContain('Tests: "14 cases pass"');
    expect((await platformFields(ctx, await task())).work_products).toEqual([expect.stringContaining('Tests: 14 cases pass')]);
  });
  test('a documentation task does not need it', async () => {
    await accepted();
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001', text: 'Done' });
    expect((await task()).status).toBe('in_validation');
  });
});

describe('verification, consultation and knowledge transfer', () => {
  const answer = (user: string, request: string, result: string, text = 'Because of this') => handleInput(ctx, { kind: 'request_answered', user, request: `COM-${request}`, result, text } as any);
  test('a request without a part of its contract is not sent', async () => {
    await assigned();
    for (const type of Object.keys(CONTRACTS) as (keyof typeof CONTRACTS)[]) await expect(ask(ctx, type, { key: type, to: QA, askedBy: LEAD, task: await task(), parts: {} })).rejects.toThrow('needs:');
    expect(await messages(`type IN ('verification','consultation','knowledge_transfer')`)).toEqual([]);
  });
  test('accepted engineering work is tried in use, and a defect goes to the lead', async () => {
    await accepted(ENGINEERING);
    await input('deliverable_submitted', { user: OWNER, document: 'PR 7', test_evidence: '14 cases pass' });
    await input('validation_result', { user: ARCHITECT, result: 'accepted' });
    const [request] = await messages(`type = 'verification'`);
    expect([request!.responder_id, request!.id]).toEqual([QA, `COM-${id}:verify`]);
    expect(request!.body).toContain('Pay with a test card that fails once');
    await expect(answer(OWNER, `${id}:verify`, 'done')).rejects.toThrow('Only Farah Sheikh');
    await answer(QA, `${id}:verify`, 'problem', 'The second attempt never starts');
    await answer(QA, `${id}:verify`, 'done', 'A second answer');
    expect((await task()).status).toBe('closed');
    expect((await platformFields(ctx, await task())).notes).toEqual([expect.stringContaining('Verification found a defect, Farah Sheikh')]);
    expect((await messages(`id LIKE '%:verify:answer:%'`)).map((m) => [m.responder_id, m.type])).toEqual([[LEAD, 'escalation'], [OWNER, 'reporting']]);
  });
  test('after two failed reviews an expert is asked, and the owner still decides', async () => {
    await accepted({ reviewer: QA });
    for (let i = 0; i < 2; i++) { await input('deliverable_submitted', { user: OWNER, document: 'd' }); await input('validation_result', { user: QA, result: 'failed', text: 'The gaps are unclear' }); }
    const [request] = await messages(`type = 'consultation'`);
    expect([request!.responder_id, request!.body.includes('The gaps are unclear')]).toEqual([ARCHITECT, true]);
    await answer(ARCHITECT, `${id}:consult`, 'done', 'Use a table, because three numbers in a sentence are misread');
    expect((await messages(`id LIKE '%:consult:answer:%'`)).map((m) => [m.responder_id, m.body.includes('You decide')])).toEqual([[OWNER, true]]);
  });
  test('the new owner confirms what they know, and an unanswered request is found by the watch', async () => {
    await accepted();
    await input('handoff_started', { user: OWNER, to: DEV, package: Object.fromEntries(HANDOFF_PARTS.map((p) => [p, `about ${p}`])) });
    await input('handoff_answered', { user: DEV, accepted: true });
    const [request] = await messages(`type = 'knowledge_transfer'`);
    expect(request!.responder_id).toBe(DEV);
    expect(request!.body).toContain('known problems: about known_issues');
    at('05T12:00');
    expect((await findAnomalies(ctx)).filter((a) => a.kind === 'Clarification pending').map((a) => a.waitsFor)).toContain(DEV);
    await answer(DEV, request!.id.slice(4), 'problem', 'Where is the failure table?');
    expect((await messages(`type = 'clarification' AND id LIKE '%:knowledge:answer:%'`)).map((m) => m.responder_id)).toEqual([OWNER]);
  });
});

describe('changes of specifications and SOPs', () => {
  const change = { section: null, citations: [] };
  async function confirm(impacts: object[], details: object = {}) {
    at('04T15:36');
    await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
    while (await work(ctx));
    await ctx.db.q(`UPDATE transcript_report SET body = jsonb_set(body, '{documentation_impact}', $1)`, [JSON.stringify(impacts)]);
    const action = await findAction(ctx, 'MTG-002-A2');
    const [decision] = await ctx.db.q('SELECT id FROM decision ORDER BY id LIMIT 1');
    ctx.ports.ai = { complete: async (prompt) => {
      if (prompt.id === 'document-comparison') return { model: 'test', output: { findings: [] } };
      const line = (Object.keys(DOCUMENTS).map((d) => ({ d, text: texts[d]! })).find(({ text }) => JSON.stringify(prompt).includes(JSON.stringify(text).slice(1, 200)))!).text.split('\n').find((l, _, all) => l.length > 40 && all.filter((x) => x.includes(l)).length === 1)!;
      return { model: 'test', output: { summary: 's', edits: [{ find: line, replace: `${line} New.`, decision_ids: [decision!.id] }] } };
    } };
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: action, details: { ...scenarioTask(), ...details } }] });
    while (await work(ctx));
    return (await ctx.db.q('SELECT document_id FROM document_change ORDER BY 1')).map((r) => r.document_id);
  }
  const texts: Record<string, string> = {};
  beforeEach(async () => { for (const [d, { path }] of Object.entries(DOCUMENTS)) texts[d] = await ctx.ports.github.readFile(path); });
  const impacts = [{ ...change, destination: 'technical_specification', document: 'SPEC-PAY-001', change: 'Retries' }, { ...change, destination: 'sop_change', document: 'SOP-REL-001', change: 'A release needs a rollback plan' }, { ...change, destination: 'new_sop', document: null, change: 'An SOP for test cards' }];
  test('both are proposed to their owners as pull requests, and a new SOP stays in the backlog', async () => {
    expect(await confirm(impacts, { scope: 'The table of failures', expected_work_product: 'A list' })).toEqual(['SOP-REL-001', 'SPEC-PAY-001']);
    expect((await messages(`id LIKE '%:review'`)).map((m) => m.responder_id).sort()).toEqual([LEAD, ARCHITECT]);
    expect((await ctx.db.q('SELECT reason FROM improvement_proposal')).map((r) => r.reason)).toEqual(['An SOP for test cards (from MTG-002)']);
  });
  test('a document that a confirmed task already produces gets no second proposal', async () => {
    expect(await confirm(impacts.slice(0, 1))).toEqual([]);
  });
});

test('old events are deleted only after approval, and never those of open work or the audit log', async () => {
  await accepted();
  await ctx.db.q(`INSERT INTO execution_event (id, execution_id, type, occurred_at, actor, source_system, correlation_id, status, mode) VALUES ('old',$1,'meeting_completed','2025-06-01','x','meet','c','ok','simulated')`, [ctx.executionId]);
  await ctx.db.q(`INSERT INTO execution_event (id, execution_id, type, occurred_at, actor, source_system, task_id, correlation_id, status, mode) VALUES ('open',$1,'progress_reported','2025-06-01','x','chat',$2,'c','ok','simulated')`, [ctx.executionId, id]);
  const audit = await count(ctx, 'audit_log');
  await proposeRetention(ctx); await proposeRetention(ctx);
  const [request] = await ctx.db.q(`SELECT id FROM approval WHERE payload ? 'events_before'`);
  expect(await count(ctx, `execution_event WHERE id IN ('old','open')`)).toBe(2);
  expect(await messages(`responder_id = '${PM}' AND body LIKE '1 execution event(s)%'`)).toHaveLength(1);
  await handleInput(ctx, { kind: 'deletion_answered', user: PM, approval_id: request!.id, accepted: true });
  expect((await ctx.db.q(`SELECT id FROM execution_event WHERE id IN ('old','open')`)).map((e) => e.id)).toEqual(['open']);
  expect(await count(ctx, 'audit_log')).toBeGreaterThan(audit);
  await proposeRetention(ctx);
  expect(await count(ctx, `approval WHERE payload ? 'events_before'`)).toBe(1);
});

/** Found by the review of the rules above. */
describe('after the review', () => {
  test('with a clock that moves, a missing answer is still noticed', async () => {
    const real = ctx.clock.now.bind(ctx.clock);
    let n = 0;
    ctx.clock.now = () => new Date(real().getTime() + n++); // Each look at the clock is a millisecond later, as in the running service.
    await assigned();
    await until('04T17:30');
    expect(await messages(`id = 'COM-${id}:reminder'`)).toHaveLength(1);
    expect(await levels()).toEqual(['1 USR-02', '2 USR-01']);
  });
  test('the lead is not told about their own delay', async () => {
    await assigned({ owner: LEAD, reviewer: ARCHITECT });
    await until('04T18:00');
    expect(await levels()).toEqual(['2 USR-01']);
  });
  test('late work after a failed review reaches the Product Manager again', async () => {
    await accepted();
    await until('05T19:00');
    at('06T10:05');
    await input('deliverable_submitted', { user: OWNER, document: 'SPEC-PAY-001' });
    await until('06T11:30');
    expect(await levels()).toEqual([]);
    await input('validation_result', { user: ARCHITECT, result: 'failed', text: 'The table is missing' });
    await until('08T19:00');
    expect((await levels()).filter((l) => l.startsWith('2'))).toEqual(['2 USR-01']);
  });
  test('a level that stopped half way is completed', async () => {
    await assigned({ context: 'incident', reviewer: QA });
    const real = ctx.ports.chat.send;
    let broken = true;
    ctx.ports.chat.send = (async (...m: Parameters<typeof real>) => { if (broken && JSON.stringify(m).includes('Level 3') && JSON.stringify(m).includes('ananya')) { broken = false; throw new Error('Chat is down'); } return real(...m); }) as typeof real;
    await until('04T17:00');
    expect((await messages(`body LIKE 'Level 3%'`)).map((m) => m.responder_id).sort()).toEqual([PM, ARCHITECT]);
  });
  test('a status that was changed in the task platform stops the next level', async () => {
    await assigned();
    await until('04T16:25');
    await ctx.ports.tasks.update((await task()).external_ref, { status: 'acknowledged' });
    await until('04T18:00');
    expect(await levels()).toEqual(['1 USR-02']);
  });
  test('an answer to a request is written under the lock of its task', async () => {
    await accepted();
    await ask(ctx, 'consultation', { key: 'c', to: ARCHITECT, askedBy: OWNER, task: await task(), parts: { question: 'q', options: 'o', deadline: 'd' } });
    await Promise.all([input('request_answered', { user: ARCHITECT, request: 'COM-c', result: 'done', text: 'Start with the table' }), input('change_requested', { user: PM, change: { scope: 'The table and the times' } })]);
    const { details } = await task();
    expect(details.scope).toBe('The table and the times');
    expect(JSON.stringify(details.notes)).toContain('Start with the table');
  });
  test('a second confirmation does not start a competing document', async () => {
    await assigned();
    const other = await ctx.db.q(`SELECT action_item_id AS a FROM task WHERE meeting_id = 'MTG-002' AND id <> $1 LIMIT 1`, [id]);
    await handleInput(ctx, { kind: 'extraction_confirmed', user: LEAD, text: 'this one too', meeting_id: 'MTG-002', tasks: [{ action_id: other[0]!.a, details: { ...scenarioTask(), title: 'Ask the provider', scope: 'One question', expected_work_product: 'An answer' } }] });
    expect(await count(ctx, `job WHERE id LIKE 'document:MTG-002:SPEC%'`)).toBe(0);
  });
  test.each([['Ready for testing', false], ['I will test it tomorrow', false], ['Please test it', false], ['It still has to be tested', false], ['The fix is in. Not tested yet', false], ['No tests failed, 14 ran', true], ['All 14 ran, no failing tests', true], ['Two new unit tests pass', true], ['Letters are refused too, with a test for it', true]])('test evidence: "%s"', (text, good) => { expect(hasTestEvidence(text)).toBe(good); });
  test('the field for test evidence is checked too, and an incomplete submission answers nothing', async () => {
    await accepted(ENGINEERING);
    for (const test_evidence of ['Not tested yet', 'none', 'later']) await input('deliverable_submitted', { user: OWNER, document: 'fix', text: 'Here it is', test_evidence });
    expect((await task()).status).toBe('acknowledged');
    await input('deliverable_submitted', { user: OWNER, document: 'fix', text: 'Here it is', test_evidence: '14 of 14 cases green' });
    expect((await task()).status).toBe('in_validation');
  });
  test('a date far away needs a milestone, and can bring one', async () => {
    await accepted();
    const due = '2027-02-20T19:00:00+05:30';
    await expect(input('change_requested', { user: LEAD, change: { due } })).rejects.toThrow('at least one milestone');
    await input('change_requested', { user: LEAD, change: { due, milestones: [{ title: 'Draft', due: '2027-01-29T19:00:00+05:30' }] } });
    expect((await task()).details.milestones).toHaveLength(1);
  });
  test('a verification does not go to an earlier owner', async () => {
    await assigned({ ...ENGINEERING, owner: QA });
    await input('change_requested', { user: LEAD, change: { owner: DEV } });
    const { uninvolved } = await import('../../agents/communication/contracts.ts');
    expect(await uninvolved(ctx, await task(), 'QA Engineer', 'Technical Lead')).toBe(LEAD);
  });
  test('events of the meeting behind an open task are kept', async () => {
    await assigned();
    ctx.clock.moveTo(new Date('2028-03-01T10:00:00+05:30'));
    await proposeRetention(ctx);
    const [asked] = await ctx.db.q(`SELECT id FROM approval WHERE payload ? 'events_before' AND decision IS NULL`);
    if (asked) await handleInput(ctx, { kind: 'deletion_answered', user: PM, approval_id: asked.id, accepted: true });
    expect(await count(ctx, `execution_event WHERE type = 'report_generated' AND meeting_id = 'MTG-002'`)).toBe(1);
  });
});
