import { expect, test } from 'vitest';
import { MEETING_TYPES, moderate, SIGNALS, type MeetingType, type Signal, type SignalKind } from '../../agents/communication/moderation.ts';
import { limitFor, THRESHOLDS } from '../../agents/observability/agent.ts';
import { evaluateModeration } from '../../src/evaluate-moderation.ts';
import { recordedAi } from '../../integrations/ai/recorded.ts';

const signal = (kind: SignalKind, more: Partial<Signal> = {}): Signal => ({ timestamp: '00:05:00', kind, summary: 'Something', for_person: null, handled: false, ...more });
const place = (type: MeetingType, kind: SignalKind, more: Partial<Signal> = {}, spokeAt?: string) => moderate(type, signal(kind, more), spokeAt).place;

test('the four reference behaviours of the brief', () => {
  expect(place('stand_up', 'off_topic')).toBe('meeting'); // Moved into a separate session.
  expect(place('technical_discussion', 'open_question')).toBe('later'); // Surfaced at the right time, not at once.
  expect(place('webinar', 'open_question')).toBe('later'); // Queued, and the speaker is not interrupted.
  expect(place('incident', 'urgent_risk', {}, '00:04:59')).toBe('meeting'); // Comes before the ordinary flow.
});
test('an urgent risk is said aloud in every kind of meeting, and what the people settled is not repeated', () => {
  for (const type of MEETING_TYPES) {
    expect(place(type, 'urgent_risk'), type).toBe('meeting');
    for (const kind of SIGNALS) expect(place(type, kind, { handled: true }), `${type}: ${kind}`).toBe('none');
  }
});
test('private matters never reach the whole meeting, and a one-to-one stays between two people', () => {
  for (const type of MEETING_TYPES) {
    const m = moderate(type, signal('private_matter', { summary: 'a family illness' }));
    expect(m.place).toBe('private');
    expect(m.text).not.toContain('illness');
  }
  for (const kind of SIGNALS.filter((k) => k !== 'urgent_risk')) expect(['none', 'private', 'later'], kind).toContain(place('one_to_one', kind));
});
test('two minutes of silence between interruptions, except in an incident', () => {
  expect(place('stand_up', 'off_topic', {}, '00:03:30')).toBe('later');
  expect(place('stand_up', 'off_topic', {}, '00:03:00')).toBe('meeting');
  expect(place('incident', 'blocker', {}, '00:04:50')).toBe('meeting');
});
test('a note for one person needs a name, or it waits for the end', () => {
  expect(place('stand_up', 'missing_date')).toBe('later');
  expect(place('stand_up', 'missing_date', { for_person: 'Karan Malhotra' })).toBe('private');
});
test('the recorded evaluation: every kind of meeting is recognised, and two signals are missed', async () => {
  const results = await evaluateModeration(recordedAi);
  expect(results.filter((r) => !r.typeRight).map((r) => r.id)).toEqual([]);
  expect(results.filter((r) => r.missed.length).map((r) => [r.id, r.missed])).toEqual([['MTG-007', ['disagreement']], ['knowledge-sharing', ['knowledge_gap']]]);
});
test('limits come from the file, and the kind of message and an incident change them', () => {
  for (const [metric, limits] of Object.entries(THRESHOLDS)) expect(limits.critical <= limits.normal && limits.normal <= limits.low && limits.critical > 0, metric).toBe(true);
  expect(limitFor('response', 'normal')).toBe(240);
  expect(limitFor('response', 'normal', { type: 'meeting_proposal' })).toBe(120);
  expect(limitFor('acknowledgement', 'low', { context: 'incident' })).toBe(limitFor('acknowledgement', 'critical'));
});
