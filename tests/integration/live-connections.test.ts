import { afterEach, expect, test, vi } from 'vitest';
import { github } from '../../integrations/github/github.ts';
import { request } from '../../integrations/http.ts';
import { field, fiberyClient, fiberyTasks } from '../../integrations/project-management/fibery.ts';

/** The real connection code runs against a fake server, so failures can be produced on demand. */
type Call = { method: string; url: string; body: any; auth: string | null };
type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };
function fakeServer(answer: (call: Call, n: number) => Reply): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const call = { method: init.method ?? 'GET', url, body: init.body ? JSON.parse(String(init.body)) : undefined, auth: new Headers(init.headers).get('authorization') };
    calls.push(call);
    const { status = 200, body = {}, headers = {} } = answer(call, calls.length);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());
const waits: number[] = [];
const sleep = async (ms: number) => { waits.push(ms); };
const o = { service: 'Test', sleep };

test('a rate limit is respected: first the time the service asks for, then a doubled wait', async () => {
  waits.length = 0;
  fakeServer((_, n) => (n === 1 ? { status: 429, headers: { 'retry-after': '7' } } : n === 2 ? { status: 503 } : { body: { ok: true } }));
  expect(await request('https://x.test', {}, o)).toEqual({ ok: true });
  expect(waits).toEqual([7000, 2000]);
});
test('GitHub reports a used-up quota as 403. A normal 403 is not repeated', async () => {
  let calls = fakeServer((_, n) => (n === 1 ? { status: 403, headers: { 'x-ratelimit-remaining': '0' } } : {}));
  await request('https://x.test', {}, o);
  expect(calls).toHaveLength(2);
  calls = fakeServer(() => ({ status: 403, body: { message: 'Forbidden' } }));
  await expect(request('https://x.test', {}, o)).rejects.toThrow('Test returned 403: Forbidden');
  expect(calls).toHaveLength(1);
});
test('it stops after four attempts, and a wrong token fails at once without appearing in the error', async () => {
  let calls = fakeServer(() => ({ status: 429, body: 'Too Many Requests' }));
  await expect(request('https://x.test', {}, o)).rejects.toThrow('429');
  expect(calls).toHaveLength(4);
  calls = fakeServer(() => ({ status: 401, body: 'Unauthorized' }));
  const error = await fiberyClient('x.test', 'secret-token').command('fibery.schema/query').catch((e: Error) => e);
  expect(String(error)).toContain('401');
  expect(String(error)).not.toContain('secret-token');
  expect(calls).toHaveLength(1);
});

const tasks = () => fiberyTasks(fiberyClient('x.test', 't', { sleep }), 'run1', (id) => `Name of ${id}`);
const KEY = field('Idempotency Key');
test('Fibery: a task is created with a unique key, and an existing one is kept', async () => {
  const calls = fakeServer(({ body }) => {
    if (body.command === 'fibery.entity.batch/create-or-update') return { body: { success: true, result: [{ action: 'skip-create' }] } };
    return { body: { success: true, result: body.args.query['q/from'].includes('Status') ? [{ 'fibery/id': 's1', 'enum/name': 'draft' }] : [{ 'fibery/id': 'u1', 'fibery/public-id': '12' }] } };
  });
  expect(await tasks().create('MTG-002:A2:tasks', { title: 'T', status: 'draft', owner: 'USR-04' })).toBe('fibery-task-12');
  const { args } = calls.find((c) => c.body.command.includes('create-or-update'))!.body;
  expect(args).toMatchObject({ 'conflict-field': KEY, 'conflict-action': 'skip-create' });
  expect(args.entities[0]).toMatchObject({ [KEY]: 'run1:MTG-002:A2:tasks', [field('Owner')]: 'Name of USR-04', [field('Status')]: { 'fibery/id': 's1' } });
});
test('Fibery: a refusal inside a successful response is an error', async () => {
  fakeServer(() => ({ body: { success: false, result: { name: 'entity.error/schema-type-not-found', message: 'No such type' } } }));
  await expect(tasks().findByKey('k')).rejects.toThrow('schema-type-not-found');
});

const repo = () => github({ owner: 'o', repo: 'r', token: 't' }, 'run1', { sleep });
const pr = { title: 'T', body: 'B', path: 'docs/a.md', content: 'new', labels: ['MTG-002'] };
const old = { content: Buffer.from('old').toString('base64'), sha: 'f1' };
test('GitHub: the commit goes to a new branch, never to main, and no call merges', async () => {
  const calls = fakeServer(({ method, url }) => {
    if (url.includes('/git/ref/')) return { body: { object: { sha: 'c1' } } };
    if (url.includes('/contents/') && method === 'GET') return { body: old };
    return { status: 201, body: { html_url: 'https://pr/1', number: 1 } };
  });
  expect(await repo().openPullRequest('MTG-002:PRD:github', pr)).toBe('https://pr/1');
  const writes = calls.filter((c) => c.method !== 'GET');
  expect(writes.map((c) => c.method + c.url.split('/r/')[1])).toEqual(['POSTgit/refs', 'PUTcontents/docs/a.md', 'POSTpulls', 'POSTissues/1/labels']);
  expect(writes[1]!.body.branch).toBe('proposal/run1/mtg-002-prd-github');
  expect(calls.some((c) => c.url.includes('merge'))).toBe(false);
});
test('GitHub: after a lost reply, the existing branch and pull request are used', async () => {
  const calls = fakeServer(({ method, url }) => {
    if (url.includes('/git/ref/')) return { body: { object: { sha: 'c1' } } };
    if (url.includes('/contents/')) return { body: { ...old, content: Buffer.from('new').toString('base64') } };
    if (url.includes('/pulls?')) return { body: [{ html_url: 'https://pr/1', number: 7 }] };
    if (url.includes('/labels')) return { body: [] };
    return method === 'POST' ? { status: 422, body: { message: 'already exists' } } : {};
  });
  expect(await repo().openPullRequest('k', pr)).toBe('https://pr/1');
  expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  // The first attempt may have stopped before the labels were set.
  expect(calls.find((c) => c.url.endsWith('/issues/7/labels'))?.body).toEqual({ labels: ['MTG-002'] });
});
