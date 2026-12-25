import type { Context } from '../../src/context.ts';
import { InputRefused } from '../../src/validate.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { userById } from '../../src/organisation.ts';
import { send } from '../communication/agent.ts';
import { startWrite } from './agent.ts';

/** The eight parts of a handoff, from the Communication SOP. */
export const HANDOFF_PARTS = ['done', 'requirements_met', 'not_complete', 'links', 'known_issues', 'test_evidence', 'receiver_should', 'acceptance_criteria'] as const;
export type HandoffPackage = Partial<Record<(typeof HANDOFF_PARTS)[number], string>>;
export const missingParts = (p: HandoffPackage) => HANDOFF_PARTS.filter((k) => typeof p?.[k] !== 'string' || !p[k].trim());

const OPEN = 'accepted_at IS NULL AND rejected_reason IS NULL';

/** Ends an open handoff that was not answered. The receiver no longer has to answer, and is told so, unless `quiet` names them, because they get another message about the same task. */
export async function withdrawHandoff(ctx: Context, task: any, reason: string, quiet?: string): Promise<void> {
  const [h] = await ctx.db.q(`UPDATE handoff SET rejected_reason = $2 WHERE task_id = $1 AND ${OPEN} RETURNING id, to_user_id`, [task.id, reason]);
  if (!h) return;
  await ctx.db.q('UPDATE communication_event SET responded_at = $2 WHERE id = ANY($1) AND responded_at IS NULL', [[`COM-${h.id}:request`, `COM-${h.id}:reminder`], ctx.clock.now()]);
  await emit(ctx, { type: 'handoff_rejected', actor: 'Project Management', taskId: task.id, meetingId: task.meeting_id, stakeholder: h.to_user_id, evidence: `Withdrawn: ${reason}` });
  if (h.to_user_id !== quiet) await send(ctx, { key: `${h.id}:withdrawn`, type: 'handoff', action: 'send_request', to: h.to_user_id, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: `"${task.title}" is no longer offered to you. ${reason}. You do not need to answer.` });
}

/** Starts a handoff. The sender stays the owner until the receiver accepts. An incomplete package is refused. */
export async function startHandoff(ctx: Context, id: string, task: any, from: string, to: string, pack: HandoffPackage): Promise<string[]> {
  if (from !== task.owner_id) throw new InputRefused('Only the current owner can hand over this task');
  if (!['acknowledged', 'in_progress', 'blocked'].includes(task.status)) throw new InputRefused(`A task that is ${task.status.replace('_', ' ')} cannot be handed over`);
  const missing = missingParts(pack);
  if (missing.length) return missing;
  userById(to);
  if ((await ctx.db.q(`SELECT 1 FROM handoff WHERE task_id = $1 AND to_user_id = $2 AND ${OPEN}`, [task.id, to])).length) throw new InputRefused('A handoff to this person is still open');
  if (to === task.reviewer_id || to === from) throw new InputRefused('The receiver must be a different person, and cannot be the reviewer');
  const [before] = await ctx.db.q(`SELECT to_user_id FROM handoff WHERE task_id = $1 AND ${OPEN}`, [task.id]);
  await withdrawHandoff(ctx, task, 'The owner chose another person', before?.to_user_id);
  await ctx.db.q('INSERT INTO handoff (id, task_id, from_user_id, to_user_id, package, initiated_at) VALUES ($1,$2,$3,$4,$5,$6)', [id, task.id, from, to, pack, ctx.clock.now()]);
  await emit(ctx, { type: 'handoff_initiated', actor: userById(from).name, source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: to, evidence: `${id}: ${pack.receiver_should}` });
  return [];
}

/** The receiver accepts and becomes the owner, or says what is missing and the sender stays the owner. */
export async function answerHandoff(ctx: Context, taskId: string, user: string, accepted: boolean, reason: string, nameOf: (id: string) => string): Promise<{ from: string }> {
  const [h] = await ctx.db.q('SELECT h.*, t.external_ref, t.meeting_id, t.owner_id, t.status AS task_status FROM handoff h JOIN task t ON t.id = h.task_id WHERE h.task_id = $1 AND h.to_user_id = $2 AND h.accepted_at IS NULL AND h.rejected_reason IS NULL ORDER BY h.initiated_at DESC LIMIT 1', [taskId, user]);
  if (!h) throw new InputRefused('There is no open handoff of this task for you');
  if (!accepted) {
    await ctx.db.q('UPDATE handoff SET rejected_reason = $2 WHERE id = $1', [h.id, reason]);
    await emit(ctx, { type: 'handoff_rejected', actor: nameOf(user), source: 'chat', taskId, meetingId: h.meeting_id, stakeholder: h.from_user_id, evidence: `"${reason}"` });
    return { from: h.from_user_id };
  }
  if (h.owner_id !== h.from_user_id || !['acknowledged', 'in_progress', 'blocked'].includes(h.task_status)) throw new InputRefused('This handoff is out of date. The task has changed since it was offered');
  // The receiver's acceptance is the approval that level 2 needs.
  const approvalId = await requestApproval(ctx, 'project-management', 'transfer_ownership', taskId);
  await decide(ctx, approvalId, { id: user, name: nameOf(user) }, 'approved', 'transfer_ownership');
  const outcome = await act(ctx, 'project-management', 'transfer_ownership', taskId, async () => {
    const write = await startWrite(ctx, taskId); // If a later step fails, the new owner in the platform is known to be our own write.
    await ctx.ports.tasks.update(h.external_ref, { owner: user });
    await ctx.db.q('UPDATE handoff SET accepted_at = $2 WHERE id = $1', [h.id, ctx.clock.now()]);
    await ctx.db.q('UPDATE task SET owner_id = $2, platform_write = $3 WHERE id = $1', [taskId, user, write]);
  }, approvalId);
  if (!outcome.done) throw new Error('The handoff was accepted but not approved');
  await emit(ctx, { type: 'handoff_accepted', actor: nameOf(user), source: 'chat', taskId, meetingId: h.meeting_id, stakeholder: h.from_user_id, evidence: `Owner changed from ${nameOf(h.from_user_id)} to ${nameOf(user)}` });
  return { from: h.from_user_id };
}
