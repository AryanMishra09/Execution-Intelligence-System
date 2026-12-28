import { answerProposal, bookMeeting, cancelMeeting, proposalDeadline, proposeMeeting, requestMeeting, send, triageReply, when, withdrawMeeting } from '../communication/agent.ts';
import { answerRequest, askConsultation, askKnowledgeTransfer, askVerification, type RequestResult } from '../communication/contracts.ts';
import { answerMessage, askAboutTask, askWhoDecides, type AnswerDetails, waitsForAnswer } from '../communication/questions.ts';
import { answerEscalation, escalate, escalateAtOnce, planEscalation, type Matter } from '../communication/escalation.ts';
import { listen, startListening } from '../communication/moderation.ts';
import type { Decision } from '../documentation/agent.ts';
import { documentFor } from '../documentation/search.ts';
import { checkMerge, proposeForReview, reviewChange, saveChangeRecord, updateTaskDocument } from '../documentation/review.ts';
import { isConfidential } from '../../src/confidential.ts';
import { processTranscript, receiveTranscript } from '../meeting-intelligence/agent.ts';
import { saveRevision, saveWorkingDocument } from '../meeting-intelligence/working-document.ts';
import { dueAt, escalateAt, reminderDue, type Priority } from '../observability/agent.ts';
import { watch } from '../observability/watch.ts';
import { answerChange, askNewOwner, endOpenChange, OPEN, ownerChangedInPlatform, requestChange, type TaskChange } from '../project-management/change.ts';
import { proposeImprovement, type FeedbackExtras } from '../observability/feedback.ts';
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

/** The report can say that a requirement or a specification changes without naming the document. Then the library is searched for the one it belongs to. */
async function impactsOf(ctx: Context, report: any): Promise<Impact[]> {
  const KIND: Record<string, string> = { product_requirement: 'PRD-', technical_specification: 'SPEC-' };
  return Promise.all(realImpacts(report).map(async (d) => (KIND[d.destination] && !d.document ? { ...d, document: (await documentFor(ctx, d.change, KIND[d.destination]!)) ?? null } : d)));
}

/** What people and outside systems can tell the service. */
export type Input =
  | { kind: 'meeting_started'; user: string; meeting_id: string }
  | { kind: 'meeting_completed'; meeting_id: string }
  | { kind: 'transcript_available'; meeting_id: string }
  | { kind: 'transcript_delivered'; content: string; source_ref: string }
  | { kind: 'proposal_response'; user: string; response: 'accept' | 'reject'; text: string; proposal?: string; suggested?: string }
  | { kind: 'extraction_confirmed'; user: string; text: string; meeting_id: string; tasks: { action_id: string; details: TaskDetails }[]; rejected_decisions?: string[]; dismissed_actions?: string[]; questions?: { question: string; to: string }[] }
  | ({ kind: 'message_answered'; user: string; request: string; text: string } & AnswerDetails)
  | { kind: 'meeting_requested'; user: string; meeting_id: string; text: string; people: string[]; minutes?: number; date?: string }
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
  | { kind: 'dependency_scheduled'; user: string; task_id: string; date: string; text: string }
  | { kind: 'escalation_answered'; user: string; approval_id: string; accepted: boolean }
  | { kind: 'deletion_answered'; user: string; approval_id: string; accepted: boolean }
  | { kind: 'document_reviewed'; user: string; change_id: string; result: 'approved' | 'changes_requested'; text: string }
  | ({ kind: 'feedback_given'; user: string; meeting_id: string; expected: string; happened: string } & FeedbackExtras)
  | { kind: 'feedback_answered'; user: string; feedback_id: string; timestamp: string; missing: 'decision' | 'reason'; text: string; impact: string; frequency?: string }
  | { kind: 'revision_ready'; user: string; proposal_id: string; version: string }
  | { kind: 'improvement_decided'; user: string; proposal_id: string; version: string; accepted: boolean; accept_failed_checks?: boolean; text: string }
  | { kind: 'release_reversed'; user: string; proposal_id: string; text: string };

async function taskRow(ctx: Context, id: string) {
  const [task] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]);
  if (!task) throw new InputRefused(`Unknown task ${id}`);
  // The platform owns the status. If somebody changed it there, the copy follows. After a step of our own that stopped
  // half-way, the platform can also be ahead. That is not a person's change, and the step is done again. All attempts of a job
  // end within an hour. After that nobody repeats the step, so the platform counts again and the people hear about the change.
  const [ahead] = await ctx.db.outside('SELECT number, started_at > $3 AS fresh FROM platform_write WHERE task_id = $1 AND number > $2', [id, task.platform_write, addMinutes(ctx.clock.now(), -60)]);
  if (task.status !== 'draft' && !ahead?.fresh) {
    const seen = await ctx.ports.tasks.read(task.external_ref);
    const owned = seen.status;
    if (owned !== task.status && STATUSES.includes(owned)) {
      const what = `The status was changed in the task platform from ${task.status.replace('_', ' ')} to ${owned.replace('_', ' ')}`;
      // Submitting and accepting need the work and the reviewer, so nobody can set them by hand. Closing is possible once work was submitted.
      // If it was our own step that stopped after the review, the answer of the reviewer was not saved, so the task goes back to the review.
      if (OPEN.includes(task.status) ? OPEN.includes(owned) : owned === 'closed' && !(ahead && task.status !== 'accepted')) {
        await ctx.db.q('UPDATE task SET status = $2 WHERE id = $1', [id, owned]);
        await emit(ctx, { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', taskId: id, meetingId: task.meeting_id, from: task.status, to: owned, evidence: what });
        task.status = owned;
        if (owned === 'closed') { await releaseWaiting(ctx, task); await endOpenChange(ctx, task); }
      } else {
        await act(ctx, 'project-management', 'update_task_status', id, () => ctx.ports.tasks.update(task.external_ref, { status: task.status }));
        await emit(ctx, { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', taskId: id, meetingId: task.meeting_id, from: owned, to: task.status, evidence: `Not taken over. ${what}. ${task.details.dismissed ? 'The draft was closed as not needed' : 'This step needs submitted work and the answer of the reviewer'}` });
        const [{ n }] = (await ctx.db.q(`SELECT count(*)::int AS n FROM execution_event WHERE task_id = $1 AND type = 'status_synchronised'`, [id])) as [{ n: number }];
        const why = task.details.dismissed ? 'it was closed as not needed. Please create a new task if it is needed after all.' : `this step needs submitted work and the answer of ${userById(task.reviewer_id).name}. Please use the chat for it.`;
        for (const to of new Set([task.owner_id, technicalLead().id].filter(Boolean))) await send(ctx, { key: `${id}:status-kept:${owned}:${n}:${to}`, type: 'reporting', action: 'send_request', to, taskId: id, meetingId: task.meeting_id, expected: 'None', text: `${what}. I set "${task.title}" back, because ${why}` });
      }
    }
    if (ahead) await ctx.db.q('UPDATE task SET platform_write = $2 WHERE id = $1', [id, ahead.number]); // Compared, so the next change is a person's again.
    if (task.details.dismissed) return task;
    // A name that is not in the team, or that is the reviewer, is not taken over. The owner must stay a person who can do the work.
    const owner = seen.owner ? userByName(seen.owner)?.id : undefined;
    if (owner && owner !== task.owner_id && owner !== task.reviewer_id) {
      await ownerChangedInPlatform(ctx, task, owner);
      Object.assign(task, (await ctx.db.q('SELECT * FROM task WHERE id = $1', [id]))[0]);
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
/** A change that somebody made in the task platform is found within an hour, also if nobody writes about the task. */
async function lookAtPlatform(ctx: Context): Promise<void> {
  for (const { id } of await ctx.db.q(`SELECT id FROM task WHERE status NOT IN ('draft','closed') ORDER BY id`)) {
    await forTask(ctx, id, () => taskRow(ctx, id)).catch((error: Error) => { ctx.log(`${id} could not be compared with the task platform: ${error.message}`); }); // The next hour tries again.
  }
}
/** Work of one task happens one step at a time, and each step is saved completely or not at all. */
const forTask = <T>(ctx: Context, taskId: string, step: () => Promise<T>) => ctx.db.tx(step, `task:${taskId}`, true);
/** Changes from the task platform are saved first, for themselves. A step that is refused or has to wait does not undo them. */
const afterPlatform = async <T>(ctx: Context, taskId: string, step: () => Promise<T>) => { await forTask(ctx, taskId, () => taskRow(ctx, taskId)); return forTask(ctx, taskId, step); };

/** Tasks that waited for this one can continue. */
async function releaseWaiting(ctx: Context, task: any, outcome = 'is accepted'): Promise<void> {
  for (const d of await ctx.db.q('UPDATE dependency d SET resolved_at = $2 FROM task t WHERE d.needs_task_id = $1 AND d.resolved_at IS NULL AND t.id = d.task_id RETURNING d.task_id, d.description, t.status, t.owner_id, t.title, t.meeting_id', [task.id, ctx.clock.now()])) {
    await emit(ctx, { type: 'dependency_resolved', actor: 'Project Management', taskId: d.task_id, meetingId: d.meeting_id, stakeholder: d.owner_id, evidence: `${d.description.replace(/\.$/, '')}: "${task.title}" ${outcome}` });
    if (d.status === 'accepted') await closeIfComplete(ctx, d.task_id);
    else if (!['draft', 'closed'].includes(d.status)) await send(ctx, { key: `${d.task_id}:ready:${task.id}`, type: 'handoff', action: 'send_request', to: d.owner_id, taskId: d.task_id, meetingId: d.meeting_id, expected: 'Start the task', text: `"${task.title}" ${outcome}. You can continue with "${d.title}".` });
  }
}
/**
 * The reviewer accepted the work. The task closes only when nothing that belongs to it is open: no dependency, and no
 * document change of its meeting that still has to be proposed. Otherwise it stays accepted, and the lead is told what is missing.
 */
async function closeIfComplete(ctx: Context, taskId: string, finishedJob = ''): Promise<void> {
  const [task] = await ctx.db.q('SELECT * FROM task WHERE id = $1', [taskId]);
  if (task?.status !== 'accepted') return;
  const [approval] = await ctx.db.q(`SELECT id, decided_by FROM approval WHERE action = 'close_task' AND payload->>'target' = $1 AND decision = 'approved' ORDER BY decided_at DESC LIMIT 1`, [taskId]);
  if (!approval) return;
  const open = [
    ...(await ctx.db.q('SELECT description FROM dependency WHERE task_id = $1 AND resolved_at IS NULL ORDER BY id', [taskId])).map((d) => `Dependency: ${d.description}`),
    ...(await ctx.db.q(`SELECT payload->>'documentId' AS id FROM job WHERE type = 'propose_document' AND payload->>'meetingId' = $1 AND id <> $2 AND status IN ('ready','leased') ORDER BY id`, [task.meeting_id, finishedJob])).map((d) => `Document change not proposed yet: ${d.id}`),
  ];
  // Nobody forgets the open point after the acceptance: it gets a new time limit.
  for (const d of await ctx.db.q('SELECT id FROM dependency WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL', [taskId])) await enqueue(ctx, `dependency:${d.id}:accepted`, 'check_dependency', { dependencyId: d.id, taskId, accepted: true }, dueAt('resolution', task.priority as Priority, ctx.clock.now(), { context: task.details.context }));
  if (open.length) return send(ctx, { key: `${taskId}:still-open`, type: 'reporting', action: 'send_request', to: technicalLead().id, taskId, meetingId: task.meeting_id, expected: 'Settle the open points', text: `The work of "${task.title}" is accepted. I keep the task open until these points are settled:\n${open.map((o) => `- ${o}`).join('\n')}\nIf a dependency no longer matters, tell me that it is resolved.` });
  await setStatus(ctx, taskId, 'closed', { type: 'task_closed', actor: 'Project Management', source: 'fibery', evidence: `Work linked and accepted by ${userById(approval.decided_by).name}` }, { approvalId: approval.id });
  await ctx.db.q('UPDATE communication_event SET responded_at = $2 WHERE id = $1 AND responded_at IS NULL', [`COM-${taskId}:still-open`, ctx.clock.now()]);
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
  for (const person of received.people ?? []) await send(ctx, { key: `${received.meetingId}:private:${person}`, type: 'reporting', action: 'send_request', to: person, expected: 'None', text: 'A transcript of your one-to-one arrived. I did not read or keep it. If you agreed on something that others need to know, please write it down yourselves.' });
  if (received.status === 'changed') {
    await send(ctx, { key: `${received.meetingId}:changed:${received.transcriptId}`, type: 'clarification', action: 'escalate', to: technicalLead().id, meetingId: received.meetingId, expected: 'Decide whether the correction changes any task', text: `A different transcript arrived for ${received.meetingId}. I have not processed it, because tasks may already exist. Please check it.` });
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
    const unlinked = await linkDependencies(ctx, report.dependencies, firm as any);
    // Everything that needs a person goes to the lead in one message, also when nobody promised anything firmly.
    const impacts = await impactsOf(ctx, report);
    const loose = report.action_items.filter((a: any) => a.commitment !== 'firm');
    const lists: [string, string[]][] = [
      ['These actions have no owner or no firm promise, so I created no task. Who takes them?', loose.map((a: any) => `${a.action}${a.owner ? ` (${a.owner}, not certain)` : ''}`)],
      ['These questions are still open. Who decides? You can name a person for each one:', report.unresolved_questions.map((q: any) => q.description)],
      ['One thing waits for another here, but the meeting does not make clear which tasks. Please name it in the fields of the task:', unlinked.map((d) => `${d.description}${d.needed_from.length ? ` (needed from ${d.needed_from.join(', ')})` : ''}`)],
      ['Other documents may need a change. If no task covers it, I propose the text after you confirm:', impacts.filter((d) => hasDocument(d) && d.destination !== 'product_requirement').map((d) => `${d.document}: ${d.change}`)],
      ['These changes belong to no document that I can edit. I have not changed anything:', impacts.filter((d) => !hasDocument(d) && !NEW_KNOWLEDGE[d.destination]).map((d) => `${d.document ?? d.destination.replaceAll('_', ' ')}: ${d.change}`)],
      ['Suggestions for how we work. They go to the improvement backlog when you confirm:', impacts.filter((d) => NEW_KNOWLEDGE[d.destination] && !hasDocument(d)).map((d) => d.change)],
    ];
    const secret = await isConfidential(ctx, meetingId) ? '\nThis meeting is confidential. I save no copy in Drive and propose no document change from it. Please do not name anything secret in a task.' : '';
    const extra = secret + lists.filter(([, items]) => items.length).map(([title, items]) => `\n${title}\n${items.map((i) => `- ${i}`).join('\n')}`).join('');
    if (firm.length || report.decisions.length || loose.length) {
      await requestApproval(ctx, 'project-management', 'create_and_assign_task', meetingId, { covers: firm.map((a) => taskIdFor(a.id)) });
      await send(ctx, { key: `${meetingId}:confirm`, type: 'approval', action: 'send_request', to: technicalLead().id, meetingId, expected: 'Confirm or correct the extracted items', text: `${meetingId}: I found ${report.decisions.length} decision${report.decisions.length === 1 ? '' : 's'} and drafted ${firm.length} task${firm.length === 1 ? '' : 's'}. Please confirm them. Nothing is assigned until you do.${extra}` });
    } else if (extra !== secret) {
      // The suggestions and the open questions need an answer too, so there has to be something to confirm.
      await requestApproval(ctx, 'project-management', 'create_and_assign_task', meetingId, { covers: [] });
      await send(ctx, { key: `${meetingId}:confirm`, type: 'approval', action: 'send_request', to: technicalLead().id, meetingId, expected: 'Name an owner, or say that nothing is needed', text: `${meetingId}: I found no decision and no firm action.${extra}` });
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
  save_revision: ({ meetingId }) => saveRevision(ctx, meetingId),

  proposal_deadline: ({ target }) => proposalDeadline(ctx, target),
  book_meeting: ({ approvalId }) => bookMeeting(ctx, approvalId),
  cancel_meeting: ({ approvalId, permission }) => withdrawMeeting(ctx, approvalId, permission),
  escalate_further: ({ level, ...matter }) => afterPlatform(ctx, matter.taskId, async () => {
    const task = await taskRow(ctx, matter.taskId); // Somebody may have accepted the task in the platform.
    if (matter.kind === 'acknowledgement' && task.status === 'assigned' && await waitsForAnswer(ctx, task.id, task.owner_id)) throw new Later(addWorkingMinutes(ctx.clock.now(), 30));
    await escalate(ctx, matter as Matter, level);
  }),

  // Two separate jobs follow a confirmation. If one fails, it is retried and the other is not affected.
  async propose_document({ meetingId, documentId, change }) {
    const decisions = await confirmedDecisions(ctx, meetingId);
    // If the lead rejected every decision, there is nothing that a document could follow.
    const [some] = await ctx.db.q('SELECT 1 FROM decision WHERE id LIKE $1', [`${meetingId}-D%`]);
    if (decisions.length || !some) await proposeForReview(ctx, meetingId, documentId, change, decisions);
    for (const t of await ctx.db.q(`SELECT id FROM task WHERE meeting_id = $1 AND status = 'accepted'`, [meetingId])) await forTask(ctx, t.id, () => closeIfComplete(ctx, t.id, `document:${meetingId}:${documentId}`));
  },

  // A document step that finally failed must not keep an accepted task open for ever. The lead was told about the failure.
  close_if_complete: ({ taskId }) => forTask(ctx, taskId, () => closeIfComplete(ctx, taskId)),

  async assign_task({ taskId, details, approvalId, meetingId }, job) {
    const now = ctx.clock.now();
    const missing = [...missingFields(details, now), ...wrongFields(details, now)];
    if (missing.length) {
      return send(ctx, { key: `${job.id}:missing`, type: 'clarification', action: 'send_request', to: technicalLead().id, taskId, meetingId, expected: 'Fill in the fields', text: `"${details.title ?? taskId}" stays a draft. These fields are missing or have a wrong value: ${missing.join(', ')}.` });
    }
    const decisions = await confirmedDecisions(ctx, meetingId);
    if (!(await assignTask(ctx, taskId, details, approvalId, decisions.map((d) => d.id)))) return;
    await send(ctx, { key: `${taskId}:assigned`, type: 'delegation', action: 'send_request', to: details.owner, askedBy: technicalLead().id, taskId, meetingId, responseDue: dueAt('acknowledgement', details.priority, now, { context: details.context }), expected: 'Accept the task', text: `New task from ${meetingId}: "${details.title}", due ${when(new Date(details.due))}. ${userById(details.reviewer).name} reviews it. Please accept it or say what is missing.` });
    await enqueue(ctx, `ack:${taskId}:0`, 'check_acknowledgement', { taskId, assignedAt: (await lastAssignment(ctx, taskId)) ?? now, level: 0 }, dueAt('acknowledgement', details.priority, now, { context: details.context }));
    await enqueue(ctx, `due:${taskId}`, 'check_due_date', { taskId }, new Date(details.due));
  },

  // Replies about one task are read in the order in which they arrived. A later one waits while an earlier one is tried again.
  async read_reply({ taskId, user, text, number, at }) {
    const [earlier] = await ctx.db.q(`SELECT run_after FROM job WHERE type = 'read_reply' AND payload->>'taskId' = $1 AND (payload->>'number')::bigint < $2 AND status IN ('ready','leased') ORDER BY run_after DESC LIMIT 1`, [taskId, number]);
    if (earlier) throw new Later(addMinutes(new Date(Math.max(earlier.run_after.getTime(), ctx.clock.now().getTime())), 1));
    const read = await triageReply(ctx, await forTask(ctx, taskId, () => taskRow(ctx, taskId)), userById(user), text);
    await forTask(ctx, taskId, async () => {
      const open = await openTo(ctx, user, taskId, ['delegation', 'reporting', 'escalation', 'clarification', 'handoff', 'approval'], new Date(at));
      // "OK?" does not answer a question, so it does not stop the clock.
      if (await applyReply(ctx, await taskRow(ctx, taskId), userById(user), text, read, new Date(at))) await markAnswered(ctx, open, new Date(at));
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
    const [scope] = blocker ? [] : await ctx.db.q(`SELECT 1 FROM execution_event WHERE task_id = $1 AND type = 'task_changed' AND evidence LIKE 'Scope%'`, [taskId]);
    const people = [...new Set([task.owner_id, technicalLead().id, ...(blocker?.owner_id ? [blocker.owner_id] : [])])];
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId, meetingId: task.meeting_id, stakeholder: blocker?.owner_id ?? task.owner_id, evidence: blocker ? `Overdue because of a dependency: ${blocker.description}. This delay does not belong to the task owner.` : `Overdue: the due date has passed and no work was submitted${scope ? '. The scope changed after the assignment, so this is counted separately' : ''}` });
    for (const person of people) {
      await send(ctx, { key: `${taskId}:overdue:${round}:${task.due_at.getTime()}:${person}`, type: 'escalation', action: 'send_reminder', to: person, taskId, meetingId: task.meeting_id, expected: 'Submit the work or propose a new date', text: `"${task.title}" was due ${when(task.due_at)} and has no submitted work.${blocker ? ` It is waiting for: ${blocker.description}.` : scope ? ' Its scope changed after the assignment, so the old date may no longer fit.' : ''} Please submit it or propose a new date.` });
    }
    const matter: Matter = { kind: 'overdue', id: taskId, taskId, mark: `${task.due_at.getTime()}:${submitted}` };
    await escalateAtOnce(ctx, matter, task.details.context);
    await planEscalation(ctx, matter, 2, { priority: task.priority, context: task.details.context });
  }),

  check_acknowledgement: ({ taskId, assignedAt, level, owner: asked }) => afterPlatform(ctx, taskId, async () => {
    const task = await taskRow(ctx, taskId);
    // After a change of owner only the check for the new owner counts.
    if (task.status !== 'assigned' || (await lastAssignment(ctx, taskId))! > new Date(assignedAt)) return;
    // The owner asked something first. Until the answer is there, the silence is not theirs.
    if (await waitsForAnswer(ctx, taskId, task.owner_id)) throw new Later(addWorkingMinutes(ctx.clock.now(), 30));
    const suffix = asked ? `:${asked}:${new Date(assignedAt).getTime()}` : ''; // The same person can get a task twice.
    const now = ctx.clock.now();
    const waited = workingMinutesBetween(new Date(assignedAt), now);
    const owner = userById(task.owner_id);
    const matter: Matter = { kind: 'acknowledgement', id: taskId, taskId, mark: new Date(assignedAt).toISOString() };
    if (level === 0) {
      await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId, meetingId: task.meeting_id, stakeholder: owner.id, evidence: `Acknowledgement: ${waited} minutes without a reply. The limit for a ${task.priority} task is reached.` });
      await send(ctx, { key: `${taskId}:reminder${suffix}`, type: 'delegation', action: 'send_reminder', to: owner.id, responseDue: reminderDue('acknowledgement', task.priority, now, 'delegation', task.details.context, owner.id === technicalLead().id ? 2 : 1), taskId, meetingId: task.meeting_id, expected: 'Accept the task or name a blocker', text: `Reminder: "${task.title}" is waiting for you. It comes from ${task.meeting_id} and is due ${when(task.due_at)}. Can you take it, or is something blocking you?` });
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

  check_dependency: ({ dependencyId, taskId, accepted = false }) => forTask(ctx, taskId, async () => {
    const [d] = await ctx.db.q('SELECT d.*, t.title, t.meeting_id, t.priority, t.details->>\'context\' AS context, t.owner_id AS task_owner, t.status AS task_status FROM dependency d JOIN task t ON t.id = d.task_id WHERE d.id = $1', [dependencyId]);
    if (d?.expected_at > ctx.clock.now()) return; // A date was promised. That date has its own check.
    if (!d || d.resolved_at || ['submitted', 'in_validation', 'closed'].includes(d.task_status)) return;
    if (d.task_status === 'accepted' && !accepted && !d.expected_at) return; // The acceptance started its own time limit.
    const mark = `${d.expected_at ? `:${d.expected_at.getTime()}` : ''}${accepted ? ':accepted' : ''}`;
    await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', taskId: d.task_id, meetingId: d.meeting_id, stakeholder: d.owner_id, evidence: `Resolution: "${d.description}" is still open${d.expected_at ? ', and the promised date has passed' : ''}. This delay belongs to the dependency, not to the task owner.` });
    const holder = d.owner_id ?? technicalLead().id;
    await send(ctx, { key: `${dependencyId}:overdue${mark}`, type: 'escalation', action: 'escalate', to: holder, responseDue: reminderDue('resolution', d.priority, ctx.clock.now(), 'escalation', d.context, holder === technicalLead().id ? 2 : 1), taskId: d.task_id, meetingId: d.meeting_id, expected: 'Resolve it or give a date', text: `"${d.title}" is still waiting for: ${d.description}. Please resolve it or give a date.` });
    await send(ctx, { key: `${dependencyId}:overdue${mark}:owner`, type: 'reporting', action: 'notify_dependency_owner', to: d.task_owner, taskId: d.task_id, meetingId: d.meeting_id, expected: 'None', text: `Still open: ${d.description}. ${userById(holder).name} has been asked again. This delay is recorded as a dependency, not against you.` });
    const matter: Matter = { kind: 'resolution', id: dependencyId, taskId: d.task_id, ...(mark ? { mark: mark.slice(1) } : {}) };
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
    await send(ctx, { key: `${handoffId}:reminder`, type: 'handoff', action: 'send_reminder', to: h.to_user_id, responseDue: reminderDue('handoff', h.priority, ctx.clock.now(), 'handoff', h.context, 1), taskId: h.task_id, meetingId: h.meeting_id, expected: 'Accept the handoff or say what is missing', text: `"${h.title}" is waiting for you. ${userById(h.from_user_id).name} stays the owner until you accept.` });
    await escalateAtOnce(ctx, { kind: 'handoff', id: handoffId, taskId }, h.context);
  }),

  listen: ({ meetingId, round }) => listen(ctx, meetingId, round),
  async watch() { await lookAtPlatform(ctx); await watch(ctx); },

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
    await send(ctx, { key: `${deliverableId}:reminder`, type: 'approval', action: 'send_reminder', to: task.reviewer_id, responseDue: reminderDue('validation', task.priority, ctx.clock.now(), 'approval', task.details.context, task.reviewer_id === technicalLead().id ? 2 : 1), taskId, meetingId: task.meeting_id, expected: 'Accept the work or say what is missing', text: `"${task.title}" is waiting for your review.` });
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
  if (final && job.type === 'propose_document') for (const t of await ctx.db.q(`SELECT id FROM task WHERE meeting_id = $1 AND status = 'accepted'`, [meetingId])) await enqueue(ctx, `close:${t.id}:${job.id}`, 'close_if_complete', { taskId: t.id, meetingId });
  if (final) await send(ctx, { key: `${job.id}:stopped`, type: 'escalation', action: 'escalate', to: technicalLead().id, expected: 'Decide how to continue', text: `The step "${job.type}" stopped after ${job.attempts} attempt(s): ${error.message}` });
}

/** Which messages an answer closes. A question of a person is closed only by a written answer to it. Response latency is measured from this. An answer to a proposal closes its own message in `answerProposal`. */
const ANSWERS: Partial<Record<Input['kind'], string[]>> = {
  task_acknowledged: ['delegation'], change_requested: ['escalation'], change_answered: ['approval'], deliverable_submitted: ['delegation', 'reporting', 'escalation', 'knowledge_transfer'], validation_result: ['approval'], handoff_started: ['handoff'], handoff_answered: ['handoff', 'delegation'], dependency_scheduled: ['escalation', 'clarification'],
};
const openWhere = async (ctx: Context, where: string, params: unknown[]) => (await ctx.db.q(`SELECT id FROM communication_event WHERE responded_at IS NULL AND expected_outcome <> 'None' AND NOT starts_with(id, 'COM-question:') AND ${where}`, params)).map((r) => r.id as string);
const openTo = (ctx: Context, user: string, taskId: string, types: string[], until: Date) => openWhere(ctx, 'responder_id = $1 AND task_id = $2 AND type = ANY($3) AND sent_at <= $4', [user, taskId, types, until]);
const markAnswered = (ctx: Context, ids: string[], at: Date) => ctx.db.q('UPDATE communication_event SET responded_at = $1 WHERE id = ANY($2) AND responded_at IS NULL', [at, ids]);

/** Read before the input is applied, so that a message sent because of the answer stays open. A chat reply is judged after it was read. */
async function openRequests(ctx: Context, input: Input): Promise<string[]> {
  if (input.kind === 'extraction_confirmed') return openWhere(ctx, `(id = $1 OR (type = 'clarification' AND responder_id = $2 AND task_id = ANY($3)))`, [`COM-${input.meeting_id}:confirm`, input.user, input.tasks.map((t) => taskIdFor(t.action_id))]);
  if (input.kind === 'deletion_answered' || input.kind === 'escalation_answered') return openWhere(ctx, 'id = $1', [`COM-${input.approval_id}:ask`]);
  if (input.kind === 'document_reviewed') return openWhere(ctx, `responder_id = $2 AND (starts_with(id, $3) OR id = $4 OR id = (SELECT 'COM-' || meeting_id || ':' || document_id || ':review' FROM document_change WHERE id = $1))`, [input.change_id, input.user, `COM-${input.change_id}:again:`, `COM-${input.change_id}:unapproved`]);
  if (input.kind === 'feedback_answered') return openWhere(ctx, 'id = $1', [`COM-${input.feedback_id}:questions`]);
  if (input.kind === 'revision_ready') return openWhere(ctx, `(id = $1 OR (starts_with(id, $2) AND expected_outcome LIKE 'Write another version%'))`, [`COM-${input.proposal_id}:revise`, `COM-${input.proposal_id}:`]);
  if (input.kind === 'improvement_decided') return openWhere(ctx, 'starts_with(id, $1)', [`COM-${input.proposal_id}:${input.version}:tested:`]);
  // Submitted work answers "Can you continue?" and "Give a specific update" as well.
  if (input.kind === 'deliverable_submitted') return openWhere(ctx, `responder_id = $1 AND task_id = $2 AND (type = ANY($3) OR expected_outcome IN ('Continue the task', 'Give a specific update'))`, [input.user, input.task_id, ANSWERS.deliverable_submitted]);
  const types = ANSWERS[input.kind];
  return types && 'task_id' in input ? openTo(ctx, input.user, input.task_id, types, ctx.clock.now()) : [];
}

/** An answer names only the request. Its task counts too, because the answer becomes a note on it. */
async function taskOf(ctx: Context, input: Input): Promise<{ taskId?: string; meetingId?: string }> {
  const about = input.kind === 'request_answered' || input.kind === 'message_answered' ? (await ctx.db.q('SELECT task_id, meeting_id FROM communication_event WHERE id = $1', [input.request]))[0] : undefined;
  const matter = input.kind === 'escalation_answered' ? (await ctx.db.q(`SELECT payload->'matter'->>'taskId' AS id FROM approval WHERE id = $1`, [input.approval_id]))[0]?.id : undefined;
  return { taskId: matter ?? about?.task_id ?? ('task_id' in input ? input.task_id : undefined), meetingId: about?.meeting_id ?? undefined };
}
/** Saves the changes that were made in the task platform, before a message about the task is handled. Call it outside a transaction. Otherwise a refused message undoes them, and people hear about them twice. */
export async function comparePlatform(ctx: Context, input: Input): Promise<void> {
  const { taskId } = await taskOf(ctx, input);
  if (taskId) await forTask(ctx, taskId, () => taskRow(ctx, taskId));
}

/** One message from outside. Everything it changes is saved together. If a step fails, nothing is saved and the sender can try again. */
export async function handleInput(ctx: Context, input: Input): Promise<void> {
  const safe = redactAll(input); // Credentials in any message are removed before they are stored or sent to the model.
  if (!ctx.db.inTransaction) await comparePlatform(ctx, safe);
  const { taskId, meetingId } = await taskOf(ctx, safe);
  const subject = taskId ? `task:${taskId}` : meetingId ? `meeting:${meetingId}` : 'meeting_id' in safe ? `meeting:${safe.meeting_id}` : 'change_id' in safe ? `document:${safe.change_id}` : 'feedback_id' in safe || 'proposal_id' in safe ? 'improvement' : undefined;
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
      const existing = await ctx.db.q('SELECT a.id, a.owner_id AS heard, a.dismissed_at, t.id AS task_id, t.title, t.status FROM action_item a JOIN task t ON t.action_item_id = a.id WHERE t.meeting_id = $1', [input.meeting_id]);
      const known = existing.map((a) => a.id);
      const dropped = existing.filter((a) => a.status === 'draft' && input.dismissed_actions?.includes(a.id));
      const gone = existing.find((a) => a.dismissed_at && input.tasks.some((t) => t.action_id === a.id));
      if (gone) throw new InputRefused(`"${gone.title}" was closed as not needed. Please create a new task for it`);
      // An action without a firm promise has no draft yet. It gets one when the lead names an owner.
      const loose = (await ctx.db.q(`SELECT a.* FROM action_item a JOIN transcript_report r ON r.id = a.report_id JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1 AND a.commitment <> 'firm'`, [input.meeting_id])).filter((a) => !known.includes(a.id));
      const unknown = [...input.tasks.map((t) => t.action_id).filter((a) => !known.includes(a)), ...(input.dismissed_actions ?? [])].filter((a) => !loose.some((l) => l.id === a) && !dropped.some((d) => d.id === a));
      if (unknown.length) throw new InputRefused(`${input.meeting_id} has no open action ${unknown.join(', ')}`);
      const taken = loose.filter((a) => input.tasks.some((t) => t.action_id === a.id));
      if (input.tasks.some((t) => input.dismissed_actions?.includes(t.action_id))) throw new InputRefused('An action cannot be assigned and dismissed at the same time');
      const rejected = input.rejected_decisions ?? [];
      const open = (await ctx.db.q(`SELECT id FROM decision WHERE id LIKE $1 AND knowledge_state IN ('proposed','reviewed')`, [`${input.meeting_id}-D%`])).map((d) => d.id);
      if (rejected.some((d) => !open.includes(d))) throw new InputRefused(`${input.meeting_id} has no open decision ${rejected.filter((d) => !open.includes(d)).join(', ')}`);
      const [written] = await ctx.db.q(`SELECT c.document_id, c.pull_request_url FROM document_change c, jsonb_array_elements(c.proposal->'edits') e WHERE c.meeting_id = $1 AND c.state IN ('proposed','approved','merged') AND e->'decision_ids' ?| $2 LIMIT 1`, [input.meeting_id, rejected]);
      if (written) throw new InputRefused(`A decision that you reject is already in the proposed change of ${written.document_id}. Please close ${written.pull_request_url} first, then reject the decision`);
      for (const a of taken) await draftTask(ctx, a as any, input.meeting_id);
      await ctx.db.q('UPDATE action_item SET dismissed_at = NULL WHERE id = ANY($1)', [taken.map((a) => a.id)]);
      if (taken.length) await ctx.db.q(`UPDATE approval SET payload = jsonb_set(payload, '{covers}', coalesce(payload->'covers', '[]') || $2::jsonb) WHERE id = $1`, [approvalId, JSON.stringify(taken.map((a) => taskIdFor(a.id)))]);
      await ctx.db.q('UPDATE action_item SET dismissed_at = $2 WHERE id = ANY($1) AND dismissed_at IS NULL', [input.dismissed_actions ?? [], now]);
      await ctx.db.q(`UPDATE decision SET knowledge_state = 'rejected' WHERE id = ANY($1)`, [rejected]);
      // Work that was assigned earlier no longer names the rejected decision, and its owner hears about it.
      for (const t of await ctx.db.q(`UPDATE task SET details = jsonb_set(details, '{decision_ids}', (details->'decision_ids') - $2::text[]), decision_id = CASE WHEN decision_id = ANY($2) THEN ((details->'decision_ids') - $2::text[])->>0 ELSE decision_id END WHERE meeting_id = $1 AND details->'decision_ids' ?| $2 RETURNING *`, [input.meeting_id, rejected])) {
        await act(ctx, 'project-management', 'update_task_status', t.id, async () => ctx.ports.tasks.update(t.external_ref, await platformFields(ctx, t)));
        if (!['draft', 'closed'].includes(t.status)) await send(ctx, { key: `${t.id}:decision-rejected:${now.getTime()}`, type: 'clarification', action: 'send_request', to: t.owner_id, askedBy: input.user, taskId: t.id, meetingId: input.meeting_id, expected: 'Say whether your task needs a change', text: `${userById(input.user).name} rejected a decision behind "${t.title}" (${rejected.join(', ')}). Does your task need a change?` });
      }
      await emit(ctx, { type: 'extraction_confirmed', actor: userById(input.user).name, source: 'chat', meetingId: input.meeting_id, evidence: `"${input.text}"${rejected.length ? ` Rejected: ${rejected.join(', ')}` : ''}${input.dismissed_actions?.length ? ` Not needed: ${input.dismissed_actions.join(', ')}` : ''}` });
      await decide(ctx, approvalId, userById(input.user), 'approved', 'create_and_assign_task');
      for (const d of dropped) {
        const closing = await requestApproval(ctx, 'project-management', 'close_task', d.task_id);
        await decide(ctx, closing, userById(input.user), 'approved', 'close_task');
        await ctx.db.q(`UPDATE task SET details = details || jsonb_build_object('dismissed', $2::text) WHERE id = $1`, [d.task_id, input.text]);
        await setStatus(ctx, d.task_id, 'closed', { type: 'task_closed', actor: 'Project Management', source: 'fibery', evidence: `Not needed as a task. ${userById(input.user).name}: "${input.text}"` }, { approvalId: closing });
        await releaseWaiting(ctx, { id: d.task_id, title: d.title }, 'is not needed as a task');
      }
      if (input.questions?.length) await askWhoDecides(ctx, input.meeting_id, input.user, input.questions);
      await learnFromCorrections(ctx, input.meeting_id, rejected, input.tasks.flatMap((t) => { const heard = [...existing, ...loose.map((l) => ({ id: l.id, heard: l.owner_id }))].find((a) => a.id === t.action_id)?.heard; return heard && t.details.owner && t.details.owner !== heard ? [t.action_id] : []; }));
      await ctx.db.q(`UPDATE decision SET knowledge_state = 'reviewed' WHERE id LIKE $1 AND knowledge_state = 'proposed'`, [`${input.meeting_id}-D%`]);
      const [stored] = await ctx.db.q('SELECT r.body FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [input.meeting_id]);
      const all = await impactsOf(ctx, stored!.body);
      // Tasks of this message, of earlier messages about this meeting, and other open work.
      const writers = [...input.tasks.map((t) => t.details), ...(await ctx.db.q(`SELECT payload->'details' AS details FROM job WHERE type = 'assign_task' AND payload->>'meetingId' = $1 UNION ALL SELECT details FROM task WHERE status NOT IN ('draft','accepted','closed')`, [input.meeting_id])).map((r) => r.details as TaskDetails)];
      const impacts = all.filter((d) => hasDocument(d) && (d.destination === 'product_requirement' || !writers.some((t) => isWrittenBy(t, d.document!))));
      const secret = await isConfidential(ctx, input.meeting_id);
      if (!secret) for (const [i, d] of all.filter((x) => NEW_KNOWLEDGE[x.destination] && !hasDocument(x)).entries()) await proposeImprovement(ctx, `IMP-${input.meeting_id}-${d.destination.replaceAll('_', '-')}-${i + 1}`, NEW_KNOWLEDGE[d.destination]!, `${d.change} (from ${input.meeting_id})`, input.meeting_id);
      // A pull request and the backlog can be read by more people than the meeting had.
      if (!secret) for (const id of new Set<string>(impacts.map((d) => d.document!))) {
        await enqueue(ctx, `document:${input.meeting_id}:${id}`, 'propose_document', { meetingId: input.meeting_id, documentId: id, change: impacts.filter((d) => d.document === id).map((d) => d.change).join('\n') });
      }
      // The number lets the lead send the details again after filling in a missing field.
      for (const { action_id, details } of input.tasks) {
        await enqueue(ctx, `task:${action_id}:${now.getTime()}`, 'assign_task', { taskId: taskIdFor(action_id), details, approvalId, meetingId: input.meeting_id });
      }
      await enqueue(ctx, `revision:${input.meeting_id}:${now.getTime()}`, 'save_revision', { meetingId: input.meeting_id });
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
      await send(ctx, { key: `${id}:review`, type: 'approval', action: 'send_request', to: task.reviewer_id, askedBy: input.user, taskId: task.id, meetingId: task.meeting_id, responseDue: dueAt('validation', task.priority, now, { context: task.details.context }), expected: 'Accept the work or say what is missing', text: `${userById(input.user).name} submitted ${input.document} for "${task.title}".${evidence ? ` Tests: "${evidence}"` : ''} Please check:\n${task.details.acceptance_criteria.map((c: string) => `- ${c}`).join('\n')}` });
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
      await send(ctx, { key: `${id}:request`, type: 'handoff', action: 'send_request', to: input.to, askedBy: input.user, taskId: task.id, meetingId: task.meeting_id, responseDue: due, expected: 'Accept the handoff or say what is missing', text: `${userById(input.user).name} wants to hand over "${task.title}" to you.\n${Object.entries(input.package).map(([k, v]) => `- ${k.replaceAll('_', ' ')}: ${v}`).join('\n')}\nPlease accept it or say what is missing.` });
      return enqueue(ctx, `handoff:${id}`, 'check_handoff', { handoffId: id, taskId: task.id }, due);
    }

    case 'handoff_answered': {
      const task = await taskRow(ctx, input.task_id);
      // The receiver is already the owner, for example because the lead decided it in the meantime. Then the answer accepts the task.
      if (input.accepted && task.owner_id === input.user && task.status === 'assigned') return void (await setStatus(ctx, task.id, 'acknowledged', { type: 'task_acknowledged', actor: userById(input.user).name, source: 'chat', evidence: `"${input.text}"` }));
      const answered = await answerHandoff(ctx, task.id, input.user, input.accepted, input.text, (id) => userById(id).name);
      if (input.accepted) {
        const [h] = await ctx.db.q('SELECT * FROM handoff WHERE task_id = $1 AND to_user_id = $2 AND accepted_at IS NOT NULL ORDER BY accepted_at DESC LIMIT 1', [task.id, input.user]);
        await askKnowledgeTransfer(ctx, task, h as any);
      }
      return send(ctx, { key: `${task.id}:handoff:${input.user}:${now.getTime()}`, type: 'handoff', action: 'send_request', to: answered.from, taskId: task.id, meetingId: task.meeting_id, expected: input.accepted ? 'None' : 'Add what is missing and send the handoff again', text: `${userById(input.user).name} ${input.accepted ? 'accepted' : 'did not accept'} "${task.title}": "${input.text}"${input.accepted ? '' : ' You are still the owner. What would have made this handoff easier? One sentence is enough.'}` });
    }

    case 'dependency_scheduled': {
      const task = await taskRow(ctx, input.task_id);
      const date = new Date(input.date);
      if (!/T.*(Z|[+-]\d\d:\d\d)$/.test(input.date) || !(date > now)) throw new InputRefused('The date needs a time zone and must be in the future');
      const moved = await ctx.db.q('UPDATE dependency SET expected_at = $2 WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL AND (owner_id = $3 OR $3 = $4) RETURNING id, description', [task.id, date, input.user, technicalLead().id]);
      if (!moved.length) throw new InputRefused(`${task.id} has no open dependency that ${userById(input.user).name} has to resolve`);
      for (const d of moved) {
        await emit(ctx, { type: 'dependency_scheduled', actor: userById(input.user).name, source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: task.owner_id, evidence: `${d.description}: expected ${when(date)}. "${input.text}"` });
        const risk = date > task.due_at ? ` That is after the due date of the task (${when(task.due_at)}), so please ask for a new date if you need one.` : '';
        await send(ctx, { key: `${d.id}:date:${date.getTime()}`, type: 'reporting', action: 'notify_dependency_owner', to: task.owner_id, askedBy: input.user, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: `${userById(input.user).name} expects to resolve "${d.description}" by ${when(date)}: "${input.text}"${risk}` });
        await enqueue(ctx, `dependency:${d.id}:${date.getTime()}`, 'check_dependency', { dependencyId: d.id, taskId: task.id }, addMinutes(date, 1));
      }
      return;
    }
    case 'escalation_answered': return answerEscalation(ctx, input.user, input.approval_id, input.accepted);

    case 'deletion_answered': {
      mustBe(input.user, userByRole('Product Manager').id, 'approve a deletion');
      if (!(await decide(ctx, input.approval_id, userById(input.user), input.accepted ? 'approved' : 'rejected', 'delete_stored_data'))) throw new InputRefused(`${input.approval_id} is not an open request to delete data`);
      if (input.accepted) await deleteApproved(ctx, input.approval_id);
      return;
    }

    case 'meeting_cancelled': return cancelMeeting(ctx, userById(input.user), input.proposal, input.text, input.reschedule, input.suggested);
    case 'message_answered': return answerMessage(ctx, userById(input.user).id, input.request, input.text, input);
    case 'meeting_requested': return requestMeeting(ctx, userById(input.user), input.meeting_id, input.text, input.people, input.minutes, input.date);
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
    case 'feedback_given': return receiveFeedback(ctx, input.user, input.meeting_id, input.expected, input.happened, input);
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
        const [last] = await ctx.db.q('SELECT count(*)::int AS n, (array_agg(submitted_by ORDER BY submitted_at DESC, id DESC))[1] AS by FROM deliverable WHERE task_id = $1', [task.id]);
        const taken = last!.by !== task.owner_id; // The owner was changed in the task platform during the review.
        if (taken) {
          await setStatus(ctx, task.id, 'assigned', { type: 'status_synchronised', actor: 'Project Management', source: 'fibery', stakeholder: task.owner_id, evidence: 'The owner changed during the review and has to accept the rework' });
          await askNewOwner(ctx, task, task.owner_id, `"${task.title}" was given to you in the task platform during its review. The review found open points, so there is work left.`, `Owner: ${userById(last!.by).name} to ${userById(task.owner_id).name}. The rework needs an acceptance`);
        }
        await send(ctx, { key: `${task.id}:failed:${last!.n}`, type: 'reporting', action: 'send_request', to: task.owner_id, taskId: task.id, meetingId: task.meeting_id, expected: 'Correct the work and submit it again', text: `${reviewer.name} checked "${task.title}" and it needs more work: "${input.text}"` });
        if ((await ctx.db.q(`SELECT count(*)::int AS n FROM validation v JOIN deliverable d ON d.id = v.deliverable_id WHERE d.task_id = $1 AND v.result = 'failed'`, [task.id]))[0]!.n === 2) await askConsultation(ctx, task, input.text);
        // The first due date may have passed during the review, so the rework gets its own check.
        return enqueue(ctx, `due:${task.id}:${last!.n}`, 'check_due_date', { taskId: task.id, round: last!.n }, new Date(Math.max(task.due_at.getTime(), addWorkingMinutes(now, 540).getTime())));
      }
      await setStatus(ctx, task.id, 'accepted', { type: 'task_accepted', actor: reviewer.name, source: 'chat', evidence: `"${input.text}"` }, { fields: await platformFields(ctx, task) });
      const approvalId = await requestApproval(ctx, 'project-management', 'close_task', task.id);
      await decide(ctx, approvalId, reviewer, 'approved', 'close_task');
      await endOpenChange(ctx, task);
      await closeIfComplete(ctx, task.id);
      await releaseWaiting(ctx, task);
      const [last] = await ctx.db.q('SELECT url FROM deliverable WHERE task_id = $1 ORDER BY submitted_at DESC, id DESC LIMIT 1', [task.id]);
      if (task.category === 'engineering') await askVerification(ctx, task, last!.url);
    }
  }
}

/** Polite words answer nothing. "Yes" and "no" do. */
const COURTESY = /^(\W*\b(ok|okay|thanks|thank you|noted|got it|sure|all|everyone)\b)+\W*$/i;
/** "I will check" promises an answer, and is none. */
const PROMISE = /\b(let me|i will|i'll|i’ll|we will|we'll|we’ll)\s+(first\s+)?(check|look|ask|find out|think|see|tell|let you know|get back|come back|answer|reply)\b|\b(one|a|just a) (moment|minute|second)\b|\b(talk|speak|discuss)\b.*\b(later|tomorrow)\b/i;
/** "OK?" asks nothing. A sentence with a question mark does, unless it also reports work or a date. */
const isQuestion = (text: string) => /\?/.test(text) && (text.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 4 && !evaluateProgress(text, []).useful;

/**
 * A correction of a report is a free lesson. The lead is asked for one sentence about it. If the same kind of correction
 * was needed after two meetings, the improvement backlog gets an entry.
 */
async function learnFromCorrections(ctx: Context, meetingId: string, decisions: string[], owners: string[]): Promise<void> {
  if (!decisions.length && !owners.length) return;
  const now = ctx.clock.now();
  const what = [...(decisions.length ? [`rejected ${decisions.join(', ')}`] : []), ...(owners.length ? [`changed the owner of ${owners.join(', ')}`] : [])].join(' and ');
  await send(ctx, { key: `${meetingId}:correction:${now.getTime()}`, type: 'reporting', action: 'send_request', to: technicalLead().id, meetingId, expected: 'None', text: `You ${what} in ${meetingId}. If I misunderstood the meeting, one sentence as feedback about ${meetingId} helps: what should the report have said?` });
  const kinds: [string, string[], string, string][] = [
    ['rejected-decisions', decisions, 'The lead rejected extracted decisions', `SELECT DISTINCT t.meeting_id FROM decision d JOIN transcript_report r ON r.id = d.report_id JOIN transcript t ON t.id = r.transcript_id WHERE d.knowledge_state = 'rejected'`],
    ['changed-owners', owners, 'The lead named another owner than the report', `SELECT DISTINCT meeting_id FROM (SELECT t.meeting_id FROM task t JOIN action_item a ON a.id = t.action_item_id WHERE t.status <> 'draft' AND a.owner_id IS NOT NULL AND t.details ? 'owner' AND t.details->>'owner' <> a.owner_id) m`],
  ];
  for (const [id, items, text, sql] of kinds) {
    if (!items.length) continue;
    const meetings = [...new Set([...(await ctx.db.q(sql)).map((m) => m.meeting_id as string), meetingId])].sort(); // The new owner of this meeting is assigned a moment later.
    if (meetings.length >= 2) await proposeImprovement(ctx, `IMP-repeated-${id}`, 'skill', `${text} after more than one meeting: ${meetings.join(', ')}. The extraction may misread the same thing again.`, meetingId);
  }
}

/** The model has read the reply. The code decides whether this person may cause that change. Returns whether the reply said anything. */
async function applyReply(ctx: Context, task: any, author: User, text: string, { triage, model, prompt }: Awaited<ReturnType<typeof triageReply>>, at: Date): Promise<boolean> {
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
      await send(ctx, { key: `${id}:notify:${person}`, type: 'escalation', action: 'notify_dependency_owner', to: person, askedBy: author.id, taskId: task.id, meetingId: task.meeting_id, expected: person === holder.id ? 'Resolve the dependency' : 'None', text: `${author.name} cannot finish "${task.title}" (due ${when(task.due_at)}): ${triage.blocker.description}. ${person === holder.id ? 'You can resolve this. Please reply when it is done.' : `${holder.name} has been asked.`}` });
    }
    await emit(ctx, { type: 'dependency_owner_notified', actor: 'Communication', source: 'chat', taskId: task.id, meetingId: task.meeting_id, stakeholder: holder.id, evidence: `${triage.blocker.description}. Told ${people.map((p) => userById(p).name).join(' and ')}` });
    await escalateAtOnce(ctx, { kind: 'resolution', id, taskId: task.id }, task.details.context);
    await enqueue(ctx, `dependency:${id}`, 'check_dependency', { dependencyId: id, taskId: task.id }, dueAt('resolution', task.priority as Priority, now, { context: task.details.context }));
    return true;
  }

  if (triage.resolves_dependency) {
    const resolved = await ctx.db.q('UPDATE dependency SET resolved_at = $2 WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL AND (owner_id = $3 OR $3 = $4) RETURNING *', [task.id, now, userId, technicalLead().id]);
    const done = ['submitted', 'in_validation', 'accepted', 'closed'].includes(task.status); // Then nobody has to continue.
    for (const d of resolved) {
      await emit(ctx, { type: 'dependency_resolved', ...quoted, taskId: task.id, meetingId: task.meeting_id, stakeholder: task.owner_id });
      await send(ctx, { key: `${d.id}:resolved`, type: 'clarification', action: 'notify_dependency_owner', to: task.owner_id, taskId: task.id, meetingId: task.meeting_id, expected: done ? 'None' : 'Continue the task', text: `${author.name} says: "${text}" ${done ? `This was open for "${task.title}". You do not need to do anything.` : `Can you continue with "${task.title}"?`}` });
    }
    await closeIfComplete(ctx, task.id);
  }

  if (isOwner && triage.resumes_work && ['blocked', 'acknowledged'].includes(task.status)) {
    const [open] = await ctx.db.q('SELECT 1 FROM dependency WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL', [task.id]);
    if (!open) await setStatus(ctx, task.id, 'in_progress', { type: task.status === 'blocked' ? 'work_resumed' : 'work_started', ...quoted }, { fields: { blocked_by: '' } });
    if (open || task.status === 'blocked') return true;
    task.status = 'in_progress'; // "I'm working on it" starts the work, and it is an update as well.
  }

  // A question is not an empty update. The lead gets it, and the answer goes back to the owner.
  if (isOwner && !triage.resolves_dependency && (accepting || !triage.resumes_work) && OPEN.includes(task.status) && isQuestion(text)) {
    await askAboutTask(ctx, task, author.id, text);
    return accepting;
  }

  // A question of the owner can be answered with a normal message in the thread of the task. Only what was written after the question counts.
  if (!isOwner && !triage.resolves_dependency && OPEN.includes(task.status) && /[\p{L}\p{N}]/u.test(text) && !COURTESY.test(text)) {
    const asked = await ctx.db.q(`SELECT id FROM communication_event WHERE starts_with(id, $1) AND responder_id = $2 AND asked_by = $3 AND sent_at <= $4 AND responded_at IS NULL ORDER BY sent_at, id`, [`COM-question:${task.id}:`, userId, task.owner_id, at]);
    const say = (to: string, what: string) => send(ctx, { key: `${task.id}:thread:${now.getTime()}:${to}`, type: 'reporting', action: 'send_request', to, askedBy: userId, taskId: task.id, meetingId: task.meeting_id, expected: 'None', text: what });
    // A question mark is enough here. An answer taken for a question only stays open, but a question taken for an answer would close the request.
    if (asked.length && (text.includes('?') || PROMISE.test(text))) await say(task.owner_id, `${author.name} ${text.includes('?') ? 'asks back' : 'writes'} about "${task.title}": "${text}" Your question stays open.`);
    else if (asked.length === 1) await answerMessage(ctx, userId, asked[0]!.id, text, {});
    else if (asked.length) await say(userId, `${userById(task.owner_id).name} has ${asked.length} open questions about "${task.title}", so I do not know which one you mean. Please use the answer button of the question.`);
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
