import { expect, test } from 'vitest';
import { handleInput } from '../../agents/orchestration/orchestrator.ts';
import { runScenario } from '../../src/scenario.ts';
import { count, dispose, testConfig } from '../helpers.ts';

const failed = (checks: { name: string; passed: boolean; found: unknown }[]) => checks.filter((c) => !c.passed);

test('Scenario A: from the stand-up to the closed task', async () => {
  const { ctx, taskId, checks } = await runScenario('a', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);

  // Everything arrives a second time. Nothing new may be created.
  const before = await count(ctx, 'simulated_record');
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await handleInput(ctx, { kind: 'task_acknowledged', user: 'USR-08', task_id: taskId!, text: 'again' });
  await handleInput(ctx, { kind: 'validation_result', user: 'USR-03', task_id: taskId!, result: 'accepted', text: 'again' });
  expect(await count(ctx, 'simulated_record')).toBe(before);

  // The owner cannot accept their own work.
  await expect(handleInput(ctx, { kind: 'validation_result', user: 'USR-08', task_id: taskId!, result: 'accepted', text: 'done' })).rejects.toThrow('Only Ananya Iyer');
  await dispose(ctx);
});
test('Scenario B: missing acknowledgement and a dependency', async () => {
  const { ctx, checks } = await runScenario('b', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);
  await dispose(ctx);
});
test('Scenario E: late and repeated transcript', async () => {
  const { ctx, checks } = await runScenario('e', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);
  await dispose(ctx);
});
test('Scenario C: a person reviews and merges, and the records follow', async () => {
  const { ctx, checks } = await runScenario('c', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);
  await dispose(ctx);
});
test('Scenario D: feedback becomes a tested and approved prompt version', async () => {
  const { ctx, checks } = await runScenario('d', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);
  await dispose(ctx);
});
test('Scenario F: live meeting, handoff, new date and rework', async () => {
  const { ctx, checks } = await runScenario('f', testConfig(), () => {});
  expect(failed(checks)).toEqual([]);
  await dispose(ctx);
});
