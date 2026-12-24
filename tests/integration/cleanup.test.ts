import { afterEach, expect, test, vi } from 'vitest';
import { calendarLeftovers, driveLeftovers, fiberyLeftovers, githubLeftovers, isRun } from '../../integrations/cleanup.ts';

const RUN = 'run_a_20261224023858609839';
const token = async () => 't';
afterEach(() => vi.unstubAllGlobals());
function server(answer: (url: string, method: string) => unknown): string[] {
  const deleted: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (init.method === 'DELETE') { deleted.push(url); return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify(answer(url, init.method ?? 'GET')));
  });
  return deleted;
}

test('only names of runs count. A name that somebody typed does not', () => {
  expect([`${RUN}:MTG-001`, RUN, `${RUN}/x`].map(isRun)).toEqual([true, true, true]);
  expect(['run_a_1', 'service:MTG-001', 'running late', `x${RUN}`, `${RUN}x`, undefined, null].map(isRun)).toEqual(Array(7).fill(false));
});
test('Calendar: the busy times and other people\'s events stay, and every page is read', async () => {
  const event = (id: string, run?: string) => ({ id, summary: id, start: {}, extendedProperties: run ? { private: { run } } : { private: { people: 'USR-02' } } });
  const deleted = server((url) => (url.includes('pageToken') ? { items: [event('second', RUN)] } : { items: [event('first', RUN), event('busy'), { id: 'own', start: {} }, { ...event('gone', RUN), status: 'cancelled' }], nextPageToken: 'p2' }));
  const found = await calendarLeftovers(token, 'c');
  expect(found.map((f) => f.name.split(',')[0])).toEqual(['first', 'second']);
  await found[0]!.remove();
  expect(deleted).toEqual(['https://www.googleapis.com/calendar/v3/calendars/c/events/first?sendUpdates=none']);
});
test('Drive and Fibery: records without a run stay', async () => {
  server(() => ({ files: [{ id: '1', name: 'mine', appProperties: { key: `${RUN}:k` } }, { id: '2', name: 'other' }] }));
  expect((await driveLeftovers(token)).map((f) => f.name)).toEqual(['mine']);
  const client = { command: vi.fn(async (c: string) => (c.includes('query') ? [{ id: 'a', number: '1', name: 'T', key: `${RUN}:k` }, { id: 'b', number: '2', name: 'Own task', key: null }] : 'ok')), writeDocument: vi.fn() };
  const found = await fiberyLeftovers(client as never);
  expect(found.map((f) => f.name)).toEqual(['1: T']);
  await found[0]!.remove();
  expect(client.command).toHaveBeenLastCalledWith('fibery.entity/delete', expect.objectContaining({ entity: { 'fibery/id': 'a' } }));
});
test('GitHub: only proposal and demonstration branches of a run are deleted, never main', async () => {
  const deleted = server((url) => (url.includes('/heads/proposal/') ? [{ ref: `refs/heads/proposal/${RUN}/x` }, { ref: 'refs/heads/proposal/by-hand' }] : [{ ref: `refs/heads/demo/${RUN}` }]));
  const found = await githubLeftovers({ owner: 'o', repo: 'r', token: 't' });
  for (const f of found) await f.remove();
  expect(deleted.map((u) => u.split('/heads/')[1])).toEqual([`proposal/${RUN}/x`, `demo/${RUN}`]);
});
