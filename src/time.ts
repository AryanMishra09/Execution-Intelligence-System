import { organisation } from './organisation.ts';

const IST_MINUTES = 330; // The team works in Asia/Kolkata, which has no daylight saving.
const MINUTE = 60_000;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

const { start, end, days, holidays = [] } = organisation.working_hours;
const DAY_START = toMinutes(start);
const DAY_END = toMinutes(end);

export const addMinutes = (at: Date, minutes: number) => new Date(at.getTime() + minutes * MINUTE);
/** 2027-01-04T15:00:00+05:30 */
export const iso = (at: Date) => addMinutes(at, IST_MINUTES).toISOString().slice(0, 19) + '+05:30';
export const istDate = (at: Date) => iso(at).slice(0, 10);
export const istTime = (at: Date) => iso(at).slice(11, 16);
export const atIst = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);

const minuteOfDay = (at: Date) => toMinutes(istTime(at)) + at.getUTCSeconds() / 60;
const isWorkday = (at: Date) => days.includes(DAY_NAMES[addMinutes(at, IST_MINUTES).getUTCDay()]!) && !holidays.includes(istDate(at));
const startOfDay = (at: Date) => atIst(istDate(at), start);

/** Moves a time outside working hours to the next working minute. */
export function nextWorkingTime(at: Date): Date {
  let t = at;
  if (isWorkday(t) && minuteOfDay(t) >= DAY_END) t = startOfDay(addMinutes(t, 1440));
  while (!isWorkday(t)) t = startOfDay(addMinutes(t, 1440));
  return minuteOfDay(t) < DAY_START ? startOfDay(t) : t;
}

export function addWorkingMinutes(at: Date, minutes: number): Date {
  let t = nextWorkingTime(at);
  let left = minutes;
  while (left > DAY_END - minuteOfDay(t)) {
    left -= DAY_END - minuteOfDay(t);
    t = nextWorkingTime(startOfDay(addMinutes(t, 1440)));
  }
  return addMinutes(t, left);
}

export function workingMinutesBetween(from: Date, to: Date): number {
  let t = nextWorkingTime(from);
  let total = 0;
  while (t < to) {
    const dayEnd = atIst(istDate(t), end);
    total += (Math.min(to.getTime(), dayEnd.getTime()) - t.getTime()) / MINUTE;
    t = nextWorkingTime(startOfDay(addMinutes(t, 1440)));
  }
  return Math.round(total);
}

/** Scenario runs move this clock from one event to the next. The live service uses real time. */
export class Clock {
  private fixed: Date | undefined;
  constructor(at?: Date) { this.fixed = at; }
  now(): Date { return this.fixed ?? new Date(); }
  moveTo(at: Date): void { if (!this.fixed || at > this.fixed) this.fixed = at; }
}
