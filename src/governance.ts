import { randomUUID } from 'node:crypto';
import type { Context } from './context.ts';
import { emit } from './events.ts';

export type AgentId = 'meeting-intelligence' | 'communication' | 'project-management' | 'documentation' | 'observability' | 'orchestration';

export const AGENTS: Record<AgentId, { name: string; writes: string }> = {
  'meeting-intelligence': { name: 'Meeting Intelligence', writes: 'Reports, decisions and actions in the service' },
  communication: { name: 'Communication', writes: 'Chat messages, meeting proposals and approved calendar events' },
  'project-management': { name: 'Project Management', writes: 'Task records' },
  documentation: { name: 'Documentation', writes: 'Branches and pull requests' },
  observability: { name: 'Observability', writes: 'Events, latency results and improvement backlog' },
  orchestration: { name: 'Orchestration', writes: 'Jobs, approvals and audit log' },
};

/**
 * The table in sops/governance.md, in code. Levels: 1 acts alone, 2 acts after acknowledgement,
 * 3 acts after approval, 4 only recommends. An action that is not listed is refused.
 */
export const ACTIONS: Record<string, { level: 1 | 2 | 3 | 4; agents: AgentId[] }> = {
  store_report: { level: 1, agents: ['meeting-intelligence'] },
  save_working_document: { level: 1, agents: ['meeting-intelligence'] },
  create_draft_task: { level: 1, agents: ['project-management'] },
  create_and_assign_task: { level: 2, agents: ['project-management'] },
  update_task_status: { level: 1, agents: ['project-management'] },
  change_task_scope: { level: 3, agents: ['project-management'] },
  close_task: { level: 3, agents: ['project-management'] },
  send_reminder: { level: 1, agents: ['communication'] },
  notify_dependency_owner: { level: 1, agents: ['communication'] },
  send_request: { level: 1, agents: ['communication'] },
  speak_in_meeting: { level: 1, agents: ['communication'] },
  propose_meeting: { level: 1, agents: ['communication'] },
  create_calendar_event: { level: 3, agents: ['communication'] },
  cancel_calendar_event: { level: 3, agents: ['communication'] },
  escalate: { level: 1, agents: ['communication'] },
  escalate_sensitive: { level: 3, agents: ['communication'] },
  open_pull_request: { level: 1, agents: ['documentation'] },
  merge_pull_request: { level: 4, agents: ['documentation'] },
  approve_knowledge: { level: 4, agents: ['documentation', 'meeting-intelligence'] },
  save_change_record: { level: 1, agents: ['documentation'] },
  release_prompt: { level: 3, agents: ['observability'] },
  retry_transcript: { level: 1, agents: ['orchestration'] },
  delete_stored_data: { level: 3, agents: ['orchestration'] },
  log_improvement: { level: 1, agents: ['observability'] },
  transfer_ownership: { level: 2, agents: ['project-management'] },
};

export class Refused extends Error {}
export type Outcome<T> = { done: true; result: T } | { done: false; approvalId: string };

async function audit(ctx: Context, agent: AgentId, action: string, level: number, outcome: string, target: string, approvalId: string | null) {
  // A refusal or a failure stays in the log, even when everything else in the same step is undone.
  const undone = ctx.db.inTransaction && outcome !== 'done' && outcome !== 'queued';
  const write = (sql: string, params: unknown[]) => (undone ? ctx.db.outside(sql, params) : ctx.db.q(sql, params));
  await write('INSERT INTO audit_log (occurred_at, agent_id, action, autonomy_level, outcome, target_ref, approval_id, correlation_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [ctx.clock.now(), agent, action, level, outcome, target, undone ? null : approvalId, ctx.correlationId]);
}

/** The task or the meeting that an approval is about, so that it appears in their chronology. */
async function subjectOf(ctx: Context, payload: { target: string; source_meeting?: string; meeting_id?: string }): Promise<{ taskId?: string; meetingId?: string }> {
  const [task] = await ctx.db.q('SELECT id, meeting_id FROM task WHERE id = $1', [payload.target]);
  if (task) return { taskId: task.id, meetingId: task.meeting_id };
  const [change] = await ctx.db.q('SELECT meeting_id FROM document_change WHERE pull_request_url = $1 AND meeting_id IS NOT NULL LIMIT 1', [payload.target]);
  const [meeting] = await ctx.db.q('SELECT id FROM meeting WHERE id = $1', [payload.source_meeting ?? payload.meeting_id ?? change?.meeting_id ?? payload.target]);
  return meeting ? { meetingId: meeting.id } : {};
}

/** Puts an action in the queue for a person. Asking twice for the same thing returns the first request. */
export async function requestApproval(ctx: Context, agent: AgentId, action: string, target: string, payload: object = {}): Promise<string> {
  const { level } = ACTIONS[action]!;
  const id = `APR-${randomUUID().slice(0, 8)}`;
  const existing = await ctx.db.tx(async (t) => {
    const [open] = await t.q(`SELECT id FROM approval WHERE action = $1 AND payload->>'target' = $2 AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`, [action, target]);
    if (open) return open.id as string;
    await t.q('INSERT INTO approval (id, action, autonomy_level, payload, requested_at, simulated) VALUES ($1,$2,$3,$4,$5,$6)',
      [id, action, level, { ...payload, target }, ctx.clock.now(), ctx.config.modes.approver === 'simulated']);
    return undefined;
  }, `approval:${action}:${target}`);
  if (existing) { await audit(ctx, agent, action, level, 'queued', target, existing); return existing; }
  await audit(ctx, agent, action, level, 'queued', target, id);
  await emit(ctx, { type: 'action_queued_for_approval', actor: AGENTS[agent].name, ...(await subjectOf(ctx, { ...payload, target })), evidence: `${action} on ${target}: level ${level}, waits for a person (${id})` });
  return id;
}

/** `action` states what the person was asked. An approval for something else is not touched. */
export async function decide(ctx: Context, approvalId: string, by: { id: string; name: string }, decision: 'approved' | 'rejected', action: string): Promise<boolean> {
  const [row] = await ctx.db.q('UPDATE approval SET decision = $2, decided_by = $3, decided_at = $4, simulated = $6 WHERE id = $1 AND decision IS NULL AND action = $5 RETURNING action, simulated, payload',
    [approvalId, decision, by.id, ctx.clock.now(), action, ctx.scripted ?? ctx.config.modes.approver === 'simulated']);
  if (!row) return false; // Already decided: the first decision stands.
  await emit(ctx, { type: 'approval_recorded', actor: by.name, ...(await subjectOf(ctx, row.payload)), to: decision, evidence: `${row.action} ${decision}${row.simulated ? ' by a simulated approver' : ''} (${approvalId})` });
  return true;
}

/**
 * The only way for an agent to act. It checks the table, the agent's own permissions and, from
 * level 2, that a person approved this action on this target. Every result goes to the audit log.
 */
export async function act<T>(ctx: Context, agent: AgentId, action: string, target: string, fn: () => Promise<T>, approvalId?: string): Promise<Outcome<T>> {
  const rule = ACTIONS[action];
  if (!rule || !rule.agents.includes(agent)) {
    await audit(ctx, agent, action, rule?.level ?? 4, 'refused', target, null);
    throw new Refused(`${AGENTS[agent].name} is not allowed to do "${action}"`);
  }
  if (rule.level === 4) return { done: false, approvalId: await requestApproval(ctx, agent, action, target) };
  if (rule.level > 1) {
    // The approval names what it covers, one target or a list. It works once for each of them.
    const [ok] = approvalId ? await ctx.db.q(
      `SELECT 1 FROM approval a WHERE id = $1 AND action = $2 AND decision = 'approved' AND (payload->>'target' = $3 OR payload->'covers' ? $3)
       AND NOT EXISTS (SELECT 1 FROM audit_log l WHERE l.approval_id = a.id AND l.target_ref = $3 AND l.outcome = 'done')`, [approvalId, action, target]) : [];
    if (!ok) return { done: false, approvalId: await requestApproval(ctx, agent, action, target) };
  }
  try {
    const result = await fn();
    await audit(ctx, agent, action, rule.level, 'done', target, approvalId ?? null);
    return { done: true, result };
  } catch (error) {
    await audit(ctx, agent, action, rule.level, 'failed', target, approvalId ?? null);
    throw error;
  }
}
