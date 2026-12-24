import { answerProposal, bookMeeting, cancelMeeting, proposalDeadline, proposeMeeting, send, triageReply, when, withdrawMeeting } from '../communication/agent.ts';
import { answerRequest, askConsultation, askKnowledgeTransfer, askVerification, type RequestResult } from '../communication/contracts.ts';
import { escalate, escalateAtOnce, planEscalation, type Matter } from '../communication/escalation.ts';
import { listen, startListening } from '../communication/moderation.ts';
import type { Decision } from '../documentation/agent.ts';
import { documentFor } from '../documentation/search.ts';
import { checkMerge, proposeForReview, reviewChange, saveChangeRecord, updateTaskDocument } from '../documentation/review.ts';
import { processTranscript, receiveTranscript } from '../meeting-intelligence/agent.ts';
import { saveWorkingDocument } from '../meeting-intelligence/working-document.ts';
import { dueAt, escalateAt, type Priority } from '../observability/agent.ts';
import { watch } from '../observability/watch.ts';
import { answerChange, requestChange, type TaskChange } from '../project-management/change.ts';
import { proposeImprovement } from '../observability/feedback.ts';
import { answerFeedback, decideImprovement, measureRelease, receiveFeedback, reverseRelease, revisionReady, testRevision } from '../observability/improvement.ts';
import { answerHandoff, startHandoff, withdrawHandoff, type HandoffPackage } from '../project-management/handoff.ts';
import { evaluateProgress, hasTestEvidence, isEvidence } from '../project-management/progress.ts';
import { deleteApproved, proposeRetention } from './retention.ts';
import { lastAssignment, assignTask, draftTask, type Milestone, linkDependencies, missingFields, platformFields, setStatus, taskIdFor, wrongFields, type TaskDetails } from '../project-management/agent.ts';
import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { enqueue, Later, runOne, type Handler, type Job } from '../../src/jobs.ts';
import { DOCUMENTS, organisation, userById, userByName, userByRole, type User } from '../../src/organisation.ts';
import { redactAll } from '../../src/redact.ts';
import { addMinutes, addWorkingMinutes, workingMinutesBetween, iso } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';

const TRANSCRIPT_EXPECTED_WITHIN_MINUTES = 15;
const technicalLead = () => userByRole('Technical Lead');
/** A new way of working is not a change of an existing text. It becomes a proposal in the improvement backlog. */
const NEW_KNOWLEDGE: Record<string, 'sop' | 'skill'> = { sop_change: 'sop', new_sop: 'sop', communication_policy: 'sop', new_skill: 'skill' };
type Impact = { destination: string; document: string | null; section: string | null; change: string };
/** The model sometimes lists a document only to say that it does not change. */
/** A new SOP has no text to correct. A change of a project document does, so the Documentation Agent can propose it. */
const hasDocument = (d: Impact) => ['product_requirement', 'technical_specification', 'sop_change'].includes(d.destination) && Boolean(d.document && DOCUMENTS[d.document]);
/** Somebody already has the task to write this document. A second proposal for the same text would only get in the way. */
const isWrittenBy = (t: TaskDetails, document: string) => [t.expected_work_product, t.scope].some((s) => typeof s === 'string' && s.includes(document));
const realImpacts = (report: any): Impact[] => report.documentation_impact.filter((d: Impact) => !/^no (change|update)/i.test(d.change.trim()));

/** What people and outside systems can tell the service. */
export type Input =
  | { kind: 'meeting_started'; user: string; meeting_id: string }
  | { kind: 'meeting_completed'; meeting_id: string }
  | { kind: 'transcript_available'; meeting_id: string }
  | { kind: 'transcript_delivered'; content: string; source_ref: string }
  | { kind: 'proposal_response'; user: string; response: 'accept' | 'reject'; text: string; proposal?: string; suggested?: string }
  | { kind: 'extraction_confirmed'; user: string; text: string; meeting_id: string; tasks: { action_id: string; details: TaskDetails }[] }
  | { kind: 'task_acknowledged'; user: string; task_id: string; text: string }
  | { kind: 'chat_reply'; user: string; task_id: string; text: string }
  | { kind: 'deliverable_submitted'; user: string; task_id: string; document: string; text: string; test_evidence?: string }
  | { kind: 'milestone_reached'; user: string; task_id: string; milestone: string; text: string }
  | { kind: 'meeting_cancelled'; user: string; proposal: string; text: string; reschedule?: boolean; suggested?: string }
  | { kind: 'request_answered'; user: string; request: string; result: RequestResult; text: string }
  | { kind: 'validation_result'; user: string; task_id: string; result: 'accepted' | 'failed'; text: string }
  | { kind: 'handoff_started'; user: string; task_id: string; to: string; package: HandoffPackage }
  | { kind: 'handoff_answered'; user: string; task_id: string; accepted: boolean; text: string }
  | { kind: 'change_requested'; user: string; task_id: string; change: TaskChange; text: string }
  | { kind: 'change_answered'; user: string; task_id: string; accepted: boolean; text: string }
  | { kind: 'deletion_answered'; user: string; approval_id: string; accepted: boolean }
  | { kind: 'document_reviewed'; user: string; change_id: string; result: 'approved' | 'changes_requested'; text: string }
  | { kind: 'feedback_given'; user: string; meeting_id: string; expected: string; happened: string }
  | { kind: 'feedback_answered'; user: string; feedback_id: string; timestamp: string; missing: 'decision' | 'reason'; text: string; impact: string }
  | { kind: 'revision_ready'; user: string; proposal_id: string; version: string }
  | { kind: 'improvement_decided'; user: string; proposal_id: string; version: string; accepted: boolean; accept_failed_checks?: boolean; text: string }
  | { kind: 'release_reversed'; user: string; proposal_id: string; text: string };

async function taskRow(ctx: Context, id: string) {
  const [task] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]);
  if (!task) throw new InputRefused(`Unknown task ${id}`);
  // The platform owns the status. If somebody changed it there, the copy follows. After a step of our own that stopped
  // half-way, the platform can also be ahead. That is not a person's change, and the step is done again.
  const [halfWay] = await ctx.db.outside('SELECT 1 FROM platform_write WHERE task_id = $1 AND number > $2', [id, task.platform_write]);
  if (task.status !== 'draft' && !halfWay) {
    const seen = await ctx.ports.tasks.read(task.external_ref);
    const owned = seen.status;
    if (owned !== task.status && STATUSES.includes(owned)) {
      await ctx.db.q('UPDATE task SET status = $2 WHERE id = $1', [id, owned]);
      await emit(ctx, { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', taskId: id, meetingId: task.meeting_id, from: task.status, to: owned, evidence: 'The status was changed in the task platform' });
      task.status = owned;
      if (owned === 'closed') await releaseWaiting(ctx, task);
    }
    // A name that is not in the team, or that is the reviewer, is not taken over. The owner must stay a person who can do the work.
    const owner = seen.owner ? userByName(seen.owner)?.id : undefined;
    if (owner && owner !== task.owner_id && owner !== task.reviewer_id) {
      await ctx.db.q('UPDATE task SET owner_id = $2 WHERE id = $1', [id, owner]);
      await emit(ctx, { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', taskId: id, meetingId: task.meeting_id, stakeholder: owner, from: task.owner_id, to: owner, evidence: 'The owner was changed in the task platform' });
      task.owner_id = owner;
    }
    const due = seen.due ? new Date(seen.due) : undefined;
    if (due && !Number.isNaN(due.getTime()) && due.getTime() !== task.due_at.getTime()) {
      await ctx.db.q('UPDATE task SET due_at = $2 WHERE id = $1', [id, due]);
      await emit(ctx, { type: 'task_changed', actor: 'Project Management', source: 'fibery', taskId: id, meetingId: task.meeting_id, from: task.due_at.toISOString(), to: due.toISOString(), evidence: `Due date: ${when(task.due_at)} to ${when(due)}. It was changed in the task platform` });
      task.due_at = due;
      await enqueue(ctx, `due:${id}:platform:${due.getTime()}`, 'check_due_date', { taskId: id, any: true }, due);
    }
  }
  return task;
}
/** Work of one task happens one step at a time, and each step is saved completely or not at all. */
const forTask = <T>(ctx: Context, taskId: string, step: () => Promise<T>) => ctx.db.tx(step, `task:${taskId}`, true);

/** Tasks that waited for this one can continue. */
async function releaseWaiting(ctx: Context, task: any): Promise<void> {
  for (const d of await ctx.db.q('UPDATE dependency d SET resolved_at = $2 FROM task t WHERE d.needs_task_id = $1 AND d.resolved_at IS NULL AND t.id = d.task_id RETURNING d.task_id, d.description, t.status, t.owner_id, t.title, t.meeting_id', [task.id, ctx.clock.now()])) {
    await emit(ctx, { type: 'dependency_resolved', actor: 'Project Management', taskId: d.task_id, meetingId: d.meeting_id, stakeholder: d.owner_id, evidence: `${d.description.replace(/\.$/, '')}: "${task.title}" is accepted` });
    if (d.status !== 'draft') await send(ctx, { key: `${d.task_id}:ready:${task.id}`, type: 'handoff', action: 'send_request', to: d.owner_id, taskId: d.task_id, meetingId: d.meeting_id, expected: 'Start the task', text: `"${task.title}" is accepted. You can continue with "${d.title}".` });
  }
}
const STATUSES = ['assigned', 'acknowledged', 'in_progress', 'blocked', 'submitted', 'in_validation', 'accepted', 'closed'];

/** The task platform owns this rule: only the named person may do this step. */
function mustBe(actual: string, expected: string, step: string): void {
  if (actual !== expected) throw new InputRefused(`Only ${userById(expected).name} can ${step}, not ${userById(actual).name}`);
}

async function confirmedDecisions(ctx: Context, meetingId: string): Promise<Decision[]> {
  const rows = await ctx.db.q<Decision>(`SELECT id, statement, citations FROM decision WHERE id LIKE $1 AND knowledge_state IN ('reviewed','approved')`, [`${meetingId}-D%`]);
  return rows.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

/** One confirmation for each meeting. A second message from the lead uses the same one. */
async function confirmationFor(ctx: Context, meetingId: string, tasks: string[] = []): Promise<string> {
  const [row] = await ctx.db.q(`SELECT id FROM approval WHERE action = 'create_and_assign_task' AND payload->>'target' = $1 AND decision IS DISTINCT FROM 'rejected' ORDER BY coalesce(payload->'covers', '[]') ?& $2 DESC, requested_at LIMIT 1`, [meetingId, tasks]);
  if (!row) throw new InputRefused(`${meetingId} has nothing that waits for a confirmation`);
  return row.id;
}

async function fetchTranscript(ctx: Context, meetingId: string): Promise<void> {
  const { content, sourceRef } = await ctx.ports.meet.fetchTranscript(meetingId);
  await deliverTranscript(ctx, content, sourceRef);
}

async function deliverTranscript(ctx: Context, content: string, sourceRef: string): Promise<void> {
  const received = await receiveTranscript(ctx, content, sourceRef);
  // Also after a repeat: if the service stopped right after storing the transcript, the job is still missing. An existing job is not added twice.
  if (received.status === 'new' || received.status === 'repeat') await enqueue(ctx, `process:${received.transcriptId}`, 'process_transcript', { transcriptId: received.transcriptId });
  if (received.status === 'changed') {
    await send(ctx, { key: `${received.meetingId}:changed:${received.transcriptId}`, type: 'approval', action: 'escalate', to: technicalLead().id, meetingId: received.meetingId, expected: 'Decide whether the correction changes any task', text: `A different transcript arrived for ${received.meetingId}. I have not processed it, because tasks may already exist. Please check it.` });
  }
}

const handlers = (ctx: Context): Record<string, Handler> => ({
  async fetch_transcript({ meetingId }, job) {
    if ((await ctx.db.q('SELECT 1 FROM transcript WHERE meeting_id = $1', [meetingId])).length) return;
    if (job.attempts > 1) {
      await act(ctx, 'orchestration', 'retry_transcript', meetingId, async () => undefined);
      await emit(ctx, { type: 'retry_started', actor: 'Orchestration', source: 'meet', meetingId, evidence: `Retry ${job.attempts - 1} of ${job.max_attempts - 1}` });
    }
    await fetchTranscript(ctx, meetingId);
  },

  async process_transcript({ transcriptId }) {
    const { report, meetingId } = await processTranscript(ctx, transcriptId);
    await enqueue(ctx, `drive:${transcriptId}`, 'save_working_document', { meetingId, transcriptId });
    const firm = await ctx.db.q(`SELECT a.* FROM action_item a JOIN transcript_report r ON r.id = a.report_id WHERE r.transcript_id = $1 AND a.commitment = 'firm' ORDER BY a.id`, [transcriptId]);
    for (const action of firm) await draftTask(ctx, action as any, meetingId);
    await linkDependencies(ctx, report.dependencies, firm as any);
    // Everything that needs a person goes to the lead in one message, also when nobody promised anything firmly.
    const impacts = realImpacts(report);
    const loose = report.action_items.filter((a: any) => a.commitment !== 'firm');
    const lists: [string, string[]][] = [
      ['These actions have no owner or no firm promise, so I created no task. Who takes them?', loose.map((a: any) => `${a.action}${a.owner ? ` (${a.owner}, not certain)` : ''}`)],
      ['Other documents may need a change. If no task covers it, I propose the text after you confirm:', impacts.filter((d) => hasDocument(d) && d.destination !== 'product_requirement').map((d) => `${d.document}: ${d.change}`)],
      ['These changes belong to no document that I can edit. I have not changed anything:', impacts.filter((d) => !hasDocument(d) && !(d.destination === 'product_requirement' && d.document) && !NEW_KNOWLEDGE[d.destination]).map((d) => `${d.document ?? d.destination.replaceAll('_', ' ')}: ${d.change}`)],
      ['Suggestions for how we work. They go to the improvement backlog when you confirm:', impacts.filter((d) => NEW_KNOWLEDGE[d.destination] && !hasDocument(d)).map((d) => d.change)],
    ];
    const extra = lists.filter(([, items]) => items.length).map(([title, items]) => `\n${title}\n${items.map((i) => `- ${i}`).join('\n')}`).join('');
    if (firm.length || report.decisions.length) {
      await requestApproval(ctx, 'project-management', 'create_and_assign_task', meetingId, { covers: firm.map((a) => taskIdFor(a.id)) });
      await send(ctx, { key: `${meetingId}:confirm`, type: 'approval', action: 'send_request', to: technicalLead().id, meetingId, expected: 'Confirm or correct the extracted items', text: `${meetingId}: I found ${report.decisions.length} decision${report.decisions.length === 1 ? '' : 's'} and drafted ${firm.length} task${firm.length === 1 ? '' : 's'}. Please confirm them. Nothing is assigned until you do.${extra}` });
    } else if (extra) {
      await send(ctx, { key: `${meetingId}:confirm`, type: 'clarification', action: 'send_request', to: technicalLead().id, meetingId, expected: 'Name an owner, or say that nothing is needed', text: `${meetingId}: I found no decision and no firm action.${extra}` });
    }
    for (const [i, followUp] of report.follow_up_meetings.entries()) {
      await proposeMeeting(ctx, meetingId, i, followUp);
    }
    const [missed] = await ctx.db.q(`SELECT 1 FROM execution_event WHERE meeting_id = $1 AND type = 'expected_event_missing'`, [meetingId]);
    if (missed) await emit(ctx, { type: 'recovery_verified', actor: 'Observability', meetingId, evidence: `The late transcript was processed. ${firm.length} draft tasks exist.` });
    if (missed) await proposeImprovement(ctx, `IMP-${meetingId}-late-transcript`, 'execution', 'A transcript arrived late and a retry recovered it. Watch whether it happens again before changing the waiting time.', meetingId);
  },

  // A separate job, so a Drive failure never delays the tasks.
  save_working_document: ({ meetingId, transcriptId }) => saveWorkingDocument(ctx, meetingId, transcriptId),

  proposal_deadline: ({ target }) => proposalDeadline(ctx, target),
  book_meeting: ({ approvalId }) => bookMeeting(ctx, approvalId),
  cancel_meeting: ({ approvalId, permission }) => withdrawMeeting(ctx, approvalId, permission),
  escalate_further: ({ level, ...matter }) => forTask(ctx, matter.taskId, async () => {
    await taskRow(ctx, matter.taskId); // Reads the task platform first. Somebody may have accepted the task there.
    await escalate(ctx, matter as Matter, level);
  }),

  // Two separate jobs follow a confirmation. If one fails, it is retried and the other is not affected.
  async propose_document({ meetingId, documentId, change }) {
    const decisions = await confirmedDecisions(ctx, meetingId);
    await proposeForReview(ctx, meetingId, documentId, change, decisions);
  },

  async assign_task({ taskId, details, approvalId, meetingId }, job) {
    const now = ctx.clock.now();
    const missing = [...missingFields(details, now), ...wrongFields(details, now)];
    if (missing.length) {
      return send(ctx, { key: `${job.id}:missing`, type: 'clarification', action: 'send_request', to: technicalLead().id, taskId, meetingId, expected: 'Fill in the fields', text: `"${details.title ?? taskId}" stays a draft. These fields are missing or have a wrong value: ${missing.join(', ')}.` });
    }
    const decisions = await confirmedDecisions(ctx, meetingId);
    if (!(await assignTask(ctx, taskId, details, approvalId, decisions.map((d) => d.id)))) return;
    await send(ctx, { key: `${taskId}:assigned`, type: 'delegation', action: 'send_request', to: details.owner, taskId, meetingId, responseDue: dueAt('acknowledgement', details.priority, now, { context: details.context }), expected: 'Accept the task', text: `New task from ${meetingId}: "${details.title}", due ${when(new Date(details.due))}. ${userById(details.reviewer).name} reviews it. Please accept it or say what is missing.` });
    await enqueue(ctx, `ack:${taskId}:0`, 'check_acknowledgement', { taskId, assignedAt: (await lastAssignment(ctx, taskId)) ?? now, level: 0 }, dueAt('acknowledgement', details.priority, now, { context: details.context }));
    await enqueue(ctx, `due:${taskId}`, 'check_due_date', { taskId }, new Date(details.due));
  },

  // Replies about one task are read in the order in which they arrived. A later one waits while an earlier one is tried again.
  async read_reply({ taskId, user, text, number, at }) {
    const [earlier] = await ctx.db.q(`SELECT run_after FROM job WHERE type = 'read_reply' AND payload->>'taskId' = $1 AND (payload->>'number')::bigint < $2 AND status IN ('ready','leased') ORDER BY run_after DESC LIMIT 1`, [taskId, number]);
    if (earlier) throw new Later(addMinutes(new Date(Math.max(earlier.run_after.getTime(), ctx.clock.now().getTime())), 1));
    const read = await triageReply(ctx, await taskRow(ctx, taskId), userById(user), text);
    await forTask(ctx, taskId, async () => {
      const open = await openTo(ctx, user, taskId, ['delegation', 'reporting', 'escalation', 'clarification', 'handoff', 'approval'], new Date(at));
      // "OK?" does not answer a question, so it does not stop the clock.
      if (await applyReply(ctx, await taskRow(ctx, taskId), userById(user), text, read)) await markAnswered(ctx, open, new Date(at));
    });
  },

  check_due_date: ({ taskId, round = 0, any = false }) => forTask(ctx, taskId, async () => {
    const task = await taskRow(ctx, taskId);
    if (['submitted', 'in_validation', 'accepted', 'closed'].includes(task.status)) return;
    if (task.due_at > ctx.clock.now()) return; // The date was moved. The new date has its own check.
    // After rework only the newest check counts.
    const submitted = (await ctx.db.q('SELECT count(*)::int AS n FROM deliverable WHERE task_id = $1', [taskId]))[0]!.n;
    if (!any && submitted !== round) return;
    const [blocker] = await ctx.db.q('SELECT d.description, coalesce(n.owner_id, d.owner_id) AS owner_id FROM dependency d LEFT JOIN task n ON n.id = d.needs_task_id WHERE d.task_id = $1 AND d.resolved_at IS NULL ORDER BY d.needs_task_id NULLS FIRST LIMIT 1', [taskId]);
    const people = [...new Set([task.owner_id, technicalLead().id, ...(blocker?.owner_id ? [blocker.owner_id] : [])])];
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId, meetingId: task.meeting_id, stakeholder: blocker?.owner_id ?? task.owner_id, evidence: blocker ? `Overdue because of a dependency: ${blocker.description}. This delay does not belong to the task owner.` : 'Overdue: the due date has passed and no work was submitted' });
    for (const person of people) {
      await send(ctx, { key: `${taskId}:overdue:${round}:${task.due_at.getTime()}:${person}`, type: 'escalation', action: 'send_reminder', to: person, taskId, meetingId: task.meeting_id, expected: 'Submit the work or propose a new date', text: `"${task.title}" was due ${when(task.due_at)} and has no submitted work.${blocker ? ` It is waiting for: ${blocker.description}.` : ''} Please submit it or propose a new date.` });
    }
    const matter: Matter = { kind: 'overdue', id: taskId, taskId, mark: `${task.due_at.getTime()}:${submitted}` };
    await escalateAtOnce(ctx, matter, task.details.context);
    await planEscalation(ctx, matter, 2, { priority: task.priority, context: task.details.context });
  }),

  check_acknowledgement: ({ taskId, assignedAt, level, owner: asked }) => forTask(ctx, taskId, async () => {
    const task = await taskRow(ctx, taskId);
    // After a change of owner only the check for the new owner counts.
    if (task.status !== 'assigned' || (await lastAssignment(ctx, taskId))! > new Date(assignedAt)) return;
    const suffix = asked ? `:${asked}` : '';
    const now = ctx.clock.now();
    const waited = workingMinutesBetween(new Date(assignedAt), now);
    const owner = userById(task.owner_id);
    const matter: Matter = { kind: 'acknowledgement', id: taskId, taskId, mark: new Date(assignedAt).toISOString() };
    if (level === 0) {
      await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId, meetingId: task.meeting_id, stakeholder: owner.id, evidence: `Acknowledgement: ${waited} minutes without a reply. The limit for a ${task.priority} task is reached.` });
      await send(ctx, { key: `${taskId}:reminder${suffix}`, type: 'delegation', action: 'send_reminder', to: owner.id, taskId, meetingId: task.meeting_id, expected: 'Accept the task or name a blocker', text: `Reminder: "${task.title}" is waiting for you. It comes from ${task.meeting_id} and is due ${when(task.due_at)}. Can you take it, or is something blocking you?` });
      await emit(ctx, { type: 'reminder_sent', actor: 'Communication', source: 'chat', taskId, meetingId: task.meeting_id, stakeholder: owner.id, evidence: 'One reminder with the task, its due date and its meeting' });
      // Telling the lead about the lead's own delay is no help. The next person is the Product Manager.
      if (owner.id === technicalLead().id) await planEscalation(ctx, matter, 2, { priority: task.priority, context: task.details.context });
      else await enqueue(ctx, `ack:${taskId}:1${suffix}`, 'check_acknowledgement', { taskId, assignedAt, level: 1, owner: asked }, escalateAt('acknowledgement', task.priority, now, { context: task.details.context }));
      await escalateAtOnce(ctx, matter, task.details.context);
    } else {
      await send(ctx, { key: `${taskId}:escalation${suffix}`, type: 'escalation', action: 'escalate', to: technicalLead().id, taskId, meetingId: task.meeting_id, expected: 'Remove the blocker or change the owner', text: `${owner.name} has not acknowledged "${task.title}" after ${waited} working minutes and one reminder. It is due ${when(task.due_at)}. Please help or choose another owner.` });
      await emit(ctx, { type: 'escalation_sent', actor: 'Communication', source: 'chat', taskId, meetingId: task.meeting_id, stakeholder: technicalLead().id, evidence: 'Escalation level 1' });
      await planEscalation(ctx, matter, 2, { priority: task.priority, context: task.details.context });
    }
  }),

  check_dependency: ({ dependencyId, taskId }) => forTask(ctx, taskId, async () => {
    const [d] = await ctx.db.q('SELECT d.*, t.title, t.meeting_id, t.priority, t.details->>\'context\' AS context, t.owner_id AS task_owner, t.status AS task_status FROM dependency d JOIN task t ON t.id = d.task_id WHERE d.id = $1', [dependencyId]);
    if (!d || d.resolved_at || ['submitted', 'in_validation', 'accepted', 'closed'].includes(d.task_status)) return;
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId: d.task_id, meetingId: d.meeting_id, stakeholder: d.owner_id, evidence: `Resolution: "${d.description}" is still open. This delay belongs to the dependency, not to the task owner.` });
    const holder = d.owner_id ?? technicalLead().id;
    await send(ctx, { key: `${dependencyId}:overdue`, type: 'escalation', action: 'escalate', to: holder, taskId: d.task_id, meetingId: d.meeting_id, expected: 'Resolve it or give a date', text: `"${d.title}" is still waiting for: ${d.description}. Please resolve it or give a date.` });
    await send(ctx, { key: `${dependencyId}:overdue:owner`, type: 'reporting', action: 'notify_dependency_owner', to: d.task_owner, taskId: d.task_id, meetingId: d.meeting_id, expected: 'None', text: `Still open: ${d.description}. ${userById(holder).name} has been asked again. This delay is recorded as a dependency, not against you.` });
    const matter: Matter = { kind: 'resolution', id: dependencyId, taskId: d.task_id };
    await escalateAtOnce(ctx, matter, d.context);
    // If the lead has to resolve it, telling the lead again is no help. The next person is the Product Manager.
    await planEscalation(ctx, matter, holder === technicalLead().id ? 2 : 1, { priority: d.priority, context: d.context });
  }),

  check_handoff: ({ handoffId, taskId, level = 0 }) => forTask(ctx, taskId, async () => {
    const [h] = await ctx.db.q('SELECT h.*, t.title, t.meeting_id, t.priority, t.details->>\'context\' AS context FROM handoff h JOIN task t ON t.id = h.task_id WHERE h.id = $1 AND h.accepted_at IS NULL AND h.rejected_reason IS NULL AND t.status IN (\'acknowledged\',\'in_progress\',\'blocked\')', [handoffId]);
    if (!h) return;
    if (level) {
      const [to, from] = [userById(h.to_user_id).name, userById(h.from_user_id).name];
      const late = h.to_user_id === technicalLead().id; // Then the lead is not told about their own delay.
      if (!late) await send(ctx, { key: `${handoffId}:escalation`, type: 'escalation', action: 'escalate', to: technicalLead().id, taskId, meetingId: h.meeting_id, expected: 'Settle who does the work', text: `${to} has not answered the handoff of "${h.title}" after a reminder. ${from} is still the owner.` });
      await send(ctx, { key: `${handoffId}:sender`, type: 'handoff', action: 'send_request', to: h.from_user_id, taskId, meetingId: h.meeting_id, expected: 'None', text: `${to} has not answered, so you are still the owner of "${h.title}".${late ? '' : ` I have told ${technicalLead().name}.`} You can also choose another person.` });
      await planEscalation(ctx, { kind: 'handoff', id: handoffId, taskId }, 2, { priority: h.priority, context: h.context });
      return late ? undefined : emit(ctx, { type: 'escalation_sent', actor: 'Communication', source: 'chat', taskId, meetingId: h.meeting_id, stakeholder: technicalLead().id, evidence: 'Handoff without an answer, escalation level 1' });
    }
    await enqueue(ctx, `handoff:${handoffId}:1`, 'check_handoff', { handoffId, taskId, level: 1 }, escalateAt('handoff', h.priority, ctx.clock.now(), { context: h.context }));
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId: h.task_id, meetingId: h.meeting_id, stakeholder: h.to_user_id, evidence: 'Handoff: the receiver has not answered in time. The sender is still the owner.' });
    await send(ctx, { key: `${handoffId}:reminder`, type: 'handoff', action: 'send_reminder', to: h.to_user_id, taskId: h.task_id, meetingId: h.meeting_id, expected: 'Accept the handoff or say what is missing', text: `"${h.title}" is waiting for you. ${userById(h.from_user_id).name} stays the owner until you accept.` });
    await escalateAtOnce(ctx, { kind: 'handoff', id: handoffId, taskId }, h.context);
  }),

  listen: ({ meetingId, round }) => listen(ctx, meetingId, round),
  watch: () => watch(ctx),

  async propose_retention() { await proposeRetention(ctx); },

  check_merge: ({ changeId }, job) => checkMerge(ctx, changeId, job),
  save_change_record: ({ changeId }) => saveChangeRecord(ctx, changeId),
  update_task_document: ({ taskId, changeId }) => forTask(ctx, taskId, () => updateTaskDocument(ctx, taskId, changeId)),
  test_revision: ({ proposalId, version, attempt }) => testRevision(ctx, proposalId, version, attempt),
  measure_release: ({ proposalId, round }) => measureRelease(ctx, proposalId, round),

  check_validation: ({ taskId, deliverableId }) => forTask(ctx, taskId, async () => {
    const task = await taskRow(ctx, taskId);
    if (['accepted', 'closed'].includes(task.status)) return;
    // Each submission has its own timer. A timer from an earlier submission does nothing.
    const [open] = await ctx.db.q('SELECT 1 FROM validation WHERE deliverable_id = $1 AND result IS NULL', [deliverableId]);
    if (!open) return;
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId, meetingId: task.meeting_id, stakeholder: task.reviewer_id, evidence: 'Validation: the reviewer has not answered in time' });
    await send(ctx, { key: `${deliverableId}:reminder`, type: 'approval', action: 'send_reminder', to: task.reviewer_id, taskId, meetingId: task.meeting_id, expected: 'Accept the work or say what is missing', text: `"${task.title}" is waiting for your review.` });
    const matter: Matter = { kind: 'validation', id: deliverableId, taskId };
    await escalateAtOnce(ctx, matter, task.details.context);
    await planEscalation(ctx, matter, task.reviewer_id === technicalLead().id ? 2 : 1, { priority: task.priority, context: task.details.context });
  }),
});

export const work = (ctx: Context) => runOne(ctx, handlers(ctx), (job, error, final) => jobFailed(ctx, job, error, final));

async function jobFailed(ctx: Context, job: Job, error: Error, final: boolean): Promise<void> {
  const { meetingId = null, taskId = null } = job.payload;
  await emit(ctx, {
    type: job.type === 'fetch_transcript' && job.attempts === 1 ? 'expected_event_missing' : 'step_failed', actor: 'Observability', source: job.type === 'fetch_transcript' ? 'meet' : 'service',
    meetingId, taskId, error: error.message, evidence: final ? 'No attempts left' : 'Another attempt is planned',
  });
  if (final) await send(ctx, { key: `${job.id}:stopped`, type: 'escalation', action: 'escalate', to: technicalLead().id, expected: 'Decide how to continue', text: `The step "${job.type}" stopped after ${job.attempts} attempt(s): ${error.message}` });
}

/** Which messages an answer closes. Response latency is measured from this. An answer to a proposal closes its own message in `answerProposal`. */
const ANSWERS: Partial<Record<Input['kind'], string[]>> = {
  task_acknowledged: ['delegation'], change_requested: ['escalation'], change_answered: ['approval'], deliverable_submitted: ['delegation', 'reporting', 'escalation', 'knowledge_transfer'], validation_result: ['approval'], handoff_started: ['handoff'], handoff_answered: ['handoff'],
};
const openWhere = async (ctx: Context, where: string, params: unknown[]) => (await ctx.db.q(`SELECT id FROM communication_event WHERE responded_at IS NULL AND expected_outcome <> 'None' AND ${where}`, params)).map((r) => r.id as string);
const openTo = (ctx: Context, user: string, taskId: string, types: string[], until: Date) => openWhere(ctx, 'responder_id = $1 AND task_id = $2 AND type = ANY($3) AND sent_at <= $4', [user, taskId, types, until]);
const markAnswered = (ctx: Context, ids: string[], at: Date) => ctx.db.q('UPDATE communication_event SET responded_at = $1 WHERE id = ANY($2) AND responded_at IS NULL', [at, ids]);

/** Read before the input is applied, so that a message sent because of the answer stays open. A chat reply is judged after it was read. */
async function openRequests(ctx: Context, input: Input): Promise<string[]> {
  if (input.kind === 'extraction_confirmed') return openWhere(ctx, `(id = $1 OR (type = 'clarification' AND responder_id = $2 AND task_id = ANY($3)))`, [`COM-${input.meeting_id}:confirm`, input.user, input.tasks.map((t) => taskIdFor(t.action_id))]);
  if (input.kind === 'deletion_answered') return openWhere(ctx, 'id = $1', [`COM-${input.approval_id}:ask`]);
  if (input.kind === 'document_reviewed') return openWhere(ctx, `responder_id = $2 AND (starts_with(id, $3) OR id = $4 OR id = (SELECT 'COM-' || meeting_id || ':' || document_id || ':review' FROM document_change WHERE id = $1))`, [input.change_id, input.user, `COM-${input.change_id}:again:`, `COM-${input.change_id}:unapproved`]);
  if (input.kind === 'feedback_answered') return openWhere(ctx, 'id = $1', [`COM-${input.feedback_id}:questions`]);
  if (input.kind === 'revision_ready') return openWhere(ctx, `(id = $1 OR (starts_with(id, $2) AND expected_outcome LIKE 'Write another version%'))`, [`COM-${input.proposal_id}:revise`, `COM-${input.proposal_id}:`]);
  if (input.kind === 'improvement_decided') return openWhere(ctx, 'starts_with(id, $1)', [`COM-${input.proposal_id}:${input.version}:tested:`]);
  const types = ANSWERS[input.kind];
  return types && 'task_id' in input ? openTo(ctx, input.user, input.task_id, types, ctx.clock.now()) : [];
}

/** One message from outside. Everything it changes is saved together. If a step fails, nothing is saved and the sender can try again. */
export async function handleInput(ctx: Context, input: Input): Promise<void> {
  const safe = redactAll(input); // Credentials in any message are removed before they are stored or sent to the model.
  // An answer names only the request. Its task is locked too, because the answer becomes a note on it.
  const about = safe.kind === 'request_answered' ? (await ctx.db.q('SELECT task_id FROM communication_event WHERE id = $1', [safe.request]))[0]?.task_id : undefined;
  const subject = about ? `task:${about}` : 'task_id' in safe ? `task:${safe.task_id}` : 'meeting_id' in safe ? `meeting:${safe.meeting_id}` : 'change_id' in safe ? `document:${safe.change_id}` : 'feedback_id' in safe || 'proposal_id' in safe ? 'improvement' : undefined;
  await ctx.db.tx(async () => {
    const open = await openRequests(ctx, safe);
    const answered = (await applyInput(ctx, safe)) !== false;
    // Only after the input was accepted. A refused message is not an answer.
    if (answered && open.length) await markAnswered(ctx, open, ctx.clock.now());
  }, subject, true);
}

/** `false` means: understood, but not what was asked for. The open requests stay open. */
async function applyInput(ctx: Context, input: Input): Promise<void | false> {
  const now = ctx.clock.now();
  switch (input.kind) {
    case 'meeting_started': return startListening(ctx, input.meeting_id, userById(input.user).id);

    case 'meeting_completed': {
      const id = input.meeting_id;
      await ctx.db.q(`INSERT INTO meeting (id, team_id, execution_id, title, meeting_type, starts_at) VALUES ($1,$2,$3,'Title arrives with the transcript','Unknown',$4) ON CONFLICT DO NOTHING`, [id, organisation.team.id, ctx.executionId, now]);
      await emit(ctx, { type: 'meeting_completed', actor: 'Google Meet', source: 'meet', meetingId: id, to: 'completed', evidence: `The transcript is expected within ${TRANSCRIPT_EXPECTED_WITHIN_MINUTES} minutes` });
      return enqueue(ctx, `fetch:${id}`, 'fetch_transcript', { meetingId: id }, addMinutes(now, TRANSCRIPT_EXPECTED_WITHIN_MINUTES));
    }
    case 'transcript_available':
      return fetchTranscript(ctx, input.meeting_id);
    case 'transcript_delivered':
      return deliverTranscript(ctx, input.content, input.source_ref);

    case 'proposal_response':
      return answerProposal(ctx, userById(input.user), input.response === 'accept', input.text, input.proposal, input.suggested);

    case 'extraction_confirmed': {
      mustBe(input.user, technicalLead().id, 'confirm extracted items');
      const approvalId = await confirmationFor(ctx, input.meeting_id, input.tasks.map((t) => taskIdFor(t.action_id)));
      const known = (await ctx.db.q('SELECT a.id FROM action_item a JOIN task t ON t.action_item_id = a.id WHERE t.meeting_id = $1', [input.meeting_id])).map((a) => a.id);
      const unknown = input.tasks.filter((t) => !known.includes(t.action_id));
      if (unknown.length) throw new InputRefused(`${input.meeting_id} has no draft task for ${unknown.map((t) => t.action_id).join(', ')}`);
      await emit(ctx, { type: 'extraction_confirmed', actor: userById(input.user).name, source: 'chat', meetingId: input.meeting_id, evidence: `"${input.text}"` });
      await decide(ctx, approvalId, userById(input.user), 'approved', 'create_and_assign_task');
      await ctx.db.q(`UPDATE decision SET knowledge_state = 'reviewed' WHERE id LIKE $1 AND knowledge_state = 'proposed'`, [`${input.meeting_id}-D%`]);
      const [stored] = await ctx.db.q('SELECT r.body FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [input.meeting_id]);
      const all = realImpacts(stored!.body);
      // A changed requirement without a document name: the library is searched for the document it belongs to.
      for (const d of all) if (d.destination === 'product_requirement' && !d.document) d.document = (await documentFor(ctx, d.change, 'PRD-')) ?? null;
      // Tasks of this message, of earlier messages about this meeting, and other open work.
      const writers = [...input.tasks.map((t) => t.details), ...(await ctx.db.q(`SELECT payload->'details' AS details FROM job WHERE type = 'assign_task' AND payload->>'meetingId' = $1 UNION ALL SELECT details FROM task WHERE status NOT IN ('draft','accepted','closed')`, [input.meeting_id])).map((r) => r.details as TaskDetails)];
      const impacts = all.filter((d) => hasDocument(d) && (d.destination === 'product_requirement' || !writers.some((t) => isWrittenBy(t, d.document!))));
      for (const [i, d] of all.filter((x) => NEW_KNOWLEDGE[x.destination] && !hasDocument(x)).entries()) await proposeImprovement(ctx, `IMP-${input.meeting_id}-${d.destination.replaceAll('_', '-')}-${i + 1}`, NEW_KNOWLEDGE[d.destination]!, `${d.change} (from ${input.meeting_id})`, input.meeting_id);
      for (const id of new Set<string>(impacts.map((d) => d.document!))) {
        await enqueue(ctx, `document:${input.meeting_id}:${id}`, 'propose_document', { meetingId: input.meeting_id, documentId: id, change: impacts.filter((d) => d.document === id).map((d) => d.change).join('\n') });
      }
      // The number lets the lead send the details again after filling in a missing field.
      for (const { action_id, details } of input.tasks) {
        await enqueue(ctx, `task:${action_id}:${now.getTime()}`, 'assign_task', { taskId: taskIdFor(action_id), details, approvalId, meetingId: input.meeting_id });
      }
      return;
    }

    case 'task_acknowledged': {
      const task = await taskRow(ctx, input.task_id);
      mustBe(input.user, task.owner_id, 'acknowledge this task');
      if (task.status !== 'assigned') return;
      await setStatus(ctx, task.id, 'acknowledged', { type: 'task_acknowledged', actor: userById(input.user).name, source: 'chat', evidence: `"${input.text}"` });
      return;
    }

    case 'change_requested': return requestChange(ctx, await taskRow(ctx, input.task_id), input.user, input.change, input.text);
    case 'change_answered': return answerChange(ctx, await taskRow(ctx, input.task_id), input.user, input.accepted, input.text);

    case 'chat_reply': {
      // The model may be unavailable. As a job, the reply is stored first and tried again later.
      userById(input.user);
      const task = await taskRow(ctx, input.task_id);
      const [{ number }] = (await ctx.db.q(`SELECT nextval('reply_number')::int AS number`)) as [{ number: number }];
      return enqueue(ctx, `reply:${number}`, 'read_reply', { taskId: task.id, meetingId: task.meeting_id, user: input.user, text: input.text, number, at: now });
    }

    case 'deliverable_submitted': {
      const task = await taskRow(ctx, input.task_id);
      if (task.status === 'draft') throw new InputRefused(`${task.id} is still a draft. It has not been assigned yet`);
      mustBe(input.user, task.owner_id, 'submit this work');
      const evidence = task.category === 'engineering' ? input.test_evidence && isEvidence(input.test_evidence) ? input.test_evidence.trim() : hasTestEvidence(input.text) ? input.text : '' : undefined;
      if (evidence === '' && ['assigned', 'acknowledged', 'in_progress', 'blocked'].includes(task.status)) {
        await emit(ctx, { type: 'update_requested', actor: 'Project Management', taskId: task.id, meetingId: task.meeting_id, stakeholder: input.user, to: 'test_evidence_missing', evidence: `${input.document} was handed in without test evidence. The status did not change` });
        await send(ctx, { key: `${task.id}:tests:${now.getTime()}`, type: 'reporting', action: 'send_request', to: input.user, taskId: task.id, meetingId: task.meeting_id, expected: 'Submit the work again with its test evidence', text: `Thanks for ${input.document}. "${task.title}" is an engineering task, so the reviewer also needs the test evidence. Which tests ran, and with what result? Please submit it again with that.` });
        return false;
      }
      // Submitting the work also accepts the task.
      if (task.status === 'assigned') await setStatus(ctx, task.id, 'acknowledged', { type: 'task_acknowledged', actor: userById(input.user).name, source: 'chat', evidence: 'The work was submitted without a separate acknowledgement' });
      else if (!['acknowledged', 'in_progress', 'blocked'].includes(task.status)) {
        return emit(ctx, { type: 'duplicate_ignored', actor: 'Project Management', source: 'chat', taskId: task.id, meetingId: task.meeting_id, evidence: `A submission arrived while the task is ${task.status}. Nothing changed.` });
      }
      await withdrawHandoff(ctx, task, 'The owner submitted the work');
      const [{ n }] = (await ctx.db.q('SELECT count(*)::int + 1 AS n FROM deliverable WHERE task_id = $1', [task.id])) as [{ n: number }];
      const id = `DLV-${task.id}-${n}`;
      await ctx.db.q('INSERT INTO deliverable (id, task_id, url, submitted_by, submitted_at, test_evidence) VALUES ($1,$2,$3,$4,$5,$6)', [id, task.id, input.document, input.user, now, evidence ?? null]);
      await setStatus(ctx, task.id, 'submitted', { type: 'deliverable_submitted', actor: userById(input.user).name, source: 'chat', evidence: `${input.document}: "${input.text}"` }, { fields: await platformFields(ctx, task) });
      await ctx.db.q('INSERT INTO validation (id, deliverable_id, reviewer_id, started_at) VALUES ($1,$2,$3,$4)', [`VAL-${id}`, id, task.reviewer_id, now]);
      await setStatus(ctx, task.id, 'in_validation', { type: 'validation_initiated', actor: 'Project Management', stakeholder: task.reviewer_id, evidence: `${userById(task.reviewer_id).name} checks ${task.details.acceptance_criteria.length} acceptance criteria` });
      await send(ctx, { key: `${id}:review`, type: 'approval', action: 'send_request', to: task.reviewer_id, taskId: task.id, meetingId: task.meeting_id, responseDue: dueAt('validation', task.priority, now, { context: task.details.context }), expected: 'Accept the work or say what is missing', text: `${userById(input.user).name} submitted ${input.document} for "${task.title}".${evidence ? ` Tests: "${evidence}"` : ''} Please check:\n${task.details.acceptance_criteria.map((c: string) => `- ${c}`).join('\n')}` });
      return enqueue(ctx, `validation:${id}`, 'check_validation', { taskId: task.id, deliverableId: id }, dueAt('validation', task.priority, now, { context: task.details.context }));
    }

    case 'handoff_started': {
      const task = await taskRow(ctx, input.task_id);
      const [{ n }] = (await ctx.db.q('SELECT count(*)::int + 1 AS n FROM handoff WHERE task_id = $1', [task.id])) as [{ n: number }];
      const id = `HOF-${task.id}-${n}`;
      const [before] = await ctx.db.q('SELECT to_user_id FROM handoff WHERE task_id = $1 AND accepted_at IS NULL AND rejected_reason IS NULL', [task.id]);
      const missing = await startHandoff(ctx, id, task, input.user, input.to, input.package);
      if (missing.length) {
        return send(ctx, { key: `${id}:missing:${now.getTime()}`, type: 'handoff', action: 'send_request', to: input.user, taskId: task.id, meetingId: task.meeting_id, expected: 'Complete the handoff', text: `The handoff of "${task.title}" was not sent. These parts are missing: ${missing.join(', ').replaceAll('_', ' ')}.` });
      }
      // The owner may choose somebody else. The first receiver is told, and can no longer accept.
      if (before) await send(ctx, { key: `${id}:instead`, type: 'handoff', action: 'send_request', to: before.to_user_id, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: `${userById(input.user).name} is handing "${task.title}" to ${userById(input.to).name} instead. You do not need to answer.` });
      const due = dueAt('handoff', task.priority as Priority, now, { context: task.details.context });
      await send(ctx, { key: `${id}:request`, type: 'handoff', action: 'send_request', to: input.to, taskId: task.id, meetingId: task.meeting_id, responseDue: due, expected: 'Accept the handoff or say what is missing', text: `${userById(input.user).name} wants to hand over "${task.title}" to you.\n${Object.entries(input.package).map(([k, v]) => `- ${k.replaceAll('_', ' ')}: ${v}`).join('\n')}\nPlease accept it or say what is missing.` });
      return enqueue(ctx, `handoff:${id}`, 'check_handoff', { handoffId: id, taskId: task.id }, due);
    }

    case 'handoff_answered': {
      const task = await taskRow(ctx, input.task_id);
      const answered = await answerHandoff(ctx, task.id, input.user, input.accepted, input.text, (id) => userById(id).name);
      if (input.accepted) {
        const [h] = await ctx.db.q('SELECT * FROM handoff WHERE task_id = $1 AND to_user_id = $2 AND accepted_at IS NOT NULL ORDER BY accepted_at DESC LIMIT 1', [task.id, input.user]);
        await askKnowledgeTransfer(ctx, task, h as any);
      }
      return send(ctx, { key: `${task.id}:handoff:${input.user}:${now.getTime()}`, type: 'handoff', action: 'send_request', to: answered.from, taskId: task.id, meetingId: task.meeting_id, expected: input.accepted ? 'None' : 'Add what is missing and send the handoff again', text: `${userById(input.user).name} ${input.accepted ? 'accepted' : 'did not accept'} "${task.title}": "${input.text}"${input.accepted ? '' : ' You are still the owner.'}` });
    }

    case 'deletion_answered': {
      mustBe(input.user, userByRole('Product Manager').id, 'approve a deletion');
      if (!(await decide(ctx, input.approval_id, userById(input.user), input.accepted ? 'approved' : 'rejected', 'delete_stored_data'))) throw new InputRefused(`${input.approval_id} is not an open request to delete data`);
      if (input.accepted) await deleteApproved(ctx, input.approval_id);
      return;
    }

    case 'meeting_cancelled': return cancelMeeting(ctx, userById(input.user), input.proposal, input.text, input.reschedule, input.suggested);
    case 'request_answered': return answerRequest(ctx, input.user, input.request, input.result, input.text);

    case 'milestone_reached': {
      const task = await taskRow(ctx, input.task_id);
      mustBe(input.user, task.owner_id, 'report a milestone of this task');
      const milestones = (task.details.milestones ?? []) as Milestone[];
      const reached = milestones.find((m) => m.title === input.milestone);
      if (!reached) throw new InputRefused(`${task.id} has no milestone "${input.milestone}"${milestones.length ? `. It has: ${milestones.map((m) => m.title).join(', ')}` : ''}`);
      if (reached.reached_at) return;
      if (!['acknowledged', 'in_progress', 'blocked'].includes(task.status)) throw new InputRefused(`A milestone cannot be reported while the task is ${task.status.replace('_', ' ')}`);
      const late = now > new Date(reached.due);
      reached.reached_at = iso(now);
      await act(ctx, 'project-management', 'update_task_status', task.id, async () => {
        await ctx.ports.tasks.update(task.external_ref, await platformFields(ctx, task));
        await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{milestones}', $2) WHERE id = $1`, [task.id, JSON.stringify(milestones)]);
      });
      return emit(ctx, { type: 'progress_reported', actor: userById(input.user).name, source: 'chat', taskId: task.id, meetingId: task.meeting_id, evidence: `Milestone reached${late ? ', after its date' : ''}: ${reached.title}. "${input.text}"` });
    }

    case 'document_reviewed': return reviewChange(ctx, input.change_id, input.user, input.result, input.text);
    case 'feedback_given': return receiveFeedback(ctx, input.user, input.meeting_id, input.expected, input.happened);
    case 'feedback_answered': return answerFeedback(ctx, input.user, input.feedback_id, input);
    case 'revision_ready': return revisionReady(ctx, input.user, input.proposal_id, input.version);
    case 'improvement_decided': return decideImprovement(ctx, input.user, input.proposal_id, input.version, input.accepted, input.text, input.accept_failed_checks ?? false);
    case 'release_reversed': return reverseRelease(ctx, input.user, input.proposal_id, input.text);

    case 'validation_result': {
      const task = await taskRow(ctx, input.task_id);
      mustBe(input.user, task.reviewer_id, 'accept this work');
      if (task.status !== 'in_validation') return;
      const reviewer = userById(input.user);
      await ctx.db.q(`UPDATE validation SET result = $2, evidence = $3, completed_at = $4 WHERE result IS NULL AND deliverable_id IN (SELECT id FROM deliverable WHERE task_id = $1)`, [task.id, input.result, input.text, now]);
      if (input.result === 'failed') {
        await setStatus(ctx, task.id, 'in_progress', { type: 'validation_failed', actor: reviewer.name, source: 'chat', stakeholder: task.owner_id, evidence: `"${input.text}"` }, { fields: await platformFields(ctx, task) });
        const [last] = await ctx.db.q('SELECT count(*)::int AS n FROM deliverable WHERE task_id = $1', [task.id]);
        await send(ctx, { key: `${task.id}:failed:${last!.n}`, type: 'reporting', action: 'send_request', to: task.owner_id, taskId: task.id, meetingId: task.meeting_id, expected: 'Correct the work and submit it again', text: `${reviewer.name} checked "${task.title}" and it needs more work: "${input.text}"` });
        if ((await ctx.db.q(`SELECT count(*)::int AS n FROM validation v JOIN deliverable d ON d.id = v.deliverable_id WHERE d.task_id = $1 AND v.result = 'failed'`, [task.id]))[0]!.n === 2) await askConsultation(ctx, task, input.text);
        // The first due date may have passed during the review, so the rework gets its own check.
        return enqueue(ctx, `due:${task.id}:${last!.n}`, 'check_due_date', { taskId: task.id, round: last!.n }, new Date(Math.max(task.due_at.getTime(), addWorkingMinutes(now, 540).getTime())));
      }
      await setStatus(ctx, task.id, 'accepted', { type: 'task_accepted', actor: reviewer.name, source: 'chat', evidence: `"${input.text}"` }, { fields: await platformFields(ctx, task) });
      const approvalId = await requestApproval(ctx, 'project-management', 'close_task', task.id);
      await decide(ctx, approvalId, reviewer, 'approved', 'close_task');
      await setStatus(ctx, task.id, 'closed', { type: 'task_closed', actor: 'Project Management', source: 'fibery', evidence: `Work linked and accepted by ${reviewer.name}` }, { approvalId });
      await releaseWaiting(ctx, task);
      const [last] = await ctx.db.q('SELECT url FROM deliverable WHERE task_id = $1 ORDER BY submitted_at DESC, id DESC LIMIT 1', [task.id]);
      if (task.category === 'engineering') await askVerification(ctx, task, last!.url);
    }
  }
}

/** The model has read the reply. The code decides whether this person may cause that change. Returns whether the reply said anything. */
async function applyReply(ctx: Context, task: any, author: User, text: string, { triage, model, prompt }: Awaited<ReturnType<typeof triageReply>>): Promise<boolean> {
  const now = ctx.clock.now();
  const userId = author.id;
  const quoted = { actor: author.name, source: 'chat' as const, evidence: `"${text}"`, model, prompt };
  const isOwner = userId === task.owner_id;

  const accepting = isOwner && triage.acknowledges && task.status === 'assigned';
  if (accepting) await setStatus(ctx, task.id, 'acknowledged', { type: 'task_acknowledged', ...quoted });

  // A finished task cannot be blocked again, and the same person is not asked twice for an open blocker.
  if (isOwner && triage.blocker && ['acknowledged', 'in_progress', 'blocked', 'assigned'].includes(task.status)) {
    const [{ n }] = (await ctx.db.q('SELECT count(*)::int + 1 AS n FROM dependency WHERE task_id = $1', [task.id])) as [{ n: number }];
    const id = `DEP-${task.id}-${n}`;
    const holder = (triage.blocker.needed_from ? userByName(triage.blocker.needed_from) : undefined) ?? technicalLead();
    const [known] = await ctx.db.q('SELECT 1 FROM dependency WHERE task_id = $1 AND owner_id = $2 AND resolved_at IS NULL AND needs_task_id IS NULL', [task.id, holder.id]);
    if (known) return true;
    await ctx.db.q('INSERT INTO dependency (id, task_id, description, owner_id, raised_at) VALUES ($1,$2,$3,$4,$5)', [id, task.id, triage.blocker.description, holder.id, now]);
    await setStatus(ctx, task.id, 'blocked', { type: 'dependency_raised', ...quoted, stakeholder: holder.id }, { fields: { blocked_by: `${triage.blocker.description} (${holder.name})` } });
    const people = [...new Set([holder.id, technicalLead().id])];
    for (const person of people) {
      await send(ctx, { key: `${id}:notify:${person}`, type: 'escalation', action: 'notify_dependency_owner', to: person, taskId: task.id, meetingId: task.meeting_id, expected: person === holder.id ? 'Resolve the dependency' : 'None', text: `${author.name} cannot finish "${task.title}" (due ${when(task.due_at)}): ${triage.blocker.description}. ${person === holder.id ? 'You can resolve this. Please reply when it is done.' : `${holder.name} has been asked.`}` });
    }
    await emit(ctx, { type: 'dependency_owner_notified', actor: 'Communication', source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: holder.id, evidence: `${triage.blocker.description}. Told ${people.map((p) => userById(p).name).join(' and ')}` });
    await escalateAtOnce(ctx, { kind: 'resolution', id, taskId: task.id }, task.details.context);
    await enqueue(ctx, `dependency:${id}`, 'check_dependency', { dependencyId: id, taskId: task.id }, dueAt('resolution', task.priority as Priority, now, { context: task.details.context }));
    return true;
  }

  if (triage.resolves_dependency) {
    const resolved = await ctx.db.q('UPDATE dependency SET resolved_at = $2 WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL AND (owner_id = $3 OR $3 = $4) RETURNING *', [task.id, now, userId, technicalLead().id]);
    for (const d of resolved) {
      await emit(ctx, { type: 'dependency_resolved', ...quoted, taskId: task.id, meetingId: task.meeting_id, stakeholder: task.owner_id });
      await send(ctx, { key: `${d.id}:resolved`, type: 'clarification', action: 'notify_dependency_owner', to: task.owner_id, taskId: task.id, meetingId: task.meeting_id, expected: 'Continue the task', text: `${author.name} says: "${text}" Can you continue with "${task.title}"?` });
    }
  }

  if (isOwner && triage.resumes_work && ['blocked', 'acknowledged'].includes(task.status)) {
    const [open] = await ctx.db.q('SELECT 1 FROM dependency WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL', [task.id]);
    if (!open) await setStatus(ctx, task.id, 'in_progress', { type: task.status === 'blocked' ? 'work_resumed' : 'work_started', ...quoted }, { fields: { blocked_by: '' } });
    if (open || task.status === 'blocked') return true;
    task.status = 'in_progress'; // "I'm working on it" starts the work, and it is an update as well.
  }

  // What is left is a progress update. An empty or repeated one gets a question, not a silent "thank you".
  if (isOwner && !accepting && !triage.resolves_dependency && ['acknowledged', 'in_progress'].includes(task.status)) {
    const earlier = (await ctx.db.q(`SELECT details->'updates' AS updates FROM task WHERE id = $1`, [task.id]))[0]?.updates ?? [];
    const progress = evaluateProgress(text, earlier);
    await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{updates}', $2) WHERE id = $1`, [task.id, JSON.stringify([...earlier, text])]);
    if (progress.useful) { await emit(ctx, { type: 'progress_reported', ...quoted, taskId: task.id, meetingId: task.meeting_id }); return true; }
    await emit(ctx, { type: 'update_requested', actor: 'Project Management', taskId: task.id, meetingId: task.meeting_id, stakeholder: author.id, evidence: `"${text}" ${progress.repeated ? 'repeats an earlier update' : 'gives no evidence of progress'}` });
    await send(ctx, { key: `${task.id}:update:${earlier.length + 1}`, type: 'clarification', action: 'send_request', to: author.id, taskId: task.id, meetingId: task.meeting_id, expected: 'Give a specific update', text: `Thanks. I need a little more about "${task.title}":\n${progress.ask.map((q) => `- ${q}`).join('\n')}` });
  }
  return triage.acknowledges || triage.resolves_dependency || triage.resumes_work || Boolean(triage.blocker);
}
