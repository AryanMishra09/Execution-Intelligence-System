import { askModel } from '../../src/ask-model.ts';
import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { documentList, organisation, teamList, userByName } from '../../src/organisation.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { redact } from '../../src/redact.ts';
import { activeVersion } from '../observability/improvement.ts';
import { copiedInstructions, parseTranscript, reportProblems, type Transcript } from './transcript.ts';

const ACTOR = 'Meeting Intelligence';

export const reportPrompt = (t: Transcript, version?: string) => loadPrompt('transcript-report', { document_list: documentList(), team_list: teamList(), transcript: t.forModel }, version);

type Received = { status: 'new' | 'repeat' | 'changed' | 'no_consent' | 'private'; meetingId: string; transcriptId: string; people?: string[] };

/**
 * Stores a delivered transcript. "repeat" means the same content arrived before, so nothing is processed again.
 * "changed" means the meeting already has other content. A person must look at it, because tasks may exist (D-08).
 */
export async function receiveTranscript(ctx: Context, delivered: string, sourceRef: string): Promise<Received> {
  const content = redact(delivered); // Credentials and card numbers are never stored or sent to the model.
  const t = parseTranscript(content);
  // Two deliveries for one meeting wait for each other.
  return ctx.db.tx(() => storeTranscript(ctx, content, t, sourceRef), `transcript:${t.meetingId}`, true);
}

/** People write it in many ways: one-to-one, one_to_one, 1:1, 1-on-1, 1on1, 1 to 1, 1-1. In a title it counts only for a meeting of two, because "one-to-one mapping" is also a technical term. */
export function isOneToOne(type: string, title: string, participants: number): boolean {
  const says = (s: string) => /(^|-)((one|1)-?(to|on|:)-?(one|1)|1-1)(-|$)/i.test(s.trim().replace(/[\s_\u2010-\u2015]+/g, '-'));
  return says(type) || (participants === 2 && says(title));
}

async function storeTranscript(ctx: Context, content: string, t: Transcript, sourceRef: string): Promise<Received> {
  const transcriptId = `TRN-${t.meetingId}-${t.hash.slice(0, 8)}`;
  const result = (status: Received['status']) => ({ status, meetingId: t.meetingId, transcriptId });

  // A one-to-one is private. Its words, its title and its topic are not kept, and the model never sees them.
  const [known] = await ctx.db.q('SELECT classified_type FROM meeting WHERE id = $1', [t.meetingId]);
  if (isOneToOne(t.type, t.title, t.participants.length) || known?.classified_type === 'one_to_one') {
    const [first] = await ctx.db.q(`INSERT INTO meeting (id, team_id, execution_id, title, meeting_type, classified_type, starts_at, consent_recorded) VALUES ($1,$2,$3,'One-to-one','One-to-one','one_to_one',$4,$5)
      ON CONFLICT (id) DO UPDATE SET title = 'One-to-one', meeting_type = 'One-to-one', classified_type = 'one_to_one' WHERE NOT EXISTS (SELECT 1 FROM execution_event WHERE meeting_id = $1 AND type = 'transcript_not_kept') RETURNING id`, [t.meetingId, organisation.team.id, ctx.executionId, t.startsAt, t.consent]);
    if (first) await emit(ctx, { type: 'transcript_not_kept', actor: ACTOR, source: 'meet', meetingId: t.meetingId, to: 'not_kept', evidence: 'A one-to-one is private. Nothing was read, stored or sent to the model' });
    return { ...result('private'), people: t.participants.map((p) => userByName(p)?.id).filter((id) => id !== undefined) };
  }

  // A meeting that the system booked is recognised by its start time and people, never by its number.
  const people = t.participants.map((p) => userByName(p)?.id).filter((id) => id !== undefined);
  const [booking] = await ctx.db.q(`SELECT payload FROM approval WHERE action = 'create_calendar_event' AND decision = 'approved' AND (payload->>'from')::timestamptz = $1 AND payload->'people' <@ $2::jsonb`, [t.startsAt, JSON.stringify(people)]);
  await ctx.db.q(
    `INSERT INTO meeting (id, team_id, execution_id, title, meeting_type, starts_at, consent_recorded, requested_by_meeting_id, calendar_ref, project, confidential) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, meeting_type = EXCLUDED.meeting_type, consent_recorded = EXCLUDED.consent_recorded, starts_at = EXCLUDED.starts_at, project = coalesce(EXCLUDED.project, meeting.project), confidential = EXCLUDED.confidential OR meeting.confidential`,
    [t.meetingId, organisation.team.id, ctx.executionId, t.title, t.type, t.startsAt, t.consent, booking?.payload.source_meeting ?? null, booking?.payload.event_ref ?? null, t.project, t.confidential]);
  if (!t.consent) {
    await emit(ctx, { type: 'step_failed', actor: ACTOR, source: 'meet', meetingId: t.meetingId, to: 'no_consent', error: 'Recording consent is not recorded for everyone. The transcript was not stored.' });
    return result('no_consent');
  }
  const stored = await ctx.db.q('SELECT id FROM transcript WHERE meeting_id = $1', [t.meetingId]);
  if (stored.some((s) => s.id === transcriptId)) {
    await emit(ctx, { type: 'duplicate_ignored', actor: ACTOR, source: 'meet', meetingId: t.meetingId, evidence: `${transcriptId} was already received. The stored extraction is used.` });
    return result('repeat');
  }
  if (stored.length) return result('changed');
  await ctx.db.q('INSERT INTO transcript (id, meeting_id, content, content_hash, source_ref, received_at) VALUES ($1,$2,$3,$4,$5,$6)', [transcriptId, t.meetingId, content, t.hash, sourceRef, ctx.clock.now()]);
  const [completed] = await ctx.db.q(`SELECT 1 FROM execution_event WHERE meeting_id = $1 AND type = 'meeting_completed'`, [t.meetingId]);
  if (!completed) await emit(ctx, { type: 'meeting_completed', actor: 'Google Meet', source: 'meet', meetingId: t.meetingId, evidence: `"${t.title}": known from its transcript${booking ? `. It is the meeting booked after ${booking.payload.source_meeting}` : ''}` });
  await emit(ctx, { type: 'transcript_received', actor: 'Google Meet', source: 'meet', meetingId: t.meetingId, to: 'received', evidence: sourceRef });
  return result('new');
}

/** Creates the report and stores its decisions and actions. Everything it stores is only proposed. */
export async function processTranscript(ctx: Context, transcriptId: string): Promise<{ reportId: string; report: any; meetingId: string }> {
  const [row] = await ctx.db.q('SELECT meeting_id, content FROM transcript WHERE id = $1', [transcriptId]);
  // Checked first, because the text of an old transcript may be deleted while its report stays.
  const [existing] = await ctx.db.q('SELECT id, body FROM transcript_report WHERE transcript_id = $1', [transcriptId]);
  if (existing) return { reportId: existing.id, report: existing.body, meetingId: row!.meeting_id };
  const t = parseTranscript(row!.content);
  const prompt = reportPrompt(t, await activeVersion(ctx));
  const reportId = `RPT-${t.meetingId}-${t.hash.slice(0, 8)}`;

  await emit(ctx, { type: 'transcript_processing_started', actor: ACTOR, meetingId: t.meetingId, from: 'received', to: 'processing', prompt: prompt.ref });
  const { output: report, model, attempts } = await askModel(ctx.ports.ai, prompt, (r) => [...reportProblems(r, t), ...copiedInstructions(r, prompt.system)]);
  await act(ctx, 'meeting-intelligence', 'store_report', reportId, () => ctx.db.tx(async (db) => {
    await db.q('INSERT INTO transcript_report (id, transcript_id, body, model, prompt_version, created_at) VALUES ($1,$2,$3,$4,$5,$6)', [reportId, transcriptId, report, model, prompt.ref, ctx.clock.now()]);
    for (const [i, d] of report.decisions.entries()) {
      await db.q('INSERT INTO decision (id, report_id, statement, rationale, citations) VALUES ($1,$2,$3,$4,$5)', [`${t.meetingId}-D${i + 1}`, reportId, d.statement, d.rationale, JSON.stringify(d.citations)]);
    }
    for (const [i, a] of report.action_items.entries()) {
      await db.q('INSERT INTO action_item (id, report_id, action, owner_id, due, commitment, citations) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [`${t.meetingId}-A${i + 1}`, reportId, a.action, a.owner ? userByName(a.owner)!.id : null, a.due, a.commitment, JSON.stringify(a.citations)]);
    }
  }));
  await emit(ctx, { type: 'report_generated', actor: ACTOR, source: 'ai', meetingId: t.meetingId, from: 'processing', to: 'reported', evidence: `${reportId}, checks passed on attempt ${attempts}`, model, prompt: prompt.ref });
  await emit(ctx, {
    type: 'intelligence_extracted', actor: ACTOR, source: 'ai', meetingId: t.meetingId, model, prompt: prompt.ref,
    evidence: `${report.decisions.length} decisions, ${report.action_items.length} actions, ${report.dependencies.length} dependencies, ${report.unresolved_questions.length} open questions`,
  });
  return { reportId, report, meetingId: t.meetingId };
}
