import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { organisation, userByRole } from '../../src/organisation.ts';
import { send } from '../communication/agent.ts';
import { findAnomalies, type Anomaly } from './anomalies.ts';

/** Who has to decide about an open approval. */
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
      const [row] = await ctx.db.q('SELECT action FROM approval WHERE id = $1', [a.target]);
      return DECIDER[row?.action] ? { to: [userByRole(DECIDER[row!.action]!).id], type: 'escalation', expected: 'Decide', text: `A decision is waiting for you: ${a.detail}. Nothing happens until you answer.` } : undefined;
    }
    case 'Document not updated': return { to: [organisation.document_owners[a.detail.split(':')[0]!] ?? lead], type: 'escalation', expected: 'Review the document change', text: `The document still has the old text. ${a.detail}` };
    case 'Accepted but not started': case 'No update': case 'Progress without a work product':
      return { to: [owner], expected: 'Give a specific update', text: `${a.detail}. What is finished, what is left, and is something blocking you?` };
    case 'Completion date moves repeatedly': case 'Slower than similar work': case 'Follow-up meeting not scheduled': case 'Questions from a meeting still open': case 'Meeting not processed': case 'Late after a change of scope':
      return { to: [lead], type: 'escalation', expected: 'Decide how to continue', text: `${a.detail}.` };
    default: return undefined;
  }
}

/** Runs every hour. A problem is reported once. It is reported again only if it went away and came back. */
export async function watch(ctx: Context): Promise<void> {
  const now = ctx.clock.now();
  const problems = (await findAnomalies(ctx)).filter((a) => !a.expected);
  await ctx.db.tx(async (t) => {
    await t.q('UPDATE finding f SET cleared_at = $1 WHERE cleared_at IS NULL AND NOT EXISTS (SELECT 1 FROM unnest($2::text[], $3::text[]) p(kind, target) WHERE p.kind = f.kind AND p.target = f.target)', [now, problems.map((p) => p.kind), problems.map((p) => p.target)]);
    for (const a of problems) {
      const [fresh] = await t.q('INSERT INTO finding (kind, target, detail, first_seen) VALUES ($1,$2,$3,$4) ON CONFLICT (kind, target) DO UPDATE SET first_seen = $4, detail = $3, cleared_at = NULL WHERE finding.cleared_at IS NOT NULL RETURNING kind', [a.kind, a.target, a.detail, now]);
      if (!fresh) continue;
      const ask = await askFor(ctx, a);
      await emit(ctx, { type: 'anomaly_found', actor: 'Observability', taskId: a.taskId, meetingId: a.meetingId, evidence: `${a.kind}: ${a.detail}` });
      for (const to of new Set(ask?.to ?? [])) await send(ctx, { key: `finding:${a.kind}:${a.target}:${now.getTime()}:${to}`, type: ask!.type ?? 'clarification', action: ask!.type === 'escalation' ? 'escalate' : 'send_reminder', to, taskId: a.taskId ?? undefined, meetingId: a.meetingId ?? undefined, expected: ask!.expected, text: ask!.text });
    }
  }, 'watch', true);
}
