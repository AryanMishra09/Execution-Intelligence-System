import { createHash } from 'node:crypto';
import { organisation } from '../../src/organisation.ts';
import { PermanentError } from '../../src/jobs.ts';
import { atIst, iso } from '../../src/time.ts';
import { HttpError, request, type HttpOptions } from '../http.ts';
import type { Calendar } from '../ports.ts';
import type { GoogleToken } from './auth.ts';

/**
 * Live Google Calendar, on one test calendar for the whole team. The people are synthetic, so nobody is ever
 * invited: no attendee is sent to Google, and the names are stored in private fields of the event.
 */
export function googleCalendar(token: GoogleToken, calendarId: string | undefined, run: string, options: Partial<HttpOptions> = {}): Calendar & { addBusy(userId: string, from: Date, to: Date): Promise<void> } {
  if (!calendarId) throw new Error('Live Google Calendar needs GOOGLE_CALENDAR_ID');
  const call = async (method: string, path: string, body?: object) => request(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events${path}`,
    { method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' } }, { service: 'Google Calendar', ...options });
  /** Google accepts an event ID from us. The same key gives the same ID, so a second event cannot be created. */
  const eventId = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 40);
  const idOf = (email: string) => organisation.users.find((u) => u.email === email)?.id ?? 'unknown';
  const time = (d: Date) => ({ dateTime: iso(d), timeZone: 'Asia/Kolkata' });
  /** An all-day event, such as leave, has only dates. */
  const moment = (t: { dateTime?: string; date?: string }) => (t.dateTime ? new Date(t.dateTime) : atIst(t.date!, '00:00'));
  const insert = async (id: string, event: object) => {
    try { await call('POST', '?sendUpdates=none', { id, ...event }); } catch (error) {
      if (!(error instanceof HttpError && error.status === 409)) throw error;
      // The event exists. If a person cancelled it, the service must not report it as booked and must not create it again.
      if ((await call('GET', `/${id}`)).status === 'cancelled') throw new PermanentError('A person cancelled this calendar event');
    }
  };
  return {
    async busy(userId, date) {
      const reply = await call('GET', `?${new URLSearchParams({ timeMin: iso(atIst(date, '00:00')), timeMax: iso(atIst(date, '23:59')), singleEvents: 'true', maxResults: '250' })}`);
      return (reply.items as any[]).filter((e) => {
        const p = e.extendedProperties?.private ?? {};
        // Events of earlier demonstration runs do not block this run. An event without names blocks everyone.
        return e.status !== 'cancelled' && e.start && (!p.run || p.run === run) && (!p.people || p.people.split(',').includes(userId));
      }).map((e) => ({ from: moment(e.start), to: moment(e.end) }));
    },
    async createEvent(key, event) {
      const id = eventId(`${run}:${key}`);
      const people = event.attendees.map(idOf);
      await insert(id, { summary: `[Test] ${event.title}`, description: `${event.description}\nPeople (synthetic): ${organisation.users.filter((u) => people.includes(u.id)).map((u) => u.name).join(', ')}`, start: time(event.from), end: time(event.to), extendedProperties: { private: { run, people: people.join(','), key } } });
      return `google-event-${id}`;
    },
    async findEvent(key) {
      const id = eventId(`${run}:${key}`);
      try { return (await call('GET', `/${id}`)).status === 'cancelled' ? undefined : `google-event-${id}`; } catch (error) {
        if (error instanceof HttpError && error.status === 404) return undefined;
        throw error;
      }
    },
    async cancelEvent(ref) {
      try { await call('DELETE', `/${ref.replace('google-event-', '')}?sendUpdates=none`); } catch (error) {
        if (!(error instanceof HttpError && [404, 410].includes(error.status))) throw error;
      }
    },
    /** Prepares the test calendar. Running it twice adds nothing. */
    addBusy: (userId, from, to) => insert(eventId(`busy:${userId}:${iso(from)}`), { summary: '[Test] Busy', start: time(from), end: time(to), extendedProperties: { private: { people: userId } } }),
  };
}
