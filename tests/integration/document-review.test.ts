import { afterEach, expect, test, vi } from 'vitest';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { createDemoBranch, github } from '../../integrations/github/github.ts';
import { closePullRequestAsPerson } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { kpis } from '../../agents/observability/reporting.ts';
import { checkMerge } from '../../agents/documentation/review.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import { nextJobAt } from '../../src/jobs.ts';
import { DOCUMENTS } from '../../src/organisation.ts';
import { findAction, scenarioTask } from '../../src/scenario.ts';
import { count, dispose, testContext } from '../helpers.ts';

const CHANGE = 'DOC-MTG-002-PRD-ONB-001';
const at = (time: string) => new Date(`2027-01-05T${time}:00+05:30`);
async function until(ctx: Context, time: Date) {
  for (let next = await nextJobAt(ctx); next && next <= time; next = await nextJobAt(ctx)) { ctx.clock.moveTo(next); await work(ctx); }
  ctx.clock.moveTo(time);
}
/** A proposed change that waits for its review. */
async function proposed(): Promise<{ ctx: Context; ref: string }> {
  const ctx = await testContext();
  await handleInput(ctx, { kind: 'transcript_available', meeting_id: 'MTG-002' });
  await until(ctx, ctx.clock.now());
  await handleInput(ctx, { kind: 'extraction_confirmed', user: 'USR-02', text: 'ok', meeting_id: 'MTG-002', tasks: [{ action_id: await findAction(ctx, 'MTG-002-A2'), details: scenarioTask() }] });
  await until(ctx, ctx.clock.now());
  return { ctx, ref: (await ctx.db.q('SELECT pull_request_url AS ref FROM document_change WHERE id = $1', [CHANGE]))[0]!.ref };
}
const review = (ctx: Context, user: string, result: 'approved' | 'changes_requested') => handleInput(ctx, { kind: 'document_reviewed', user, change_id: CHANGE, result, text: 'My answer' });
const state = async (ctx: Context) => (await ctx.db.q('SELECT state FROM document_change'))[0]!.state;
const approvedKnowledge = (ctx: Context) => count(ctx, `decision WHERE knowledge_state = 'approved'`);
const editProposal = (ctx: Context, ref: string, content = 'other text') => ctx.db.outside(`UPDATE simulated_record SET body = body || $2 WHERE ref = $1`, [ref, { content }]);
const kpi4 = async (ctx: Context) => (await kpis(ctx)).find((k) => k.id === 4);
const openRequests = (ctx: Context, like: string) => count(ctx, `communication_event WHERE id LIKE '${like}' AND responded_at IS NULL`);
/** GitHub reports the merge of the unchanged text by somebody else. */
function mergedBy(ctx: Context, by: string, byPerson: boolean) {
  const real = ctx.ports.github.proposalState;
  ctx.ports.github.proposalState = async (key) => ({ ...(await real(key)), state: 'merged', by, byPerson });
}
afterEach(() => vi.unstubAllGlobals());

test('only the document owner reviews, and the first approval stands', async () => {
  const { ctx } = await proposed();
  await expect(review(ctx, 'USR-02', 'approved')).rejects.toThrow('Only Meera Kulkarni can review');
  await expect(handleInput(ctx, { kind: 'document_reviewed', user: 'USR-01', change_id: 'DOC-X', result: 'approved', text: 'x' })).rejects.toThrow('not a proposed document change');
  await review(ctx, 'USR-01', 'changes_requested');
  expect(await state(ctx)).toBe('proposed');
  expect(await count(ctx, `communication_event WHERE responder_id = 'USR-02' AND expected_outcome = 'Correct the text'`)).toBe(1);
  await review(ctx, 'USR-01', 'approved');
  await review(ctx, 'USR-01', 'changes_requested');
  expect(await state(ctx)).toBe('approved');
  await dispose(ctx);
});
test('an approved change stays unmerged until a person merges it, and the merge is recorded once', async () => {
  const { ctx, ref } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  await until(ctx, at('14:30'));
  expect(await state(ctx)).toBe('approved');
  expect(await count(ctx, `decision WHERE knowledge_state = 'approved'`)).toBe(0);
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, at('18:00'));
  expect(await state(ctx)).toBe('merged');
  expect(await count(ctx, `execution_event WHERE type = 'document_change_merged'`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'task_record_updated'`)).toBe(1);
  // The assigned task knows the new document. The drafts were never confirmed and are not touched.
  expect((await ctx.db.q(`SELECT id FROM task WHERE details ? 'document_changes'`))).toHaveLength(1);
  expect(await count(ctx, `job WHERE status = 'dead_letter'`)).toBe(0);
  await dispose(ctx);
});
test('a change that is closed without a merge changes nothing else', async () => {
  const { ctx, ref } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02', 'closed');
  await until(ctx, at('13:00'));
  expect(await state(ctx)).toBe('rejected');
  expect(await count(ctx, `decision WHERE knowledge_state = 'approved'`)).toBe(0);
  expect(await count(ctx, `execution_event WHERE type = 'task_record_updated'`)).toBe(0);
  await dispose(ctx);
});
test('a merge by somebody who is only known in GitHub is recorded under that name', async () => {
  const { ctx } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  mergedBy(ctx, 'some-login', true);
  await until(ctx, at('13:00'));
  expect((await ctx.db.q('SELECT merged_by, merged_by_login FROM document_change'))[0]).toEqual({ merged_by: null, merged_by_login: 'some-login' });
  expect(await approvedKnowledge(ctx)).toBeGreaterThan(0);
  await dispose(ctx);
});

test('a merge without the review of the owner is noticed, and the owner can still approve the text', async () => {
  const { ctx, ref } = await proposed();
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, at('11:00'));
  expect(await approvedKnowledge(ctx)).toBe(0);
  expect(await count(ctx, `execution_event WHERE type = 'document_change_merged' AND status = 'error'`)).toBe(1);
  expect(await count(ctx, `communication_event WHERE id LIKE '%:unapproved' AND responder_id = 'USR-01'`)).toBe(1);
  expect(await kpi4(ctx)).toMatchObject({ value: 0, cases: 1 }); // Counted at once, and not only after an answer.
  await review(ctx, 'USR-01', 'approved');
  await until(ctx, at('11:30'));
  expect(await approvedKnowledge(ctx)).toBeGreaterThan(0);
  expect(await count(ctx, `execution_event WHERE type = 'task_record_updated'`)).toBe(1);
  expect(await count(ctx, `communication_event WHERE id LIKE '%:unapproved' AND responded_at IS NULL`)).toBe(0);
  await dispose(ctx);
});
test('an approval counts only for the text that the owner saw', async () => {
  const { ctx, ref } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  await editProposal(ctx, ref);
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, at('13:00'));
  expect(await approvedKnowledge(ctx)).toBe(0);
  expect((await ctx.db.q('SELECT merged_as_reviewed FROM document_change'))[0]!.merged_as_reviewed).toBe(false);
  await dispose(ctx);
});
test('after a correction the owner is asked again, once', async () => {
  const { ctx, ref } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'changes_requested');
  await editProposal(ctx, ref);
  await until(ctx, at('17:00'));
  expect(await count(ctx, `communication_event WHERE id LIKE '%:again:%'`)).toBe(1);
  await review(ctx, 'USR-01', 'approved');
  expect(await state(ctx)).toBe('approved');
  expect(await openRequests(ctx, '%:changes:%')).toBe(0);
  await dispose(ctx);
});
test('an answer about an earlier text does not approve the new one', async () => {
  const { ctx, ref } = await proposed();
  await editProposal(ctx, ref);
  ctx.clock.moveTo(at('10:31'));
  await review(ctx, 'USR-01', 'approved');
  expect(await state(ctx)).toBe('proposed');
  expect(await openRequests(ctx, '%:again:%')).toBe(1);
  await review(ctx, 'USR-01', 'approved'); // Now the owner has been asked about the new text.
  expect(await state(ctx)).toBe('approved');
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, at('13:00'));
  expect(await approvedKnowledge(ctx)).toBeGreaterThan(0);
  await dispose(ctx);
});
test('the owner is told about every change of the text, also when it goes back and forth', async () => {
  const { ctx, ref } = await proposed();
  for (const [text, time] of [['A', '11:30'], ['B', '12:30'], ['A', '13:30'], ['B', '14:30']] as const) { await editProposal(ctx, ref, text); await until(ctx, at(time)); }
  expect(await count(ctx, `communication_event WHERE id LIKE '%:again:%'`)).toBe(4);
  await dispose(ctx);
});
test('an answer that arrives after the merge does not make it an approved merge', async () => {
  const { ctx, ref } = await proposed();
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  ctx.clock.moveTo(at('10:40'));
  await review(ctx, 'USR-01', 'approved');
  await until(ctx, at('12:00'));
  expect(await state(ctx)).toBe('merged');
  expect(await count(ctx, `execution_event WHERE type = 'document_change_merged' AND status = 'error'`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'document_change_merged'`)).toBe(1);
  expect(await approvedKnowledge(ctx)).toBeGreaterThan(0); // The owner did agree to this text.
  expect(await kpi4(ctx)).toMatchObject({ value: 0, cases: 1 });
  expect(await count(ctx, `communication_event WHERE expected_outcome = 'Merge the pull request'`)).toBe(0);
  await dispose(ctx);
});
test('a changed text that is already merged is not approved by an answer about the earlier one', async () => {
  const { ctx, ref } = await proposed();
  await editProposal(ctx, ref);
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  ctx.clock.moveTo(at('10:40'));
  await review(ctx, 'USR-01', 'approved');
  expect(await approvedKnowledge(ctx)).toBe(0);
  expect(await openRequests(ctx, '%:unapproved')).toBe(1);
  await review(ctx, 'USR-01', 'approved');
  expect(await approvedKnowledge(ctx)).toBeGreaterThan(0);
  await dispose(ctx);
});
test('a merge by a program needs the agreement of the owner', async () => {
  const { ctx } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  mergedBy(ctx, 'robot', false);
  await until(ctx, at('13:00'));
  expect(await approvedKnowledge(ctx)).toBe(0);
  expect(await openRequests(ctx, '%:unapproved')).toBe(1);
  await dispose(ctx);
});
test('parallel checks record a merge once', async () => {
  const { ctx, ref } = await proposed();
  ctx.clock.moveTo(at('11:00'));
  await review(ctx, 'USR-01', 'approved');
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await Promise.all([1, 2, 3, 4].map(() => checkMerge(ctx, CHANGE, { attempts: 1, max_attempts: 4 })));
  expect(await count(ctx, `execution_event WHERE type = 'document_change_merged'`)).toBe(1);
  expect(await count(ctx, `execution_event WHERE type = 'knowledge_approved'`)).toBe(1);
  expect(await openRequests(ctx, `COM-${CHANGE}:merge%`)).toBe(0);
  await dispose(ctx);
});
test('a long GitHub outage does not end the watch', async () => {
  const { ctx, ref } = await proposed();
  const ask = ctx.ports.github.proposalState;
  ctx.ports.github.proposalState = async () => { throw new Error('GitHub returned 503'); };
  await until(ctx, at('16:00'));
  expect(await openRequests(ctx, '%:unreachable:%')).toBe(2); // One on each of the two working days.
  ctx.ports.github.proposalState = ask;
  await review(ctx, 'USR-01', 'approved');
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, new Date('2027-01-06T12:00:00+05:30'));
  expect(await state(ctx)).toBe('merged');
  expect(await openRequests(ctx, '%:unreachable:%')).toBe(0);
  await dispose(ctx);
});
test('a proposal of an outside client is reviewed and watched too', async () => {
  const { ctx } = await proposed();
  const [decision] = await ctx.db.q(`SELECT id FROM decision WHERE id LIKE 'MTG-002-D%' ORDER BY id`);
  const document = await ctx.ports.github.readFile(DOCUMENTS['SPEC-PAY-001']!.path);
  const line = document.split('\n').find((l) => l.length > 40 && document.split(l).length === 2)!;
  ctx.ports.ai = { complete: async (prompt) => ({ model: 'm', output: prompt.id === 'document-comparison' ? { findings: [] } : { summary: 's', edits: [{ find: line, replace: `${line} New.`, decision_ids: [decision!.id] }] } }) };
  const made: any = await TOOLS.find((t) => t.name === 'propose_document_change')!.run(ctx, { meeting_id: 'MTG-002', document_id: 'SPEC-PAY-001', change: 'x' });
  expect(await openRequests(ctx, 'COM-MTG-002:SPEC-PAY-001:review')).toBe(1);
  await closePullRequestAsPerson(ctx.db, made.ref, 'USR-02');
  await until(ctx, at('13:00'));
  expect(await openRequests(ctx, 'COM-DOC-MTG-002-SPEC-PAY-001:unapproved')).toBe(1);
  await dispose(ctx);
});
test('GitHub errors on different days do not stop the watch', async () => {
  const { ctx, ref } = await proposed();
  const ask = ctx.ports.github.proposalState;
  let n = 0;
  ctx.ports.github.proposalState = async (key) => { if (++n % 2) throw new Error('GitHub returned 503'); return ask(key); };
  await until(ctx, new Date('2027-01-08T18:00:00+05:30'));
  expect(n).toBeGreaterThan(20);
  expect(await count(ctx, `job WHERE status = 'dead_letter'`)).toBe(0);
  ctx.ports.github.proposalState = ask;
  await closePullRequestAsPerson(ctx.db, ref, 'USR-02');
  await until(ctx, new Date('2027-01-11T12:00:00+05:30'));
  expect(await state(ctx)).toBe('merged');
  await dispose(ctx);
});

test('GitHub: the state comes from the pull request itself, and the demonstration branch is a copy of main', async () => {
  const calls: string[] = [];
  const head = { sha: 'h1' };
  let pull: object = { state: 'open', merged: false, head };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url.split('/repos/o/r')[1]} ${init.body ?? ''}`.trim());
    const body = url.includes('/pulls?') ? [{ number: 7, html_url: 'https://pr/7' }] : url.includes('/pulls/7') ? pull : { object: { sha: 'c1' } };
    return new Response(JSON.stringify(body));
  });
  const repo = { owner: 'o', repo: 'r', token: 't' };
  const live = github({ ...repo, base: 'demo/run_c_1' }, 'run_c_1');
  expect(await live.proposalState('k')).toEqual({ state: 'open', head: 'h1', by: null, byPerson: false });
  pull = { state: 'closed', merged: false, head };
  expect(await live.proposalState('k')).toEqual({ state: 'closed', head: 'h1', by: null, byPerson: false });
  pull = { state: 'closed', merged: true, head, merged_by: { login: 'person', type: 'User' } };
  expect(await live.proposalState('k')).toEqual({ state: 'merged', head: 'h1', by: 'person', byPerson: true });
  pull = { state: 'closed', merged: true, head, merged_by: { login: 'robot', type: 'Bot' } };
  expect((await live.proposalState('k')).byPerson).toBe(false);
  calls.length = 0;
  expect(await createDemoBranch(repo, 'run_c_1')).toBe('demo/run_c_1');
  expect(calls).toEqual(['GET /git/ref/heads/main', 'POST /git/refs {"ref":"refs/heads/demo/run_c_1","sha":"c1"}']);
});
