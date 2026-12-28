import { readFileSync } from 'node:fs';
import type { Context } from '../../src/context.ts';
import { withoutSecrets } from '../../src/confidential.ts';
import { addWorkingMinutes, istDate, istTime, workingMinutesBetween } from '../../src/time.ts';

export type Priority = 'critical' | 'normal' | 'low';
type Limits = Record<Priority, number>;
/** Execution has no fixed limit. It is measured against the due date of the task. */
export type Metric = 'acknowledgement' | 'response' | 'decision' | 'validation' | 'resolution' | 'scheduling' | 'handoff' | 'approval' | 'documentation' | 'start' | 'update' | 'deadline_warning';
export type Level = 1 | 2 | 3;
export type Circumstances = { type?: string; context?: string | null };

/** The limits are data, not code. Proposals until Q12 is answered. */
const CONFIG = JSON.parse(readFileSync(new URL('../../observability/metrics/thresholds.json', import.meta.url), 'utf8')) as {
  limits: Record<Metric, Limits>; communication_types: Record<string, Partial<Record<Metric, Limits>>>; contexts: Record<string, { use_limits_of: Priority }>;
  escalation: { levels: Record<Level, { roles: string[]; wait_share_of_limit: number; wait_at_least: number }>; immediate_contexts: string[] }; milestones: { required_from_working_days: number };
};
export const THRESHOLDS = CONFIG.limits;
export const CONTEXTS = Object.keys(CONFIG.contexts);
export const ESCALATION = CONFIG.escalation;
export const MILESTONES_FROM_MINUTES = CONFIG.milestones.required_from_working_days * 540;
/** Work in one of these contexts does not wait for levels 1 and 2. */
export const isImmediate = (context?: string | null) => Boolean(context && ESCALATION.immediate_contexts.includes(context));

/** The kind of message and the context of the work can change the limit of the priority. In an incident everything is critical. */
export function limitFor(metric: Metric, priority: Priority, { type, context }: Circumstances = {}): number {
  const p = CONFIG.contexts[context ?? '']?.use_limits_of ?? priority;
  return (CONFIG.communication_types[type ?? '']?.[metric] ?? THRESHOLDS[metric])[p];
}
export const dueAt = (metric: Metric, priority: Priority, from: Date, more: Circumstances = {}) => addWorkingMinutes(from, limitFor(metric, priority, more));
/** The escalation matrix: a level comes a share of the limit after the one before it, and never faster than the smallest wait. */
export const escalateAt = (metric: Metric, priority: Priority, from: Date, more: Circumstances = {}, level: Level = 1) => addWorkingMinutes(from, Math.max(ESCALATION.levels[level].wait_at_least, limitFor(metric, priority, more) * ESCALATION.levels[level].wait_share_of_limit));

/** Until when a reminder can be answered. The next level is told at that moment, so a reminder never names a later time than that. */
export function reminderDue(metric: Metric, priority: Priority, from: Date, type: string, context: string | null | undefined, level: Level): Date {
  const [answer, next] = [dueAt('response', priority, from, { type, context }), escalateAt(metric, priority, from, { type, context }, level)];
  return answer < next ? answer : next;
}

const PAIRS: Partial<Record<Metric, [start: string, ends: string[]]>> = {
  acknowledgement: ['task_assigned', ['task_acknowledged']],
  scheduling: ['follow_up_identified', ['meeting_scheduled']],
};
export type Latency = { metric: Metric | 'execution'; minutes: number; threshold: number; exceeded: boolean };

/** Events of one task, with those of its meeting and of the meeting that asked for it. */
async function eventsFor(ctx: Context, taskId: string) {
  const [task] = await ctx.db.q(`SELECT t.title, t.priority, t.meeting_id, t.due_at, t.details->>'context' AS context, m.requested_by_meeting_id AS origin FROM task t JOIN meeting m ON m.id = t.meeting_id WHERE t.id = $1`, [taskId]);
  if (!task) throw new Error(`Unknown task ${taskId}`);
  const events = await ctx.db.q('SELECT * FROM execution_event WHERE task_id = $1 OR (task_id IS NULL AND meeting_id = ANY($2)) ORDER BY occurred_at, seq', [taskId, [task.meeting_id, task.origin].filter(Boolean)]);
  return { task, events };
}

/** These can happen several times for one task, so each case is measured from its own record. */
const RECORDS: [Metric | 'execution', string][] = [
  ['response', `SELECT sent_at AS a, responded_at AS b, type FROM communication_event WHERE task_id = $1 AND responded_at IS NOT NULL AND type IN ('clarification','escalation','reporting','verification','consultation','knowledge_transfer') AND expected_outcome <> 'None' ORDER BY a`],
  // From the meeting that left the question open to the end of the meeting that answered it.
  ['decision', `SELECT min(o.occurred_at) AS a, (SELECT min(c.occurred_at) FROM execution_event c WHERE c.meeting_id = m.id AND c.type = 'meeting_completed') AS b FROM task t JOIN meeting m ON m.id = t.meeting_id JOIN execution_event o ON o.meeting_id = m.requested_by_meeting_id AND o.type = 'follow_up_identified' WHERE t.id = $1 AND t.decision_id IS NOT NULL GROUP BY m.id`],
  // Work can start without a message. Then the acceptance is the best known start.
  ['execution', `SELECT coalesce(min(e.occurred_at) FILTER (WHERE e.type = 'work_started'), min(e.occurred_at)) AS a, (SELECT min(submitted_at) FROM deliverable WHERE task_id = $1) AS b FROM execution_event e WHERE e.task_id = $1 AND e.type IN ('task_acknowledged','work_started')`],
  ['validation', 'SELECT d.submitted_at AS a, v.completed_at AS b FROM validation v JOIN deliverable d ON d.id = v.deliverable_id WHERE d.task_id = $1 AND v.completed_at IS NOT NULL ORDER BY a'],
  ['resolution', 'SELECT raised_at AS a, resolved_at AS b FROM dependency WHERE task_id = $1 AND needs_task_id IS NULL AND resolved_at IS NOT NULL ORDER BY a'],
  ['handoff', 'SELECT initiated_at AS a, accepted_at AS b FROM handoff WHERE task_id = $1 AND accepted_at IS NOT NULL ORDER BY a'],
  ['approval', `SELECT a.requested_at AS a, a.decided_at AS b FROM approval a JOIN task t ON t.id = $1 WHERE a.decided_at IS NOT NULL AND ((a.action = 'create_and_assign_task' AND a.payload->>'target' = t.meeting_id) OR (a.action = 'change_task_scope' AND a.payload->>'target' = t.id)) ORDER BY a`],
  ['documentation', `SELECT (SELECT min(occurred_at) FROM execution_event WHERE meeting_id = c.meeting_id AND type = 'meeting_completed') AS a, c.merged_at AS b FROM document_change c JOIN task t ON t.id = $1 WHERE t.details->'decision_ids' ? c.decision_id AND c.merged_at IS NOT NULL ORDER BY a`],
];

export async function latencies(ctx: Context, taskId: string): Promise<Latency[]> {
  const { task, events } = await eventsFor(ctx, taskId);
  const measured = (metric: Metric | 'execution', from: Date, to: Date, type?: string): Latency => {
    const minutes = workingMinutesBetween(from, to);
    const threshold = metric === 'execution' ? workingMinutesBetween(from, task.due_at ?? from) : limitFor(metric, (task.priority ?? 'normal') as Priority, { type, context: task.context });
    return { metric, minutes, threshold, exceeded: minutes > threshold };
  };
  const once = (Object.entries(PAIRS) as [Metric, [string, string[]]][]).flatMap(([metric, [startType, endTypes]]) => {
    const start = events.find((e) => e.type === startType);
    const end = start && events.find((e) => endTypes.includes(e.type) && e.occurred_at >= start.occurred_at);
    return start && end ? [measured(metric, start.occurred_at, end.occurred_at)] : [];
  });
  const repeated = await Promise.all(RECORDS.map(async ([metric, sql]) => (await ctx.db.q(sql, [taskId])).filter((r) => r.a && r.b).map((r) => measured(metric, r.a, r.b, r.type))));
  return [...once, ...repeated.flat()];
}

/** The story of one task, built only from stored events. */
export async function chronology(ctx: Context, taskId: string): Promise<string> {
  const { task, events: stored } = await eventsFor(ctx, taskId);
  const events = await withoutSecrets(ctx, stored, ['evidence', 'error']);
  const cell = (s: unknown) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');
  return [
    `# Chronology: ${task.title}`, '', `Task ${taskId}, execution ${ctx.executionId}. Generated from execution events. All data is synthetic.`, '',
    '| Time (IST) | Mode | Event | Actor | State | Evidence | Versions |', '|---|---|---|---|---|---|---|',
    ...events.map((e) => `| ${istDate(e.occurred_at)} ${istTime(e.occurred_at)} | ${e.mode} | ${e.type} | ${cell(e.actor)} | ${e.new_state ? cell(`${e.previous_state ?? 'new'} → ${e.new_state}`) : ''} | ${cell(e.error ? `Error: ${e.error}` : e.evidence)} | ${[e.model, e.prompt_version, e.skill_version].filter(Boolean).join(', ')} |`),
    '', '## Latency in working minutes', '', '| Metric | Measured | Threshold | Result |', '|---|---:|---:|---|',
    ...(await latencies(ctx, taskId)).map((l) => `| ${l.metric} | ${l.minutes} | ${l.threshold} | ${l.exceeded ? 'Exceeded' : 'Within threshold'} |`), '',
  ].join('\n');
}
