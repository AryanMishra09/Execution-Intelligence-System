import type { Busy } from '../../integrations/ports.ts';
import { addMinutes, atIst, istDate, nextWorkingTime } from '../../src/time.ts';
import { organisation } from '../../src/organisation.ts';

const STEP = 15;
const MAX_DAYS = 10;

/** The first slot on or after `earliest`, inside working hours, that is free for everyone. */
export async function firstCommonSlot(people: string[], minutes: number, earliest: Date, busyOf: (user: string, date: string) => Promise<Busy[]>): Promise<{ from: Date; to: Date } | undefined> {
  let from = nextWorkingTime(new Date(Math.ceil(earliest.getTime() / (STEP * 60_000)) * STEP * 60_000));
  for (let day = 0; day < MAX_DAYS; day++) {
    const date = istDate(from);
    const busy = (await Promise.all(people.map((p) => busyOf(p, date)))).flat();
    const dayEnd = atIst(date, organisation.working_hours.end);
    for (; addMinutes(from, minutes) <= dayEnd; from = addMinutes(from, STEP)) {
      const to = addMinutes(from, minutes);
      if (!busy.some((b) => b.from < to && b.to > from)) return { from, to };
    }
    from = nextWorkingTime(dayEnd);
  }
  return undefined;
}
