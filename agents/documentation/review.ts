import { isConfidential } from '../../src/confidential.ts';
import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { enqueue, Later, type Job } from '../../src/jobs.ts';
import { organisation, userById, userByRole } from '../../src/organisation.ts';
import { addWorkingMinutes, iso, istDate } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import type { ProposalState } from '../../integrations/ports.ts';
import { send } from '../communication/agent.ts';
import { NAMING_TASKS, platformFields } from '../project-management/agent.ts';
import { proposeChange, type Decision } from './agent.ts';

/** What happens after a document change was proposed: a person reviews it, a person merges it, and the records follow. */
const CHECK_EVERY_MINUTES = 60;
type Edit = { find: string; replace: string; decision_ids: string[]; section: string };

async function changeRow(ctx: Context, id: string) {
  const [change] = await ctx.db.q('SELECT * FROM document_change WHERE id = $1', [id]);
  if (!change?.pull_request_url) throw new InputRefused(`${id} is not a proposed document change`);
  return change;
}

const keyOf = (change: any) => `${change.meeting_id}:${change.document_id}:github`;
const ask = (ctx: Context, change: any, key: string, to: string, expected: string, text: string, type = 'approval') =>
  send(ctx, { key: `${change.id}:${key}`, type, action: type === 'escalation' ? 'escalate' : 'send_request', to, meetingId: change.meeting_id, expected, text });

/** What was asked about the change has been answered by what happened. */
const settled = (ctx: Context, id: string, ...keys: string[]) => ctx.db.q('UPDATE communication_event SET responded_at = $1 WHERE responded_at IS NULL AND EXISTS (SELECT 1 FROM unnest($2::text[]) k WHERE starts_with(id, k))', [ctx.clock.now(), keys.map((k) => `COM-${id}:${k}`)]);
const OPEN = ['proposed', 'approved'];
const nextLook = (ctx: Context) => addWorkingMinutes(ctx.clock.now(), CHECK_EVERY_MINUTES);

/** Every proposal goes through here, whoever asked for it. The owner is asked, and GitHub is watched from now on, so a merge without a review is noticed too. */
export async function proposeForReview(ctx: Context, meetingId: string, documentId: string, change: string, decisions: Decision[]): Promise<{ ref: string; created: boolean }> {
  if (await isConfidential(ctx, meetingId)) throw new InputRefused(`${meetingId} is confidential, so I cannot quote it in a pull request. Please change ${documentId} yourself`);
  const proposed = await proposeChange(ctx, meetingId, documentId, change, decisions);
  const id = `DOC-${meetingId}-${documentId}`;
  const { head } = await ctx.ports.github.proposalState(keyOf(await changeRow(ctx, id)));
  await ctx.db.q('UPDATE document_change SET asked_head = $2 WHERE id = $1 AND asked_head IS NULL', [id, head]);
  await enqueue(ctx, `merge:${id}`, 'check_merge', { changeId: id, meetingId }, nextLook(ctx));
  await send(ctx, { key: `${meetingId}:${documentId}:review`, type: 'approval', action: 'send_request', to: organisation.document_owners[documentId]!, meetingId, expected: 'Review the pull request', text: `${meetingId} changes something in ${documentId}, which you own. I proposed the correction: ${proposed.ref}. The document stays as it is until you approve and someone merges it.` });
  return proposed;
}

/** The text is not the one that the owner was asked about. Earlier answers do not count for it, and the owner is asked again. */
async function askAgain(ctx: Context, change: any, head: string): Promise<void> {
  await ctx.db.q(`UPDATE document_change SET state = 'proposed', review_result = NULL, asked_head = $2 WHERE id = $1`, [change.id, head]);
  await settled(ctx, change.id, 'changes:', 'merge');
  await ask(ctx, change, `again:${ctx.clock.now().getTime()}`, organisation.document_owners[change.document_id]!, 'Review the pull request', `The text of ${change.pull_request_url} changed after I asked you. Please look at it again. An answer about the earlier text does not count for the new one.`);
}

/** Only the owner of the document can review it. The answer belongs to the text that the owner was asked about. */
export async function reviewChange(ctx: Context, id: string, user: string, result: 'approved' | 'changes_requested', text: string): Promise<void> {
  const before = await changeRow(ctx, id);
  const owner = organisation.document_owners[before.document_id]!;
  if (user !== owner) throw new InputRefused(`Only ${userById(owner).name} can review ${before.document_id}, not ${userById(user).name}`);
  if (before.review_result === 'approved' || before.state === 'rejected') return; // The first approval stands.
  const pull = await ctx.ports.github.proposalState(keyOf(before));
  const sameText = pull.head === before.asked_head;
  // Somebody was faster than this answer. That is recorded first, so that the merge does not look like an approved one.
  if (pull.state !== 'open' && OPEN.includes(before.state)) await recordEnd(ctx, before, pull, sameText);
  const change = await changeRow(ctx, id);
  if (change.state === 'rejected') return;
  await emit(ctx, { type: 'document_change_reviewed', actor: userById(user).name, source: 'chat', meetingId: change.meeting_id, from: before.state, to: sameText ? result : 'not_counted', evidence: `${change.document_id}: "${text}"${sameText ? '' : ' The text had changed since the question, so this answer does not count.'}` });
  if (!sameText) return change.state === 'merged' ? undefined : askAgain(ctx, change, pull.head);

  const merged = change.state === 'merged';
  await ctx.db.q('UPDATE document_change SET state = $2, reviewed_by = $3, reviewed_at = $4, review_text = $5, review_result = $6 WHERE id = $1', [id, merged ? 'merged' : result === 'approved' ? 'approved' : 'proposed', user, ctx.clock.now(), text, result]);
  const lead = userByRole('Technical Lead').id;
  if (result === 'changes_requested') return ask(ctx, change, `changes:${ctx.clock.now().getTime()}`, lead, 'Correct the text', `${userById(user).name} asks for a change in ${change.document_id}: "${text}" ${merged ? 'It is already merged, so it needs a new pull request' : `Please correct it in ${change.pull_request_url}`}. I do not change a proposal after a review.`);
  await settled(ctx, id, 'changes:');
  if (merged) return followMerge(ctx, id); // Approved afterwards.
  await ask(ctx, change, `merge:${ctx.clock.now().getTime()}`, lead, 'Merge the pull request', `${userById(user).name} approved the change of ${change.document_id}. Please merge ${change.pull_request_url}. I cannot merge it myself.`);
}

/** GitHub knows whether the change was merged. Nobody has to tell the service, and nobody can claim it wrongly. */
export async function checkMerge(ctx: Context, id: string, job: Pick<Job, 'attempts' | 'max_attempts'>): Promise<void> {
  const seen = await changeRow(ctx, id);
  if (!OPEN.includes(seen.state)) return;
  let pull: ProposalState;
  try { pull = await ctx.ports.github.proposalState(keyOf(seen)); } catch (error) {
    if (job.attempts < job.max_attempts) throw error; // Tried again in a few minutes.
    // A long outage must not end the watch. A person is told once a day.
    await ask(ctx, seen, `unreachable:${istDate(ctx.clock.now())}`, userByRole('Technical Lead').id, 'Check the connection to GitHub', `I cannot see whether ${seen.pull_request_url} was merged: ${(error as Error).message}. I look again every hour in working time.`, 'escalation');
    throw new Later(nextLook(ctx));
  }
  await ctx.db.tx(async () => {
    await settled(ctx, id, 'unreachable:');
    const change = await changeRow(ctx, id); // A review or another check can have finished in the meantime.
    if (!OPEN.includes(change.state)) return;
    if (pull.state !== 'open') await recordEnd(ctx, change, pull);
    else if (pull.head !== change.asked_head) await askAgain(ctx, change, pull.head);
  }, `document:${id}`);
  if (pull.state === 'open') throw new Later(nextLook(ctx));
}

/** Records how the pull request ended. `answering` means that the owner is giving the missing answer at this moment, so nobody has to ask for it. */
async function recordEnd(ctx: Context, change: any, pull: ProposalState, answering = false): Promise<void> {
  const { id } = change;
  const owner = organisation.document_owners[change.document_id]!;
  await settled(ctx, id, 'merge'); // Merging or closing the pull request is the answer to the request for a merge.
  if (pull.state === 'closed') {
    await settled(ctx, id, 'changes:');
    await ctx.db.q(`UPDATE document_change SET state = 'rejected' WHERE id = $1`, [id]);
    await emit(ctx, { type: 'document_change_rejected', actor: 'Documentation', source: 'github', meetingId: change.meeting_id, from: change.state, to: 'rejected', evidence: `${change.pull_request_url} was closed without a merge` });
    return ask(ctx, change, 'closed', owner, 'Decide whether the change is still needed', `The change of ${change.document_id} was closed without a merge. The document still has the old text.`, 'escalation');
  }
  const known = organisation.users.find((u) => u.id === pull.by);
  const by = pull.by ?? 'unknown';
  const approved = change.review_result === 'approved' && pull.head === change.asked_head && pull.byPerson;
  // Without a valid approval the answer is still open: the owner can approve the merged text afterwards.
  await ctx.db.q(`UPDATE document_change SET state = 'merged', merged_by = $2, merged_by_login = $3, merged_at = $4, merged_as_reviewed = $5, asked_head = $6, review_result = $7 WHERE id = $1`,
    [id, known?.id ?? null, known ? null : by, ctx.clock.now(), approved, pull.head, approved ? 'approved' : null]);
  const reason = !pull.byPerson ? 'GitHub does not name a person who merged it' : change.review_result !== 'approved' ? 'it was merged without the approval of the document owner' : 'the merged text is not the text that was approved';
  await emit(ctx, { type: 'document_change_merged', actor: known?.name ?? by, source: 'github', meetingId: change.meeting_id, from: change.state, to: 'merged', evidence: `${change.pull_request_url}: ${change.document_id}, sections ${change.section}`, ...(approved ? {} : { error: `Not approved: ${reason}` }) });
  if (approved) return followMerge(ctx, id);
  if (!answering) await ask(ctx, change, 'unapproved', owner, 'Approve the merged text, or ask for a correction', `Please check ${change.document_id}: ${reason}. ${change.pull_request_url} is merged. The decisions are not approved knowledge until you agree.`, 'escalation');
}

/** The document owner approved exactly this text, so its decisions are approved knowledge now. The agent only records it. */
async function followMerge(ctx: Context, id: string): Promise<void> {
  const change = await changeRow(ctx, id);
  const decisions = [...new Set((change.proposal.edits as Edit[]).flatMap((e) => e.decision_ids))];
  await ctx.db.q(`UPDATE decision SET knowledge_state = 'approved', approved_by = $2 WHERE id = ANY($1) AND knowledge_state = 'reviewed'`, [decisions, change.reviewed_by]);
  // An approved change of the requirements document is an approved requirement.
  if (change.document_id.startsWith('PRD-')) for (const [i, e] of (change.proposal.edits as Edit[]).entries()) await ctx.db.q('INSERT INTO requirement (id, decision_id, document_id, section, statement) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [`REQ-${id}-${i + 1}`, e.decision_ids[0], change.document_id, e.section, e.replace]);
  await emit(ctx, { type: 'knowledge_approved', actor: userById(change.reviewed_by).name, source: 'github', meetingId: change.meeting_id, from: 'reviewed', to: 'approved', evidence: `${decisions.join(', ')}, with the merged text of ${change.document_id}` });
  await enqueue(ctx, `change-record:${id}`, 'save_change_record', { changeId: id, meetingId: change.meeting_id });
  const linked = await ctx.db.q(`SELECT id FROM task WHERE status <> 'draft' AND details->'decision_ids' ?| $1 ORDER BY id`, [decisions]);
  // Other open tasks that work with this document are affected as well.
  const naming = await ctx.db.q(NAMING_TASKS, [change.document_id]);
  for (const taskId of new Set([...linked, ...naming].map((t) => t.id as string))) await enqueue(ctx, `task-document:${taskId}:${id}`, 'update_task_document', { changeId: id, taskId, meetingId: change.meeting_id });
}

/** The task shows that its document changed. The status and the scope stay as they are, because only a person changes those. */
export async function updateTaskDocument(ctx: Context, taskId: string, changeId: string): Promise<void> {
  const change = await changeRow(ctx, changeId);
  const [task] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [taskId]);
  const decisions = (change.proposal.edits as Edit[]).flatMap((e) => e.decision_ids);
  const entry = { document: change.document_id, sections: change.section, pull_request: change.pull_request_url, merged_at: iso(change.merged_at) };
  const earlier = (task!.details.document_changes ?? []) as (typeof entry)[];
  if (earlier.some((e) => e.pull_request === entry.pull_request)) return; // The job ran before.
  const changes = [...earlier, entry];
  await act(ctx, 'project-management', 'update_task_status', taskId, async () => {
    await ctx.ports.tasks.update(task!.external_ref, await platformFields(ctx, { ...task, details: { ...task!.details, document_changes: changes } }));
    await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{document_changes}', $2) WHERE id = $1`, [taskId, JSON.stringify(changes)]);
  });
  await emit(ctx, { type: 'task_record_updated', actor: 'Project Management', source: 'fibery', taskId, meetingId: task!.meeting_id, stakeholder: task!.owner_id, evidence: `${change.document_id} changed: ${change.pull_request_url}` });
  if (!['accepted', 'closed'].includes(task!.status)) await send(ctx, { key: `${taskId}:document:${changeId}`, type: 'clarification', action: 'send_request', to: task!.owner_id, taskId, meetingId: task!.meeting_id, expected: 'Say whether your task needs a change', text: `${change.document_id} was updated: ${change.pull_request_url}. Your task "${task!.title}" ${task!.details.decision_ids?.some((d: string) => decisions.includes(d)) ? 'comes from the same decisions' : 'uses this document'}. Please use the new text. Does your task need a change?` });
}

/** One page for the meeting record: what changed, why, who checked it and who merged it. */
export async function saveChangeRecord(ctx: Context, changeId: string): Promise<void> {
  const c = await changeRow(ctx, changeId);
  const decisions = await ctx.db.q('SELECT id, statement FROM decision WHERE id = ANY($1) ORDER BY id', [[...new Set((c.proposal.edits as Edit[]).flatMap((e) => e.decision_ids))]]);
  const text = [
    `# Change record: ${c.document_id} after ${c.meeting_id}`, '', c.proposal.summary, '',
    `- Pull request: ${c.pull_request_url}`, `- Reviewed by ${userById(c.reviewed_by).name}: "${c.review_text}"`, `- Merged by ${c.merged_by ? userById(c.merged_by).name : c.merged_by_login}, ${iso(c.merged_at)}`, '',
    '## Decisions', '', ...decisions.map((d) => `- ${d.id}: ${d.statement}`), '', '## Proposed text', '', 'The merged text in GitHub counts if a person changed the pull request later.', '',
    ...(c.proposal.edits as Edit[]).flatMap((e) => [`### ${e.section}`, '', `Before: ${e.find}`, '', `After: ${e.replace}`, '']),
  ].join('\n');
  const outcome = await act(ctx, 'documentation', 'save_change_record', changeId, () => once(ctx, { meetingId: c.meeting_id, itemId: `change-${c.document_id}`, target: 'drive' },
    (key) => ctx.ports.drive.findDocument(key), (key) => ctx.ports.drive.saveDocument(key, `${c.meeting_id}: change record ${c.document_id}`, text)));
  if (outcome.done && outcome.result.created) await emit(ctx, { type: 'working_document_saved', actor: 'Documentation', source: 'drive', meetingId: c.meeting_id, evidence: outcome.result.ref });
}
