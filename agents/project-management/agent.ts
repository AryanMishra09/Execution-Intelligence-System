import type { Context } from '../../src/context.ts';
import { emit, type NewEvent } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { organisation, userById, userByName } from '../../src/organisation.ts';
import { iso, workingMinutesBetween } from '../../src/time.ts';
import { CONTEXTS, MILESTONES_FROM_MINUTES } from '../observability/agent.ts';

const ACTOR = 'Project Management';

/** A result inside a larger assignment, with its own date. */
export type Milestone = { title: string; due: string; reached_at?: string };

export type TaskDetails = {
  title: string; project: string; category: 'engineering' | 'documentation'; owner: string; reviewer: string; priority: 'critical' | 'normal' | 'low'; due: string;
  intended_outcome: string; scope: string; acceptance_criteria: string[]; expected_work_product: string;
  reference_documents?: string[]; out_of_scope?: string; contributors?: string[]; start_date?: string; required_inputs?: string[]; context?: string; problem_statement?: string; estimated_effort?: string; dependencies?: string; validation_requirements?: string; milestones?: Milestone[];
};

/** Mandatory at assignment, from the field table in the Project Management SOP. */
const ALWAYS = ['title', 'project', 'category', 'owner', 'reviewer', 'priority', 'due', 'intended_outcome', 'scope', 'acceptance_criteria', 'expected_work_product'] as const;
const BY_CATEGORY = {
  engineering: ['problem_statement', 'estimated_effort', 'dependencies', 'validation_requirements'],
  documentation: ['reference_documents'],
} as const;

/** The offset is required. Without it the time would depend on the computer that runs the service. */
const WITH_OFFSET = /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/;
const isMoment = (v: unknown) => typeof v === 'string' && WITH_OFFSET.test(v) && !Number.isNaN(Date.parse(v));

/** Takes a number for a write to the task platform. See migration 004. */
export const startWrite = async (ctx: Context, taskId: string): Promise<string> =>
  (await ctx.db.outside(`INSERT INTO platform_write (task_id, number, started_at) VALUES ($1, nextval('platform_write_number'), $2) ON CONFLICT (task_id) DO UPDATE SET number = EXCLUDED.number, started_at = EXCLUDED.started_at RETURNING number`, [taskId, ctx.clock.now()]))[0]!.number;

export function missingFields(details: Partial<TaskDetails>, now?: Date): string[] {
  const long = now && WITH_OFFSET.test(details.due ?? '') && workingMinutesBetween(now, new Date(details.due!)) > MILESTONES_FROM_MINUTES;
  const needed = [...ALWAYS, ...((details.category && BY_CATEGORY[details.category]) || []), ...(long ? ['milestones' as const] : [])];
  return needed.filter((f) => { const v = details[f]; return v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length); });
}

/** Values that are present and cannot be used. They are found before anything is written to the task platform. */
export function wrongFields(details: Partial<TaskDetails>, now?: Date): string[] {
  const known = (id?: string) => organisation.users.some((u) => u.id === id);
  const texts = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim());
  const lists = ['acceptance_criteria', 'reference_documents', 'required_inputs'] as const;
  const plain = ['title', 'project', 'intended_outcome', 'scope', 'expected_work_product', 'problem_statement', 'estimated_effort', 'dependencies', 'validation_requirements', 'out_of_scope'] as const;
  const checks: [keyof TaskDetails, boolean][] = [
    ...lists.map((f): [keyof TaskDetails, boolean] => [f, texts(details[f])]), ...plain.map((f): [keyof TaskDetails, boolean] => [f, typeof details[f] === 'string']),
    ['category', Object.hasOwn(BY_CATEGORY, details.category ?? '')], ['priority', ['critical', 'normal', 'low'].includes(details.priority ?? '')],
    ['owner', known(details.owner)], ['reviewer', known(details.reviewer) && details.reviewer !== details.owner],
    ['due', isMoment(details.due) && !(now && new Date(details.due!) <= now)],
    ['milestones', Array.isArray(details.milestones) && new Set(details.milestones.map((m) => m?.title)).size === details.milestones.length && details.milestones.every((m) => typeof m?.title === 'string' && m.title.trim() && isMoment(m.due) && !(now && new Date(m.due) <= now) && !(new Date(m.due) > new Date(details.due ?? '')))],
    ['contributors', Array.isArray(details.contributors) && details.contributors.every(known)], ['context', CONTEXTS.includes(details.context ?? '')],
    ['start_date', !Number.isNaN(Date.parse(details.start_date ?? '')) && !(details.due && Date.parse(details.start_date!) > Date.parse(details.due))],
  ];
  return checks.filter(([field, ok]) => details[field] && !ok).map(([field]) => field);
}

/** Everything a person needs on the page of the task: its description, what was submitted, what the reviewer said and which documents changed. */
export async function platformFields(ctx: Context, task: any): Promise<Record<string, unknown>> {
  const { decision_ids: decisions, document_changes, updates: _, spoken_due: _due, owner: _owner, due: _date, dismissed: _dismissed, milestones, ...details } = task.details;
  const work = await ctx.db.q('SELECT d.url, d.test_evidence, d.submitted_at, v.result, v.evidence, v.completed_at, u.name FROM deliverable d LEFT JOIN validation v ON v.deliverable_id = d.id LEFT JOIN app_user u ON u.id = v.reviewer_id WHERE d.task_id = $1 ORDER BY d.submitted_at, d.id', [task.id]);
  return {
    ...details, decisions,
    meetings: await meetingLinks(ctx, task.meeting_id),
    ...(milestones ? { milestones: milestones.map((m: Milestone) => `${m.title}, due ${m.due.slice(0, 16)}${m.reached_at ? `, reached ${m.reached_at.slice(0, 16)}` : ''}`) } : {}),
    ...(work.length ? { work_products: work.map((w) => `${iso(w.submitted_at).slice(0, 16)}: ${w.url}${w.test_evidence ? `. Tests: ${w.test_evidence}` : ''}`), validation_results: work.filter((w) => w.result).map((w) => `${iso(w.completed_at).slice(0, 16)}: ${w.result} by ${w.name}. ${w.evidence}`) } : {}),
    ...(document_changes ? { document_changes: document_changes.map((c: any) => `${c.document}, sections ${c.sections}: ${c.pull_request}`) } : {}),
  };
}

/** Open tasks that list a document as a reference, name it in their scope or have to produce it. */
export const NAMING_TASKS = `SELECT id, title, owner_id, meeting_id FROM task WHERE status NOT IN ('draft','accepted','closed') AND (EXISTS (SELECT 1 FROM jsonb_array_elements_text(coalesce(details->'reference_documents', '[]')) r WHERE starts_with(r, $1)) OR position($1 in coalesce(details->>'scope', '') || ' ' || coalesce(details->>'expected_work_product', '')) > 0) ORDER BY id`;

/** The meeting of a task, its report and the follow-ups that were booked. */
async function meetingLinks(ctx: Context, meetingId: string): Promise<string[] | undefined> {
  const [meeting] = await ctx.db.q('SELECT id, requested_by_meeting_id AS origin, calendar_ref, confidential FROM meeting WHERE id = $1', [meetingId]);
  if (!meeting) return undefined;
  const [report] = await ctx.db.q(`SELECT result_ref AS ref FROM idempotency_key WHERE meeting_id = $1 AND extracted_item_id = 'report' AND target_system = 'drive' AND result_ref IS NOT NULL`, [meetingId]);
  const booked = await ctx.db.q(`SELECT payload->>'target' AS target, payload->>'title' AS title, payload->>'from' AS at, payload->>'event_ref' AS ref FROM approval WHERE action = 'create_calendar_event' AND payload->>'source_meeting' = $1 AND payload ? 'event_ref' AND NOT payload ? 'cancel' ORDER BY requested_at`, [meetingId]);
  return [`${meeting.id}${meeting.origin ? `, requested by ${meeting.origin}` : ''}${meeting.calendar_ref ? `, calendar event ${meeting.calendar_ref}` : ''}`, ...(report ? [`Meeting report: ${report.ref}`] : []), ...booked.map((b) => `Follow-up booked: ${meeting.confidential ? b.target : b.title}, ${b.at.slice(0, 16)}, calendar event ${b.ref}`)];
}

/** Brings the meeting links on the task pages up to date, after a report was saved or a follow-up was booked or cancelled. */
export async function refreshMeetingLinks(ctx: Context, meetingId: string): Promise<void> {
  // The task platform replaces the whole page. So the page is written in full, and from the newest record: no other step of the task runs meanwhile.
  for (const { id } of await ctx.db.q('SELECT id FROM task WHERE meeting_id = $1 ORDER BY id', [meetingId])) {
    await ctx.db.tx(async () => {
      const [t] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]);
      await act(ctx, 'project-management', 'update_task_status', id, async () => ctx.ports.tasks.update(t!.external_ref, await platformFields(ctx, t)));
    }, `task:${id}`, true);
  }
}

export const taskIdFor = (actionId: string) => `TSK-${actionId}`;

/** Drafts a task for a firm commitment. The draft commits nobody until the Technical Lead confirms it. */
export async function draftTask(ctx: Context, action: { id: string; action: string; owner_id: string | null; due: string | null }, meetingId: string): Promise<{ taskId: string; created: boolean }> {
  const taskId = taskIdFor(action.id);
  const outcome = await act(ctx, 'project-management', 'create_draft_task', taskId, async () => {
    const { ref, created } = await once(ctx, { meetingId, itemId: action.id, target: 'tasks' },
      (key) => ctx.ports.tasks.findByKey(key),
      (key) => ctx.ports.tasks.create(key, { title: action.action, status: 'draft', idempotency_key: key, meeting: meetingId, spoken_due: action.due }));
    await ctx.db.q(
      `INSERT INTO task (id, action_item_id, meeting_id, execution_id, external_ref, title, owner_id, status, details) VALUES ($1,$2,$3,$4,$5,$6,$7,'draft',$8) ON CONFLICT (id) DO NOTHING`,
      [taskId, action.id, meetingId, ctx.executionId, ref, action.action, action.owner_id, { spoken_due: action.due }]);
    return { ref, created };
  });
  if (!outcome.done) throw new Error('A draft task must not need approval');
  if (outcome.result.created) await emit(ctx, { type: 'task_created', actor: ACTOR, source: 'fibery', taskId, meetingId, to: 'draft', stakeholder: action.owner_id, evidence: `${outcome.result.ref}: ${action.action}` });
  return { taskId, created: outcome.result.created };
}

/** Assigns a drafted task with the details a person confirmed. An incomplete task stays a draft. */
export async function assignTask(ctx: Context, taskId: string, details: TaskDetails, approvalId: string, decisionIds: string[]): Promise<boolean> {
  if (missingFields(details).length || wrongFields(details).length) return false;
  if (details.owner === details.reviewer) throw new Error('The owner cannot review their own task');
  const [task] = await ctx.db.q('SELECT status, external_ref, meeting_id FROM task WHERE id = $1', [taskId]);
  if (!task) throw new Error(`Unknown task ${taskId}`);
  if (task.status === 'closed') return false; // Dismissed, or finished long ago. Nobody is asked to accept it.
  if (task.status !== 'draft') return true;
  const outcome = await act(ctx, 'project-management', 'create_and_assign_task', taskId, async () => {
    const write = await startWrite(ctx, taskId);
    await ctx.ports.tasks.update(task.external_ref, { ...(await platformFields(ctx, { id: taskId, meeting_id: task.meeting_id, details: { ...details, decision_ids: decisionIds } })), owner: details.owner, due: details.due, status: 'assigned' });
    await ctx.db.q(`UPDATE task SET title = $2, category = $3, priority = $4, owner_id = $5, reviewer_id = $6, due_at = $7, decision_id = $8, details = details || $9, status = 'assigned', platform_write = $10 WHERE id = $1`,
      [taskId, details.title, details.category, details.priority, details.owner, details.reviewer, new Date(details.due), decisionIds[0] ?? null, { ...details, decision_ids: decisionIds }, write]);
  }, approvalId);
  if (!outcome.done) return false;
  await emit(ctx, { type: 'task_assigned', actor: ACTOR, source: 'fibery', taskId, meetingId: task.meeting_id, stakeholder: details.owner, from: 'draft', to: 'assigned', evidence: `${details.title}. Owner ${userById(details.owner).name}, reviewer ${userById(details.reviewer).name}, due ${iso(new Date(details.due)).slice(0, 16)}` });
  return true;
}

/** When the present owner got the task. Every check compares with this stored time and not with its own clock, which is a moment earlier. */
export const lastAssignment = async (ctx: Context, taskId: string): Promise<Date | undefined> =>
  (await ctx.db.q(`SELECT max(occurred_at) AS at FROM execution_event WHERE task_id = $1 AND type = 'task_assigned'`, [taskId]))[0]!.at ?? undefined;

/** Moves a task to a new status in the task platform first, because the platform owns the status. */
export async function setStatus(ctx: Context, taskId: string, to: string, event: Omit<NewEvent, 'taskId' | 'meetingId' | 'from' | 'to'>, more: { approvalId?: string; fields?: Record<string, unknown> } = {}): Promise<boolean> {
  const [task] = await ctx.db.q('SELECT status, external_ref, meeting_id FROM task WHERE id = $1', [taskId]);
  if (!task) throw new Error(`Unknown task ${taskId}`);
  const outcome = await act(ctx, 'project-management', to === 'closed' ? 'close_task' : 'update_task_status', taskId, async () => {
    const write = await startWrite(ctx, taskId);
    await ctx.ports.tasks.update(task.external_ref, { ...more.fields, status: to });
    await ctx.db.q('UPDATE task SET status = $2, platform_write = $3 WHERE id = $1', [taskId, to, write]);
  }, more.approvalId);
  if (outcome.done) await emit(ctx, { ...event, taskId, meetingId: task.meeting_id, from: task.status, to });
  return outcome.done;
}

type ReportDependency = { description: string; affected: string[]; needed_from: string[]; citations: { timestamp: string }[] };

/**
 * Links a task to the task it waits for, when the meeting makes the pair clear. The waiting task must quote
 * the same line as the dependency, and only one task of the other person may qualify. Otherwise nothing is guessed, and the dependency is returned, so that the lead sees it.
 */
export async function linkDependencies(ctx: Context, dependencies: ReportDependency[], actions: { id: string; owner_id: string | null; citations: { timestamp: string }[] }[]): Promise<ReportDependency[]> {
  const unlinked: ReportDependency[] = [];
  const quotes = (a: { citations: { timestamp: string }[] }, d: ReportDependency) => a.citations.some((c) => d.citations.some((x) => x.timestamp === c.timestamp));
  const ownedBy = (names: string[]) => { const ids = names.map((n) => userByName(n)?.id); return actions.filter((a) => a.owner_id && ids.includes(a.owner_id)); };
  for (const [i, d] of dependencies.entries()) {
    const waiting = ownedBy(d.affected).filter((a) => quotes(a, d));
    const owned = ownedBy(d.needed_from).filter((a) => !waiting.includes(a));
    const quoted = owned.filter((a) => quotes(a, d));
    const needed = quoted.length ? quoted : owned;
    if (waiting.length !== 1 || needed.length !== 1) { unlinked.push(d); continue; }
    const [task, other] = [taskIdFor(waiting[0]!.id), taskIdFor(needed[0]!.id)];
    await act(ctx, 'project-management', 'update_task_status', task, async () => {
      const [a] = await ctx.db.q('SELECT external_ref FROM task WHERE id = $1', [task]);
      const [b] = await ctx.db.q('SELECT external_ref FROM task WHERE id = $1', [other]);
      await ctx.ports.tasks.update(a!.external_ref, { depends_on: b!.external_ref });
      await ctx.db.q('INSERT INTO dependency (id, task_id, needs_task_id, description, owner_id, raised_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING', [`DEP-${task}-plan-${i + 1}`, task, other, d.description, needed[0]!.owner_id, ctx.clock.now()]);
    });
  }
  return unlinked;
}
