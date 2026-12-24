import { expect, test } from 'vitest';
import { dueAt, escalateAt } from '../../agents/observability/agent.ts';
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
