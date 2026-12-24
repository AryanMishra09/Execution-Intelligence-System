import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';

const TITLES: Record<string, string> = {
  discussion_topics: 'Discussion topics', key_observations: 'Key observations', decisions: 'Decisions', action_items: 'Action items', dependencies: 'Dependencies',
  unresolved_questions: 'Unresolved questions', risks: 'Risks', follow_up_meetings: 'Follow-up meetings', documentation_impact: 'Documentation impact',
};
const NAMES: Record<string, string> = { decision_makers: 'Decided by', needed_from: 'Needed from', required_participants: 'People', duration_minutes: 'Minutes', preferred_date: 'Preferred date' };

/** The stored report as a readable page, in the order of the brief. Each item keeps its quotes. */
export function reportAsMarkdown(report: any, reference: string): string {
  const { metadata: m } = report;
  const item = (i: any) => {
    const { citations, ...fields } = i;
    const [[, main], ...others] = Object.entries(fields) as [[string, unknown], ...[string, unknown][]];
    const shown = others.filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => `  - ${NAMES[k] ?? k[0]!.toUpperCase() + k.slice(1)}: ${Array.isArray(v) ? v.join(', ') : v}`);
    return [`- **${main}**`, ...shown, ...citations.map((c: any) => `  - [${c.timestamp}] ${c.speaker}: "${c.quote}"`)].join('\n');
  };
  return [
    `# Meeting report: ${m.meeting_id}`, '', `Proposed by an AI agent and not approved. Source: ${reference}.`, '', `Date: ${m.date}. Type: ${m.meeting_type}. Project: ${m.project ?? 'not stated'}. People: ${m.participants.join(', ')}.`, '',
    '## Objective', '', report.objective, '', '## Summary', '', report.executive_summary, '',
    ...Object.entries(TITLES).flatMap(([key, title]) => [`## ${title}`, '', report[key].length ? report[key].map(item).join('\n') : 'None.', '']),
  ].join('\n');
}

/** Saves the report as a working document. The approved documents are in GitHub and are not touched. */
export async function saveWorkingDocument(ctx: Context, meetingId: string, transcriptId: string): Promise<void> {
  const [row] = await ctx.db.q('SELECT id, body FROM transcript_report WHERE transcript_id = $1', [transcriptId]);
  const outcome = await act(ctx, 'meeting-intelligence', 'save_working_document', row!.id, () => once(ctx, { meetingId, itemId: 'report', target: 'drive' },
    (key) => ctx.ports.drive.findDocument(key), (key) => ctx.ports.drive.saveDocument(key, `${meetingId}: meeting report`, reportAsMarkdown(row!.body, transcriptId))));
  if (outcome.done && outcome.result.created) await emit(ctx, { type: 'working_document_saved', actor: 'Meeting Intelligence', source: 'drive', meetingId, evidence: outcome.result.ref });
}
