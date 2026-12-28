import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { createHash } from 'node:crypto';
import { DOCUMENTS, organisation, userById, userByRole } from '../../src/organisation.ts';
import { send } from '../communication/agent.ts';
import { NAMING_TASKS } from '../project-management/agent.ts';
import { escalateAt, reminderDue } from './agent.ts';
import { findAnomalies, type Anomaly } from './anomalies.ts';

/** Who has to decide about an open approval, if nobody was asked by name. */
const DECIDER: Record<string, string> = { create_and_assign_task: 'Technical Lead', change_task_scope: 'Technical Lead', release_prompt: 'Product Manager', delete_stored_data: 'Product Manager', merge_pull_request: 'Technical Lead' };

/**
 * What to do about a problem that has no timer of its own. The others (no acknowledgement, late work, an open handoff, a
 * review or a blocker) are handled by their own job at the exact minute, so they are only recorded here.
 */
async function askFor(ctx: Context, a: Anomaly): Promise<{ to: string[]; expected: string; text: string; type?: string } | undefined> {
  const lead = userByRole('Technical Lead').id;
  const owner = a.taskId ? (await ctx.db.q('SELECT owner_id FROM task WHERE id = $1', [a.taskId]))[0]?.owner_id as string : lead;
  switch (a.kind) {
    case 'Deadline at risk': return { to: [owner, lead, ...(a.waitsFor ? [a.waitsFor] : [])], type: 'escalation', expected: 'Confirm the date or propose a new one', text: `${a.detail}. Can it still be ready in time? If not, please propose a new date. It changes only when the Technical Lead agrees.` };
    case 'Clarification pending': return { to: [a.waitsFor!], expected: 'Answer the open question', text: `Reminder: ${a.detail}. Somebody may need your answer to continue.` };
    case 'Milestone missed': return { to: [owner, lead], type: 'escalation', expected: 'Report the milestone or propose a new date for the task', text: `${a.detail}. The final date may be at risk. Is it reached, or what is missing?` };
    case 'Repeated validation failure': return { to: [lead], type: 'escalation', expected: 'Look at the work together with the owner and the reviewer', text: `${a.detail}. Another round alone will probably not help. Please check with both of them whether the acceptance criteria are clear.` };
    case 'Decision pending too long': {
      const [row] = await ctx.db.q(`SELECT action, payload->'change' ? 'scope' AS scope FROM approval WHERE id = $1`, [a.target]);
      // Only the person who was asked is reminded. A private matter must not reach anybody else through a reminder.
      const [question] = await ctx.db.q('SELECT responder_id FROM communication_event WHERE id = $1', [`COM-${a.target}:ask`]);
      if (question) return { to: [question.responder_id], type: 'escalation', expected: 'Decide', text: `A decision is waiting for you: ${a.detail}. Nothing happens until you answer.` };
      return DECIDER[row?.action] ? { to: [userByRole(row!.scope ? 'Product Manager' : DECIDER[row!.action]!).id], type: 'escalation', expected: 'Decide', text: `A decision is waiting for you: ${a.detail}. Nothing happens until you answer.` } : undefined;
    }
    // A blocker that was reported in Chat has its own timer, and both people are told there. A task that waits for another task has none.
    case 'Dependency overdue': {
      const [d] = await ctx.db.q(`SELECT t.owner_id, t.title, t.status, n.title AS needed, n.status = 'draft' AS draft, n.owner_id AS holder FROM dependency d JOIN task t ON t.id = d.task_id JOIN task n ON n.id = d.needs_task_id WHERE d.id = $1`, [a.target]);
      if (d?.draft) return { to: [lead], type: 'escalation', expected: 'Assign the draft, or say that it is not needed', text: `"${d.title}" waits for "${d.needed}", which is still a draft. Please assign it, or say that it is not needed.` };
      if (d?.status === 'accepted') return { to: [lead], type: 'escalation', expected: 'Settle the open point', text: `The work of "${d.title}" is accepted, but the task cannot close. It waits for "${d.needed}", which is overdue.` };
      return d ? { to: [d.owner_id], expected: 'Say what you can do meanwhile, or ask for a new date', text: `"${d.title}" waits for "${d.needed}", which is overdue. ${d.holder ? `${userById(d.holder).name} has been asked. ` : ''}This delay is recorded as a dependency, not against you.` } : undefined;
    }
    case 'Drafts without a decision': return { to: [lead], expected: 'Assign them, or say that they are not needed', text: `${a.detail}. Please assign them, or say that they are not needed.` };
    case 'Action without an owner': return { to: [lead], expected: 'Name an owner, or say that it is not needed', text: `${a.detail}. Please name an owner, or say that it is not needed.` };
    case 'Document not updated': return { to: [organisation.document_owners[a.detail.split(':')[0]!] ?? lead], type: 'escalation', expected: 'Review the document change', text: `The document still has the old text. ${a.detail}` };
    case 'Accepted but not started': case 'No update': case 'Progress without a work product':
      return { to: [owner], expected: 'Give a specific update', text: `${a.detail}. What is finished, what is left, and is something blocking you?` };
    case 'Completion date moves repeatedly': case 'Slower than similar work': case 'Follow-up meeting not scheduled': case 'Questions from a meeting still open': case 'Meeting not processed':
      return { to: [lead], type: 'escalation', expected: 'Decide how to continue', text: `${a.detail}.` };
    default: return undefined;
  }
}

/** A person can change a document directly on GitHub. The owners of open work that names the document are asked about it. */
async function lookAtDocuments(ctx: Context): Promise<void> {
  for (const [id, { path }] of Object.entries(DOCUMENTS)) {
    const text = await ctx.ports.github.readFile(path).catch((error: Error) => { ctx.log(`GitHub did not answer: ${error.message}`); });
    if (text === undefined) continue; // The next hour tries again.
    const hash = createHash('sha256').update(text).digest('hex');
    await ctx.db.tx(async () => {
      const [before] = await ctx.db.q('SELECT content_hash, seen_at FROM document_seen WHERE document_id = $1', [id]);
      if (before?.content_hash === hash) return;
      // While our own proposal is open in GitHub, new text comes from somebody else. If it is no longer open, the regular check of the pull request records the end first.
      for (const c of before ? await ctx.db.q(`SELECT meeting_id FROM document_change WHERE document_id = $1 AND pull_request_url IS NOT NULL AND state NOT IN ('merged','rejected')`, [id]) : []) {
        const pull = await ctx.ports.github.proposalState(`${c.meeting_id}:${id}:github`).catch(() => undefined);
        if (pull?.state !== 'open') return; // The next hour looks again.
      }
      await ctx.db.q('INSERT INTO document_seen (document_id, content_hash, seen_at) VALUES ($1,$2,$3) ON CONFLICT (document_id) DO UPDATE SET content_hash = $2, seen_at = $3', [id, hash, ctx.clock.now()]);
      if (!before) return;
      // Our own pull request tells the owners itself.
      if ((await ctx.db.q(`SELECT 1 FROM document_change WHERE document_id = $1 AND merged_at >= $2`, [id, before.seen_at])).length) return;
      for (const t of await ctx.db.q(NAMING_TASKS, [id])) await send(ctx, { key: `${t.id}:outside-change:${hash.slice(0, 12)}`, type: 'clarification', action: 'send_request', to: t.owner_id, taskId: t.id, meetingId: t.meeting_id, expected: 'Say whether your task needs a change', text: `${id} was changed on GitHub. "${t.title}" uses it. Does your task need an update?` });
    }, `seen:${id}`);
  }
}

/** A request that stays open after its reminder reaches the lead, and later the Product Manager. A person never hears about their own delay this way. */
async function escalateUnanswered(ctx: Context, a: Anomaly, firstSeen: Date, stage: number): Promise<void> {
  const [lead, manager] = [userByRole('Technical Lead').id, userByRole('Product Manager').id];
  const [r] = await ctx.db.q(`SELECT c.*, t.title, coalesce(t.priority, 'normal') AS priority, t.details->>'context' AS context FROM communication_event c LEFT JOIN task t ON t.id = c.task_id WHERE c.id = $1`, [a.target]);
  if (!r || stage >= 2) return;
  const at = (level: 1 | 2) => escalateAt('response', r.priority, firstSeen, { type: r.type, context: r.context }, level);
  // Level 1 is skipped if the lead is the person who has not answered. A privacy matter does not spread to more people by itself.
  const next = stage === 0 && r.responder_id !== lead ? 1 : 2;
  const to = next === 1 ? lead : manager;
  if (r.responder_id === to || (next === 2 && r.context === 'privacy_risk')) return;
  const due = next === 1 ? at(1) : escalateAt('response', r.priority, at(1), { type: r.type, context: r.context }, 2);
  if (due > ctx.clock.now()) return;
  const name = userById(r.responder_id).name;
  await send(ctx, { key: `finding:${a.kind}:${a.target}:${firstSeen.getTime()}:level-${next}:${to}`, type: 'escalation', action: 'escalate', to, taskId: a.taskId ?? undefined, meetingId: a.meetingId ?? undefined, expected: 'Help to get an answer, or decide without it', text: `Level ${next}: ${name} has not answered after a reminder${r.title ? `, about "${r.title}"` : ''}. The request was: ${r.expected_outcome.toLowerCase()}. Please help to get an answer, or decide without it.` });
  await emit(ctx, { type: 'escalation_sent', actor: 'Communication', source: 'chat', taskId: a.taskId, meetingId: a.meetingId, stakeholder: to, evidence: `Escalation level ${next}: ${name} has not answered a request. Told ${userById(to).name}` });
  await ctx.db.q('UPDATE finding SET stage = $3 WHERE kind = $1 AND target = $2', [a.kind, a.target, next]);
}

/** Records one problem and asks the people who can settle it. */
async function report(ctx: Context, a: Anomaly): Promise<void> {
  const now = ctx.clock.now();
  const [before] = await ctx.db.q('SELECT first_seen, cleared_at, stage FROM finding WHERE kind = $1 AND target = $2', [a.kind, a.target]);
  if (before && !before.cleared_at) { if (a.kind === 'Clarification pending') await escalateUnanswered(ctx, a, before.first_seen, before.stage); return; }
  await ctx.db.q('INSERT INTO finding (kind, target, detail, first_seen) VALUES ($1,$2,$3,$4) ON CONFLICT (kind, target) DO UPDATE SET first_seen = $4, detail = $3, cleared_at = NULL, stage = 0', [a.kind, a.target, a.detail, now]);
  const ask = await askFor(ctx, a);
  // The next level is told by `escalateUnanswered`. The reminder must not name a later time than that.
  const [r] = a.kind === 'Clarification pending' ? await ctx.db.q(`SELECT c.type, c.responder_id, coalesce(t.priority, 'normal') AS priority, t.details->>'context' AS context FROM communication_event c LEFT JOIN task t ON t.id = c.task_id WHERE c.id = $1`, [a.target]) : [];
  const responseDue = r && reminderDue('response', r.priority, now, r.type, r.context, r.responder_id === userByRole('Technical Lead').id ? 2 : 1);
  await emit(ctx, { type: 'anomaly_found', actor: 'Observability', taskId: a.taskId, meetingId: a.meetingId, evidence: `${a.kind}: ${a.detail}` });
  // The key names the case and not the time of this attempt. If a later step fails, the next attempt does not write to anybody twice.
  const key = `finding:${a.kind}:${a.target}:${before ? before.cleared_at.getTime() : 'first'}`;
  for (const to of new Set(ask?.to ?? [])) await send(ctx, { key: `${key}:${to}`, type: ask!.type ?? 'clarification', action: ask!.type === 'escalation' ? 'escalate' : 'send_reminder', to, taskId: a.taskId ?? undefined, meetingId: a.meetingId ?? undefined, expected: ask!.expected, responseDue, text: ask!.text });
}

/** Runs every hour. A problem is reported once. It is reported again only if it went away and came back. */
export async function watch(ctx: Context): Promise<void> {
  const now = ctx.clock.now();
  await lookAtDocuments(ctx);
  const problems = (await findAnomalies(ctx)).filter((a) => !a.expected);
  await ctx.db.q('UPDATE finding f SET cleared_at = $1 WHERE cleared_at IS NULL AND NOT EXISTS (SELECT 1 FROM unnest($2::text[], $3::text[]) p(kind, target) WHERE p.kind = f.kind AND p.target = f.target)', [now, problems.map((p) => p.kind), problems.map((p) => p.target)]);
  // Each problem is saved on its own. One that fails does not keep the others from the people who have to know.
  const failed: string[] = [];
  for (const a of problems) await ctx.db.tx(() => report(ctx, a), 'watch', true).catch((error: Error) => { failed.push(`${a.kind} (${a.target}): ${error.message}`); });
  if (failed.length) throw new Error(`${failed.length} of ${problems.length} findings could not be reported: ${failed.join('; ')}`);
}
