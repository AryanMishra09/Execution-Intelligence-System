import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { handleInput, work, type Input } from '../agents/orchestration/orchestrator.ts';
import { chronology, latencies } from '../agents/observability/agent.ts';
import { taskIdFor, type TaskDetails } from '../agents/project-management/agent.ts';
import { fromChatEvent, toChatEvent, type ChatEvent } from '../integrations/google-workspace/chat-format.ts';
import { closePullRequestAsPerson, keepChatEvent } from '../integrations/simulated.ts';
import { createDemoBranch } from '../integrations/github/github.ts';
import type { Config } from './config.ts';
import type { Context } from './context.ts';
import { emit } from './events.ts';
import { act } from './governance.ts';
import { enqueue, nextJobAt } from './jobs.ts';
import { createContext } from './setup.ts';
import { MEETINGS } from './evaluation.ts';
import { inputWords, jobWords } from '../observability/dashboards/story.ts';
import { DOCUMENTS, userById } from './organisation.ts';
import { InputRefused } from './validate.ts';
import { addMinutes, iso, istDate, istTime } from './time.ts';

export type Check = { name: string; passed: boolean; found: unknown };
export type ScenarioRun = { ctx: Context; taskId: string | undefined; checks: Check[]; stopped?: string };
type Timed = { at: string; kind: string; [k: string]: any };

const load = (path: string) => JSON.parse(readFileSync(new URL(`../tests/fixtures/${path}`, import.meta.url), 'utf8'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Scenario B starts as Scenario A does, and leaves it when the task is assigned. */
function inputsFor(name: string, scenario: any): Timed[] {
  if (name !== 'b') return scenario.inputs;
  const [assigned, ...replies] = scenario.inputs as Timed[];
  const before = (load('scenarios/scenario-a.json').inputs as Timed[]).filter((i) => i.at < assigned!.at);
  return [...before.map((i) => (i.kind === 'extraction_confirmed' && !i.tasks ? { ...i, at: assigned!.at } : i)), ...replies];
}

/** The details that the Technical Lead gives for the task in Scenarios A and B. */
export function scenarioTask(): TaskDetails {
  const { source_item: _, ...details } = load('scenarios/scenario-a.json').task;
  return details;
}

/** The Technical Lead's choice: the extracted action that quotes the same lines as the expected one. */
export async function findAction(ctx: Context, sourceItem: string): Promise<string> {
  const meetingId = sourceItem.slice(0, 7);
  const file = { 'MTG-001': '01-straightforward-standup', 'MTG-002': '02-complex-technical-discussion' }[meetingId];
  const expected = load(`expected/${file}.json`).action_items.find((a: any) => a.id === sourceItem);
  const found = await ctx.db.q('SELECT id, citations FROM action_item WHERE id LIKE $1 AND commitment = $2 ORDER BY id', [`${meetingId}-A%`, 'firm']);
  const shared = (a: any) => a.citations.filter((c: any) => expected.citations.some((e: any) => e.timestamp === c.timestamp)).length;
  const best = found.sort((a, b) => shared(b) - shared(a))[0];
  if (!best || !shared(best)) throw new Error(`The report has no action that matches ${sourceItem}`);
  return best.id;
}

export const SCENARIOS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
export type ScenarioName = (typeof SCENARIOS)[number];
const MERGE_WAIT_MINUTES = 15;
const LIVE_SERVICES = ['fibery', 'github', 'calendar', 'drive', 'ai'] as const;

/** With a live approver, a person answers these steps in the terminal. A rejection in the script is not asked. */
function questionFor(i: Input): string | undefined {
  if (i.kind === 'extraction_confirmed' && i.tasks[0]) return `You are the Technical Lead. Confirm the items from ${i.meeting_id} and assign "${i.tasks[0]!.details.title}"?`;
  if (i.kind === 'extraction_confirmed') return `You are the Technical Lead. Confirm the items from ${i.meeting_id}? No task is assigned yet.`;
  if (i.kind === 'change_answered' && i.accepted) return 'You are the Technical Lead. Agree to the new due date?';
  if (i.kind === 'validation_result' && i.result === 'accepted') return 'You are the reviewer. Accept the submitted work?';
  if (i.kind === 'document_reviewed' && i.result === 'approved') return 'You are the Product Manager. Approve the change of your document?';
  if (i.kind === 'improvement_decided' && i.accepted) return `You are the Product Manager. Release prompt version ${i.version}${i.accept_failed_checks ? ', although one check failed' : ''}?`;
  return undefined;
}

/** Waits until a person has merged the pull request on the GitHub page. Returns false if nobody did. */
async function mergedByPerson(ctx: Context, change: { ref: string; key: string }, canWait: boolean, onWait: () => Promise<void> | undefined): Promise<boolean> {
  ctx.log(`\n>>> Please open ${change.ref} and merge it.${canWait ? ` I look every 5 seconds, for up to ${MERGE_WAIT_MINUTES} minutes.` : ''}\n`);
  for (let i = 0; i < (canWait ? MERGE_WAIT_MINUTES * 12 : 1); i++) {
    await onWait();
    if (i) await sleep(5000);
    // One question without an answer does not end the run.
    const state = await ctx.ports.github.proposalState(change.key).then((p) => p.state, (error: Error) => { ctx.log(`GitHub did not answer: ${error.message}`); return 'open'; });
    if (state !== 'open') return state === 'merged';
  }
  return false;
}

/** Whoever shows the run: the terminal or the demonstration page. */
export type Presenter = {
  /** Answers for the person whose decision is needed. */
  approve?(question: string): Promise<boolean>;
  started?(ctx: Context): void;
  /** Called before each step. The step runs when the promise is fulfilled. */
  next?(step: { at: Date; what: string }): Promise<void>;
  /** Somebody watches, so the run can wait until the pull request is merged on GitHub. */
  waitForMerge?(ref: string): Promise<void>;
};

export async function runScenario(name: ScenarioName, config: Config, log: (line: string) => void, presenter: Presenter = {}): Promise<ScenarioRun> {
  const { approve } = presenter;
  const scenario = load(`scenarios/scenario-${name}.json`);
  const base = name === 'b' || name === 'c' ? load('scenarios/scenario-a.json') : scenario;
  const all = inputsFor(name, scenario);
  const inputs = all.filter((i) => i.kind !== 'transcript_fetch');
  const failures = all.filter((i) => i.kind === 'transcript_fetch' && i.result === 'error').map((i) => i.error);
  const schema = `run_${name}_${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}${randomInt(100, 1000)}`; // Two runs can start in the same millisecond.
  // Scenario C ends with a real merge. It goes into a copy of the main branch, so the scenario can be repeated.
  const { GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_TOKEN: token, GITHUB_DEFAULT_BRANCH: main } = process.env;
  const githubBase = name === 'c' && config.modes.github === 'live' ? await createDemoBranch({ owner, repo, token, base: main || 'main' }, schema) : undefined;
  const ctx = await createContext(config, schema, name.toUpperCase(), new Date(inputs[0]!.at), log, { failures, busy: base.calendars?.busy, date: base.calendars?.date, githubBase });
  presenter.started?.(ctx);
  let taskId: string | undefined;
  let chatMessages = 0;
  const end = (status: 'completed' | 'failed') => ctx.db.q('UPDATE execution_instance SET status = $3, ended_at = $2 WHERE id = $1', [ctx.executionId, ctx.clock.now(), status]);
  /** A no is a decision too, so it is stored with the name of the person. */
  const stop = async (question: string, user: string, stopped: string): Promise<ScenarioRun> => {
    await emit(ctx, { type: 'approval_recorded', actor: userById(user).name, to: 'rejected', evidence: `The answer was no: "${question}"` });
    await end('failed');
    return { ctx, taskId, checks: [], stopped };
  };

  /** A lost connection is tried again. The message was undone completely, so a second attempt is safe. */
  async function deliver(input: Input): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try { return await handleInput(ctx, input); } catch (error) {
        if (error instanceof InputRefused) throw error;
        const text = error instanceof Error ? error.message : String(error);
        await emit(ctx, { type: 'step_failed', actor: 'Orchestration', error: text, evidence: `The answer could not be handled, attempt ${attempt} of 3` });
        if (attempt === 3) throw error;
        await sleep(config.retryWaitMs * attempt);
      }
    }
  }

  async function toInput(i: Timed): Promise<Input> {
    // The lead says which drafts need no task. The numbers come from the report of this run.
    const dismissed = await Promise.all(((i.dismissed_items ?? []) as string[]).map((item) => findAction(ctx, item)));
    const more = dismissed.length ? { dismissed_actions: dismissed } : {};
    if (i.kind === 'extraction_confirmed' && i.tasks) {
      const tasks: { action_id: string; details: TaskDetails }[] = [];
      for (const { source_item, ...details } of i.tasks) tasks.push({ action_id: await findAction(ctx, source_item), details });
      if (tasks[0]) taskId = taskIdFor(tasks[0].action_id);
      return { kind: 'extraction_confirmed', user: i.user, text: i.text, meeting_id: i.meeting_id, tasks, ...more };
    }
    if (i.kind !== 'extraction_confirmed') { const { source_item, ...rest } = i; if (rest.request) rest.request = rest.request.replace('{task}', taskId); return { ...rest, task_id: source_item ? taskIdFor(await findAction(ctx, source_item)) : taskId } as unknown as Input; }
    const { source_item, ...details } = base.task as TaskDetails & { source_item: string };
    const actionId = await findAction(ctx, source_item);
    taskId = taskIdFor(actionId);
    return { kind: 'extraction_confirmed', user: i.user, text: i.text, meeting_id: source_item.slice(0, 7), tasks: [{ action_id: actionId, details }], ...more };
  }

  // The service looks for problems every hour, and so does each scenario.
  for (let at = new Date(inputs[0]!.at); at <= new Date(scenario.until ?? inputs.at(-1)!.at); at = addMinutes(at, 60)) await enqueue(ctx, `watch:${iso(at)}`, 'watch', {}, at);

  // Whatever happens next, a due job or an input, moves the clock forward.
  try { while (true) {
    ctx.scripted = true;
    const jobAt = await nextJobAt(ctx);
    const input = inputs[0];
    // The scenario ends with its last input. Later timers belong to a story that is not written.
    const last = scenario.until ? new Date(scenario.until) : ctx.clock.now();
    if (!input && (!jobAt || jobAt > last)) break;
    const runJob = jobAt && (!input || jobAt <= new Date(input.at));
    const at = runJob ? jobAt : new Date(input!.at);
    const wait = (at.getTime() - ctx.clock.now().getTime()) / 1000 / config.clockScale;
    if (presenter.next) {
      const [job] = runJob ? await ctx.db.q(`SELECT type FROM job WHERE status = 'ready' ORDER BY run_after, id LIMIT 1`) : [];
      // The hourly check mostly finds nothing. It runs without a stop, and its findings appear as events.
      if (job?.type !== 'watch') await presenter.next({ at, what: job ? jobWords(job.type) : inputWords(input!.kind, input!.user && userById(input!.user).name) });
    } else if (wait > 0 && config.maxWaitSeconds > 0) await sleep(Math.min(wait, config.maxWaitSeconds) * 1000);
    ctx.clock.moveTo(at);
    if (runJob) {
      // The clock of the story jumps, and a real service needs real time to recover.
      const [{ attempts }] = await ctx.db.q(`SELECT coalesce((SELECT attempts FROM job WHERE status = 'ready' ORDER BY run_after, id LIMIT 1), 0) AS attempts`) as [{ attempts: number }];
      if (attempts && LIVE_SERVICES.some((s) => config.modes[s] === 'live')) await sleep(config.retryWaitMs * attempts);
      await work(ctx);
    }
    else if (input!.kind === 'pull_request_merged') {
      // A person does this in GitHub, not through the service.
      const { user, change_id } = inputs.shift()!;
      const [change] = await ctx.db.q(`SELECT pull_request_url AS ref, meeting_id || ':' || document_id || ':github' AS key FROM document_change WHERE id = $1`, [change_id]);
      if (config.modes.github === 'simulated') {
        const question = `You are ${userById(user).name} on GitHub. Merge the pull request?`;
        if (config.modes.approver === 'live' && approve && !(await approve(question))) return await stop(question, user, 'You did not merge the pull request, so the system stopped here. The approved document has not changed.');
        await closePullRequestAsPerson(ctx.db, change!.ref, user);
      } else if (!(await mergedByPerson(ctx, change as { ref: string; key: string }, Boolean(process.stdin.isTTY || presenter.waitForMerge), () => presenter.waitForMerge?.(change!.ref)))) return await stop('Merge the pull request?', user, 'Nobody merged the pull request, so the system stopped here. The approved document has not changed.');
    }
    else {
      const next = await toInput(inputs.shift()!);
      const question = config.modes.approver === 'live' ? questionFor(next) : undefined;
      if (question && approve) {
        if (!(await approve(question))) return await stop(question, (next as { user: string }).user, 'You said no, so the system stopped here. Nothing was assigned, closed or released after your answer.');
        ctx.scripted = false;
      }
      if ('user' in next && config.modes.chat === 'simulated') {
        // People answer through a Google Chat event, as they would in a real workspace.
        const event = JSON.parse(JSON.stringify(toChatEvent(next, at, ++chatMessages))) as ChatEvent;
        await keepChatEvent(ctx.db, chatMessages, event);
        await deliver(fromChatEvent(event));
      } else await deliver(next);
    }
  } } catch (error) {
    await end('failed');
    throw error;
  }

  if (name === 'a') {
    // The permission boundary: the agent asks to merge, and the request only waits for a person.
    const [pr] = await ctx.db.q('SELECT pull_request_url AS ref FROM document_change');
    if (pr) await act(ctx, 'documentation', 'merge_pull_request', pr.ref, async () => { throw new Error('An agent must never reach this line'); });
  }
  // After a step that failed for good, some results do not exist. That is a failed check and not a crash.
  const checks = await check(ctx, name, scenario.expected, taskId, base).catch((error: Error): Check[] => [{ name: 'All results exist', passed: false, found: error.message }]);
  if (checks.length === 1) checks.push(...(await ctx.db.q(`SELECT type, last_error FROM job WHERE status = 'dead_letter'`)).map((j) => ({ name: `Step "${jobWords(j.type)}"`, passed: false, found: j.last_error })));
  await end(checks.every((c) => c.passed) ? 'completed' : 'failed');
  return { ctx, taskId, checks };
}

/** Compares the stored result with the outcome written in the scenario file before the run. */
async function check(ctx: Context, name: string, expected: any, taskId: string | undefined, base: any): Promise<Check[]> {
  const checks: Check[] = [];
  const is = (label: string, found: unknown, wanted: unknown) => checks.push({ name: label, found, passed: JSON.stringify(found) === JSON.stringify(wanted) });
  const count = async (sql: string, params: unknown[] = []) => (await ctx.db.q(`SELECT count(*)::int AS n FROM ${sql}`, params))[0]!.n as number;
  const eventAt = async (type: string) => { const [e] = await ctx.db.q('SELECT occurred_at FROM execution_event WHERE type = $1 ORDER BY seq LIMIT 1', [type]); return e ? iso(e.occurred_at) : null; };
  const [task] = taskId ? await ctx.db.q('SELECT * FROM task WHERE id = $1', [taskId]) : [];
  /** Tasks that exist in the connected task platform, simulated or live, under the key that was saved here. */
  const tasksFor = async (item: string) => {
    let found = 0;
    for (const k of await ctx.db.q(`SELECT key, result_ref FROM idempotency_key WHERE target_system = 'tasks' AND extracted_item_id LIKE $1`, [item])) if (k.result_ref && (await ctx.ports.tasks.findByKey(k.key)) === k.result_ref) found++;
    return found;
  };
  is('No job stopped', await count(`job WHERE status = 'dead_letter'`), 0);

  if (name === 'a') {
    const [chain] = await ctx.db.q('SELECT * FROM task_chain WHERE task_id = $1', [taskId]);
    const [booking] = await ctx.db.q(`SELECT a.payload, k.key FROM approval a JOIN idempotency_key k ON k.target_system = 'calendar' AND k.extracted_item_id = a.payload->>'target' WHERE a.payload->>'event_ref' IS NOT NULL`);
    const booked = booking && (await ctx.ports.calendar.findEvent(booking.key)) === booking.payload.event_ref;
    const [pr] = await ctx.db.q(`SELECT key FROM idempotency_key WHERE target_system = 'github'`);
    const proposal = pr ? await ctx.ports.github.readProposal(pr.key, DOCUMENTS[expected.document_changed]!.path) : null;
    const [merge] = await ctx.db.q(`SELECT decision FROM approval WHERE action = 'merge_pull_request'`);
    is('Meeting is booked in the expected slot', booked ? [iso(new Date(booking.payload.from)), iso(new Date(booking.payload.to))] : null, base.scheduling.expected_slot);
    is('One task for the source item', await tasksFor(taskId!.slice(4)), expected.tasks_for_source_item);
    is('One pull request for the PRD', await count(`document_change WHERE document_id = $1`, [expected.document_changed]), expected.pull_requests_for_prd);
    is('The outdated statement is gone from the proposal', proposal && !/provider automatically retries|payment provider handles retries/i.test(proposal), true);
    is('The change covers sections 5.2 and 6', [/5\.2/, /(^|; )6\./].every((s) => s.test(chain?.section ?? '')), true);
    const rule = proposal?.split('\n').find((l) => l.includes('ONB-06 |')) ?? '';
    is('The proposal counts each wait from the attempt before it', /before the (first|next)|after (the|each) (failed|previous) attempt|between/i.test(rule) && !/minutes after the (first|initial)/i.test(rule), true);
    is('The review task waits for the draft task', await count('dependency WHERE needs_task_id = $1', [taskId]), 1);
    is('Merge is queued, not done', [merge?.decision ?? null, await count(`document_change WHERE state = 'merged'`)], [null, 0]);
    is('Final task status', task?.status, expected.final_task_status);
    is('The person who took the task over is its owner', task?.owner_id, expected.final_owner);
    is('The chain runs from the first meeting to the validation', Object.entries(chain ?? { missing: null }).filter(([, v]) => v === null || (Array.isArray(v) && !v.length)).map(([k]) => k), []);
  }
  if (name === 'b') {
    const times = await latencies(ctx, taskId!);
    const [reminder] = await ctx.db.q(`SELECT body FROM communication_event WHERE id LIKE '%:reminder'`);
    const [dependency] = await ctx.db.q('SELECT owner_id FROM dependency WHERE needs_task_id IS NULL');
    const told = await ctx.db.q(`SELECT responder_id FROM communication_event WHERE id LIKE '%:notify:%' ORDER BY sent_at, responder_id DESC`);
    is('Missing acknowledgement is detected on time', await eventAt('threshold_exceeded'), expected.acknowledgement_overdue_at);
    is('The reminder names the task, date and meeting', [task!.title, istDate(task!.due_at), 'MTG-002'].every((s) => reminder?.body.includes(s)), true);
    is('Only one reminder', await count(`execution_event WHERE type = 'reminder_sent'`), 1);
    is('Acknowledged at', await eventAt('task_acknowledged'), expected.acknowledged_at);
    is('Acknowledgement latency in minutes', times.find((t) => t.metric === 'acknowledgement')?.minutes, expected.acknowledgement_latency_minutes);
    is('Dependency owner', dependency?.owner_id, expected.dependency.owner);
    is('People told about the dependency', told.map((t) => t.responder_id).sort(), [...expected.notified].sort());
    is('Resolution latency in minutes', times.find((t) => t.metric === 'resolution')?.minutes, expected.resolution_latency_minutes);
    is('Task status after the resolution', task!.status.replace('_', ' '), expected.task_status_after_resolution);
  }
  if (name === 'c') {
    const [change] = await ctx.db.q('SELECT * FROM document_change WHERE document_id = $1', [expected.document_changed]);
    const [chain] = await ctx.db.q('SELECT * FROM task_chain WHERE task_id = $1', [taskId]);
    const proposal = change ? await ctx.ports.github.readProposal(`${change.meeting_id}:${change.document_id}:github`, DOCUMENTS[change.document_id]!.path) : '';
    const inEdits = [...new Set((change?.proposal.edits ?? []).flatMap((e: any) => e.decision_ids))];
    const [approved] = await ctx.db.q(`SELECT count(*)::int AS n, min(approved_by) AS first, max(approved_by) AS last FROM decision WHERE id = ANY($1) AND knowledge_state = 'approved'`, [inEdits]);
    const merger = ctx.config.modes.github === 'live' ? Boolean(change?.merged_by_login) : change?.merged_by === expected.merged_by;
    is('The change covers sections 5.2 and 6', [/5\.2/, /(^|; )6\./].every((s) => s.test(change?.section ?? '')), true);
    is('The outdated statement is gone', !/provider automatically retries|payment provider handles retries/i.test(proposal), true);
    is('Reviewed by the document owner', change?.reviewed_by, expected.reviewed_by);
    is('Merged by a person', [change?.state, merger], ['merged', true]);
    is('The merge is noticed at', await eventAt('document_change_merged'), expected.merge_noticed_at);
    is('No agent asked for or did a merge', await count(`audit_log WHERE action = 'merge_pull_request'`), 0);
    is('The decisions in the change are approved knowledge', [approved!.n, approved!.first, approved!.last], [inEdits.length, expected.decisions_approved_by, expected.decisions_approved_by]);
    is('The task names the changed document', task?.details.document_changes?.map((c: any) => c.pull_request), [change?.pull_request_url]);
    is('The meeting has a change record', Boolean(await ctx.ports.drive.findDocument(`${change?.meeting_id}:change-${change?.document_id}:drive`)), true);
    is('The history runs from the meeting to the merge', [chain?.meeting_id, Boolean(chain?.decision), chain?.pull_request_url, chain?.document_state], ['MTG-002', true, change?.pull_request_url, 'merged']);
  }
  if (name === 'd') {
    const proposals = await ctx.db.q('SELECT * FROM improvement_proposal ORDER BY from_version NULLS FIRST');
    const releases = await ctx.db.q('SELECT version, released_by FROM prompt_release ORDER BY number');
    const tests = await ctx.db.q(`SELECT prompt_version AS v FROM execution_event WHERE type = 'improvement_tested' ORDER BY seq`);
    const [last] = await ctx.db.q('SELECT r.prompt_version FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', ['MTG-008']);
    is('Three questions are asked about each complaint', (await ctx.db.q(`SELECT (length(body) - length(replace(body, E'\n- ', ''))) / 3 AS n FROM communication_event WHERE id LIKE 'COM-FB-%:questions'`)).map((r) => r.n), [3, 3]);
    is('Both complaints are confirmed against the stored reports', await count('feedback WHERE confirmed AND prompt_version IS NOT NULL AND skill_version IS NOT NULL'), 2);
    is('One case is watched, two are a pattern', proposals.map((p) => p.level), [expected.first_case_level, expected.pattern_level]);
    is('Versions tested, in order', tests.map((t) => t.v.split('@')[1]), expected.tested);
    is('Both versions ran on all transcripts of the test set', ['before', 'after'].map((k) => proposals[1]?.test[k].scored + proposals[1]?.test[k].rejected.length), [MEETINGS.length, MEETINGS.length]);
    is('Only the approved version is released', releases.map((r) => [r.version, r.released_by]), [[expected.released, expected.released_by]]);
    is('Both examples are solved in the released version', proposals[1]?.test.checks.find((c: any) => c.check.includes('example'))?.passed, true);
    is('The next report uses the released version', last?.prompt_version, expected.next_report_uses);
    is('The effect is checked after the release', (await count(`execution_event WHERE type = 'release_measured'`)) > 0, expected.checked_after_release);
  }
  if (name === 'f') {
    const times = await latencies(ctx, taskId!);
    const minutes = (m: string) => times.filter((t) => t.metric === m).map((t) => t.minutes);
    const notes = await ctx.db.q('SELECT place, reason FROM moderation_note ORDER BY said_at, id');
    const [released] = await ctx.db.q('SELECT resolved_at FROM dependency WHERE needs_task_id = $1', [taskId]);
    const [platform] = await ctx.db.q('SELECT external_ref FROM task WHERE id = $1', [taskId]);
    is('The kind of meeting is recognised while it runs', (await ctx.db.q(`SELECT classified_type FROM meeting WHERE id = 'MTG-001'`))[0]?.classified_type, expected.meeting_type);
    is('The assistant noticed something and gave a reason each time', notes.length > 0 && notes.every((n) => n.reason), true);
    is('It did not interrupt, because the people settled it themselves', notes.filter((n) => n.place === 'meeting').length, expected.spoken_in_meeting);
    is('An empty update gets a question', await count(`execution_event WHERE type = 'update_requested' AND task_id = $1`, [taskId]), 1);
    is('An incomplete handoff is not sent', await count(`communication_event WHERE id LIKE '%:missing:%' AND type = 'handoff'`), 1);
    is('The owner changes when the receiver accepts', [task?.owner_id, (await ctx.ports.tasks.read(platform!.external_ref)).owner], [expected.final_owner, userById(expected.final_owner).name]);
    is('Handoff latency in minutes', minutes('handoff'), [expected.handoff_latency_minutes]);
    is('The new date needed the approval of the lead', [iso(task!.due_at), await count(`approval WHERE action = 'change_task_scope' AND decision = 'approved' AND decided_by = 'USR-02'`)], [expected.due_at, 1]);
    is('Results of the reviews', (await ctx.db.q('SELECT result FROM validation ORDER BY started_at')).map((v) => v.result), expected.reviews);
    is('Validation latency in minutes', minutes('validation'), expected.validation_latency_minutes);
    is('Final task status', task?.status, expected.final_task_status);
    is('The waiting task is released', released?.resolved_at ? iso(released.resolved_at) : null, expected.waiting_task_released_at);
  }
  if (name === 'e') {
    is('Failure detected at', await eventAt('expected_event_missing'), expected.failure_detected_at);
    is('Failure is recorded as an error', await count(`execution_event WHERE type = 'expected_event_missing' AND status = 'error' AND source_system = 'meet'`), 1);
    is('Retries', await count(`execution_event WHERE type = 'retry_started'`), expected.retries);
    is('Recovery is verified', await count(`execution_event WHERE type = 'recovery_verified'`), 1);
    is('Second delivery is ignored', await count(`execution_event WHERE type = 'duplicate_ignored'`), 1);
    is('Tasks created by the second delivery', await count(`execution_event WHERE type = 'task_created' AND seq > (SELECT seq FROM execution_event WHERE type = 'duplicate_ignored')`), expected.tasks_created_by_second_delivery);
    // How many actions the model finds is scored in the evaluation. Here each one must have exactly one task.
    is('One task for each firm action', await tasksFor('%'), await count(`action_item WHERE commitment = 'firm'`));
  }
  return checks;
}

/** A run with live services gets a file of its own, so that it does not replace the trace that everybody can repeat. */
export const traceFile = (name: string, modes: ScenarioRun['ctx']['config']['modes']) =>
  `scenario-${name}${[modes.github, modes.fibery, modes.calendar, modes.drive].includes('live') ? '-live' : ''}.md`;

/** Keeps the trace of a run in the repository. */
export async function saveTrace(name: string, run: ScenarioRun): Promise<string> {
  const { ctx, taskId, checks } = run;
  const folder = new URL('../observability/execution-traces/', import.meta.url);
  mkdirSync(folder, { recursive: true });
  const events = await ctx.db.q('SELECT * FROM execution_event ORDER BY occurred_at, seq');
  const messages = await ctx.db.q('SELECT * FROM communication_event WHERE ($1::text IS NULL OR task_id = $1) ORDER BY sent_at, id', [taskId ?? null]);
  const cell = (s: unknown) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', '<br>');
  const text = [
    taskId ? await chronology(ctx, taskId) : ['# Chronology', '', `Execution ${ctx.executionId}. All data is synthetic.`, '', '| Time (IST) | Mode | Event | Actor | Result | Versions |', '|---|---|---|---|---|---|', ...events.map((e) => `| ${istDate(e.occurred_at)} ${istTime(e.occurred_at)} | ${e.mode} | ${e.type} | ${e.actor} | ${cell(e.error ? `Error: ${e.error}` : e.evidence)} | ${[e.model, e.prompt_version, e.skill_version].filter(Boolean).join(', ')} |`), ''].join('\n'),
    '## Messages', '', 'Chat is simulated. These are the texts that people would receive.', '', '| Time (IST) | To | Kind | Text | Answered |', '|---|---|---|---|---|', ...messages.map((m) => `| ${istDate(m.sent_at)} ${istTime(m.sent_at)} | ${userById(m.responder_id).name} | ${m.type.replace('_', ' ')} | ${cell(m.body)} | ${m.expected_outcome === 'None' ? 'Not needed' : m.responded_at ? `${istDate(m.responded_at)} ${istTime(m.responded_at)}` : 'Not yet'} |`), '',
    '## Checks against the expected outcome', '', '| Check | Result |', '|---|---|', ...checks.map((c) => `| ${c.name} | ${c.passed ? 'Passed' : `Failed, found ${JSON.stringify(c.found)}`} |`), '',
  ].join('\n');
  const file = traceFile(name, ctx.config.modes);
  writeFileSync(new URL(file, folder), text);
  return `observability/execution-traces/${file}`;
}
