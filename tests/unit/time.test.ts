import { expect, test } from 'vitest';
import { dueAt, escalateAt, reminderDue } from '../../agents/observability/agent.ts';
import { median } from '../../agents/observability/reporting.ts';
import { addWorkingMinutes, iso, nextWorkingTime, workingMinutesBetween } from '../../src/time.ts';

const d = (s: string) => new Date(`${s}+05:30`);

test('minutes inside one working day', () => {
  expect(iso(addWorkingMinutes(d('2027-01-04T15:43:00'), 30))).toBe('2027-01-04T16:13:00+05:30');
  expect(workingMinutesBetween(d('2027-01-04T15:43:00'), d('2027-01-04T16:24:00'))).toBe(41);
});
test('the count pauses overnight and at the weekend', () => {
  expect(iso(addWorkingMinutes(d('2027-01-08T18:50:00'), 30))).toBe('2027-01-11T10:20:00+05:30');
  expect(workingMinutesBetween(d('2027-01-08T18:50:00'), d('2027-01-11T10:20:00'))).toBe(30);
});
test('a time outside working hours moves to the next working minute', () => {
  expect(iso(nextWorkingTime(d('2027-01-04T08:00:00')))).toBe('2027-01-04T10:00:00+05:30');
  expect(iso(nextWorkingTime(d('2027-01-08T19:00:00')))).toBe('2027-01-11T10:00:00+05:30');
  expect(iso(nextWorkingTime(d('2027-01-09T00:30:00')))).toBe('2027-01-11T10:00:00+05:30');
});
test('thresholds depend on priority', () => {
  const from = d('2027-01-04T15:43:00');
  expect(iso(dueAt('acknowledgement', 'critical', from))).toBe('2027-01-04T16:13:00+05:30');
  expect(iso(dueAt('acknowledgement', 'normal', from))).toBe('2027-01-05T10:43:00+05:30');
  expect(iso(escalateAt('acknowledgement', 'critical', d('2027-01-04T16:13:00')))).toBe('2027-01-04T16:28:00+05:30');
});

test('a public holiday does not count', () => {
  // 26 January 2027 is a Tuesday.
  expect(iso(addWorkingMinutes(d('2027-01-25T18:50:00'), 30))).toBe('2027-01-27T10:20:00+05:30');
  expect(workingMinutesBetween(d('2027-01-25T18:50:00'), d('2027-01-27T10:20:00'))).toBe(30);
});
test('a reminder never names a later time than the next level', () => {
  const now = d('2027-01-04T16:13:00');
  expect(iso(reminderDue('acknowledgement', 'critical', now, 'delegation', null, 1))).toBe('2027-01-04T16:28:00+05:30');
  const cases = [['acknowledgement', 'delegation'], ['handoff', 'handoff'], ['validation', 'approval'], ['resolution', 'escalation'], ['response', 'clarification'], ['response', 'consultation'], ['response', 'verification']] as const;
  for (const [metric, type] of cases) for (const priority of ['critical', 'normal', 'low'] as const) for (const level of [1, 2] as const) {
    expect(reminderDue(metric, priority, now, type, null, level) <= escalateAt(metric, priority, now, { type }, level)).toBe(true);
  }
});
test('the median ignores one very long wait', () => {
  expect(median([5, 7, 300])).toBe(7);
  expect(median([4, 8])).toBe(6);
  expect(median([])).toBeUndefined();
});
