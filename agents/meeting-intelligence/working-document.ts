import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { isConfidential } from '../../src/confidential.ts';
import { refreshMeetingLinks } from '../project-management/agent.ts';
import { createHash } from 'node:crypto';
import { once } from '../../src/idempotency.ts';

const TITLES: Record<string, string> = {
  discussion_topics: 'Discussion topics', key_observations: 'Key observations', decisions: 'Decisions', action_items: 'Action items', dependencies: 'Dependencies',
  unresolved_questions: 'Unresolved questions', risks: 'Risks', follow_up_meetings: 'Follow-up meetings', documentation_impact: 'Documentation impact',
};
/** The database does not keep the order of the fields, so the heading of each item is named here. */
const MAIN: Record<string, string> = { discussion_topics: 'topic', key_observations: 'description', decisions: 'statement', action_items: 'action', dependencies: 'description', unresolved_questions: 'description', risks: 'description', follow_up_meetings: 'description', documentation_impact: 'change' };
const NAMES: Record<string, string> = { decision_makers: 'Decided by', needed_from: 'Needed from', required_participants: 'People', duration_minutes: 'Minutes', dissent: 'Disagreed', owner: 'Owner', preferred_date: 'Preferred date' };

/** The stored report as a readable page, in the order of the brief. Each item keeps its quotes. */
export function reportAsMarkdown(report: any, reference: string, state = 'Proposed by an AI agent and not approved.'): string {
  const { metadata: m } = report;
  const show = (v: unknown): string => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? `${x.person}: ${x.position}` : String(x))).join('; ') : String(v));
  const item = (section: string) => (i: any) => {
    const { citations, [MAIN[section]!]: main, ...others_ } = i;
    const others = Object.entries(others_).sort(([a], [b]) => a.localeCompare(b));
    const shown = others.filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => `  - ${NAMES[k] ?? k[0]!.toUpperCase() + k.slice(1)}: ${show(v)}`);
    return [`- **${main}**`, ...shown, ...citations.map((c: any) => `  - [${c.timestamp}] ${c.speaker}: "${c.quote}"`)].join('\n');
  };
  return [
    `# Meeting report: ${m.meeting_id}`, '', `${state} Source: ${reference}.`, '', `Date: ${m.date}. Type: ${m.meeting_type}. Project: ${m.project ?? 'not stated'}. People: ${m.participants.join(', ')}.`, '',
    '## Objective', '', report.objective, '', '## Summary', '', report.executive_summary, '',
    ...Object.entries(TITLES).flatMap(([key, title]) => [`## ${title}`, '', report[key].length ? report[key].map(item(key)).join('\n') : 'None.', '']),
  ].join('\n');
}

/** Saves the report as a working document. The approved documents are in GitHub and are not touched. */
export async function saveWorkingDocument(ctx: Context, meetingId: string, transcriptId: string): Promise<void> {
  if (await isConfidential(ctx, meetingId)) return;
  const [row] = await ctx.db.q('SELECT id, body FROM transcript_report WHERE transcript_id = $1', [transcriptId]);
  const outcome = await act(ctx, 'meeting-intelligence', 'save_working_document', row!.id, () => once(ctx, { meetingId, itemId: 'report', target: 'drive' },
    (key) => ctx.ports.drive.findDocument(key), (key) => ctx.ports.drive.saveDocument(key, `${meetingId}: meeting report`, reportAsMarkdown(row!.body, transcriptId))));
  if (outcome.done && outcome.result.created) await emit(ctx, { type: 'working_document_saved', actor: 'Meeting Intelligence', source: 'drive', meetingId, evidence: outcome.result.ref });
  if (outcome.done) await refreshMeetingLinks(ctx, meetingId); // Last, so that a failure here does not lose the event.
}

/** After the lead checked the report, a second document shows what was confirmed, rejected or not needed. The first one is never overwritten. */
export async function saveRevision(ctx: Context, meetingId: string): Promise<void> {
  if (await isConfidential(ctx, meetingId)) return;
  const [row] = await ctx.db.q('SELECT r.id, r.body, r.transcript_id FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [meetingId]);
  const states = await ctx.db.q('SELECT statement, knowledge_state FROM decision WHERE report_id = $1', [row!.id]);
  const dismissed = await ctx.db.q('SELECT action FROM action_item WHERE report_id = $1 AND dismissed_at IS NOT NULL', [row!.id]);
  const body = { ...row!.body,
    decisions: row!.body.decisions.map((d: any) => ({ ...d, state: states.find((s) => s.statement === d.statement)?.knowledge_state ?? 'proposed' })),
    action_items: row!.body.action_items.map((a: any) => (dismissed.some((d) => d.action === a.action) ? { ...a, state: 'not needed' } : a)) };
  const text = reportAsMarkdown(body, row!.transcript_id, 'A proposed revision of the meeting report, after the Technical Lead checked it.');
  // A second confirmation with another result gives another revision. The same result gives none.
  const itemId = `report-checked-${createHash('sha256').update(text).digest('hex').slice(0, 8)}`;
  const outcome = await act(ctx, 'meeting-intelligence', 'save_working_document', `${row!.id}:checked`, () => once(ctx, { meetingId, itemId, target: 'drive' },
    (key) => ctx.ports.drive.findDocument(key), (key) => ctx.ports.drive.saveDocument(key, `${meetingId}: meeting report, checked`, text)));
  if (outcome.done && outcome.result.created) await emit(ctx, { type: 'working_document_saved', actor: 'Meeting Intelligence', source: 'drive', meetingId, evidence: `${outcome.result.ref}, a revision with the state of each decision` });
}
