import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validator } from './validate.ts';
import { modeOf, type Context } from './context.ts';
import type { System } from './config.ts';
import { skillsBehind } from './skills.ts';
import { iso, istTime, istDate } from './time.ts';

const schema = JSON.parse(readFileSync(new URL('../observability/event-schemas/execution-event.schema.json', import.meta.url), 'utf8'));
const check = validator(schema);

export type NewEvent = {
  type: string; actor: string; source?: Exclude<System, 'approver'> | 'service'; stakeholder?: string | null;
  taskId?: string | null; meetingId?: string | null; from?: string | null; to?: string | null; evidence?: string | null;
  error?: string; model?: string; skill?: string; prompt?: string;
};

/** Checks the event against the published schema, stores it and prints one trace line. */
export async function emit(ctx: Context, e: NewEvent): Promise<void> {
  const at = ctx.clock.now();
  const source = e.source ?? 'service';
  const record = {
    event_id: `EVT-${randomUUID()}`, execution_id: ctx.executionId, event_type: e.type, timestamp: iso(at), actor: e.actor,
    stakeholder: e.stakeholder ?? null, source_system: source, related: { task_id: e.taskId ?? null, meeting_id: e.meetingId ?? null },
    previous_state: e.from ?? null, new_state: e.to ?? null, evidence: e.evidence ?? null, correlation_id: ctx.correlationId,
    status: { result: e.error ? 'error' : 'ok', error: e.error ?? null }, mode: modeOf(ctx, source), clock_scale: ctx.config.clockScale,
    model: e.model ?? null, skill_version: e.skill ?? skillsBehind(e.type), prompt_version: e.prompt ?? null,
  };
  const problems = check(record);
  if (problems.length) throw new Error(`Invalid execution event ${e.type}: ${problems.join('; ')}`);
  await ctx.db.q(
    `INSERT INTO execution_event (id, execution_id, type, occurred_at, actor, stakeholder, source_system, task_id, meeting_id, previous_state, new_state, evidence, correlation_id, status, error, mode, clock_scale, model, skill_version, prompt_version)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [record.event_id, record.execution_id, e.type, at, e.actor, record.stakeholder, source, e.taskId ?? null, e.meetingId ?? null, record.previous_state,
      record.new_state, record.evidence, record.correlation_id, record.status.result, record.status.error, record.mode, record.clock_scale, record.model, record.skill_version, record.prompt_version],
  );
  const detail = e.error ? `ERROR ${e.error}` : e.evidence ?? '';
  ctx.log(`${istDate(at).slice(5)} ${istTime(at)}  ${record.mode === 'live' ? 'LIVE' : 'sim '}  ${e.type.padEnd(30)} ${e.actor.padEnd(22)} ${detail}`, record);
}
