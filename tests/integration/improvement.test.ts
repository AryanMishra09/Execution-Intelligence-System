import { expect, test } from 'vitest';
import { handleInput, work, type Input } from '../../agents/orchestration/orchestrator.ts';
import { activeVersion, measureRelease, testRevision } from '../../agents/observability/improvement.ts';
import type { Context } from '../../src/context.ts';
import { compareVersions, type Evaluation } from '../../src/evaluation.ts';
import { kpis } from '../../agents/observability/reporting.ts';
import { PermanentError } from '../../src/jobs.ts';
import { count, dispose, testContext } from '../helpers.ts';

const ID = 'IMP-transcript-report-1.1.0';
const drain = async (ctx: Context) => { while (await work(ctx)); };
const send = async (ctx: Context, i: Input) => { await handleInput(ctx, i); await drain(ctx); };
const complain = (ctx: Context, user: string, meeting_id: string) => send(ctx, { kind: 'feedback_given', user, meeting_id, expected: 'Everything', happened: 'Something is missing' });
const example = (ctx: Context, user: string, meeting: string, timestamp: string, missing: 'decision' | 'reason') => send(ctx, { kind: 'feedback_answered', user, feedback_id: `FB-${meeting}-1`, timestamp, missing, text: 'This one', impact: 'I had to look it up' });
async function withReports(): Promise<Context> {
  const ctx = await testContext();
  for (const meeting_id of ['MTG-004', 'MTG-005']) await send(ctx, { kind: 'transcript_available', meeting_id });
  return ctx;
}
async function withPattern(): Promise<Context> {
  const ctx = await withReports();
  await complain(ctx, 'USR-05', 'MTG-005'); await example(ctx, 'USR-05', 'MTG-005', '00:01:46', 'reason');
  await complain(ctx, 'USR-04', 'MTG-004'); await example(ctx, 'USR-04', 'MTG-004', '00:02:48', 'decision');
  return ctx;
}
const ready = (ctx: Context, version: string, user = 'USR-02') => send(ctx, { kind: 'revision_ready', user, proposal_id: ID, version });
const answer = (ctx: Context, version: string, accepted: boolean, accept_failed_checks?: boolean, user = 'USR-01') => send(ctx, { kind: 'improvement_decided', user, proposal_id: ID, version, accepted, accept_failed_checks, text: 'My reason' });

/** A line that the report does not cite under Decisions. */
async function uncited(ctx: Context, meeting: string): Promise<string> {
  const [x] = await ctx.db.q('SELECT t.content, r.body FROM transcript t JOIN transcript_report r ON r.transcript_id = t.id WHERE t.meeting_id = $1', [meeting]);
  const cited = x!.body.decisions.flatMap((d: any) => d.citations.map((c: any) => c.timestamp));
  return [...x!.content.matchAll(/^\[(\d\d:\d\d:\d\d)\]/gm)].map((m) => m[1]).find((t: string) => !cited.includes(t));
}

test('a complaint is checked against the report before anything is proposed', async () => {
  const ctx = await withReports();
  await expect(complain(ctx, 'USR-05', 'MTG-001')).rejects.toThrow('has no report');
  await complain(ctx, 'USR-05', 'MTG-005');
  await expect(example(ctx, 'USR-04', 'MTG-005', '00:01:46', 'reason')).rejects.toThrow('does not wait for an answer');
  await expect(example(ctx, 'USR-05', 'MTG-005', '09:09:09', 'reason')).rejects.toThrow('no line at');
  await example(ctx, 'USR-05', 'MTG-005', '00:01:53', 'decision'); // The report has this decision.
  expect((await ctx.db.q('SELECT confirmed FROM feedback'))[0]!.confirmed).toBe(false);
  expect(await count(ctx, 'improvement_proposal')).toBe(0);
  await dispose(ctx);
});
test('two complaints about the same meeting are still one case', async () => {
  const ctx = await withReports();
  await complain(ctx, 'USR-05', 'MTG-005'); await example(ctx, 'USR-05', 'MTG-005', '00:01:46', 'reason');
  await complain(ctx, 'USR-06', 'MTG-005');
  await send(ctx, { kind: 'feedback_answered', user: 'USR-06', feedback_id: 'FB-MTG-005-2', timestamp: '00:01:46', missing: 'reason', text: 'x', impact: 'x' });
  expect((await ctx.db.q('SELECT DISTINCT level FROM improvement_proposal')).map((r) => r.level)).toEqual(['execution']);
  await dispose(ctx);
});
test('a version is used only after its test and the approval of the right person', async () => {
  const ctx = await withPattern();
  await expect(ready(ctx, '1.3.0', 'USR-04')).rejects.toThrow('Only Rohan Desai');
  await expect(ready(ctx, '9.9.9')).rejects.toThrow('There is no');
  await expect(ready(ctx, '1.0.0')).rejects.toThrow('not newer');
  await expect(answer(ctx, '1.3.0', true, true)).rejects.toThrow('not the last version tested');
  await ready(ctx, '1.3.0');
  await expect(answer(ctx, '1.3.0', true, true, 'USR-02')).rejects.toThrow('Only Meera Kulkarni');
  await expect(answer(ctx, '1.3.0', true)).rejects.toThrow('failed a check');
  expect(await activeVersion(ctx)).toBe('1.1.0');
  await answer(ctx, '1.3.0', true, true);
  expect(await activeVersion(ctx)).toBe('1.3.0');
  await answer(ctx, '1.3.0', true, true); // A second click changes nothing.
  expect(await count(ctx, 'prompt_release')).toBe(1);
  await expect(send(ctx, { kind: 'release_reversed', user: 'USR-02', proposal_id: ID, text: 'x' })).rejects.toThrow('Only Meera Kulkarni');
  await send(ctx, { kind: 'release_reversed', user: 'USR-01', proposal_id: ID, text: 'New complaints' });
  expect(await activeVersion(ctx)).toBe('1.1.0');
  await dispose(ctx);
});
test('a rejected version is never used, and the proposal stays open for a better one', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.4.0');
  await answer(ctx, '1.4.0', false);
  expect(await activeVersion(ctx)).toBe('1.1.0');
  expect(await count(ctx, `communication_event WHERE id LIKE '%:rejected:%' AND responder_id = 'USR-02'`)).toBe(1);
  expect((await ctx.db.q('SELECT status FROM improvement_proposal WHERE id = $1', [ID]))[0]!.status).toBe('proposed');
  await dispose(ctx);
});
test('the rule fails when one line is worse', () => {
  const result = (actions: number[], rejected: { id: string; reason: string }[] = []) => ({ version: 'x', results: [], rejected, scores: { model: 'm', scored: 8, rejected: [], decisions: [12, 13, 13], actions, reasons: [10, 13] } }) as Evaluation;
  const failed = (after: Evaluation) => compareVersions(result([26, 27, 30]), after, []).filter((c) => !c.passed).map((c) => c.check);
  expect(failed(result([26, 27, 30]))).toEqual([]);
  expect(failed(result([25, 27, 30]))).toEqual(['Actions are not worse']);
  expect(failed(result([26, 27, 30], [{ id: 'MTG-004', reason: 'x' }]))).toEqual(['Every report passes its checks']);
});
test('an earlier version can be handed in again after a worse one', async () => {
  const ctx = await withPattern();
  const later = () => ctx.clock.moveTo(new Date(ctx.clock.now().getTime() + 60_000));
  for (const [version, accepted] of [['1.3.0', false], ['1.4.0', false], ['1.3.0', true]] as const) { await ready(ctx, version); await answer(ctx, version, accepted, true); later(); }
  expect(await activeVersion(ctx)).toBe('1.3.0');
  expect(await count(ctx, `execution_event WHERE type = 'improvement_tested'`)).toBe(3);
  await dispose(ctx);
});
test('a test that runs twice changes nothing', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.3.0');
  await testRevision(ctx, ID, '1.3.0', ctx.clock.now().getTime());
  expect(await count(ctx, `execution_event WHERE type = 'improvement_tested'`)).toBe(1);
  await dispose(ctx);
});
test('a test that ends after the decision changes nothing', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.3.0');
  // The second test has its results and waits for the lock while the approver decides.
  let free = () => {};
  const tx = ctx.db.tx.bind(ctx.db);
  const waiting = new Promise<void>((go) => { free = go; });
  let first = true;
  ctx.db.tx = (async (...a: Parameters<typeof tx>) => { if (first && a[1] === 'improvement') { first = false; await waiting; } return tx(...a); }) as typeof ctx.db.tx;
  const slow = testRevision(ctx, ID, '1.4.0', ctx.clock.now().getTime() + 1);
  while (first) await new Promise((r) => setTimeout(r, 5));
  await answer(ctx, '1.3.0', true, true);
  free();
  await slow;
  expect((await ctx.db.q('SELECT status, to_version FROM improvement_proposal WHERE id = $1', [ID]))[0]).toEqual({ status: 'implemented', to_version: '1.3.0' });
  await dispose(ctx);
});
test('a model that cannot be reached is not a failed version', async () => {
  const ctx = await withPattern();
  // One answer of 1.2.0 was never saved, so the test needs the model.
  const saved = ctx.ports.ai;
  ctx.ports.ai = { complete: async () => { throw new Error('OpenAI returned 503'); } };
  await ready(ctx, '1.2.0');
  expect((await ctx.db.q(`SELECT status, last_error FROM job WHERE type = 'test_revision'`))[0]).toEqual({ status: 'ready', last_error: 'OpenAI returned 503' });
  expect(await count(ctx, `execution_event WHERE type = 'improvement_tested'`)).toBe(0);
  // A report that failed its own checks is a result.
  ctx.ports.ai = { complete: async () => { throw new PermanentError('failed its checks twice'); } };
  ctx.clock.moveTo(new Date(ctx.clock.now().getTime() + 6 * 60_000));
  await drain(ctx);
  expect(await count(ctx, `execution_event WHERE type = 'improvement_tested'`)).toBe(1);
  ctx.ports.ai = saved;
  await dispose(ctx);
});
test('an example that arrives after the test leads to a new test before a release', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.3.0');
  await complain(ctx, 'USR-06', 'MTG-004');
  await handleInput(ctx, { kind: 'feedback_answered', user: 'USR-06', feedback_id: 'FB-MTG-004-2', timestamp: await uncited(ctx, 'MTG-004'), missing: 'decision', text: 'x', impact: 'x' });
  await expect(handleInput(ctx, { kind: 'improvement_decided', user: 'USR-01', proposal_id: ID, version: '1.3.0', accepted: true, accept_failed_checks: true, text: 'x' })).rejects.toThrow('Wait for the new test');
  await drain(ctx);
  const [p] = await ctx.db.q('SELECT examples, test FROM improvement_proposal WHERE id = $1', [ID]);
  expect(p!.examples).toHaveLength(3);
  expect(p!.test.outdated).toBeUndefined();
  expect(p!.test.checks.find((c: any) => c.check === 'Every reported example is solved')).toMatchObject({ passed: false, detail: expect.stringContaining('of 3') });
  await answer(ctx, '1.3.0', true, true);
  expect(await activeVersion(ctx)).toBe('1.3.0');
  expect(await count(ctx, `approval WHERE action = 'release_prompt' AND decision IS NULL`)).toBe(0);
  await dispose(ctx);
});
test('a proposal about a version that was taken back is withdrawn, so no old version can return through it', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.3.0');
  await answer(ctx, '1.3.0', true, true);
  for (const m of ['MTG-001', 'MTG-008']) {
    await send(ctx, { kind: 'transcript_available', meeting_id: m });
    await complain(ctx, 'USR-05', m);
    await example(ctx, 'USR-05', m, await uncited(ctx, m), 'decision');
  }
  const second = 'IMP-transcript-report-1.3.0';
  await send(ctx, { kind: 'revision_ready', user: 'USR-02', proposal_id: second, version: '1.4.0' });
  await expect(ready(ctx, '1.4.0')).rejects.toThrow('already implemented');
  await send(ctx, { kind: 'release_reversed', user: 'USR-01', proposal_id: ID, text: 'New complaints' });
  await expect(send(ctx, { kind: 'revision_ready', user: 'USR-02', proposal_id: second, version: '1.4.0' })).rejects.toThrow('already rejected');
  await send(ctx, { kind: 'improvement_decided', user: 'USR-01', proposal_id: second, version: '1.4.0', accepted: true, accept_failed_checks: true, text: 'x' });
  expect(await activeVersion(ctx)).toBe('1.1.0');
  expect(await count(ctx, `approval WHERE action = 'release_prompt' AND decision IS NULL`)).toBe(0);
  expect(await count(ctx, `communication_event WHERE starts_with(id, 'COM-${second}:') AND responded_at IS NULL`)).toBe(0);
  // Whatever its state says, a proposal about another version than the one in use releases nothing.
  await ctx.db.q(`UPDATE improvement_proposal SET status = 'proposed' WHERE id = $1`, [second]);
  await expect(send(ctx, { kind: 'revision_ready', user: 'USR-02', proposal_id: second, version: '1.4.0' })).rejects.toThrow('not in use any more');
  await expect(send(ctx, { kind: 'improvement_decided', user: 'USR-01', proposal_id: second, version: '1.4.0', accepted: true, accept_failed_checks: true, text: 'x' })).rejects.toThrow('not in use any more');
  await dispose(ctx);
});
test('the effect of a release is judged by complaints for each report', async () => {
  for (const [complaints, effect] of [[0, 'better'], [6, 'not_better']] as const) {
    const ctx = await withPattern();
    await ready(ctx, '1.3.0');
    await answer(ctx, '1.3.0', true, true);
    await ctx.db.q(`INSERT INTO transcript SELECT (jsonb_populate_record(NULL::transcript, to_jsonb(t) || jsonb_build_object('id', 'T' || n, 'content_hash', 'c' || n))).* FROM (SELECT * FROM transcript LIMIT 1) t, generate_series(1, 5) n`);
    await ctx.db.q(`INSERT INTO transcript_report SELECT (jsonb_populate_record(NULL::transcript_report, to_jsonb(r) || jsonb_build_object('id', 'R' || n, 'transcript_id', 'T' || n, 'prompt_version', 'transcript-report@1.3.0'))).* FROM (SELECT * FROM transcript_report LIMIT 1) r, generate_series(1, 5) n`);
    await ctx.db.q(`INSERT INTO feedback SELECT (jsonb_populate_record(NULL::feedback, to_jsonb(f) || jsonb_build_object('id', 'F' || n, 'prompt_version', 'transcript-report@1.3.0', 'confirmed', true))).* FROM (SELECT * FROM feedback LIMIT 1) f, generate_series(1, $1::int) n`, [complaints]);
    await measureRelease(ctx, ID, 1);
    expect((await ctx.db.q('SELECT status, effect FROM improvement_proposal WHERE id = $1', [ID]))[0]).toEqual({ status: 'measured', effect });
    // Taken back is a failure, even if the figures looked better.
    await send(ctx, { kind: 'release_reversed', user: 'USR-01', proposal_id: ID, text: 'x' });
    expect((await kpis(ctx)).find((k) => k.id === 17)).toMatchObject({ value: 0, cases: 1 });
    await dispose(ctx);
  }
});
test('after a version was taken back, the old problem gets a new proposal, and the failure stays in the KPI', async () => {
  const ctx = await withPattern();
  await ready(ctx, '1.3.0');
  await answer(ctx, '1.3.0', true, true);
  await ctx.db.q(`UPDATE transcript_report SET prompt_version = 'transcript-report@1.3.0' WHERE id LIKE '%MTG-004%'`);
  await measureRelease(ctx, ID, 1); // Too few reports, so nothing is decided.
  expect((await ctx.db.q('SELECT status, effect FROM improvement_proposal WHERE id = $1', [ID]))[0]).toEqual({ status: 'implemented', effect: null });
  await send(ctx, { kind: 'release_reversed', user: 'USR-01', proposal_id: ID, text: 'No effect' });
  expect((await kpis(ctx)).find((k) => k.id === 17)).toMatchObject({ value: 0, cases: 1 });
  await complain(ctx, 'USR-06', 'MTG-005');
  await send(ctx, { kind: 'feedback_answered', user: 'USR-06', feedback_id: 'FB-MTG-005-2', timestamp: '00:01:46', missing: 'reason', text: 'x', impact: 'x' });
  expect(await count(ctx, `improvement_proposal WHERE id = '${ID}-2' AND status = 'proposed'`)).toBe(1);
  await dispose(ctx);
});
test('a version without scores shows no accuracy and no error', async () => {
  const ctx = await withPattern();
  await ctx.db.q(`INSERT INTO prompt_release (prompt_id, version, proposal_id, released_by, released_at) VALUES ('transcript-report', '1.5.0', $1, 'USR-01', now())`, [ID]);
  expect((await kpis(ctx)).find((k) => k.id === 2)).toMatchObject({ value: null, cases: 0 });
  await dispose(ctx);
});
