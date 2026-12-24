import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { userById, userByRole } from '../../src/organisation.ts';
import { InputRefused } from '../../src/validate.ts';
import { platformFields } from '../project-management/agent.ts';
import { CONTRACTS } from './contracts.ts';
import { continueMeeting, send, when, type AboutMeeting } from './agent.ts';

/** What a person can add to a written answer: who has to attend, another time, or that a meeting is needed after all. */
export type AnswerDetails = { people?: string[]; time?: string; meeting?: boolean };
/** These requests have their own answer, because it changes a record that needs more than a sentence. */
const OWN_ANSWER = ['approval', 'meeting_proposal', 'delegation', 'handoff', ...Object.keys(CONTRACTS)];

/** The owner asked something and still waits. Until the answer is there, the silence is not theirs. */
export const waitsForAnswer = async (ctx: Context, taskId: string, owner: string): Promise<boolean> =>
  (await ctx.db.q('SELECT 1 FROM communication_event WHERE starts_with(id, $1) AND asked_by = $2 AND responded_at IS NULL', [`COM-question:${taskId}:`, owner])).length > 0;

/** A question of the owner goes to the lead, with the name of the owner. While it is open, nobody is reminded to accept the task. */
export async function askAboutTask(ctx: Context, task: any, author: string, text: string): Promise<void> {
  const lead = userByRole('Technical Lead').id;
  const to = author === lead ? userByRole('Product Manager').id : lead;
  const [{ n }] = (await ctx.db.q(`SELECT count(*)::int + 1 AS n FROM communication_event WHERE starts_with(id, $1)`, [`COM-question:${task.id}:`])) as [{ n: number }];
  await emit(ctx, { type: 'question_asked', actor: userById(author).name, source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: to, evidence: `"${text}"` });
  await send(ctx, { key: `question:${task.id}:${n}`, type: 'clarification', action: 'send_request', to, askedBy: author, taskId: task.id, meetingId: task.meeting_id, expected: 'Answer the question', text: `${userById(author).name} asks about "${task.title}": "${text}"` });
}

/** The lead names the person who decides about a question that a meeting left open. */
export async function askWhoDecides(ctx: Context, meetingId: string, lead: string, questions: { question: string; to: string }[]): Promise<void> {
  const [stored] = await ctx.db.q('SELECT r.body FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [meetingId]);
  const known = (stored!.body.unresolved_questions as { description: string }[]).map((q) => q.description);
  for (const { question, to } of questions) {
    if (!known.includes(question)) throw new InputRefused(`${meetingId} has no open question "${question}"`);
    await send(ctx, { key: `question:${meetingId}:${known.indexOf(question) + 1}:${userById(to).id}`, type: 'clarification', action: 'send_request', to, askedBy: lead, meetingId, about: { question }, expected: 'Decide, and give the reason', text: `${meetingId} left this open: "${question}" ${userById(lead).name} asks you to decide it. Please also write the reason.` });
  }
}

/** A written answer to a request that has no form of its own. It reaches the person who asked and stays in the record. */
export async function answerMessage(ctx: Context, user: string, request: string, text: string, more: AnswerDetails): Promise<void> {
  const [r] = await ctx.db.q('SELECT * FROM communication_event WHERE id = $1 FOR UPDATE', [request]);
  if (!r || r.expected_outcome === 'None') throw new InputRefused(`${request} is not a message that waits for an answer`);
  if (r.responder_id !== user) throw new InputRefused(`Only ${userById(r.responder_id).name} can answer this message`);
  if (OWN_ANSWER.includes(r.type) || /^COM-FB-.+:questions$/.test(r.id)) throw new InputRefused(`${request} is a request of the kind "${r.type.replace('_', ' ')}", which has its own answer`);
  if (r.answer) return; // The first answer stands.
  const now = ctx.clock.now();
  const name = userById(user).name;
  const about = r.about as (AboutMeeting & { question?: string }) | null;
  // A meeting concerns several people. If this fails, for example because a name is wrong, nothing is saved.
  const outcome = about?.target ? await continueMeeting(ctx, user, about, text, more) : undefined;
  if (!about?.target && (more.people || more.time || more.meeting)) throw new InputRefused('This message is not about a meeting, so it needs only a text');
  await ctx.db.q('UPDATE communication_event SET answer = $2, responded_at = coalesce(responded_at, $3) WHERE id = $1', [request, text, now]);
  await emit(ctx, { type: 'question_answered', actor: name, source: 'chat', taskId: r.task_id, meetingId: r.meeting_id, stakeholder: r.asked_by, evidence: `${about?.question ? `${about.question} ` : ''}"${text}"${outcome ? ` ${outcome}` : ''}` });
  if (r.task_id && r.id.startsWith('COM-question:')) {
    const [task] = await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{notes}', coalesce(details->'notes', '[]') || $2::jsonb) WHERE id = $1 RETURNING *`, [r.task_id, JSON.stringify([`Answer to a question, ${name}, ${when(now)}: ${text}`])]);
    await act(ctx, 'project-management', 'update_task_status', task!.id, async () => ctx.ports.tasks.update(task!.external_ref, await platformFields(ctx, task)));
  }
  if (r.asked_by && r.asked_by !== user) await send(ctx, { key: `${r.id.slice(4)}:answer`, type: 'reporting', action: 'send_request', to: r.asked_by, taskId: r.task_id ?? undefined, meetingId: r.meeting_id ?? undefined, expected: 'None', text: `${name} answered${about?.question ? ` "${about.question}"` : ''}: "${text}"${r.task_id && r.id.startsWith('COM-question:') ? ' The answer is also a note on the task.' : ''}` });
}
