import type { Context } from '../../src/context.ts';
import type { Row } from '../../src/db.ts';
import { compareVersions, evaluateVersion, isNewer, type Example } from '../../src/evaluation.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { enqueue } from '../../src/jobs.ts';
import { userById, userByRole } from '../../src/organisation.ts';
import { defaultVersion, loadPrompt } from '../../src/prompts.ts';
import { addWorkingMinutes } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { savedFirst } from '../../integrations/ai/recorded.ts';
import { send } from '../communication/agent.ts';
import { assessFeedback, FEEDBACK_EXTRAS, proposeImprovement, recordFeedback, type FeedbackExtras } from './feedback.ts';

/** From a complaint about a report to a tested, approved and watched prompt version (Scenario D). */
const ACTOR = 'Observability';
const PROMPT = 'transcript-report';
const RECURRING_FROM = 2; // Meetings. One case is watched, two are a pattern.
const MEASURE_AFTER = 5 * 540; // Five working days.
const ENOUGH_REPORTS = 5;
const approver = () => userByRole('Product Manager');

/** The version that a person released, or the one in the code if nobody has released another. */
export async function activeVersion(ctx: Context): Promise<string> {
  return (await ctx.db.q('SELECT version FROM prompt_release WHERE prompt_id = $1 ORDER BY number DESC LIMIT 1', [PROMPT]))[0]?.version ?? defaultVersion(PROMPT);
}

/** Steps 1, 2 and 4: store the complaint, find the versions behind the report, and ask for what is missing. */
export async function receiveFeedback(ctx: Context, user: string, meetingId: string, expected: string, happened: string, extras: FeedbackExtras = {}): Promise<void> {
  const [made] = await ctx.db.q(`SELECT prompt_version, skill_version FROM execution_event WHERE type = 'report_generated' AND meeting_id = $1 ORDER BY seq DESC LIMIT 1`, [meetingId]);
  if (!made) throw new InputRefused(`${meetingId} has no report`);
  const [{ n }] = (await ctx.db.q('SELECT count(*)::int + 1 AS n FROM feedback WHERE meeting_id = $1', [meetingId])) as [{ n: number }];
  const id = `FB-${meetingId}-${n}`;
  const { questions } = await recordFeedback(ctx, id, { provided_by: userById(user).name, capability: `${made.skill_version}, with ${made.prompt_version}`, expected, happened, evidence: null, ...(Object.fromEntries(FEEDBACK_EXTRAS.map((f) => [f, extras[f] ?? null])) as Record<(typeof FEEDBACK_EXTRAS)[number], string | null>), goal: extras.goal ?? `Use the report of ${meetingId}` });
  await ctx.db.q('UPDATE feedback SET provided_by = $2, meeting_id = $3, prompt_version = $4, skill_version = $5 WHERE id = $1', [id, user, meetingId, made.prompt_version, made.skill_version]);
  await emit(ctx, { type: 'feedback_received', actor: userById(user).name, source: 'chat', meetingId, evidence: `${id}: "${happened}"`, prompt: made.prompt_version, skill: made.skill_version });
  await send(ctx, { key: `${id}:questions`, type: 'clarification', action: 'send_request', to: user, meetingId, expected: 'Give one example from the meeting', text: `Thank you. The report of ${meetingId} was made with ${made.prompt_version}. To find the cause I need an example:\n${questions.map((q) => `- ${q}`).join('\n')}\nPlease give the time of the line in the transcript, and say whether a decision or the reason for a decision is missing.${extras.frequency ? '' : ' If you know it, also say how often this happens.'}` });
}

/** Steps 3, 5 and 6: check the example against the stored report, and decide between one case and a pattern. */
export async function answerFeedback(ctx: Context, user: string, id: string, a: { timestamp: string; missing: Example['missing']; text: string; impact: string; frequency?: string }): Promise<void> {
  const [f] = await ctx.db.q('SELECT * FROM feedback WHERE id = $1', [id]);
  if (!f || f.provided_by !== user) throw new InputRefused(`${id} does not wait for an answer from ${userById(user).name}`);
  if (f.example) return; // Already answered.
  const [row] = await ctx.db.q('SELECT t.content, r.body FROM transcript t JOIN transcript_report r ON r.transcript_id = t.id WHERE t.meeting_id = $1 LIMIT 1', [f.meeting_id]);
  if (!row!.content.includes(`[${a.timestamp}]`)) throw new InputRefused(`${f.meeting_id} has no line at ${a.timestamp}`);
  const example: Example = { meeting_id: f.meeting_id, timestamp: a.timestamp, missing: a.missing };
  const present = row!.body.decisions.some((d: any) => (a.missing === 'decision' || d.rationale) && d.citations.some((c: any) => c.timestamp === a.timestamp));
  const answer = { missing: a.text, impact: a.impact, evidence: `${f.meeting_id}, ${a.timestamp}`, ...(a.frequency ? { frequency: a.frequency } : {}) };
  await ctx.db.q(`UPDATE feedback SET example = $2, confirmed = $3, details = details || $4 WHERE id = $1`, [id, example, !present, { ...answer, actionable: true, quality: assessFeedback({ ...f.details, ...answer }, !present) }]);
  await emit(ctx, { type: 'feedback_checked', actor: ACTOR, meetingId: f.meeting_id, prompt: f.prompt_version, skill: f.skill_version, evidence: `${id}: the ${a.missing} at ${a.timestamp} is ${present ? 'cited under Decisions' : 'not cited under Decisions'}` });
  if (present) return send(ctx, { key: `${id}:present`, type: 'clarification', action: 'send_request', to: user, meetingId: f.meeting_id, expected: 'None', text: `The report of ${f.meeting_id} contains the ${a.missing} at ${a.timestamp}, under Decisions. I have kept your note and changed nothing.` });

  const same = await ctx.db.q(`SELECT id, meeting_id, example, details->>'missing' AS missing FROM feedback WHERE confirmed AND prompt_version = $1 ORDER BY id`, [f.prompt_version]);
  const meetings = [...new Set(same.map((s) => s.meeting_id as string))];
  if (meetings.length < RECURRING_FROM) {
    await proposeImprovement(ctx, `IMP-${id}`, 'execution', `Seen in one meeting so far (${f.meeting_id}). Watch whether ${f.prompt_version} loses the ${a.missing} in other meetings too.`, f.meeting_id, id);
    return send(ctx, { key: `${id}:result`, type: 'reporting', action: 'send_request', to: user, meetingId: f.meeting_id, expected: 'None', text: `The line at ${a.timestamp} is not used in the report. It is the first case, so I watch it and change nothing yet.` });
  }
  const from = f.prompt_version.split('@')[1] as string;
  const others = meetings.filter((m) => m !== f.meeting_id).join(' and ');
  if ((await activeVersion(ctx)) !== from) return send(ctx, { key: `${id}:result`, type: 'reporting', action: 'send_request', to: user, meetingId: f.meeting_id, expected: 'None', text: `You are right. That report was made with ${from}, and a newer version is in use since then. I count your note for the comparison.` });
  const known = await ctx.db.q('SELECT id, status, to_version, test FROM improvement_proposal WHERE from_version = $1 ORDER BY length(id), id', [from]);
  const open = known.find((p) => p.status === 'proposed');
  // After a version was taken back, the old problem gets a new proposal.
  const proposal: string = open?.id ?? `IMP-${PROMPT}-${from}${known.length ? `-${known.length + 1}` : ''}`;
  if (!open) await proposeImprovement(ctx, proposal, 'skill', `Recurring: ${f.prompt_version} did not use lines about decisions in ${meetings.join(' and ')}. Revise the rules for decisions and test the new version on all prepared transcripts.`, f.meeting_id, id);
  await ctx.db.q('UPDATE improvement_proposal SET from_version = $2, examples = $3 WHERE id = $1', [proposal, from, JSON.stringify(same.map((x) => x.example))]);
  if (open?.test) await testAgain(ctx, open);
  await send(ctx, { key: `${id}:result`, type: 'reporting', action: 'send_request', to: user, meetingId: f.meeting_id, expected: 'None', text: `The line at ${a.timestamp} is not used in the report. Something similar was reported for ${others}, so there is a proposal to change the prompt (${proposal}).` });
  if (!open) await send(ctx, { key: `${proposal}:revise`, type: 'delegation', action: 'send_request', to: userByRole('Technical Lead').id, expected: 'Write a new version of the prompt', text: `${proposal}: people miss lines about decisions in reports made with ${f.prompt_version}.\n${same.map((x) => `- ${x.example.meeting_id}, ${x.example.timestamp}: "${x.missing}"`).join('\n')}\nI can see that these lines are not cited. I cannot judge whether they belong in the report, so please check that first. Then write a new version. I will test it before anybody can release it.` });
}

/** A test that did not know the newest example is outdated. Nobody can release a version from it, and the waiting version is tested again. */
async function testAgain(ctx: Context, p: Row): Promise<void> {
  await ctx.db.q(`UPDATE improvement_proposal SET test = test || '{"outdated":true}' WHERE id = $1`, [p.id]);
  const [waiting] = await ctx.db.q(`SELECT 1 FROM approval WHERE action = 'release_prompt' AND payload->>'target' = $1 AND decision IS NULL`, [`${p.id}:${p.to_version}`]);
  const [running] = await ctx.db.q(`SELECT 1 FROM job WHERE type = 'test_revision' AND payload->>'proposalId' = $1 AND status IN ('ready','leased')`, [p.id]);
  if (waiting && !running) await queueTest(ctx, p.id, p.to_version, Math.max(ctx.clock.now().getTime(), p.test.attempt + 1));
}
const queueTest = (ctx: Context, id: string, version: string, attempt: number) => enqueue(ctx, `test:${id}:${version}:${attempt}`, 'test_revision', { proposalId: id, version, attempt });

const proposalRow = async (ctx: Context, id: string) => {
  const [p] = await ctx.db.q('SELECT * FROM improvement_proposal WHERE id = $1 AND from_version IS NOT NULL', [id]);
  if (!p) throw new InputRefused(`${id} is not a proposal to change a prompt`);
  return p;
};

/** Step 7. A person writes the revision. The system only tests it. */
export async function revisionReady(ctx: Context, user: string, id: string, version: string): Promise<void> {
  const p = await proposalRow(ctx, id);
  if (user !== userByRole('Technical Lead').id) throw new InputRefused(`Only ${userByRole('Technical Lead').name} can hand in a new version`);
  if (p.status !== 'proposed') throw new InputRefused(`${id} is already ${p.status}`);
  if (await activeVersion(ctx) !== p.from_version) throw new InputRefused(`${id} is about ${p.from_version}, which is not in use any more`);
  if (!isNewer(version, p.from_version)) throw new InputRefused(`${version} is not newer than ${p.from_version}, the version that has the problem`);
  try { loadPrompt(PROMPT, { document_list: '', team_list: '', transcript: '' }, version); } catch { throw new InputRefused(`There is no ${PROMPT} ${version}`); }
  await emit(ctx, { type: 'revision_received', actor: userById(user).name, source: 'chat', prompt: `${PROMPT}@${version}`, evidence: `${id}: version ${version} is ready for its test` });
  await queueTest(ctx, id, version, ctx.clock.now().getTime()); // The number lets the same version be handed in again after another one was rejected.
}

/** Step 8. Both versions run on the same transcripts, and the rule that was written before the test decides about the recommendation. */
export async function testRevision(ctx: Context, id: string, version: string, attempt: number): Promise<void> {
  const p = await proposalRow(ctx, id);
  if (p.status !== 'proposed' || p.test?.attempt >= attempt) return;
  const ai = savedFirst(ctx.ports.ai); // The published scores belong to the saved answers.
  const [before, after] = await Promise.all([evaluateVersion(ai, p.from_version, true), evaluateVersion(ai, version, true)]);
  await ctx.db.tx(async () => {
    // The test takes minutes. Somebody may have decided, or a later test may have finished, in the meantime.
    const nowRow = await proposalRow(ctx, id);
    if (nowRow.status !== 'proposed' || nowRow.test?.attempt >= attempt || await activeVersion(ctx) !== p.from_version) return;
    const checks = compareVersions(before, after, nowRow.examples); // Includes an example that arrived during the test.
    const passed = checks.every((c) => c.passed);
    await ctx.db.q('UPDATE improvement_proposal SET to_version = $2, test = $3 WHERE id = $1', [id, version, { attempt, passed, checks, before: before.scores, after: after.scores }]);
    await emit(ctx, { type: 'improvement_tested', actor: ACTOR, source: 'ai', model: after.scores.model, prompt: `${PROMPT}@${version}`, evidence: `${id}: ${checks.filter((c) => c.passed).length} of ${checks.length} checks passed. ${checks.filter((c) => !c.passed).map((c) => `Failed: ${c.check} (${c.detail})`).join('. ')}`.trim() });
    await requestApproval(ctx, 'observability', 'release_prompt', `${id}:${version}`, { recommended: passed });
    await send(ctx, { key: `${id}:${version}:tested:${attempt}`, type: 'approval', action: 'send_request', to: approver().id, expected: 'Approve or reject the new version', text: `${id}: ${PROMPT} ${version} was compared with ${p.from_version}.\n${checks.map((c) => `- ${c.passed ? 'Passed' : 'FAILED'}: ${c.check}. ${c.detail}`).join('\n')}\n${passed ? 'I recommend the new version.' : 'I do not recommend it, because not every check passed. You can still release it if you accept this and give the reason.'}` });
  }, 'improvement', true);
}

/** Step 9. A version that failed a check needs a clear "I accept this", so nobody releases it by accident. */
export async function decideImprovement(ctx: Context, user: string, id: string, version: string, accepted: boolean, text: string, acceptFailedChecks: boolean): Promise<void> {
  const p = await proposalRow(ctx, id);
  if (user !== approver().id) throw new InputRefused(`Only ${approver().name} can release a prompt version`);
  if (p.to_version !== version || !p.test) throw new InputRefused(`${version} was not the last version tested for ${id}`);
  if (p.status !== 'proposed') return; // Already decided.
  if (p.test.outdated) throw new InputRefused(`Somebody reported another example after the test of ${version}. Wait for the new test`);
  if (accepted && await activeVersion(ctx) !== p.from_version) throw new InputRefused(`${version} was compared with ${p.from_version}, which is not in use any more`);
  if (accepted && !p.test.passed && !acceptFailedChecks) throw new InputRefused(`${version} failed a check. Accept that in the decision, or reject it`);
  const target = `${id}:${version}`;
  const [open] = await ctx.db.q(`SELECT id FROM approval WHERE action = 'release_prompt' AND payload->>'target' = $1 AND decision IS NULL`, [target]);
  if (!open) return; // Already decided.
  await decide(ctx, open.id, userById(user), accepted ? 'approved' : 'rejected', 'release_prompt');
  await ctx.db.q('UPDATE improvement_proposal SET decision_text = $2 WHERE id = $1', [id, text]);
  // After a rejection the proposal stays open, so that a better version can be tested.
  if (!accepted) {
    await emit(ctx, { type: 'improvement_decided', actor: userById(user).name, source: 'chat', to: 'rejected', evidence: `${PROMPT}@${version}: "${text}"` });
    return send(ctx, { key: `${id}:${version}:rejected:${p.test.attempt}`, type: 'reporting', action: 'send_request', to: userByRole('Technical Lead').id, expected: 'Write another version, or say that none is needed', text: `${userById(user).name} rejected ${PROMPT} ${version}: "${text}" ${p.from_version} stays in use.` });
  }
  await act(ctx, 'observability', 'release_prompt', target, async () => {
    await ctx.db.q('INSERT INTO prompt_release (prompt_id, version, proposal_id, released_by, released_at) VALUES ($1,$2,$3,$4,$5)', [PROMPT, version, id, user, ctx.clock.now()]);
    await ctx.db.q(`UPDATE improvement_proposal SET status = 'implemented' WHERE id = $1`, [id]);
  }, open.id);
  await emit(ctx, { type: 'improvement_decided', actor: userById(user).name, source: 'chat', from: p.from_version, to: version, prompt: `${PROMPT}@${version}`, evidence: `Released${p.test.passed ? '' : ' although a check failed'}: "${text}"` });
  // The people who reported the problem hear what became of it.
  for (const f of await ctx.db.q('SELECT DISTINCT ON (provided_by) id, provided_by, meeting_id FROM feedback WHERE confirmed AND prompt_version = $1 ORDER BY provided_by, id', [`${PROMPT}@${p.from_version}`])) {
    await send(ctx, { key: `${id}:${version}:told:${f.provided_by}`, type: 'reporting', action: 'send_request', to: f.provided_by, meetingId: f.meeting_id, expected: 'None', text: `Your note about the report of ${f.meeting_id} led to a new version. ${userById(user).name} released ${PROMPT} ${version} today, and new reports use it. Please tell me if you still miss something.` });
  }
  await enqueue(ctx, `measure:${id}:${version}:1`, 'measure_release', { proposalId: id, round: 1 }, addWorkingMinutes(ctx.clock.now(), MEASURE_AFTER));
}

/** The earlier version is still in the repository, so going back is one step. */
export async function reverseRelease(ctx: Context, user: string, id: string, text: string): Promise<void> {
  const p = await proposalRow(ctx, id);
  if (user !== approver().id) throw new InputRefused(`Only ${approver().name} can take a version back`);
  if (await activeVersion(ctx) !== p.to_version) throw new InputRefused(`${PROMPT} ${p.to_version ?? 'of this proposal'} is not in use`);
  await ctx.db.q('INSERT INTO prompt_release (prompt_id, version, proposal_id, released_by, released_at) VALUES ($1,$2,$3,$4,$5)', [PROMPT, p.from_version, id, user, ctx.clock.now()]);
  await ctx.db.q(`UPDATE improvement_proposal SET status = 'rejected', effect = 'not_better', decision_text = $2 WHERE id = $1`, [id, text]); // Taken back means that it did not work.
  // Proposals to improve the version that was taken back have no purpose now.
  for (const other of await ctx.db.q(`UPDATE improvement_proposal SET status = 'rejected', decision_text = $2 WHERE status = 'proposed' AND from_version = $1 RETURNING id`, [p.to_version, `${p.to_version} was taken back`])) {
    await ctx.db.q('UPDATE communication_event SET responded_at = $2 WHERE responded_at IS NULL AND starts_with(id, $1)', [`COM-${other.id}:`, ctx.clock.now()]);
    for (const a of await ctx.db.q(`SELECT id FROM approval WHERE action = 'release_prompt' AND starts_with(payload->>'target', $1) AND decision IS NULL`, [`${other.id}:`])) await decide(ctx, a.id, userById(user), 'rejected', 'release_prompt');
    await emit(ctx, { type: 'improvement_decided', actor: userById(user).name, source: 'chat', to: 'rejected', evidence: `${other.id} is withdrawn, because ${p.to_version} was taken back` });
  }
  await emit(ctx, { type: 'improvement_decided', actor: userById(user).name, source: 'chat', from: p.to_version, to: p.from_version, prompt: `${PROMPT}@${p.from_version}`, evidence: `Taken back: "${text}"` });
}

/** Step 10. Compares confirmed complaints per report before and after. A few reports prove nothing, and the result says so. */
export async function measureRelease(ctx: Context, id: string, round: number): Promise<void> {
  // Under the same lock as the decisions, so a version that is taken back meanwhile is not measured.
  await ctx.db.tx(async () => {
    const p = await proposalRow(ctx, id);
    if (p.status !== 'implemented') return;
    const count = async (version: string) => {
      const [r] = await ctx.db.q(`SELECT (SELECT count(*)::int FROM transcript_report WHERE prompt_version = $1) AS reports, (SELECT count(*)::int FROM feedback WHERE confirmed AND prompt_version = $1) AS complaints`, [`${PROMPT}@${version}`]);
      return r as { reports: number; complaints: number };
    };
    const [before, after] = [await count(p.from_version), await count(p.to_version)];
    const enough = after.reports >= ENOUGH_REPORTS;
    const better = after.complaints * before.reports < before.complaints * after.reports;
    if (enough) await ctx.db.q(`UPDATE improvement_proposal SET status = 'measured', effect = $2 WHERE id = $1`, [id, better ? 'better' : 'not_better']);
    await emit(ctx, { type: 'release_measured', actor: ACTOR, prompt: `${PROMPT}@${p.to_version}`, evidence: `${p.from_version}: ${before.complaints} confirmed complaints in ${before.reports} reports. ${p.to_version}: ${after.complaints} in ${after.reports}. ${enough ? (better ? 'The new version is better' : 'No improvement. Consider taking it back') : `Too few reports to judge, at least ${ENOUGH_REPORTS} are needed`}` });
    if (!enough) return enqueue(ctx, `measure:${id}:${p.to_version}:${round + 1}`, 'measure_release', { proposalId: id, round: round + 1 }, addWorkingMinutes(ctx.clock.now(), MEASURE_AFTER));
    // The release lives in the database. A person makes it the standard in Git, so that a new installation starts with it.
    if (better) await send(ctx, { key: `${id}:${p.to_version}:standard`, type: 'clarification', action: 'send_request', to: userByRole('Technical Lead').id, expected: 'Raise the default version with a pull request', text: `${PROMPT} ${p.to_version} is better than ${p.from_version}: ${after.complaints} confirmed complaints in ${after.reports} reports, before ${before.complaints} in ${before.reports}. Please make it the default version in the repository with a pull request, and add the reason to the changelog.` });
    if (!better) await send(ctx, { key: `${id}:${p.to_version}:measured`, type: 'reporting', action: 'send_request', to: approver().id, expected: 'Decide whether to take the version back', text: `${PROMPT} ${p.to_version} did not reduce the complaints: ${after.complaints} in ${after.reports} reports, before ${before.complaints} in ${before.reports}.` });
  }, 'improvement');
}
