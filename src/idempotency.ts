import type { Context } from './context.ts';

/**
 * Creates something in another system at most once for each meeting, item and target system.
 * If an earlier attempt created it but the reply was lost, `find` returns it and nothing new is made.
 */
export async function once(
  ctx: Context, on: { meetingId: string; itemId: string; target: string },
  find: (key: string) => Promise<string | undefined>, create: (key: string) => Promise<string>,
): Promise<{ ref: string; created: boolean }> {
  const key = `${on.meetingId}:${on.itemId}:${on.target}`;
  // Saved before the call, so a crash still leaves a record that an attempt was made.
  await ctx.db.q('INSERT INTO idempotency_key (key, meeting_id, extracted_item_id, target_system, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
    [key, on.meetingId, on.itemId, on.target, ctx.clock.now()]);
  return ctx.db.tx(async (t) => {
    const [row] = await t.q('SELECT result_ref FROM idempotency_key WHERE key = $1', [key]);
    if (row?.result_ref) return { ref: row.result_ref, created: false };
    const found = await find(key);
    const ref = found ?? (await create(key));
    await t.q('UPDATE idempotency_key SET result_ref = $2 WHERE key = $1', [key, ref]);
    return { ref, created: !found };
  }, key, true);
}
