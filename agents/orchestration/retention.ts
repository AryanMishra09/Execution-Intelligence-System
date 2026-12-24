import type { Context } from '../../src/context.ts';
import { act, requestApproval } from '../../src/governance.ts';
import { userByRole } from '../../src/organisation.ts';
import { addMinutes } from '../../src/time.ts';
import { send } from '../communication/agent.ts';

const DAY = 1440;
export const TRANSCRIPT_DAYS = 90; // Proposal until Q17 is answered.
const DELETED = '[Deleted after the retention period]';

/** Asks a person to delete transcripts that are too old. Nothing is deleted here, and a rejected deletion is not proposed again. */
export async function proposeRetention(ctx: Context): Promise<string | undefined> {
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
  for (const id of (row?.payload.covers ?? []) as string[]) {
    const outcome = await act(ctx, 'orchestration', 'delete_stored_data', id, () => ctx.db.q('UPDATE transcript SET content = $2 WHERE id = $1', [id, DELETED]), approvalId);
    if (outcome.done) deleted++;
  }
  return deleted;
}
