import { existsSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { EXPLAIN, JOBS, STAGES, STORY } from '../../observability/dashboards/story.ts';
import { readProjectFile } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { Db } from '../../src/db.ts';
import { SCENARIOS } from '../../src/scenario.ts';
import { createService } from '../../src/server.ts';
import { dispose, testConfig, testContext } from '../helpers.ts';

/** The demonstration page, used through HTTP as the browser does. */
let ctx: Context, server: Server, url: string;
const made = new Set<string>();
beforeAll(async () => {
  ctx = await testContext();
  server = createService(ctx, {});
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await fresh();
  server.closeAllConnections(); server.close();
  for (const schema of made) { const db = new Db(testConfig().databaseUrl, schema); await db.drop(); await db.close(); }
  await dispose(ctx);
});
const click = (body: unknown, headers: Record<string, string> = { 'x-demo': '1' }) => fetch(`${url}/demo/do`, { method: 'POST', body: JSON.stringify(body), headers });
async function view(): Promise<string> { const html = await (await fetch(`${url}/demo/view`)).text(); for (const [, s] of html.matchAll(/\/runs\/(run_\w+)\//g)) made.add(s!); return html; }
/** Scenario D needs up to 18 seconds on the computers of GitHub, so the limit is far above that. */
async function until(what: (html: string) => boolean): Promise<string> { let html = ''; for (const since = Date.now(); Date.now() - since < 60_000;) { html = await view(); if (what(html)) return html; await new Promise((r) => setTimeout(r, 25)); } throw new Error(`This never appeared. The page showed: ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1500)}`); }
/** Ends a run that an earlier test left behind, so one failure does not cause the next. */
const fresh = async () => { await click({ do: 'stop' }); await click({ do: 'new' }); };
const ready = (html: string) => /data-do="step">/.test(html);
const ended = (html: string) => html.includes('data-do="new"');
const start = (scenario: string, more: object = {}) => click({ do: 'start', scenario, live: [], ask: false, auto: false, seconds: 0, ...more });

test('every event and every job has an explanation, and every scenario has a story', () => {
  const types = JSON.parse(readProjectFile('observability/event-schemas/execution-event.schema.json')).properties.event_type.enum as string[];
  expect(types.filter((t) => !EXPLAIN[t])).toEqual([]);
  for (const [stage] of Object.values(EXPLAIN)) expect(STAGES).toContain(stage);
  const jobs = [...readProjectFile('agents/orchestration/orchestrator.ts').matchAll(/enqueue\(ctx, [^\n]*?, '([a-z_]+)', \{/g)].map((m) => m[1]!);
  expect(jobs.length).toBeGreaterThan(5);
  expect(jobs.filter((j) => !JOBS[j])).toEqual([]);
  expect(Object.keys(STORY)).toEqual([...SCENARIOS]);
});
test('another website cannot start a run, and a wrong click is refused', async () => {
  expect((await click({ do: 'step' }, {})).status).toBe(403);
  expect((await click({ do: 'step' }, { 'x-demo': '1', origin: 'https://example.com' })).status).toBe(403);
  expect((await fetch(`${url}/demo/do`, { headers: { 'x-demo': '1' } })).status).toBe(405);
  expect((await start('z')).status).toBe(400);
  expect((await start('a', { live: ['chat'] })).status).toBe(422);
  expect((await click({ do: 'extra', kind: 'merge' })).status).toBe(422);
});
test.each(SCENARIOS)('scenario %s completes every step of its story', async (name) => {
  await fresh();
  expect((await start(name, { auto: true })).status).toBe(200);
  const html = await until(ended);
  const [, passed, all] = html.match(/<h2>(\d+) of (\d+) checks passed/)!;
  expect(passed).toBe(all);
  expect(html.match(/<li class="done/g)).toHaveLength(STORY[name]!.steps.length);
}, 90_000);
test('one click is one step, a no stops the run, and the proofs work', async () => {
  await fresh();
  await start('c', { ask: true });
  let html = await until(ready);
  expect(html).toContain('The run is ready');
  expect((await start('a')).status).toBe(422); // One run at a time.
  expect((await click({ do: 'extra', kind: 'again' })).status).toBe(422); // Not in the middle of a run.
  while (!html.includes('Your decision')) { await click({ do: 'step' }); html = await until((h) => ready(h) || h.includes('Your decision')); }
  expect(html).toContain('You are the Technical Lead. Confirm the items from MTG-002');
  expect(html).not.toContain('The task has an owner');
  await click({ do: 'reply', yes: false });
  expect(await until(ended)).toContain('You said no, so the system stopped here');
  await fresh();
  await start('a', { auto: true });
  await until(ended);
  for (const kind of ['merge', 'unknown', 'again', 'consent', 'mcp']) expect((await click({ do: 'extra', kind })).status, kind).toBe(200);
  html = await view();
  expect(html).toContain('merge_pull_request, level 4, queued');
  expect(html).toContain('delete_repository, level 4, refused');
  expect(html).toContain('Tasks: 6 before, 6 after');
  expect(html).toContain('The server offers 18 tools');
  expect(html.match(/<h3><span class="state good"/g)).toHaveLength(5);
}, 90_000);
test('every click shows something new', async () => {
  await fresh();
  await start('a');
  const events = async (html: string) => { const schema = html.match(/\/runs\/(run_\w+)\//)?.[1]; if (!schema) return 0; const db = new Db(testConfig().databaseUrl, schema); const [r] = await db.q('SELECT count(*)::int AS n FROM execution_event'); await db.close(); return r!.n; };
  let html = await until(ready), before = await events(html), clicks = 0;
  while (!ended(html)) {
    await click({ do: 'step' });
    html = await until((h) => ready(h) || ended(h));
    const now = await events(html);
    if (!ended(html)) expect(now).toBeGreaterThan(before);
    before = now; clicks++;
  }
  expect(clicks).toBeGreaterThan(10);
  expect(clicks).toBeLessThan(32);
}, 90_000);
test('a stop ends the run at once', async () => {
  await fresh();
  await start('b');
  await until(ready);
  await click({ do: 'stop' });
  expect(await view()).toContain('You stopped this run.');
});
test('the other pages open, and text from a transcript cannot become code', async () => {
  for (const [path, text] of [['/', 'Meetings turn into finished work'], ['/demo', 'Scenarios'], ['/assignment', 'The ten modules'], ['/meeting?id=incident', 'incident'], ['/meeting?id=%3Cscript%3E', 'Live meeting assistant'], ['/measures', 'Acknowledgement latency'], ['/limits', 'Live Google Chat'], ['/runs', 'All runs']] as const) {
    const reply = await fetch(url + path);
    const html = await reply.text();
    expect(reply.status, path).toBe(200);
    expect(html).toContain(text);
    expect(html).not.toContain('<script>');
    expect(reply.headers.get('content-security-policy')).toContain("default-src 'none'");
  }
});
test('every proof named on the assignment page exists', async () => {
  const { all, SHOW } = await import('../../observability/dashboards/assignment.ts');
  for (const where of all.map(([, , w]) => w).filter((w) => !w.startsWith('/'))) expect(existsSync(where), where).toBe(true);
  for (const path of new Set([...all.map(([, , w]) => w), ...SHOW.map(([, , , w]) => w)].filter((w) => w.startsWith('/')))) expect((await fetch(url + path)).status, path).toBe(200);
});
test('a person sees what the model found before they confirm it, and can read the report', async () => {
  await fresh();
  await start('a', { ask: true });
  let html = '';
  for (let i = 0; i < 12; i++) {
    html = await until((h) => ready(h) || h.includes('Your decision'));
    if (html.includes('Your decision')) break;
    await click({ do: 'step' });
  }
  expect(html).toContain('Actions it found');
  expect(html).toContain('Fix postcode validation on the address screen');
  expect(html).toContain('Ah, yes, that&#39;s mine.');
  await click({ do: 'stop' });
}, 90_000);
test('a run that the cleanup deleted does not block the page', async () => {
  for (const finished of [false, true]) {
    await click({ do: 'stop' }); await click({ do: 'new' });
    await start('e', { auto: finished });
    const html = await until(finished ? ended : ready);
    const schema = html.match(/\/runs\/(run_\w+)\//)![1]!;
    const db = new Db(testConfig().databaseUrl, schema); await db.drop(); await db.close(); made.delete(schema);
    expect(await until((h) => h.includes('id="start"'))).not.toContain(schema);
  }
  expect((await start('e')).status).toBe(200);
  await until(ready);
}, 90_000);
