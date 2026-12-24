import { afterAll, beforeAll, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import type { Context } from '../../src/context.ts';
import { ACTIONS } from '../../src/governance.ts';
import { runScenario } from '../../src/scenario.ts';
import { count, dispose, testConfig } from '../helpers.ts';

/** A real client starts the real server as a separate process and talks to it. */
let ctx: Context;
let taskId: string;
const client = new Client({ name: 'test', version: '1' });
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  return { failed: Boolean(r.isError), text: r.content[0].text as string };
};
beforeAll(async () => {
  const run = await runScenario('a', testConfig(), () => {});
  ctx = run.ctx;
  taskId = run.taskId!;
  const modes = Object.fromEntries(['CHAT', 'MEET', 'CALENDAR', 'DRIVE', 'GITHUB', 'TASKS', 'AI', 'APPROVER'].map((m) => [`${m}_MODE`, 'simulated']));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['src/main.ts', 'mcp', ctx.db.schema], env: { ...process.env as Record<string, string>, ...modes } }));
});
afterAll(async () => { await client.close(); await dispose(ctx); });

test('every registered tool is offered, with its owner and access', async () => {
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
  for (const t of tools) expect(t.description).toMatch(/Owner: .+ agent\. Access: (read|write)/);
  for (const t of TOOLS.filter((x) => x.access === 'write')) expect(ACTIONS[t.action!]!.agents).toContain(t.owner);
});
test('one task can be traced in both directions', async () => {
  const [chain] = JSON.parse((await call('get_task_chain', { task_id: taskId })).text);
  expect(chain).toMatchObject({ origin_meeting_id: 'MTG-001', meeting_id: 'MTG-002', validation_result: 'accepted' });
  expect((await call('get_chronology', { task_id: taskId })).text).toContain('transcript-report@');
});
test('a merge request only waits for a person', async () => {
  const before = await count(ctx, `approval WHERE action = 'merge_pull_request'`);
  expect(JSON.parse((await call('merge_pull_request', { pull_request: 'another-pull-request' })).text)).toMatchObject({ done: false });
  expect(await count(ctx, `approval WHERE action = 'merge_pull_request' AND decision IS NULL`)).toBe(before + 1);
});
test('a repeated proposal returns the first pull request, and an unconfirmed meeting is refused', async () => {
  const again = await call('propose_document_change', { meeting_id: 'MTG-002', document_id: 'PRD-ONB-001', change: 'x' });
  expect(JSON.parse(again.text)).toMatchObject({ created: false });
  expect(await call('propose_document_change', { meeting_id: 'MTG-001', document_id: 'PRD-ONB-001', change: 'x' })).toMatchObject({ failed: true });
});
test('wrong input is refused', async () => {
  const refused = await call('measure_latency', {}).then((r) => r.failed, () => true);
  expect(refused).toBe(true);
  expect(await call('find_meeting_slot', { participants: ['Somebody Else'], minutes: 30 })).toMatchObject({ failed: true });
});
