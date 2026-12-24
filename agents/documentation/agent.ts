import { documentsAbout } from './search.ts';
import { askModel } from '../../src/ask-model.ts';
import type { Context } from '../../src/context.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { DOCUMENTS, organisation, userById } from '../../src/organisation.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { parseTranscript } from '../meeting-intelligence/transcript.ts';

const ACTOR = 'Documentation';
export type Finding = 'outdated' | 'contradiction' | 'missing' | 'new_information';
export type Edit = { find: string; replace: string; decision_ids: string[] };
export type Difference = { kind: Finding; quote: string | null; explanation: string; decision_ids: string[] };
export type Decision = { id: string; statement: string; citations?: { timestamp: string; speaker: string; quote: string }[] };

const occurrences = (text: string, part: string) => (part ? text.split(part).length - 1 : 0);

export function editProblems(document: string, edits: Edit[], decisions: Decision[]): string[] {
  const problems = edits.flatMap((e) => {
    const found: string[] = [];
    const n = occurrences(document, e.find);
    if (n !== 1) found.push(`"${e.find.slice(0, 80)}" appears ${n} times in the document, not once`);
    if (e.find === e.replace) found.push(`"${e.find.slice(0, 80)}" is not changed`);
    for (const id of e.decision_ids) if (!decisions.some((d) => d.id === id)) found.push(`Unknown decision ${id}`);
    return found;
  });
  const ranges = edits.map((e) => ({ from: document.indexOf(e.find), to: document.indexOf(e.find) + e.find.length })).sort((x, y) => x.from - y.from);
  if (!problems.length && ranges.some((r, i) => i > 0 && r.from < ranges[i - 1]!.to)) problems.push('Two edits change the same text. Combine them into one edit.');
  return problems;
}

/** The lines around each cited line. A short answer often makes sense only together with the question before it. */
async function conversationAround(ctx: Context, meetingId: string, decisions: Decision[]): Promise<string> {
  const [row] = await ctx.db.q('SELECT t.content FROM transcript t JOIN transcript_report r ON r.transcript_id = t.id WHERE t.meeting_id = $1 LIMIT 1', [meetingId]);
  const lines = parseTranscript(row!.content).lines;
  const cited = new Set(decisions.flatMap((d) => (d.citations ?? []).map((c) => c.timestamp)));
  const near = (i: number) => lines.slice(Math.max(0, i - 1), i + 3).some((l) => cited.has(l.timestamp)); // Two lines before and one after.
  return lines.filter((_, i) => near(i)).map((l) => `[${l.timestamp}] ${l.speaker}: ${l.text}`).join('\n');
}

/** The nearest heading above the edited text. */
export function sectionOf(document: string, find: string): string {
  const before = document.slice(0, document.indexOf(find) + 1);
  return [...before.matchAll(/^#{2,3} (.+)$/gm)].at(-1)?.[1] ?? 'Start of document';
}

/**
 * Opens a pull request with the corrected text. The approved document does not change until a person merges it.
 * The proposal is saved first. If a later step fails, the retry sends the same text and does not ask the model again.
 */
export async function proposeChange(ctx: Context, meetingId: string, documentId: string, change: string, decisions: Decision[]): Promise<{ ref: string; created: boolean }> {
  const doc = DOCUMENTS[documentId];
  if (!doc) throw new Error(`Unknown document ${documentId}`);
  const owner = userById(organisation.document_owners[documentId]!);
  const id = `DOC-${meetingId}-${documentId}`;
  const read = async () => (await ctx.db.q('SELECT proposal, section FROM document_change WHERE id = $1', [id]))[0];

  let saved = await read();
  if (!saved) {
    const current = await ctx.ports.github.readFile(doc.path);
    const prompt = loadPrompt('document-change', {
      document_id: documentId, document: current, change, conversation: await conversationAround(ctx, meetingId, decisions),
      decisions: decisions.map((d) => [`- ${d.id}: ${d.statement}`, ...(d.citations ?? []).map((c) => `  - ${c.speaker}: "${c.quote}"`)].join('\n')).join('\n'),
    });
    const comparison = loadPrompt('document-comparison', { document_id: documentId, document: current, decisions: decisions.map((d) => `- ${d.id}: ${d.statement}`).join('\n') });
    const { output: { findings } } = await askModel(ctx.ports.ai, comparison, (o: { findings: Difference[] }) => o.findings.flatMap((f) => [
      ...(f.quote && !current.includes(f.quote) ? [`This quote is not in the document: "${f.quote.slice(0, 80)}"`] : []), ...f.decision_ids.filter((d) => !decisions.some((x) => x.id === d)).map((d) => `Unknown decision ${d}`),
    ]));
    const { output, model } = await askModel(ctx.ports.ai, prompt, (o) => editProblems(current, o.edits, decisions));
    const edits: Edit[] = output.edits;
    const proposal = {
      summary: output.summary, findings, model, prompt: prompt.ref, edits: edits.map((e) => ({ ...e, section: sectionOf(current, e.find) })),
      content: edits.reduce((text, e) => text.replace(e.find, () => e.replace), current),
    };
    await ctx.db.q(`INSERT INTO document_change (id, decision_id, document_id, section, state, proposal, meeting_id) VALUES ($1,$2,$3,$4,'proposed',$5,$6) ON CONFLICT DO NOTHING`,
      [id, edits[0]!.decision_ids[0], documentId, [...new Set(proposal.edits.map((e) => e.section))].join('; '), proposal, meetingId]);
    saved = await read();
  }
  const { proposal: p, section } = saved!;

  const outcome = await act(ctx, 'documentation', 'open_pull_request', `${documentId} for ${meetingId}`, () => once(ctx, { meetingId, itemId: documentId, target: 'github' },
    (key) => ctx.ports.github.findPullRequest(key, ['agent-proposal', meetingId]),
    (key) => ctx.ports.github.openPullRequest(key, {
      title: `[${meetingId}] Update ${documentId}`, path: doc.path, content: p.content, labels: ['agent-proposal', meetingId],
      body: [
        p.summary, '', `**Source meeting:** ${meetingId}`, `**Document owner:** ${owner.name}. Only a person can approve and merge this change.`, '', '**Decisions**',
        ...decisions.map((d) => `- ${d.id}: ${d.statement}`), '', '**Where the document differs**', ...(p.findings ?? []).map((f: Difference) => `- ${f.kind.replace('_', ' ')}: ${f.explanation} (${f.decision_ids.join(', ')})`), '', '**Changes**',
        ...p.edits.map((e: Edit & { section: string }) => `- ${e.section} (${e.decision_ids.join(', ')})\n  - Before: ${e.find}\n  - After: ${e.replace}`), '', `Prepared by the ${ACTOR} Agent with ${p.model} and ${p.prompt}.`, `Idempotency key: ${key}`,
      ].join('\n'),
    })));
  if (!outcome.done) throw new Error('Opening a pull request must not need approval');
  const { ref } = outcome.result;
  const [first] = await ctx.db.q('UPDATE document_change SET pull_request_url = $2 WHERE id = $1 AND pull_request_url IS NULL RETURNING id', [id, ref]);
  if (first) await emit(ctx, { type: 'document_change_proposed', actor: ACTOR, source: 'github', stakeholder: owner.id, meetingId, to: 'proposed', evidence: `${ref} for ${documentId}, sections ${section}. The search found the subject in ${(await documentsAbout(ctx, change)).join(', ') || 'no document'}. Differences found: ${[...new Set((p.findings ?? []).map((f: Difference) => f.kind.replace('_', ' ')))].join(', ')}`, model: p.model, prompt: p.prompt });
  return { ref, created: Boolean(first) };
}
