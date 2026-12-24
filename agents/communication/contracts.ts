import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { userById, userByRole } from '../../src/organisation.ts';
import { InputRefused } from '../../src/validate.ts';
import { dueAt, type Metric, type Priority } from '../observability/agent.ts';
import { platformFields } from '../project-management/agent.ts';
import { send, when } from './agent.ts';

/** Three contracts of the Communication SOP that need a written answer. `needs` is what the message must contain, or it is not sent. */
export const CONTRACTS = {
  verification: { opening: 'Please check that this works in use, not only that it meets the criteria.', needs: ['work', 'expected_behaviour', 'how_to_test'], limit: 'validation', expected: 'Try it and say what you observed', noted: ['Verification passed', 'Verification found a defect'] },
  consultation: { opening: 'I need your advice as an expert. The owner of the task still decides.', needs: ['question', 'options', 'deadline'], limit: 'response', expected: 'Recommend something and give the reason', noted: ['Advice', 'No advice was possible'] },
  knowledge_transfer: { opening: 'You take this over, so you need to know what the other person knows.', needs: ['topic', 'documents', 'known_problems'], limit: 'handoff', expected: 'Confirm that you can continue alone, or say what is not clear', noted: ['Knowledge received', 'Something is not clear yet'] },
} as const satisfies Record<string, { opening: string; needs: readonly string[]; limit: Metric; expected: string; noted: readonly [string, string] }>;
export type ContractType = keyof typeof CONTRACTS;
export type RequestResult = 'done' | 'problem';

/** The first person with one of these roles who has no part in the work yet. */
export async function uninvolved(ctx: Context, task: any, ...roles: string[]): Promise<string | undefined> {
  const earlier = await ctx.db.q(`SELECT from_user_id AS id FROM handoff WHERE task_id = $1 AND accepted_at IS NOT NULL UNION SELECT submitted_by FROM deliverable WHERE task_id = $1 UNION SELECT stakeholder FROM execution_event WHERE task_id = $1 AND type = 'task_assigned'`, [task.id]);
  const involved = new Set([task.owner_id, task.reviewer_id, ...(task.details.contributors ?? []), ...earlier.map((e) => e.id)]);
  return roles.map((r) => userByRole(r).id).find((id) => !involved.has(id));
}

export async function ask(ctx: Context, type: ContractType, r: { key: string; to: string; askedBy: string; task: any; parts: Record<string, string> }): Promise<void> {
  const contract = CONTRACTS[type];
  const missing = contract.needs.filter((n) => !r.parts[n]?.trim());
  if (missing.length) throw new Error(`A ${type.replace('_', ' ')} needs: ${missing.join(', ').replaceAll('_', ' ')}`);
  const { task } = r;
  await send(ctx, { key: r.key, type, action: 'send_request', to: r.to, taskId: task.id, meetingId: task.meeting_id, expected: contract.expected, responseDue: dueAt(contract.limit, task.priority as Priority, ctx.clock.now(), { context: task.details.context }),
    text: `"${task.title}": ${contract.opening}\n${contract.needs.map((n) => `- ${n.replaceAll('_', ' ')}: ${r.parts[n]}`).join('\n')}\n${contract.expected}.` });
  await ctx.db.q('UPDATE communication_event SET asked_by = $2 WHERE id = $1', [`COM-${r.key}`, r.askedBy]);
}

/** Work that was accepted is tried by somebody who neither made it nor reviewed it. */
export async function askVerification(ctx: Context, task: any, work: string): Promise<void> {
  const to = await uninvolved(ctx, task, 'QA Engineer', 'Technical Lead', 'Product Manager');
  if (to) await ask(ctx, 'verification', { key: `${task.id}:verify`, to, askedBy: task.reviewer_id, task, parts: { work, expected_behaviour: task.details.intended_outcome, how_to_test: task.details.validation_requirements ?? task.details.acceptance_criteria.join('; ') } });
}
/** After the second failed review, another round alone rarely helps. An expert is asked before the owner starts again. */
export async function askConsultation(ctx: Context, task: any, problem: string): Promise<void> {
  const to = await uninvolved(ctx, task, 'Architect', 'Technical Lead', 'Product Manager');
  if (to) await ask(ctx, 'consultation', { key: `${task.id}:consult`, to, askedBy: task.owner_id, task, parts: { question: `The review failed twice. The last reason was: "${problem}" What should ${userById(task.owner_id).name} do differently?`, options: 'Another approach, a clearer criterion, or a smaller scope', deadline: when(task.due_at) } });
}
export const askKnowledgeTransfer = (ctx: Context, task: any, handoff: { id: string; from_user_id: string; to_user_id: string; package: Record<string, string> }) =>
  ask(ctx, 'knowledge_transfer', { key: `${handoff.id}:knowledge`, to: handoff.to_user_id, askedBy: handoff.from_user_id, task, parts: { topic: `${task.title}. ${handoff.package.receiver_should}`, documents: handoff.package.links!, known_problems: handoff.package.known_issues! } });

/** The answer is stored with the request and as a note on the task, and goes to the person who needs it. */
export async function answerRequest(ctx: Context, user: string, requestId: string, result: RequestResult, text: string): Promise<void> {
  const [request] = await ctx.db.q('SELECT * FROM communication_event WHERE id = $1 AND type = ANY($2) FOR UPDATE', [requestId, Object.keys(CONTRACTS)]);
  if (!request) throw new InputRefused(`${requestId} is not a verification, a consultation or a knowledge transfer`);
  if (request.responder_id !== user) throw new InputRefused(`Only ${userById(request.responder_id).name} can answer this request`);
  if (!text.trim()) throw new InputRefused('The answer is empty');
  if (request.answer) return; // The first answer stands.
  const now = ctx.clock.now();
  const type = request.type as ContractType;
  const label = CONTRACTS[type].noted[result === 'done' ? 0 : 1];
  await ctx.db.q('UPDATE communication_event SET answer = $2, answer_result = $3, responded_at = coalesce(responded_at, $4) WHERE id = $1', [requestId, text, result, now]);
  const name = userById(user).name;
  const [task] = await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{notes}', coalesce(details->'notes', '[]') || $2::jsonb) WHERE id = $1 RETURNING *`, [request.task_id, JSON.stringify([`${label}, ${name}, ${when(now)}: ${text}`])]);
  await act(ctx, 'project-management', 'update_task_status', task!.id, async () => ctx.ports.tasks.update(task!.external_ref, await platformFields(ctx, task)));
  await emit(ctx, { type: 'task_record_updated', actor: name, source: 'chat', taskId: task!.id, meetingId: task!.meeting_id, stakeholder: request.asked_by, evidence: `${label}: "${text}"` });
  const tell = (to: string, kind: string, expected: string, message: string) => send(ctx, { key: `${requestId.slice(4)}:answer:${to}`, type: kind, action: kind === 'escalation' ? 'escalate' : 'send_request', to, taskId: task!.id, meetingId: task!.meeting_id, expected, text: `"${task!.title}": ${message}` });
  // The task may have another owner by now. The advice is for the person who does the work.
  if (type === 'consultation') return tell(task!.owner_id, 'reporting', 'None', `${name} says: "${text}" This is advice. You decide.`);
  if (type === 'knowledge_transfer') return result === 'done' ? undefined : tell(request.asked_by, 'clarification', 'Explain what is not clear', `${name} cannot continue alone yet: "${text}" Please explain it, and write it down where both of you find it.`);
  if (result === 'done') return tell(task!.owner_id, 'reporting', 'None', `${name} tried it and it works: "${text}"`);
  await tell(userByRole('Technical Lead').id, 'escalation', 'Decide whether a new task is needed', `${name} found a defect after the task was closed: "${text}" The closed task stays closed.`);
  if (task!.owner_id !== userByRole('Technical Lead').id) await tell(task!.owner_id, 'reporting', 'None', `${name} found a defect: "${text}" ${userByRole('Technical Lead').name} decides about a new task.`);
}
