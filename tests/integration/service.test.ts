import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { request as httpRequest } from 'node:http';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { work } from '../../agents/orchestration/orchestrator.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { createService, sign } from '../../src/server.ts';
import { runScenario } from '../../src/scenario.ts';
import { count, dispose, testConfig, testContext } from '../helpers.ts';

let ctx: Context, run: Context, server: Server, url: string, taskId: string;
beforeAll(async () => {
  ctx = await testContext();
  const scenario = await runScenario('b', testConfig(), () => {});
  [run, taskId] = [scenario.ctx, scenario.taskId!];
  server = createService(ctx, { webhook: 'webhook-secret', mcp: 'mcp-token' });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.closeAllConnections(); server.close(); await dispose(ctx); await dispose(run); });

const post = (path: string, input: unknown, change: { secret?: string; time?: number } = {}) => {
  const [body, time] = [JSON.stringify(input), String(change.time ?? Date.now())];
  return fetch(url + path, { method: 'POST', body, headers: { 'x-timestamp': time, 'x-signature': sign(change.secret ?? 'webhook-secret', time, body) } });
};
const delivery = () => ({ kind: 'transcript_delivered', content: readProjectFile(transcriptFile('MTG-001')), source_ref: 'upload-1' });

test('a transcript with a wrong signature, an old one and a wrong form are refused', async () => {
  expect((await post('/webhooks/transcript', delivery(), { secret: 'guess' })).status).toBe(401);
  expect((await post('/webhooks/transcript', delivery(), { time: Date.now() - 6 * 60_000 })).status).toBe(401);
  expect((await post('/webhooks/transcript', { ...delivery(), extra: 1 })).status).toBe(400);
  expect((await post('/webhooks/transcript', { kind: 'task_acknowledged', user: 'USR-04', task_id: 'x', text: 'x' })).status).toBe(400);
  expect((await post('/webhooks/transcript', { ...delivery(), content: 'x'.repeat(1_100_000) })).status).toBe(413);
  expect(await count(ctx, 'transcript')).toBe(0);
});
test('a signed transcript is processed by the worker, and a second delivery changes nothing', async () => {
  expect((await post('/webhooks/transcript', delivery())).status).toBe(202);
  while (await work(ctx));
  expect(await count(ctx, 'transcript_report')).toBe(1);
  expect(await count(ctx, `simulated_record WHERE system = 'drive'`)).toBe(1);
  const tasks = await count(ctx, 'task');
  expect(tasks).toBeGreaterThan(0);
  expect((await post('/webhooks/transcript', delivery())).status).toBe(202);
  while (await work(ctx));
  expect(await count(ctx, 'task')).toBe(tasks);
});
test('a person who may not do something gets a clear refusal', async () => {
  const reply = await post('/inputs', { kind: 'extraction_confirmed', user: 'USR-04', text: 'ok', meeting_id: 'MTG-001', tasks: [] });
  expect(reply.status).toBe(422);
  expect(await reply.text()).toContain('Only Rohan Desai can confirm');
});
test('the newer messages pass the form check and reach their rules', async () => {
  // 422 comes from the rule behind the form. 400 would mean that the form refuses the message.
  const inputs = [{ kind: 'milestone_reached', task_id: 'x', milestone: 'draft' }, { kind: 'meeting_cancelled', proposal: 'x', reschedule: true, suggested: '2027-01-05T15:00:00+05:30' }, { kind: 'request_answered', request: 'x', result: 'done' }, { kind: 'deliverable_submitted', task_id: 'x', document: 'd', test_evidence: 'Two tests pass' }];
  for (const input of inputs) expect((await post('/inputs', { user: 'USR-04', text: 'x', ...input })).status, input.kind).toBe(422);
  expect((await post('/inputs', { user: 'USR-04', text: 'x', kind: 'request_answered', request: 'x', result: 'maybe' })).status).toBe(400);
});
test('the same signed message counts once, and a failure on our side can be sent again', async () => {
  const input = { kind: 'meeting_completed', meeting_id: 'MTG-006' };
  const time = Date.now();
  const real = ctx.db.q;
  ctx.db.q = (() => Promise.reject(new Error('database is down'))) as typeof ctx.db.q;
  expect((await post('/inputs', input, { time })).status).toBe(503);
  ctx.db.q = real;
  for (let i = 0; i < 2; i++) expect((await post('/inputs', input, { time })).status).toBe(202);
  expect(await count(ctx, `execution_event WHERE type = 'meeting_completed' AND meeting_id = 'MTG-006'`)).toBe(1);
});
test('two copies of a message at the same time: the second one waits and works if the first fails', async () => {
  const input = { kind: 'meeting_completed', meeting_id: 'MTG-005' };
  const time = Date.now();
  const real = ctx.db.q;
  let slow = true;
  ctx.db.q = (async (sql: string, params: any) => { if (slow && sql.startsWith('INSERT INTO meeting')) { slow = false; await new Promise((r) => setTimeout(r, 200)); throw new Error('lost'); } return real.call(ctx.db, sql, params); }) as typeof ctx.db.q;
  const first = post('/inputs', input, { time });
  await new Promise((r) => setTimeout(r, 80));
  const second = post('/inputs', input, { time });
  expect([(await first).status, (await second).status]).toEqual([503, 202]);
  ctx.db.q = real;
  expect(await count(ctx, `execution_event WHERE type = 'meeting_completed' AND meeting_id = 'MTG-005'`)).toBe(1);
});
test('mistakes of the sender are not reported as failures of the service', async () => {
  const handoff = (more: object) => post('/inputs', { kind: 'handoff_started', user: 'USR-04', task_id: 'x', to: 'USR-05', package: {}, ...more });
  expect((await handoff({ package: { done: 5 } })).status).toBe(400);
  expect((await handoff({ task_id: 'x\u0000y' })).status).toBe(400);
  expect((await handoff({ user: 'USR-99' })).status).toBe(422);
});
test('MCP over HTTP needs the token, and offers the tools and all skills', async () => {
  expect((await fetch(`${url}/mcp`, { method: 'POST', body: '{}', headers: { authorization: 'Bearer wrong' } })).status).toBe(401);
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { requestInit: { headers: { authorization: 'Bearer mcp-token' } } }));
  expect((await client.listTools()).tools.length).toBeGreaterThan(10);
  expect((await client.listResources()).resources).toHaveLength(18);
  const skill = await client.readResource({ uri: 'skill://latency-detection' });
  expect((skill.contents[0] as { text: string }).text).toContain('## 11. Test cases');
  await client.close();
});
test('all dashboard views show the run, and every event link works', async () => {
  const base = `${url}/runs/${run.db.schema}`;
  const views = Object.fromEntries(await Promise.all(['overview', 'communication', 'dependencies', 'chronology', 'latency', 'workspace', 'kpis', 'events'].map(async (v) => { const r = await fetch(`${base}/${v}`); expect(r.status, v).toBe(200); return [v, await r.text()]; })));
  expect(views.overview).toContain('Karan Malhotra');
  expect(views.latency).toContain('Over the limit');
  expect(views.chronology).toContain('reminder sent');
  const links = [...new Set(Object.values(views).flatMap((v) => [...String(v).matchAll(/href="(\/runs\/[^"]+)"/g)].map((m) => m[1]!.replaceAll('&#38;', '&'))))];
  expect(links.length).toBeGreaterThan(20);
  for (const link of links) { const r = await fetch(url + link); expect(r.status, link).toBe(200); if (link.includes('/events?task=')) expect(await r.text(), link).not.toContain('No events.'); }
  expect((await fetch(`${url}/runs/public/overview`)).status).toBe(404);
  expect(await (await fetch(`${url}/runs`)).text()).toContain('All people and meetings are synthetic');
});
test('text from people is never executed as HTML', async () => {
  await run.db.q('UPDATE task SET title = $2 WHERE id = $1', [taskId, '<script>alert(1)</script>']);
  for (const v of ['overview', 'chronology', 'latency', 'workspace', 'kpis']) expect(await (await fetch(`${url}/runs/${run.db.schema}/${v}`)).text()).not.toContain('<script>alert');
});
test('the dashboard does not answer to a public address', async () => {
  const status = await new Promise((resolve) => httpRequest(url, { headers: { host: 'my-tunnel.example' } }, (r) => { r.resume(); resolve(r.statusCode); }).end());
  expect(status).toBe(403);
});
test('a run from an older version gets a friendly page and is not changed', async () => {
  const [last] = await run.db.q('DELETE FROM schema_migration WHERE name = (SELECT max(name) FROM schema_migration) RETURNING *');
  const page = await fetch(`${url}/runs/${run.db.schema}/chronology`);
  expect(page.status).toBe(200);
  expect(await page.text()).toContain('This run is from an older version');
  await run.db.q('INSERT INTO schema_migration (name, applied_at) VALUES ($1, $2)', [last!.name, last!.applied_at]);
});
