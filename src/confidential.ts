import type { Context } from './context.ts';

/** The transcript of a confidential meeting is used for its tasks. Its words are not copied to Drive, GitHub, the calendar, the dashboard or an MCP client. */
export const isConfidential = async (ctx: Context, meetingId: string): Promise<boolean> => (await ctx.db.q('SELECT 1 FROM meeting WHERE id = $1 AND confidential', [meetingId])).length > 0;

/** The one filter for everything that is shown: the dashboard and the MCP server leave out the words that come from a confidential meeting. */
export async function withoutSecrets<T extends Record<string, any>>(ctx: Context, rows: T[], fields: string[]): Promise<T[]> {
  const secret = new Set((await ctx.db.q('SELECT id FROM meeting WHERE confidential')).map((m) => m.id));
  if (!secret.size) return rows;
  return rows.map((r) => (secret.has(r.meeting_id ?? r.meetingId) ? { ...r, ...Object.fromEntries(fields.filter((f) => r[f]).map((f) => [f, 'Confidential, not shown'])) } : r));
}
