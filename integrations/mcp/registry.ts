import { firstCommonSlot } from '../../agents/communication/scheduling.ts';
import { replay } from '../../agents/communication/moderation.ts';
import { searchDocuments } from '../../agents/documentation/search.ts';
import { parseTranscript } from '../../agents/meeting-intelligence/transcript.ts';
import { proposeForReview } from '../../agents/documentation/review.ts';
import { processTranscript } from '../../agents/meeting-intelligence/agent.ts';
import { isConfidential, withoutSecrets } from '../../src/confidential.ts';
import { chronology, latencies } from '../../agents/observability/agent.ts';
import { findAnomalies } from '../../agents/observability/anomalies.ts';
import { followUpQuestions, proposeImprovement, type Feedback } from '../../agents/observability/feedback.ts';
import { draftTask, missingFields, wrongFields } from '../../agents/project-management/agent.ts';
import { HANDOFF_PARTS, missingParts } from '../../agents/project-management/handoff.ts';
import { evaluateProgress } from '../../agents/project-management/progress.ts';
import { SKILLS } from '../../src/skills.ts';
import type { Context } from '../../src/context.ts';
import { act, ACTIONS, requestApproval, type AgentId } from '../../src/governance.ts';
import { userByName } from '../../src/organisation.ts';
import { iso } from '../../src/time.ts';

/**
 * The tool registry. Each tool has one owner and a scope. A tool that writes goes through the same
 * permission check as the agents, so a client can never do more than the owning agent can.
 */
export type Tool = {
  name: string; description: string; owner: AgentId; access: 'read' | 'write'; action?: keyof typeof ACTIONS;
  input: Record<string, object>; run: (ctx: Context, args: any) => Promise<unknown>;
};
const text = (description: string) => ({ type: 'string', minLength: 1, description });
const person = (name: string) => { const u = userByName(name); if (!u) throw new Error(`Not a team member: ${name}`); return u.id; };

export const TOOLS: Tool[] = [
  {
    name: 'list_tasks', description: 'List tasks with their status, owner and source meeting.', owner: 'project-management', access: 'read', input: {},
    run: (ctx) => ctx.db.q('SELECT t.id, t.title, t.status, u.name AS owner, t.meeting_id, t.external_ref FROM task t LEFT JOIN app_user u ON u.id = t.owner_id ORDER BY t.id'),
  },
  {
    name: 'get_task_chain', description: 'Trace one task back to its meeting, transcript and decision, and forward to all of its handoffs, deliverables and validations.', owner: 'project-management', access: 'read',
    input: { task_id: text('For example TSK-MTG-002-A2') },
    run: async (ctx, a) => { const rows = await ctx.db.q('SELECT * FROM task_chain WHERE task_id = $1', [a.task_id]); if (!rows.length) throw new Error(`Unknown task ${a.task_id}`); return withoutSecrets(ctx, rows, ['decision']); },
  },
  {
    name: 'get_transcript_report', description: 'Create the English report of a received transcript, or return it if it exists. Every item quotes the transcript.', owner: 'meeting-intelligence', access: 'write', action: 'store_report',
    input: { meeting_id: text('For example MTG-002') },
    run: async (ctx, a) => {
      const [t] = await ctx.db.q('SELECT id FROM transcript WHERE meeting_id = $1', [a.meeting_id]);
      if (!t) throw new Error(`No transcript was received for ${a.meeting_id}`);
      if (await isConfidential(ctx, a.meeting_id)) throw new Error(`${a.meeting_id} is confidential, so its words are not given to a client`);
      return (await processTranscript(ctx, t.id)).report;
    },
  },
  {
    name: 'follow_meeting', description: 'Read a received transcript minute by minute, as the live assistant does. Returns the kind of meeting, the open points, and for each signal whether the assistant would speak, write to one person, wait or stay silent, with the reason.', owner: 'communication', access: 'read',
    input: { meeting_id: text('For example MTG-001') },
    run: async (ctx, a) => {
      const [t] = await ctx.db.q('SELECT content FROM transcript WHERE meeting_id = $1', [a.meeting_id]);
      if (!t) throw new Error(`No transcript was received for ${a.meeting_id}`);
      if (await isConfidential(ctx, a.meeting_id)) throw new Error(`${a.meeting_id} is confidential, so its words are not given to a client`);
      const { participants, lines } = parseTranscript(t.content);
      return replay(ctx.ports.ai, participants, lines);
    },
  },
  {
    name: 'create_draft_task', description: 'Draft a task that the report of a meeting missed. It commits nobody. The Technical Lead still has to confirm it with all mandatory fields.', owner: 'project-management', access: 'write', action: 'create_draft_task',
    input: { meeting_id: text('For example MTG-001'), title: text('What has to be done'), owner: text('Full name of the person who would do it') },
    run: async (ctx, a) => ctx.db.tx(async () => {
      const [report] = await ctx.db.q('SELECT r.id FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [a.meeting_id]);
      if (!report) throw new Error(`${a.meeting_id} has no report`);
      const [same] = await ctx.db.q(`SELECT 'TSK-' || id AS id FROM action_item WHERE report_id = $1 AND lower(action) = lower($2)`, [report.id, a.title]);
      if (same) return { task_id: same.id, created: false };
      const [{ n }] = (await ctx.db.q(`SELECT count(*)::int + 1 AS n FROM action_item WHERE id LIKE $1`, [`${a.meeting_id}-M%`])) as [{ n: number }];
      const action = { id: `${a.meeting_id}-M${n}`, action: a.title, owner_id: person(a.owner), due: null };
      await ctx.db.q(`INSERT INTO action_item (id, report_id, action, owner_id, due, commitment, citations) VALUES ($1,$2,$3,$4,NULL,'tentative','[]')`, [action.id, report.id, action.action, action.owner_id]);
      const { taskId } = await draftTask(ctx, action, a.meeting_id);
      // A new request for a confirmation. An earlier one that was already answered never covers a task that came later.
      const [open] = await ctx.db.q(`UPDATE approval SET payload = jsonb_set(payload, '{covers}', payload->'covers' || to_jsonb($2::text)) WHERE action = 'create_and_assign_task' AND payload->>'target' = $1 AND decision IS NULL RETURNING id`, [a.meeting_id, taskId]);
      if (!open) await requestApproval(ctx, 'project-management', 'create_and_assign_task', a.meeting_id, { covers: [taskId] });
      return { task_id: taskId, created: true };
    }, `meeting:${a.meeting_id}`, true),
  },
  {
    name: 'search_documents', description: 'Search the project documents, the SOPs, the skills and the working documents in Drive. Returns the best sections with their text, and says which of them come from a working document that nobody has approved.', owner: 'documentation', access: 'read',
    input: { query: text('What you want to know') }, run: (ctx, a) => searchDocuments(ctx, a.query),
  },
  {
    name: 'find_meeting_slot', description: 'Find the first time in working hours that is free for everyone. It books nothing.', owner: 'communication', access: 'read',
    input: { participants: { type: 'array', minItems: 1, items: text('Full name') }, minutes: { type: 'integer', minimum: 15, maximum: 120 } },
    run: async (ctx, a) => {
      const slot = await firstCommonSlot(a.participants.map(person), a.minutes, ctx.clock.now(), (user, date) => ctx.ports.calendar.busy(user, date));
      return slot ? { from: iso(slot.from), to: iso(slot.to) } : { from: null, to: null };
    },
  },
  {
    name: 'measure_latency', description: 'Measure the delays of one task in working minutes and compare them with the thresholds for its priority.', owner: 'observability', access: 'read',
    input: { task_id: text('Task ID') }, run: (ctx, a) => latencies(ctx, a.task_id),
  },
  {
    name: 'get_chronology', description: 'Tell the story of one task from its stored events, with model and prompt versions.', owner: 'observability', access: 'read',
    input: { task_id: text('Task ID') }, run: (ctx, a) => chronology(ctx, a.task_id),
  },
  {
    name: 'propose_document_change', description: 'Open a pull request that makes a document agree with the confirmed decisions of a meeting. The document changes only when a person merges it.', owner: 'documentation', access: 'write', action: 'open_pull_request',
    input: { meeting_id: text('Meeting ID'), document_id: text('For example PRD-ONB-001'), change: text('What should change') },
    run: async (ctx, a) => {
      const decisions = await ctx.db.q<{ id: string; statement: string; citations: any }>(`SELECT id, statement, citations FROM decision WHERE id LIKE $1 AND knowledge_state IN ('reviewed','approved') ORDER BY id`, [`${a.meeting_id}-D%`]);
      if (!decisions.length) throw new Error(`${a.meeting_id} has no decision that a person has confirmed`);
      return proposeForReview(ctx, a.meeting_id, a.document_id, a.change, decisions);
    },
  },
  {
    name: 'check_task_details', description: 'List the mandatory fields that a task still needs for its category, and the fields with a value that cannot be used. Two empty lists mean it can be assigned.', owner: 'project-management', access: 'read',
    input: { details: { type: 'object', description: 'Task fields, with category "engineering" or "documentation"' } }, run: async (ctx, a) => ({ missing: missingFields(a.details, ctx.clock.now()), wrong: wrongFields(a.details, ctx.clock.now()) }),
  },
  {
    name: 'check_progress_update', description: 'Decide whether a progress update says something new and specific, and list what to ask if it does not.', owner: 'project-management', access: 'read',
    input: { update: text('The new update'), earlier: { type: 'array', items: { type: 'string' }, description: 'Earlier updates on the same task' } }, run: async (_, a) => evaluateProgress(a.update, a.earlier),
  },
  {
    name: 'check_handoff', description: `List the missing parts of a handoff. The parts are: ${HANDOFF_PARTS.join(', ')}.`, owner: 'project-management', access: 'read',
    input: { package: { type: 'object', description: 'The handoff parts as text' } }, run: async (_, a) => ({ missing: missingParts(a.package) }),
  },
  {
    name: 'find_anomalies', description: 'List what needs attention in this run, and separate problems from expected delays.', owner: 'observability', access: 'read', input: {}, run: async (ctx) => withoutSecrets(ctx, await findAnomalies(ctx), ['detail']),
  },
  {
    name: 'check_feedback', description: 'List the follow-up questions a feedback record still needs before somebody can act on it.', owner: 'observability', access: 'read',
    input: { feedback: { type: 'object', description: 'Fields of the feedback record. Unknown fields are null' } }, run: async (_, a) => { const questions = followUpQuestions(a.feedback as Feedback); return { actionable: !questions.length, questions }; },
  },
  {
    name: 'propose_improvement', description: 'Add an entry to the improvement backlog. A person decides what happens with it.', owner: 'observability', access: 'write', action: 'log_improvement',
    input: { id: text('For example IMP-010'), level: { type: 'string', enum: ['execution', 'skill', 'sop', 'architecture'] }, reason: text('The evidence and the proposed change') },
    run: async (ctx, a) => { if (!(await proposeImprovement(ctx, a.id, a.level, a.reason))) throw new Error(`${a.id} already exists. Nothing was changed`); return { id: a.id, status: 'proposed' }; },
  },
  {
    name: 'list_skills', description: 'List all skills with version, owner, tool and whether they are built.', owner: 'orchestration', access: 'read', input: {}, run: async () => [...SKILLS.values()],
  },
  {
    name: 'merge_pull_request', description: 'Ask a person to merge a pull request. No agent can merge, so this only queues the request.', owner: 'documentation', access: 'write', action: 'merge_pull_request',
    input: { pull_request: text('Pull request link or reference') },
    run: (ctx, a) => act(ctx, 'documentation', 'merge_pull_request', a.pull_request, async () => { throw new Error('An agent must never reach this line'); }),
  },
];
