import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { enqueue } from '../../src/jobs.ts';
import { organisation, userById, userByRole } from '../../src/organisation.ts';
import { iso } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { send, when } from '../communication/agent.ts';
import { dueAt, type Priority } from '../observability/agent.ts';
import { lastAssignment, type Milestone, missingFields, platformFields, startWrite, wrongFields } from './agent.ts';
import { withdrawHandoff } from './handoff.ts';

/** One thing changes at a time, so the record shows exactly what was agreed. A much later date can bring its milestones with it. */
export type TaskChange = { due: string; milestones?: Milestone[] } | { scope: string } | { owner: string };
export const OPEN = ['assigned', 'acknowledged', 'in_progress', 'blocked'];
const WAITING = `action = 'change_task_scope' AND payload->>'target' = $1 AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`;

function describe(task: any, change: TaskChange): { text: string; from: string; to: string } {
  if ('due' in change) return { text: `Due date: ${when(task.due_at)} to ${when(new Date(change.due))}`, from: iso(task.due_at), to: iso(new Date(change.due)) };
  if ('scope' in change) return { text: `Scope: "${task.details.scope}" to "${change.scope}"`, from: task.details.scope, to: change.scope };
  return { text: `Owner: ${userById(task.owner_id).name} to ${userById(change.owner).name}`, from: task.owner_id, to: change.owner };
}

/** The Product Manager approves scope. The Technical Lead approves dates and owners. */
const deciderOf = (change: TaskChange) => userByRole('scope' in change ? 'Product Manager' : 'Technical Lead');

/** The owner or the Technical Lead asks. The commitment changes only when the person who decides agrees. */
export async function requestChange(ctx: Context, task: any, user: string, change: TaskChange, reason: string): Promise<void> {
  const lead = userByRole('Technical Lead').id;
  const decider = deciderOf(change).id;
  if (![task.owner_id, lead, decider].includes(user)) throw new InputRefused(`Only the owner of the task, the Technical Lead${decider === lead ? '' : ' or the Product Manager'} can ask for this change`);
  if (!OPEN.includes(task.status)) throw new InputRefused(`A task that is ${task.status.replace('_', ' ')} cannot be changed`);
  if (['due', 'scope', 'owner'].filter((f) => f in change).length !== 1) throw new InputRefused('Please change one thing at a time');
  if ('due' in change && !(/T.*(Z|[+-]\d\d:\d\d)$/.test(change.due) && new Date(change.due) > ctx.clock.now())) throw new InputRefused('The new date needs a time zone and must be in the future');
  if ('due' in change) {
    const next = { ...task.details, due: change.due, milestones: change.milestones ?? task.details.milestones };
    if (missingFields(next, ctx.clock.now()).includes('milestones')) throw new InputRefused('With this date the assignment lasts longer than five working days. Please add at least one milestone');
    if (change.milestones && wrongFields(next, ctx.clock.now()).includes('milestones')) throw new InputRefused('Each milestone needs its own title and a date between now and the new due date');
  }
  if ('scope' in change && !change.scope.trim()) throw new InputRefused('The new scope is empty');
  if ('owner' in change) {
    if (user !== lead) throw new InputRefused('An owner passes a task on with a handoff. Only the Technical Lead can name another owner');
    if (!organisation.users.some((u) => u.id === change.owner) || [task.owner_id, task.reviewer_id].includes(change.owner)) throw new InputRefused('The new owner must be a different team member, and cannot be the reviewer');
  }
  const [open] = await ctx.db.q(`SELECT 1 FROM approval WHERE ${WAITING}`, [task.id]);
  if (open) throw new InputRefused('Another change of this task still waits for an answer');
  const { text } = describe(task, change);
  await requestApproval(ctx, 'project-management', 'change_task_scope', task.id, { change, reason, requested_by: user });
  await emit(ctx, { type: 'task_change_requested', actor: userById(user).name, source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: task.owner_id, evidence: `${text}. "${reason}"` });
  if (user === decider) return answerChange(ctx, task, decider, true, reason);
  await send(ctx, { key: `${task.id}:change:${ctx.clock.now().getTime()}`, type: 'approval', action: 'send_request', to: decider, askedBy: user, taskId: task.id, meetingId: task.meeting_id, responseDue: dueAt('approval', task.priority as Priority, ctx.clock.now(), { context: task.details.context }), expected: 'Approve or reject the change', text: `${userById(user).name} asks for a change of "${task.title}".\n${text}\nReason: "${reason}"\nNothing changes until you answer.` });
}

/** How often the task was assigned so far. In a key it stays the same when a step is undone and repeated. */
const assignments = async (ctx: Context, taskId: string): Promise<number> => (await ctx.db.q(`SELECT count(*)::int AS n FROM execution_event WHERE task_id = $1 AND type = 'task_assigned'`, [taskId]))[0]!.n;

/** The new owner has to accept the task, like the first one, and has the same time for it. */
export async function askNewOwner(ctx: Context, task: any, owner: string, opening: string, evidence: string): Promise<void> {
  const now = ctx.clock.now();
  const due = dueAt('acknowledgement', task.priority as Priority, now, { context: task.details.context });
  await send(ctx, { key: `${task.id}:assigned:${owner}:${await assignments(ctx, task.id)}`, type: 'delegation', action: 'send_request', to: owner, taskId: task.id, meetingId: task.meeting_id, responseDue: due, expected: 'Accept the task', text: `${opening} Please accept it or say what is missing.` });
  await emit(ctx, { type: 'task_assigned', actor: 'Project Management', source: 'fibery', taskId: task.id, meetingId: task.meeting_id, stakeholder: owner, from: task.status, to: 'assigned', evidence });
  await enqueue(ctx, `ack:${task.id}:0:${now.getTime()}`, 'check_acknowledgement', { taskId: task.id, assignedAt: (await lastAssignment(ctx, task.id)) ?? now, level: 0, owner }, due);
}

/** Somebody named another owner in the task platform. The same happens as after a change that the lead decided in the chat. */
export async function ownerChangedInPlatform(ctx: Context, task: any, owner: string): Promise<void> {
  const [before, after] = [userById(task.owner_id), userById(owner)];
  const open = OPEN.includes(task.status);
  if (open) {
    await withdrawHandoff(ctx, task, 'Another owner was named in the task platform', owner);
    // Written without a number of its own. If this step is undone, the platform still shows the new owner, and the change is found again.
    await act(ctx, 'project-management', 'update_task_status', task.id, () => ctx.ports.tasks.update(task.external_ref, { status: 'assigned' }));
  }
  const number = await assignments(ctx, task.id);
  await ctx.db.q('UPDATE task SET owner_id = $2, status = $3 WHERE id = $1', [task.id, owner, open ? 'assigned' : task.status]);
  await emit(ctx, { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', taskId: task.id, meetingId: task.meeting_id, stakeholder: owner, from: before.name, to: after.name, evidence: 'The owner was changed in the task platform' });
  if (open) await askNewOwner(ctx, task, owner, `"${task.title}" was given to you in the task platform. It was with ${before.name} and is due ${when(task.due_at)}.`, `Owner: ${before.name} to ${after.name}, changed in the task platform`);
  // Submitted work is not offered again. If the review fails, the new owner is asked to accept the rework.
  const next = open ? `I have asked ${after.name} to accept it.` : `The work is already ${task.status.replace('_', ' ')}. If more work is needed, I ask ${after.name} to accept it.`;
  for (const to of new Set([before.id, userByRole('Technical Lead').id, ...(open ? [] : [owner])])) if (!open || to !== owner) await send(ctx, { key: `${task.id}:owner-moved:${owner}:${number}:${task.status}:${to}`, type: 'reporting', action: 'send_request', to, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: `The owner of "${task.title}" was changed in the task platform from ${before.name} to ${after.name}. ${next}` });
}

/** Finished work cannot change any more. A question about it ends, and the person who asked is told. */
export async function endOpenChange(ctx: Context, task: any): Promise<void> {
  const [ended] = await ctx.db.q(`UPDATE approval SET payload = payload || '{"expired": true}' WHERE ${WAITING} RETURNING id, payload`, [task.id]);
  if (!ended) return;
  await ctx.db.q(`UPDATE communication_event SET responded_at = $2 WHERE starts_with(id, $1) AND responded_at IS NULL`, [`COM-${task.id}:change:`, ctx.clock.now()]);
  await send(ctx, { key: `${ended.id}:ended`, type: 'reporting', action: 'send_request', to: ended.payload.requested_by, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: `"${task.title}" is finished, so your request for a change ended without a decision.` });
}

export async function answerChange(ctx: Context, task: any, user: string, accepted: boolean, text: string): Promise<void> {
  const [open] = await ctx.db.q(`SELECT id, payload FROM approval WHERE ${WAITING}`, [task.id]);
  if (!open) throw new InputRefused('No change of this task waits for an answer');
  const { change, requested_by: asked } = open.payload as { change: TaskChange; requested_by: string };
  const decider = deciderOf(change);
  if (user !== decider.id) throw new InputRefused(`Only ${decider.name} can decide about this change`);
  const { text: what, from, to } = describe(task, change);
  await decide(ctx, open.id, decider, accepted ? 'approved' : 'rejected', 'change_task_scope');
  const tell = (person: string, message: string) => send(ctx, { key: `${open.id}:${person}`, type: 'reporting', action: 'send_request', to: person, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: message });
  if (!accepted) return tell(asked, `"${task.title}" stays as it was. ${decider.name} did not agree: "${text}"`);
  if (!OPEN.includes(task.status)) throw new InputRefused(`The task is ${task.status.replace('_', ' ')} now, so the change no longer applies`);
  const reassigned = 'owner' in change;
  if (reassigned) await withdrawHandoff(ctx, task, `${decider.name} named another owner`, change.owner);
  const details = { ...task.details, ...(reassigned ? {} : change) };
  const outcome = await act(ctx, 'project-management', 'change_task_scope', task.id, async () => {
    const write = await startWrite(ctx, task.id);
    await ctx.ports.tasks.update(task.external_ref, { ...(await platformFields(ctx, { ...task, details })), ...('due' in change ? { due: change.due } : change), ...(reassigned ? { status: 'assigned' } : {}) });
    await ctx.db.q('UPDATE task SET details = $2, due_at = $3, owner_id = $4, status = $5, platform_write = $6 WHERE id = $1', [task.id, details, 'due' in change ? new Date(change.due) : task.due_at, reassigned ? change.owner : task.owner_id, reassigned ? 'assigned' : task.status, write]);
  }, open.id);
  if (!outcome.done) throw new Error('The change was approved but could not be made');
  await emit(ctx, { type: 'task_changed', actor: 'Project Management', source: 'fibery', taskId: task.id, meetingId: task.meeting_id, stakeholder: task.owner_id, from, to, evidence: `${what}. Approved by ${decider.name}: "${text}"` });

  if ('due' in change) {
    const [{ n }] = (await ctx.db.q('SELECT count(*)::int AS n FROM deliverable WHERE task_id = $1', [task.id])) as [{ n: number }];
    await enqueue(ctx, `due:${task.id}:${n}:${new Date(change.due).getTime()}`, 'check_due_date', { taskId: task.id, round: n }, new Date(change.due));
  }
  if (reassigned) await askNewOwner(ctx, task, change.owner, `${decider.name} asks you to take over "${task.title}" from ${userById(task.owner_id).name}, due ${when(task.due_at)}. Reason: "${text}"`, `${what}. ${decider.name} decided it`);
  // Everybody who relies on the old commitment hears about the new one.
  const waiting = await ctx.db.q('SELECT DISTINCT t.owner_id FROM dependency d JOIN task t ON t.id = d.task_id WHERE d.needs_task_id = $1 AND d.resolved_at IS NULL AND t.owner_id IS NOT NULL', [task.id]);
  for (const person of new Set([asked, task.owner_id, task.reviewer_id, ...waiting.map((w) => w.owner_id), ...('scope' in change ? [userByRole('Technical Lead').id] : [])])) if (person !== decider.id) await tell(person, `"${task.title}" changed. ${what}. ${decider.name}: "${text}"`);
}
