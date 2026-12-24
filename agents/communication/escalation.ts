import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { enqueue } from '../../src/jobs.ts';
import { userById, userByRole } from '../../src/organisation.ts';
import { ESCALATION, escalateAt, isImmediate, type Level, type Metric, type Priority } from '../observability/agent.ts';
import { lastAssignment } from '../project-management/agent.ts';
import { send, when } from './agent.ts';

/** What is late. `id` is the record behind it, and `mark` tells an old case of the same task from a new one. */
export type Matter = { kind: 'acknowledgement' | 'handoff' | 'resolution' | 'validation' | 'overdue'; id: string; taskId: string; mark?: string };
const LIMIT: Record<Matter['kind'], Metric> = { acknowledgement: 'acknowledgement', handoff: 'handoff', resolution: 'resolution', validation: 'validation', overdue: 'response' };
const EXPECTED: Record<Level, string> = { 1: 'Remove the blocker or change the owner', 2: 'Decide on scope, priority or date', 3: 'Decide whether to stop the work' };

/** Looks at the records again. If the matter is settled, nobody else is told. */
async function stillOpen(ctx: Context, m: Matter): Promise<{ task: any; person: string; problem: string } | undefined> {
  const [task] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [m.taskId]);
  if (!task || ['draft', 'accepted', 'closed'].includes(task.status)) return undefined;
  const found = (person: string, problem: string) => ({ task, person, problem });
  const name = (id: string) => userById(id).name;
  switch (m.kind) {
    case 'acknowledgement': {
      return task.status === 'assigned' && !((await lastAssignment(ctx, task.id))! > new Date(m.mark!)) ? found(task.owner_id, `${name(task.owner_id)} has not accepted it`) : undefined;
    }
    case 'handoff': {
      const [h] = await ctx.db.q('SELECT to_user_id FROM handoff WHERE id = $1 AND accepted_at IS NULL AND rejected_reason IS NULL', [m.id]);
      return h && ['acknowledged', 'in_progress', 'blocked'].includes(task.status) ? found(h.to_user_id, `${name(h.to_user_id)} has not answered the handoff`) : undefined;
    }
    case 'resolution': {
      const [d] = await ctx.db.q('SELECT description, owner_id FROM dependency WHERE id = $1 AND resolved_at IS NULL', [m.id]);
      const holder = d?.owner_id ?? userByRole('Technical Lead').id;
      return d && !['submitted', 'in_validation'].includes(task.status) ? found(holder, `it is blocked by "${d.description}", and ${name(holder)} has to resolve it`) : undefined;
    }
    case 'validation': {
      const [v] = await ctx.db.q('SELECT reviewer_id FROM validation WHERE deliverable_id = $1 AND result IS NULL', [m.id]);
      return v ? found(v.reviewer_id, `${name(v.reviewer_id)} has not reviewed the submitted work`) : undefined;
    }
    case 'overdue': {
      if (['submitted', 'in_validation'].includes(task.status) || `${task.due_at.getTime()}:${(await ctx.db.q('SELECT count(*)::int AS n FROM deliverable WHERE task_id = $1', [task.id]))[0]!.n}` !== m.mark) return undefined; // Another date or another submission is a new case.
      const [d] = await ctx.db.q('SELECT description FROM dependency WHERE task_id = $1 AND resolved_at IS NULL ORDER BY needs_task_id NULLS FIRST LIMIT 1', [task.id]);
      return found(task.owner_id, `the due date has passed without submitted work${d ? `. It waits for "${d.description}", so this is not a delay of ${name(task.owner_id)}` : ''}`);
    }
  }
}

/** Plans the next level. The matter is looked at again at that time. */
export const planEscalation = (ctx: Context, m: Matter, level: 1 | 2, task: { priority: string; context?: string | null }) =>
  enqueue(ctx, `escalate:${m.kind}:${m.id}:${m.mark ?? ''}:${level}`, 'escalate_further', { ...m, level }, escalateAt(LIMIT[m.kind], task.priority as Priority, ctx.clock.now(), { context: task.context }, level));

/** Tells the people of one level, once. A person is never told about their own delay as if it were somebody else's. */
export async function escalate(ctx: Context, m: Matter, level: Level): Promise<void> {
  const open = await stillOpen(ctx, m);
  if (!open) return;
  const { task, person, problem } = open;
  const context = task.details.context;
  if (level === 2 && isImmediate(context)) return; // Level 3 already reached these people.
  const everybody = ESCALATION.levels[level].roles.map((r) => userByRole(r).id).filter((id) => id !== person);
  const key = (id: string) => `${m.id}:${m.kind}:${m.mark ?? ''}:level-${level}:${id}`;
  const told = new Set((await ctx.db.q('SELECT responder_id FROM communication_event WHERE id = ANY($1)', [everybody.map((p) => `COM-${key(p)}`)])).map((r) => r.responder_id));
  const people = everybody.filter((p) => !told.has(p)); // Each person once, also if an earlier attempt stopped half way.
  if (everybody.length && !people.length) return;
  for (const to of people) await send(ctx, { key: key(to), type: 'escalation', action: 'escalate', to, taskId: task.id, meetingId: task.meeting_id, expected: EXPECTED[level],
    text: `Level ${level}: "${task.title}" is due ${when(task.due_at)}, and ${problem}. ${level === 1 ? 'A reminder brought no answer.' : level === 2 ? 'The Technical Lead was told earlier, and it is still open.' : `This is ${context.replace('_', ' ')} work, so I tell you at once.`} ${EXPECTED[level]}.` });
  if (people.length) await emit(ctx, { type: 'escalation_sent', actor: 'Communication', source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: people[0], evidence: `Escalation level ${level}: ${problem}. Told ${people.map((p) => userById(p).name).join(' and ')}` });
  if (level === 1) await planEscalation(ctx, m, 2, { priority: task.priority, context });
}

/** The immediate path. For ordinary work it does nothing. */
export const escalateAtOnce = async (ctx: Context, m: Matter, context: string | null | undefined): Promise<void> => { if (isImmediate(context)) await escalate(ctx, m, 3); };
