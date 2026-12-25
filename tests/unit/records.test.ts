import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sameSubject } from '../../agents/communication/agent.ts';
import { groupQuestions, severityOf } from '../../agents/communication/moderation.ts';
import { assessFeedback } from '../../agents/observability/feedback.ts';
import type { Context } from '../../src/context.ts';
import { once } from '../../src/idempotency.ts';
import { traceFile } from '../../src/scenario.ts';
import { validator } from '../../src/validate.ts';

/** Section 10.4 of the brief names the keys and the event schema as unit tests. No database is needed here. */
function memory() {
  const rows = new Map<string, string | null>();
  const q = async (sql: string, [key, ref]: any[]) => {
    if (sql.startsWith('INSERT')) { if (!rows.has(key)) rows.set(key, null); return []; }
    if (sql.startsWith('UPDATE')) { rows.set(key, ref); return []; }
    return [{ result_ref: rows.get(key) }];
  };
  return { rows, ctx: { clock: { now: () => new Date() }, db: { q, tx: (f: any) => f({ q }) } } as unknown as Context };
}
const on = { meetingId: 'MTG-001', itemId: 'MTG-001-A1', target: 'tasks' };

test('a key is made from the meeting, the item and the target system, and nothing is created twice', async () => {
  const { rows, ctx } = memory();
  let made = 0;
  const create = async () => `task-${++made}`;
  expect(await once(ctx, on, async () => undefined, create)).toEqual({ ref: 'task-1', created: true });
  expect(await once(ctx, on, async () => undefined, create)).toEqual({ ref: 'task-1', created: false });
  expect([...rows.keys()]).toEqual(['MTG-001:MTG-001-A1:tasks']);
  await once(ctx, { ...on, target: 'drive' }, async () => undefined, create);
  expect(made).toBe(2);
});
test('a lost reply is repaired by looking for the key in the other system', async () => {
  const { ctx } = memory();
  await expect(once(ctx, on, async () => undefined, async () => { throw new Error('reply lost'); })).rejects.toThrow('reply lost');
  expect(await once(ctx, on, async () => 'task-9', async () => { throw new Error('must not be called'); })).toEqual({ ref: 'task-9', created: false });
});

const schema = JSON.parse(readFileSync(new URL('../../observability/event-schemas/execution-event.schema.json', import.meta.url), 'utf8'));
const event = { event_id: 'EVT-1', execution_id: 'EXE-1', event_type: 'task_created', timestamp: '2027-01-04T10:05:00+05:30', actor: 'Project Management', stakeholder: null, source_system: 'fibery', related: { task_id: 'TSK-1', meeting_id: null },
  previous_state: null, new_state: 'draft', evidence: null, correlation_id: 'c', status: { result: 'ok', error: null }, mode: 'simulated', clock_scale: 1, model: null, skill_version: null, prompt_version: null };
test('an event needs a known type, its time zone, its mode and every field', () => {
  const problems = validator(schema);
  expect(problems(event)).toEqual([]);
  const { correlation_id: _, ...incomplete } = event;
  for (const wrong of [incomplete, { ...event, event_type: 'something_else' }, { ...event, mode: 'maybe' }, { ...event, timestamp: 'yesterday' }, { ...event, extra: 1 }]) expect(problems(wrong)).not.toEqual([]);
});

test('two topics are the same only if they share telling words', () => {
  expect(sameSubject('Payment retry ownership', 'Separate discussion on who owns payment retries')).toBe(true);
  expect(sameSubject('Discuss the payment retries', 'Discuss the office move')).toBe(false);
  expect(sameSubject('Follow-up meeting', 'Follow-up meeting')).toBe(false);
});
test('the severity of an incident is only what somebody said', () => {
  const line = (text: string) => ({ timestamp: '00:01:00', speaker: 'Rohan Desai', text });
  expect(severityOf([line('This is severity 1.')])).toMatchObject({ level: 'severity 1', speaker: 'Rohan Desai' });
  expect(severityOf([line('Payments are down for everybody.')])).toBeUndefined();
});
test('questions of an audience are grouped, the most asked first', () => {
  expect(groupQuestions(['Is there an app?', 'Can a customer upload the document later?', 'Is it possible to upload the document afterwards?'])).toEqual([{ question: 'Can a customer upload the document later?', times: 2 }, { question: 'Is there an app?', times: 1 }]);
});
test('feedback is rated on the eight criteria', () => {
  const vague = assessFeedback({ expected: 'x', happened: 'It works very well' });
  expect(Object.values(vague)).toEqual(Array(8).fill(false));
  const good = assessFeedback({ goal: 'g', expected: 'e', happened: 'h', missing: 'm', impact: 'i', evidence: 'MTG-002, 00:03:06', frequency: 'every week' }, true);
  expect(Object.values(good)).toEqual(Array(8).fill(true));
});
test('the trace of a run with live services does not replace the simulated one', () => {
  const simulated = { meet: 'simulated', chat: 'simulated', calendar: 'simulated', drive: 'simulated', github: 'simulated', fibery: 'simulated', ai: 'live', approver: 'live' } as const;
  expect(traceFile('a', simulated)).toBe('scenario-a.md');
  expect(traceFile('a', { ...simulated, fibery: 'live' })).toBe('scenario-a-live.md');
});
