import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { redact, redactAll } from '../../src/redact.ts';
import { validator } from '../../src/validate.ts';
import { readFileSync } from 'node:fs';

const schema = JSON.parse(readFileSync(new URL('../../observability/event-schemas/feedback.schema.json', import.meta.url), 'utf8'));
const check = validator(schema);

export type Feedback = {
  provided_by: string; capability: string; goal: string; expected: string; happened: string; worked_well: string | null; did_not_work: string | null; difficult: string | null;
  manual_intervention: string | null; missing: string | null; frequency: string | null; impact: string | null; suggestion: string | null; evidence: string | null;
};
export type Level = 'execution' | 'skill' | 'sop' | 'architecture';

/** The questions to ask when a record is too general to act on. Only the missing parts are asked. */
export function followUpQuestions(f: Feedback): string[] {
  const questions: string[] = [];
  if (!f.did_not_work && !f.missing) questions.push('What did not work, or what was missing?');
  if (!f.evidence) questions.push('Which meeting, task or report shows it?');
  if (!f.impact) questions.push('What did you have to do because of it?');
  return questions;
}

/** Stores one record with its 14 fields. It is actionable when it names a problem, evidence and an effect. */
export async function recordFeedback(ctx: Context, id: string, f: Feedback): Promise<{ actionable: boolean; questions: string[] }> {
  const problems = check(f);
  if (problems.length) throw new Error(`Invalid feedback: ${problems.join('; ')}`);
  const questions = followUpQuestions(f);
  const rows = await ctx.db.q('INSERT INTO feedback (id, capability, details, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id', [id, f.capability, redactAll({ ...f, actionable: !questions.length }), ctx.clock.now()]);
  if (!rows.length) throw new Error(`${id} already exists. Nothing was changed`);
  return { actionable: !questions.length, questions };
}

/** Adds an entry to the improvement backlog. A person decides what happens with it. Returns false if the ID is taken. */
export async function proposeImprovement(ctx: Context, id: string, level: Level, reason: string, meetingId: string | null = null, feedbackId: string | null = null): Promise<boolean> {
  reason = redact(reason);
  const outcome = await act(ctx, 'observability', 'log_improvement', id, async () => {
    const rows = await ctx.db.q(`INSERT INTO improvement_proposal (id, feedback_id, level, reason, status) VALUES ($1,$2,$3,$4,'proposed') ON CONFLICT DO NOTHING RETURNING id`, [id, feedbackId, level, reason]);
    if (rows.length) await emit(ctx, { type: 'improvement_logged', actor: 'Observability', meetingId, evidence: `${id} (${level}): ${reason}` });
    return rows.length > 0;
  });
  return outcome.done && outcome.result;
}
