import type { Context } from '../../src/context.ts';
import { act, requestApproval } from '../../src/governance.ts';
import { userByRole } from '../../src/organisation.ts';
import { addMinutes, atIst, istDate } from '../../src/time.ts';
import { send } from '../communication/agent.ts';

const DAY = 1440;
export const TRANSCRIPT_DAYS = 90; // Proposals until Q17 is answered.
export const EVENT_DAYS = 365;
const DELETED = '[Deleted after the retention period]';

/** Events of a task that is still open stay, whatever their age, and so do the events of the meetings it came from, because its story and the checks need them. The audit log is append-only and is never part of this. */
const OLD_EVENTS = `occurred_at < $1 AND NOT EXISTS (SELECT 1 FROM task t LEFT JOIN meeting m ON m.id = t.meeting_id WHERE t.status <> 'closed' AND (t.id = execution_event.task_id OR execution_event.meeting_id IN (t.meeting_id, m.requested_by_meeting_id)))`;

/** Asks a person to delete execution events that are too old. The limit moves once a month, so there is one question a month at most, and a rejected one is not repeated. */
async function proposeEventRetention(ctx: Context): Promise<string | undefined> {
  const before = atIst(`${istDate(addMinutes(ctx.clock.now(), -EVENT_DAYS * DAY)).slice(0, 7)}-01`, '00:00');
  const [asked] = await ctx.db.q(`SELECT 1 FROM approval WHERE action = 'delete_stored_data' AND decision IS NOT NULL AND (payload->>'events_before')::timestamptz >= $1`, [before]);
  const [{ n }] = (await ctx.db.q(`SELECT count(*)::int AS n FROM execution_event WHERE ${OLD_EVENTS}`, [before])) as [{ n: number }];
  if (asked || !n) return undefined;
  const approvalId = await requestApproval(ctx, 'orchestration', 'delete_stored_data', 'old events', { events_before: before });
  await send(ctx, { key: `${approvalId}:ask`, type: 'approval', action: 'send_request', to: userByRole('Product Manager').id, expected: 'Approve or reject the deletion', text: `${n} execution event(s) are older than one year. May I delete them? Events of open tasks, the audit log, tasks and decisions stay (${approvalId}).` });
  return approvalId;
}

/** Asks a person to delete transcripts that are too old. Nothing is deleted here, and a rejected deletion is not proposed again. */
export async function proposeRetention(ctx: Context): Promise<string | undefined> {
  await proposeEventRetention(ctx);
  const old = await ctx.db.q(`SELECT id FROM transcript t WHERE received_at < $1 AND content <> $2
    AND NOT EXISTS (SELECT 1 FROM approval a WHERE a.action = 'delete_stored_data' AND a.decision = 'rejected' AND a.payload->'covers' ? t.id) ORDER BY id`, [addMinutes(ctx.clock.now(), -TRANSCRIPT_DAYS * DAY), DELETED]);
  if (!old.length) return undefined;
  // One open request at a time. Asking again on the next day returns the same one.
  const approvalId = await requestApproval(ctx, 'orchestration', 'delete_stored_data', 'old transcripts', { covers: old.map((t) => t.id) });
  await send(ctx, { key: `${approvalId}:ask`, type: 'approval', action: 'send_request', to: userByRole('Product Manager').id, expected: 'Approve or reject the deletion', text: `${old.length} transcript(s) are older than ${TRANSCRIPT_DAYS} days. May I delete their text? Reports, decisions and their short quotes stay (${approvalId}).` });
  return approvalId;
}

/** Removes the text after approval. The row and its hash stay, so the same transcript is still recognised. */
export async function deleteApproved(ctx: Context, approvalId: string): Promise<number> {
  const [row] = await ctx.db.q('SELECT payload FROM approval WHERE id = $1', [approvalId]);
  let deleted = 0;
  if (row?.payload.events_before) {
    const outcome = await act(ctx, 'orchestration', 'delete_stored_data', row.payload.target, () => ctx.db.q(`DELETE FROM execution_event WHERE ${OLD_EVENTS} RETURNING id`, [new Date(row.payload.events_before)]), approvalId);
    return outcome.done ? outcome.result.length : 0;
  }
  for (const id of (row?.payload.covers ?? []) as string[]) {
    const outcome = await act(ctx, 'orchestration', 'delete_stored_data', id, () => ctx.db.q('UPDATE transcript SET content = $2 WHERE id = $1', [id, DELETED]), approvalId);
    if (outcome.done) deleted++;
  }
  return deleted;
}
