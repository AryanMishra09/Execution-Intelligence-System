import { readFileSync } from 'node:fs';
import type { Context } from '../../src/context.ts';
import { f1 } from '../../src/evaluation.ts';
import { activeVersion } from './improvement.ts';
import { workingMinutesBetween } from '../../src/time.ts';

/** Every figure comes from stored records, and each one can be traced to them. */
export type Kpi = { id: number; name: string; value: number | null; unit: string; cases: number; max?: number; median?: number; note?: string };
/** Each query returns the start and the end of every finished case. */
const TIMED: { id: number; name: string; sql: string; elapsed?: boolean; less?: number; note?: string }[] = [
  { id: 5, name: 'Acknowledgement latency', sql: `SELECT s.occurred_at AS a, min(e.occurred_at) AS b FROM execution_event s JOIN execution_event e ON e.task_id = s.task_id AND e.type = 'task_acknowledged' AND e.seq > s.seq WHERE s.type = 'task_assigned' GROUP BY s.seq, s.occurred_at` },
  { id: 6, name: 'Response latency', sql: `SELECT sent_at AS a, responded_at AS b FROM communication_event WHERE responded_at IS NOT NULL`, note: 'From a request to the first answer that belongs to it' },
  { id: 11, name: 'Handoff acceptance latency', sql: 'SELECT initiated_at AS a, accepted_at AS b FROM handoff WHERE accepted_at IS NOT NULL' },
  { id: 12, name: 'Blocker resolution time', sql: 'SELECT raised_at AS a, resolved_at AS b FROM dependency WHERE resolved_at IS NOT NULL AND needs_task_id IS NULL', note: 'Blockers that people reported' },
  { id: 14, name: 'Time to detect a missing transcript', sql: `SELECT s.occurred_at AS a, min(e.occurred_at) AS b FROM execution_event s JOIN execution_event e ON e.meeting_id = s.meeting_id AND e.type = 'expected_event_missing' AND e.seq > s.seq WHERE s.type = 'meeting_completed' GROUP BY s.seq, s.occurred_at`, elapsed: true, less: 15, note: 'Counted from the time the transcript was due' },
  { id: 15, name: 'Time to recover from a failure', sql: `SELECT s.occurred_at AS a, min(e.occurred_at) AS b FROM execution_event s JOIN execution_event e ON e.meeting_id = s.meeting_id AND e.type = 'recovery_verified' AND e.seq > s.seq WHERE s.type = 'expected_event_missing' GROUP BY s.seq, s.occurred_at`, elapsed: true },
  // A closure and a transfer are decided in the moment they are asked, so they are not a wait.
  { id: 0, name: 'Approval latency', sql: `SELECT requested_at AS a, decided_at AS b FROM approval WHERE decided_at IS NOT NULL AND action NOT IN ('close_task', 'transfer_ownership', 'cancel_calendar_event')`, note: 'Without steps that are approved in the moment they are requested' },
];
const mean = (n: number[]) => (n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : null);
/** The middle case. One very long wait moves the mean and not the median, so targets use the median. */
export function median(n: number[]): number | undefined {
  const s = [...n].sort((a, b) => a - b);
  return s.length ? (s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!) / 2 : undefined;
}

export async function kpis(ctx: Context): Promise<Kpi[]> {
  const count = async (sql: string) => (await ctx.db.q(`SELECT count(*)::int AS n FROM ${sql}`))[0]!.n as number;
  const share = (id: number, name: string, part: number, whole: number, note?: string): Kpi => ({ id, name, value: whole ? Math.round((part / whole) * 100) : null, unit: '%', cases: whole, note });
  const timed = await Promise.all(TIMED.map(async ({ id, name, sql, elapsed, less = 0, note }): Promise<Kpi> => {
    const minutes = (await ctx.db.q(sql)).map(({ a, b }) => (elapsed ? Math.round((b.getTime() - a.getTime()) / 60_000) : workingMinutesBetween(a, b)) - less);
    return { id, name, value: mean(minutes), unit: elapsed ? 'minutes' : 'working minutes', cases: minutes.length, max: minutes.length ? Math.max(...minutes) : undefined, median: median(minutes), note };
  }));
  const requests = await ctx.db.q(`SELECT sent_at, responded_at, response_due_at FROM communication_event WHERE expected_outcome <> 'None' AND NOT starts_with(id, 'COM-finding:')`);
  const updates = (await ctx.db.q(`SELECT coalesce(sum(jsonb_array_length(details->'updates')), 0)::int AS n FROM task WHERE details ? 'updates'`))[0]!.n as number;
  const version = await activeVersion(ctx);
  const scores = JSON.parse(readFileSync(new URL('../../prompts/evaluation/scores.json', import.meta.url), 'utf8'))[version] as { decisions: number[]; actions: number[] } | undefined;
  const accuracy = (id: number, name: string, s: number[] | undefined): Kpi => ({ id, name, value: s ? f1(s) : null, unit: '%', cases: s?.[1] ?? 0, note: s ? `F1 of ${version} on the test set, not from this run. Results for each transcript: prompts/evaluation/${version.replace('@', '-')}.md` : `${version} was not evaluated` });
  const active = `task WHERE status <> 'draft'`;
  const validated = await ctx.db.q(`SELECT d.task_id, (array_agg(v.result ORDER BY v.started_at))[1] AS first FROM validation v JOIN deliverable d ON d.id = v.deliverable_id WHERE v.result IS NOT NULL GROUP BY d.task_id`);
  const accepted = await ctx.db.q(`SELECT coalesce((SELECT e.previous_state::timestamptz FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_changed' AND e.evidence LIKE 'Due date%' ORDER BY e.seq LIMIT 1), t.due_at) AS due_at, max(v.completed_at) AS at FROM validation v JOIN deliverable d ON d.id = v.deliverable_id JOIN task t ON t.id = d.task_id WHERE v.result = 'accepted' GROUP BY t.id, t.due_at`);
  return [
    share(1, 'Transcripts processed successfully', await count('transcript_report'), await count('transcript')),
    accuracy(2, 'Decision extraction accuracy', scores?.decisions), accuracy(3, 'Action-item extraction accuracy', scores?.actions),
    share(4, 'Approved document changes incorporated', await count('document_change WHERE merged_as_reviewed'), await count(`document_change WHERE merged_as_reviewed IS NOT NULL OR review_result = 'approved'`), 'Merged with exactly the text that the owner had approved. An approval after the merge does not repair the figure'),
    share(17, 'Released improvements that worked', await count(`improvement_proposal WHERE effect = 'better'`), await count('improvement_proposal WHERE effect IS NOT NULL'), 'Counted after at least five new reports, or when a version is taken back'),
    share(7, 'Requests past their due time without an answer', requests.filter((r) => !r.responded_at && r.response_due_at && r.response_due_at < ctx.clock.now()).length, requests.length),
    share(10, 'Status updates without new information', await count(`execution_event WHERE type = 'update_requested' AND new_state IS NULL`), updates),
    share(8, 'Tasks with owner, reviewer and due date', await count(`task WHERE status NOT IN ('accepted','closed') AND owner_id IS NOT NULL AND reviewer_id IS NOT NULL AND due_at IS NOT NULL`), await count(`task WHERE status NOT IN ('accepted','closed')`), 'Open tasks. The rest are drafts that wait for the lead, because an assigned task always has all three'),
    share(9, 'Tasks accepted by their original due date', accepted.filter((a) => a.at <= a.due_at).length, accepted.length, 'A date that was moved later does not count. Review time counts too'),
    share(13, 'Work accepted at the first review', validated.filter((v) => v.first === 'accepted').length, validated.length),
    share(16, 'Actionable feedback', await count(`feedback WHERE (details->>'actionable')::boolean`), await count('feedback')),
    ...timed,
  ].sort((a, b) => a.id - b.id);
}

/** Counts that show what the agents asked of people and what they did for them. */
export async function agentCost(ctx: Context) {
  const n = async (sql: string) => (await ctx.db.q(`SELECT count(*)::int AS n FROM ${sql}`))[0]!.n as number;
  return {
    messagesSent: await n('communication_event'),
    peopleAsked: await n(`communication_event WHERE expected_outcome <> 'None'`),
    approvalsRequested: await n('approval'), approvalsRejected: await n(`approval WHERE decision = 'rejected'`), approvalsWaiting: await n('approval WHERE decision IS NULL'),
    ownersCorrectedByAPerson: await n(`task t JOIN action_item a ON a.id = t.action_item_id WHERE t.status <> 'draft' AND t.details ? 'owner' AND a.owner_id IS DISTINCT FROM t.details->>'owner'`),
    stepsThatNeededAPerson: await n(`job WHERE status = 'dead_letter'`), refusedMergeRequests: await n(`approval WHERE action = 'merge_pull_request'`),
    draftsLeftOpen: await n(`task WHERE status = 'draft'`), remindersSent: await n(`audit_log WHERE action = 'send_reminder' AND outcome = 'done'`),
    actionsWithoutAPerson: await n(`audit_log WHERE outcome = 'done' AND autonomy_level = 1`), refused: await n(`audit_log WHERE outcome = 'refused'`),
  };
}
