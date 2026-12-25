import type { Context } from '../../src/context.ts';
import { sameSubject } from '../communication/agent.ts';
import { userById } from '../../src/organisation.ts';
import { addWorkingMinutes, iso, workingMinutesBetween } from '../../src/time.ts';
import type { Milestone } from '../project-management/agent.ts';
import { dueAt, limitFor, type Metric, type Priority } from './agent.ts';

/** `expected` separates a delay with a known and current reason from a real problem. */
export type Anomaly = { kind: string; target: string; taskId: string | null; meetingId: string | null; detail: string; expected: boolean; since: Date; waitsFor?: string | null };

/** At least three finished tasks are needed. With fewer, there is nothing to compare with. */
const median = (n: number[]) => (n.length >= 3 ? [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)]! : undefined);

/** The most urgent task of a meeting decides how long its approvals, documents and follow-ups may wait. */
const mostUrgent = (field: 'priority' | 'context', meeting: string) => `(SELECT x.${field} FROM (SELECT t.priority, t.details->>'context' AS context FROM task t WHERE t.meeting_id = ${meeting} AND t.priority IS NOT NULL ORDER BY array_position(ARRAY['critical','normal','low'], t.priority) LIMIT 1) x)`;

/** The rules in observability/metrics/latency-and-interventions.md, checked against stored records at the present time. */
export async function findAnomalies(ctx: Context): Promise<Anomaly[]> {
  const now = ctx.clock.now();
  const found: Anomaly[] = [];
  const late = (metric: Metric, r: { priority?: string | null; context?: string | null }, from: Date) => dueAt(metric, (r.priority ?? 'normal') as Priority, from, { context: r.context }) < now;
  const add = (kind: string, r: any, detail: string, since: Date, expected = false) => found.push({ kind, target: r.id, taskId: r.task_id ?? null, meetingId: r.meeting_id ?? null, detail, expected, since, ...(r.waits_for === undefined ? {} : { waitsFor: r.waits_for }) });

  // A milestone that was missed stays missed while the work is reviewed. Otherwise a failed review would report it a second time.
  const missedBefore = new Set((await ctx.db.q(`SELECT target FROM finding WHERE kind = 'Milestone missed' AND cleared_at IS NULL`)).map((f) => f.target));
  const open = await ctx.db.q(`SELECT t.id, t.id AS task_id, t.meeting_id, t.title, t.priority, t.status, t.category, t.due_at, t.details->>'context' AS context, t.details->'milestones' AS milestones, u.name AS owner,
      (SELECT max(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_assigned') AS assigned_at,
      (SELECT max(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_acknowledged') AS acknowledged_at,
      (SELECT max(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND (e.actor = u.name OR e.type = 'task_changed')) AS last_word,
      (SELECT min(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND e.type = 'progress_reported') AS first_progress,
      EXISTS (SELECT 1 FROM deliverable d WHERE d.task_id = t.id) AS has_work,
      EXISTS (SELECT 1 FROM communication_event c WHERE starts_with(c.id, 'COM-question:' || t.id || ':') AND c.asked_by = t.owner_id AND c.responded_at IS NULL) AS asked,
      (SELECT count(*)::int FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_changed' AND e.evidence LIKE 'Due date%') AS moved,
      EXISTS (SELECT 1 FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_changed' AND e.evidence LIKE 'Scope%') AS scope_changed,
      (SELECT count(*)::int FROM deliverable d JOIN validation v ON v.deliverable_id = d.id WHERE d.task_id = t.id AND v.result = 'failed') AS failed
    FROM task t LEFT JOIN app_user u ON u.id = t.owner_id WHERE t.status NOT IN ('draft','accepted','closed') ORDER BY t.id`);
  const dependencies = await ctx.db.q(`SELECT d.id, d.task_id, t.meeting_id, d.description, d.raised_at, d.expected_at, (SELECT max(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND t.status = 'accepted' AND e.type = 'task_accepted') AS accepted_at, t.priority, t.details->>'context' AS context, t.status, u.name AS owner, coalesce(d.owner_id, u.id) AS owner_id FROM dependency d JOIN task t ON t.id = d.task_id LEFT JOIN app_user u ON u.id = d.owner_id
    WHERE d.resolved_at IS NULL AND d.needs_task_id IS NULL AND t.status NOT IN ('submitted','in_validation','closed') ORDER BY d.raised_at`);
  const planned = await ctx.db.q(`SELECT d.id, d.task_id, t.meeting_id, d.raised_at, t.priority, t.details->>'context' AS context, (SELECT min(e.occurred_at) FROM execution_event e WHERE e.task_id = t.id AND e.type = 'task_assigned') AS assigned_at, n.title AS needed, n.due_at AS needed_due, n.status AS needed_status, u.name AS owner, coalesce(d.owner_id, u.id) AS owner_id FROM dependency d JOIN task t ON t.id = d.task_id JOIN task n ON n.id = d.needs_task_id LEFT JOIN app_user u ON u.id = n.owner_id
    WHERE d.resolved_at IS NULL AND t.status NOT IN ('draft','submitted','in_validation','closed') ORDER BY d.raised_at`);

  const finished = await ctx.db.q(`SELECT t.category, (SELECT min(occurred_at) FROM execution_event WHERE task_id = t.id AND type = 'task_acknowledged') AS a, (SELECT min(submitted_at) FROM deliverable WHERE task_id = t.id) AS b FROM task t WHERE t.status = 'closed' AND EXISTS (SELECT 1 FROM deliverable WHERE task_id = t.id) AND EXISTS (SELECT 1 FROM execution_event WHERE task_id = t.id AND type = 'task_acknowledged')`);
  for (const t of open) {
    if (t.status === 'assigned' && t.assigned_at && late('acknowledgement', t, t.assigned_at)) add('Not acknowledged', t, `${t.owner} has not accepted "${t.title}"${t.asked ? ' and waits for the answer to a question' : ''}`, t.assigned_at, t.asked);
    if (!['submitted', 'in_validation'].includes(t.status) && t.due_at < now) {
      const cause = planned.find((d) => d.task_id === t.id) ?? dependencies.find((d) => d.task_id === t.id);
      if (cause) add('Late because of a dependency', t, `"${t.title}" waits for ${cause.needed ? `"${cause.needed}"` : cause.description}, from ${cause.owner ?? 'nobody named'}. This is not a delay of ${t.owner}`, t.due_at);
      else if (t.scope_changed) add('Late after a change of scope', t, `"${t.title}" is past its due date. Its scope changed after it was assigned, so this is counted separately`, t.due_at);
      else add('Missing deliverable', t, `"${t.title}" is past its due date and has no submitted work`, t.due_at);
    }
    const waits = dependencies.some((d) => d.task_id === t.id) || planned.some((d) => d.task_id === t.id);
    // "Blocked" with nothing that blocks it, for example set by hand in the task platform, is watched like running work.
    const working = ['acknowledged', 'in_progress'].includes(t.status) || (t.status === 'blocked' && !waits);
    const warnFrom = limitFor('deadline_warning', t.priority as Priority, { context: t.context });
    if (!['submitted', 'in_validation'].includes(t.status) && t.due_at >= now && workingMinutesBetween(now, t.due_at) <= warnFrom && (t.status !== 'in_progress' || waits)) {
      const cause = planned.find((d) => d.task_id === t.id) ?? dependencies.find((d) => d.task_id === t.id);
      add('Deadline at risk', { ...t, waits_for: cause?.owner_id ?? null }, `"${t.title}" is due soon and is ${t.status.replace('_', ' ')}${cause ? `. It waits for ${cause.needed ? `"${cause.needed}"` : cause.description}` : ''}`, t.acknowledged_at ?? t.assigned_at ?? now);
    }
    if (t.status === 'acknowledged' && !waits && t.acknowledged_at && late('start', t, t.acknowledged_at)) add('Accepted but not started', t, `${t.owner} accepted "${t.title}" and has not reported a start`, t.acknowledged_at);
    else if (working && !waits && t.last_word && late('update', t, t.last_word)) add('No update', t, `Nothing was heard from ${t.owner} about "${t.title}"`, t.last_word);
    if (working && !t.has_work && t.first_progress && addWorkingMinutes(t.first_progress, 3 * 540) < now) add('Progress without a work product', t, `"${t.title}" has had progress reports for three working days and nothing to look at`, t.first_progress);
    if (t.moved >= 2) add('Completion date moves repeatedly', t, `The due date of "${t.title}" moved ${t.moved} times`, t.last_word ?? now);
    const usual = median(finished.filter((f) => f.category === t.category).map((f) => workingMinutesBetween(f.a, f.b)));
    if (working && usual && t.acknowledged_at && workingMinutesBetween(t.acknowledged_at, now) > 2 * usual) add('Slower than similar work', t, `"${t.title}" has taken more than twice the usual ${usual} working minutes of closed ${t.category} tasks`, t.acknowledged_at);
    for (const [i, m] of ((t.milestones ?? []) as Milestone[]).entries()) if ((!['submitted', 'in_validation'].includes(t.status) || missedBefore.has(`${t.id}:M${i + 1}`)) && !m.reached_at && new Date(m.due) < now) add('Milestone missed', { ...t, id: `${t.id}:M${i + 1}` }, `"${m.title}" of "${t.title}" was due ${iso(new Date(m.due)).slice(0, 16).replace('T', ' ')} and ${t.owner} has not reported it`, new Date(m.due));
    if (t.failed >= 2) add('Repeated validation failure', t, `"${t.title}" failed its review ${t.failed} times`, t.assigned_at ?? now);
  }
  for (const d of dependencies) {
    // A date that was promised replaces the general limit. Waiting for it is not a problem.
    const overdue = d.expected_at ? d.expected_at < now : late('resolution', d, d.accepted_at ?? d.raised_at); // The acceptance starts a new limit.
    add(overdue ? 'Dependency overdue' : 'Waiting for a dependency', d, `${d.description} (needed from ${d.owner ?? 'nobody named'}${d.expected_at ? `, promised for ${iso(d.expected_at).slice(0, 16).replace('T', ' ')}` : ''})`, d.raised_at, !overdue);
  }
  for (const d of planned) {
    // A draft has no due date. Work that waits for it would wait for ever, so the usual limit for a blocker counts.
    const overdue = d.needed_due ? d.needed_due < now : d.needed_status === 'draft' && late('resolution', d, d.assigned_at ?? d.raised_at);
    add(overdue ? 'Dependency overdue' : 'Waiting for another task', d, `"${d.needed}" from ${d.owner ?? 'nobody named'} is ${d.needed_status.replace('_', ' ')}`, d.raised_at, !overdue);
  }
  for (const v of await ctx.db.q(`SELECT v.id, d.task_id, t.meeting_id, t.title, t.priority, t.details->>'context' AS context, v.started_at, u.name FROM validation v JOIN deliverable d ON d.id = v.deliverable_id JOIN task t ON t.id = d.task_id JOIN app_user u ON u.id = v.reviewer_id WHERE v.result IS NULL AND t.status NOT IN ('accepted','closed')`)) {
    if (late('validation', v, v.started_at)) add('Review overdue', v, `${v.name} has not answered about "${v.title}"`, v.started_at);
  }
  for (const h of await ctx.db.q('SELECT h.id, h.task_id, t.meeting_id, h.initiated_at, t.priority, t.details->>\'context\' AS context, u.name FROM handoff h JOIN task t ON t.id = h.task_id JOIN app_user u ON u.id = h.to_user_id WHERE h.accepted_at IS NULL AND h.rejected_reason IS NULL AND t.status IN (\'acknowledged\',\'in_progress\',\'blocked\')')) {
    if (late('handoff', h, h.initiated_at)) add('Handoff not accepted', h, `${h.name} has not answered`, h.initiated_at);
  }
  for (const a of await ctx.db.q(`SELECT a.id, a.action, payload->>'target' AS subject, coalesce(payload->>'source_meeting', payload->>'target') AS meeting, t.id AS task_id, coalesce(t.priority, ${mostUrgent('priority', "coalesce(payload->>'source_meeting', payload->>'target')")}) AS priority, coalesce(t.details->>'context', ${mostUrgent('context', "coalesce(payload->>'source_meeting', payload->>'target')")}) AS context, requested_at FROM approval a LEFT JOIN task t ON t.id = payload->>'target' WHERE decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`)) {
    const overdue = late('approval', a, a.requested_at);
    add(overdue ? 'Decision pending too long' : 'Decision pending', { ...a, meeting_id: /^MTG-\d+$/.test(a.meeting) ? a.meeting : null }, `${a.action.replaceAll('_', ' ')}: ${a.subject}`, a.requested_at, !overdue);
  }
  for (const c of await ctx.db.q(`SELECT c.id, r.meeting_id AS meeting_id, c.document_id, c.pull_request_url, ${mostUrgent('priority', 'r.meeting_id')} AS priority, ${mostUrgent('context', 'r.meeting_id')} AS context, e.at FROM document_change c JOIN decision d ON d.id = c.decision_id JOIN transcript_report tr ON tr.id = d.report_id JOIN transcript r ON r.id = tr.transcript_id
      JOIN LATERAL (SELECT min(occurred_at) AS at FROM execution_event WHERE type = 'document_change_proposed' AND meeting_id = r.meeting_id) e ON e.at IS NOT NULL WHERE c.state NOT IN ('merged','rejected')`)) {
    const overdue = late('documentation', c, c.at);
    add(overdue ? 'Document not updated' : 'Document change waits for a person', c, `${c.document_id}: ${c.pull_request_url ?? 'no pull request yet'}`, c.at, !overdue);
  }
  for (const u of await ctx.db.q(`SELECT task_id AS id, task_id, meeting_id, count(*)::int AS n, max(occurred_at) AS at FROM execution_event e WHERE type = 'update_requested' AND new_state IS NULL AND EXISTS (SELECT 1 FROM task t WHERE t.id = e.task_id AND t.status IN ('acknowledged','in_progress','blocked')) GROUP BY task_id, meeting_id HAVING count(*) >= 2`)) add('Updates without progress', u, `${u.n} updates gave no new information`, u.at);
  for (const c of await ctx.db.q(`SELECT c.id, c.task_id, c.meeting_id, c.response_due_at AS at, c.expected_outcome, c.responder_id, t.priority FROM communication_event c LEFT JOIN task t ON t.id = c.task_id WHERE (c.type IN ('clarification','verification','consultation','knowledge_transfer') OR (c.type = 'approval' AND c.task_id IS NULL AND c.id LIKE '%:review')) AND c.responded_at IS NULL AND c.expected_outcome <> 'None' AND c.response_due_at < $1 AND NOT starts_with(c.id, 'COM-finding:')
      AND (c.type <> 'clarification' OR t.id IS NULL OR NOT (t.status = 'closed' OR (starts_with(c.id, 'COM-question:') AND (t.status IN ('submitted','in_validation','accepted') OR c.asked_by IS DISTINCT FROM t.owner_id))
        OR (c.expected_outcome IN ('Continue the task','Give a specific update','Say whether your task needs a change') AND c.responder_id IS DISTINCT FROM t.owner_id)))`, [now])) {
    // Nobody has to clarify anything for a closed task, or answer a former owner, or the owner once the work is submitted. A former owner does not have to report on the task either. A verification or a transfer of knowledge comes after the end and still counts.
    // The review of a document change has no timer of its own. The other approvals have one or are open decisions.
    add('Clarification pending', { ...c, waits_for: c.responder_id }, `${userById(c.responder_id).name} has not answered: ${c.expected_outcome.toLowerCase()}`, c.at);
  }
  for (const d of await ctx.db.q(`SELECT t.meeting_id AS id, t.meeting_id, a.at, count(*)::int AS n, string_agg('"' || t.title || '"', ', ' ORDER BY t.id) AS titles FROM task t
      JOIN LATERAL (SELECT max(decided_at) AS at FROM approval WHERE action = 'create_and_assign_task' AND decision = 'approved' AND payload->>'target' = t.meeting_id) a ON a.at IS NOT NULL WHERE t.status = 'draft' AND NOT EXISTS (SELECT 1 FROM job WHERE type = 'assign_task' AND payload->>'taskId' = t.id AND status IN ('ready','leased')) GROUP BY t.meeting_id, a.at`)) {
    if (late('decision', {}, d.at)) add('Drafts without a decision', d, `${d.n} draft task${d.n > 1 ? 's' : ''} from ${d.id} ${d.n > 1 ? 'were' : 'was'} neither assigned nor dismissed: ${d.titles}`, d.at);
  }
  for (const m of await ctx.db.q(`SELECT m.id, m.id AS meeting_id, ${mostUrgent('priority', 'm.id')} AS priority, ${mostUrgent('context', 'm.id')} AS context, min(e.occurred_at) AS at, count(*)::int AS n, (SELECT count(*)::int FROM execution_event s WHERE s.meeting_id = m.id AND s.type = 'meeting_scheduled') - (SELECT count(*)::int FROM execution_event s WHERE s.meeting_id = m.id AND s.type = 'meeting_cancelled' AND s.new_state = 'rescheduled' AND s.previous_state = 'booked') + (SELECT count(*)::int FROM execution_event s WHERE s.meeting_id = m.id AND s.type = 'meeting_cancelled' AND s.new_state = 'cancelled' AND s.previous_state = 'proposed') + (SELECT count(*)::int FROM execution_event s WHERE s.meeting_id = m.id AND s.type = 'follow_up_identified' AND s.new_state IN ('joined_another_meeting','settled_by_message')) - (SELECT count(*)::int FROM execution_event s WHERE s.meeting_id = m.id AND s.type = 'follow_up_identified' AND s.new_state = 'needs_a_meeting') AS done FROM meeting m JOIN execution_event e ON e.meeting_id = m.id AND e.type = 'follow_up_identified' AND e.new_state IS NULL GROUP BY m.id`)) {
    if (m.n > m.done && late('scheduling', m, m.at)) add('Follow-up meeting not scheduled', m, `${m.id} needed ${m.n} follow-up${m.n > 1 ? 's' : ''}, and ${m.done} ${m.done === 1 ? 'is' : 'are'} settled`, m.at);
  }
  for (const q of await ctx.db.q(`SELECT m.id, m.id AS meeting_id, r.created_at AS at, jsonb_array_length(r.body->'unresolved_questions') - (SELECT count(DISTINCT c.about->>'question')::int FROM communication_event c WHERE c.meeting_id = m.id AND c.about ? 'question' AND c.answer IS NOT NULL) AS n FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id JOIN meeting m ON m.id = t.meeting_id
      WHERE jsonb_array_length(r.body->'unresolved_questions') > 0 AND NOT EXISTS (SELECT 1 FROM meeting next WHERE next.requested_by_meeting_id = m.id)`)) {
    if (q.n > 0 && late('decision', { priority: 'low' }, q.at)) add('Questions from a meeting still open', q, `${q.n} question${q.n > 1 ? 's' : ''} from ${q.id} had no follow-up`, q.at);
  }
  for (const m of await ctx.db.q(`SELECT m.id, m.id AS meeting_id, m.title, coalesce(min(e.occurred_at), m.starts_at) AS at, t.id AS transcript FROM meeting m LEFT JOIN execution_event e ON e.meeting_id = m.id AND e.type = 'meeting_completed' LEFT JOIN transcript t ON t.meeting_id = m.id LEFT JOIN transcript_report r ON r.transcript_id = t.id
      WHERE r.id IS NULL AND NOT EXISTS (SELECT 1 FROM execution_event s WHERE s.meeting_id = m.id AND (s.type = 'transcript_not_kept' OR (s.type = 'step_failed' AND (s.new_state = 'no_consent' OR s.error LIKE 'Recording consent%')))) AND NOT EXISTS (SELECT 1 FROM live_meeting l WHERE l.meeting_id = m.id AND l.ended_at IS NULL) GROUP BY m.id, t.id`)) {
    if (addWorkingMinutes(m.at, 60) < now) add('Meeting not processed', m, `${m.id} has ${m.transcript ? 'a transcript but no report' : 'no transcript'}`, m.at);
  }
  // A meeting that this service booked, and of which nothing was ever heard.
  for (const b of await ctx.db.q(`SELECT a.payload->>'target' AS id, a.payload->>'title' AS title, a.payload->>'source_meeting' AS meeting_id, (a.payload->>'to')::timestamptz AS at FROM approval a WHERE a.action = 'create_calendar_event' AND a.decision = 'approved' AND a.payload ? 'event_ref' AND NOT a.payload ? 'cancel' AND NOT EXISTS (SELECT 1 FROM meeting m WHERE m.calendar_ref = a.payload->>'event_ref' OR m.starts_at = (a.payload->>'from')::timestamptz)`)) {
    if (addWorkingMinutes(b.at, 60) < now) add('Meeting not processed', b, `"${b.title}" (${b.id}) should have ended, and nothing was received from it`, b.at);
  }
  // An action that asks for a meeting or for a document change is taken as soon as that meeting or that change was proposed.
  const asked = await ctx.db.q(`SELECT payload->>'source_meeting' AS meeting_id, payload->>'title' AS title FROM approval WHERE action = 'create_calendar_event' AND NOT payload ? 'cancel'`);
  const changed = await ctx.db.q('SELECT meeting_id, document_id FROM document_change WHERE pull_request_url IS NOT NULL');
  for (const a of await ctx.db.q(`SELECT i.id, i.action, r.created_at AS at, t.meeting_id FROM action_item i JOIN transcript_report r ON r.id = i.report_id JOIN transcript t ON t.id = r.transcript_id WHERE i.commitment <> 'firm' AND i.dismissed_at IS NULL AND NOT EXISTS (SELECT 1 FROM task WHERE action_item_id = i.id)`)) {
    const taken = asked.some((x) => x.meeting_id === a.meeting_id && /\b(meet(ing)?|discuss(ion)?|call|session|follow-up)\b/i.test(a.action) && sameSubject(x.title, a.action))
      || changed.some((x) => x.meeting_id === a.meeting_id && new RegExp(`\\b(${x.document_id}|${x.document_id.split('-')[0]})\\b`).test(a.action));
    if (!taken && late('decision', {}, a.at)) add('Action without an owner', a, `Nobody has taken "${a.action}" from ${a.meeting_id}`, a.at);
  }
  for (const j of await ctx.db.q(`SELECT id, type, last_error, run_after, payload->>'taskId' AS task_id, payload->>'meetingId' AS meeting_id FROM job WHERE status = 'dead_letter'`)) add('Stopped step', j, `${j.type}: ${j.last_error}`, j.run_after);
  return found.sort((a, b) => Number(a.expected) - Number(b.expected) || a.since.getTime() - b.since.getTime());
}

/** What people waited for more than once, by cause and role. Names are left out, because this shows where the process is slow and is not a ranking of people. */
export const bottlenecks = async (ctx: Context) => (await ctx.db.q(`
  SELECT cause, role, count(*)::int AS times, json_agg(json_build_array(a, b)) AS waits FROM (
    SELECT 'A blocker' AS cause, owner_id AS person, raised_at AS a, resolved_at AS b FROM dependency WHERE needs_task_id IS NULL
    UNION ALL SELECT 'Another task', owner_id, raised_at, resolved_at FROM dependency WHERE needs_task_id IS NOT NULL
    UNION ALL SELECT 'A review', reviewer_id, started_at, completed_at FROM validation
    UNION ALL SELECT 'A handoff', to_user_id, initiated_at, accepted_at FROM handoff
    UNION ALL SELECT 'An answer: ' || replace(type, '_', ' '), responder_id, sent_at, responded_at FROM communication_event WHERE expected_outcome <> 'None' AND type NOT IN ('handoff')
  ) w JOIN app_user u ON u.id = w.person GROUP BY cause, role HAVING count(*) >= 2`))
  .map((r) => ({ cause: r.cause as string, role: r.role as string, times: r.times as number, minutes: (r.waits as [string, string | null][]).reduce((n, [a, b]) => n + workingMinutesBetween(new Date(a), b ? new Date(b) : ctx.clock.now()), 0) }))
  .sort((x, y) => y.minutes - x.minutes);
