import { afterEach, expect, test, vi } from 'vitest';
import { googleAuth } from '../../integrations/google-workspace/auth.ts';
import { googleCalendar } from '../../integrations/google-workspace/calendar.ts';
import { googleDrive } from '../../integrations/google-workspace/drive.ts';

/** The real connection code against a fake Google. */
type Call = { method: string; url: string; body: string };
function fakeGoogle(answer: (c: Call) => { status?: number; body?: unknown }): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const call = { method: init.method ?? 'GET', url, body: String(init.body ?? '') };
    calls.push(call);
    const { status = 200, body = {} } = answer(call);
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());
const token = async () => 'access';
const at = (hhmm: string) => new Date(`2027-01-04T${hhmm}:00+05:30`);
const meeting = { title: 'T', description: 'D', from: at('15:00'), to: at('15:30'), attendees: ['rohan@onboarding-demo.example', 'karan@onboarding-demo.example'] };

test('one access token serves many calls until it is about to end', async () => {
  let time = 0;
  const calls = fakeGoogle(() => ({ body: { access_token: 'a', expires_in: 3600 } }));
  const get = googleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'r' }, {}, () => time);
  await Promise.all([get(), get(), get()]);
  expect(calls).toHaveLength(1);
  time = 3_541_000;
  await get();
  expect(calls).toHaveLength(2);
});
test('a failed sign-in is not remembered', async () => {
  let ok = false;
  fakeGoogle(() => (ok ? { body: { access_token: 'a', expires_in: 3600 } } : { status: 400, body: { error: 'invalid_grant' } }));
  const get = googleAuth({ clientId: 'c', clientSecret: 's', refreshToken: 'r' });
  await expect(get()).rejects.toThrow('400');
  ok = true;
  expect(await get()).toBe('a');
});
test('nobody is ever invited, and the same key cannot create a second event', async () => {
  const calls = fakeGoogle(({ method }) => ({ status: method === 'POST' && calls.length > 1 ? 409 : 200, body: {} }));
  const calendar = googleCalendar(token, 'team@test', 'run1');
  const [first, second] = [await calendar.createEvent('k', meeting), await calendar.createEvent('k', meeting)];
  expect(second).toBe(first);
  const sent = JSON.parse(calls[0]!.body);
  expect(sent.attendees).toBeUndefined();
  expect(calls[0]!.body).not.toContain('@onboarding-demo');
  expect(calls[0]!.url).toContain('sendUpdates=none');
  expect(sent.extendedProperties.private.people).toBe('USR-02,USR-04');
});
test('busy times count for the right person, and earlier runs do not count', async () => {
  const event = (from: string, to: string, p?: object) => ({ start: { dateTime: at(from).toISOString() }, end: { dateTime: at(to).toISOString() }, ...(p ? { extendedProperties: { private: p } } : {}) });
  fakeGoogle(() => ({ body: { items: [event('10:00', '11:00', { people: 'USR-02' }), event('11:00', '12:00', { people: 'USR-04' }), event('12:00', '13:00', { people: 'USR-02', run: 'older' }), event('13:00', '14:00')] } }));
  expect((await googleCalendar(token, 'c', 'run1').busy('USR-02', '2027-01-04')).map((b) => b.from.toISOString())).toEqual([at('10:00'), at('13:00')].map((d) => d.toISOString()));
});
test('Drive stores the report as a document that can be found again', async () => {
  const calls = fakeGoogle(({ method }) => ({ body: method === 'GET' ? { files: [] } : { id: 'doc1' } }));
  const drive = googleDrive(token, 'folder', 'run1');
  expect(await drive.findDocument('k')).toBeUndefined();
  expect(await drive.saveDocument('k', 'Title', '# Report')).toContain('/doc1');
  expect(calls[1]!.body).toContain('"key":"run1:k"');
  expect(calls[1]!.body).toContain('# Report');
});
