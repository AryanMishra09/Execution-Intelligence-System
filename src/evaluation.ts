import { readdirSync, readFileSync } from 'node:fs';
import { reportPrompt } from '../agents/meeting-intelligence/agent.ts';
import { checkCitations, copiedInstructions, parseTranscript, reportProblems, type Transcript } from '../agents/meeting-intelligence/transcript.ts';
import type { Ai } from '../integrations/ports.ts';
import { readProjectFile, transcriptFile } from '../integrations/simulated.ts';
import { askModel } from './ask-model.ts';
import { PermanentError } from './jobs.ts';
import { userByName } from './organisation.ts';

/** Runs one version of the report prompt on every prepared transcript and calculates the scores that need no judgement. */
type Item = { owner?: string | null; commitment?: string; rationale?: string | null; citations: { timestamp: string }[] };
type Pairs = { matched: number; expected: number; reported: number; missed: Item[]; extra: Item[] };
export type MeetingScore = { id: string; type: string; model: string; attempts: number; report: any; citations: number; quotes: number; speakers: number; decisions: Pairs; actions: Pairs; reasons: { found: number; expected: number; missing: Item[] } };
/** Order of the three numbers: found, expected, reported. */
export type Scores = { model: string; scored: number; rejected: string[]; decisions: number[]; actions: number[]; reasons: number[] };
export type Evaluation = { version: string; results: MeetingScore[]; rejected: { id: string; reason: string }[]; scores: Scores };

export const MEETINGS = Array.from({ length: 8 }, (_, i) => `MTG-00${i + 1}`);
const FOLDER = new URL('../tests/fixtures/recordings/transcript-report/', import.meta.url);

const sharesLine = (a: Item, b: Item) => a.citations.some((x) => b.citations.some((y) => y.timestamp === x.timestamp));
const person = (i: Item) => (i.owner ? userByName(i.owner)?.id : null);
const sameAction = (a: Item, b: Item) => sharesLine(a, b) && a.commitment === b.commitment && person(a) === person(b);

/** Pairs each expected item with at most one reported item. A person still has to confirm the pairs. */
function pair(expected: Item[], reported: Item[], same: (a: Item, b: Item) => boolean) {
  const left = [...reported];
  const pairs: [Item, Item][] = [];
  const missed = expected.filter((e) => { const i = left.findIndex((r) => same(e, r)); if (i < 0) return true; pairs.push([e, left.splice(i, 1)[0]!]); return false; });
  return { matched: pairs.length, expected: expected.length, reported: reported.length, missed, extra: left, pairs };
}

/** Only version 1.0.0 cannot be asked for again, because the document list has changed since. Its saved answers are scored under the rules of that time. */
function firstVersion(t: Transcript) {
  const all = readdirSync(FOLDER).filter((f) => f.startsWith('1.0.0-')).map((f) => JSON.parse(readFileSync(new URL(f, FOLDER), 'utf8'))).filter((r) => r.output.metadata.meeting_id === t.meetingId);
  const accepted = all.find((r) => checkCitations(r.output, t).every((c) => c.quoteFound && c.speakerRight));
  if (!accepted) throw new Error(`No saved report of ${t.meetingId} for version 1.0.0`);
  return { output: accepted.output, model: accepted.model as string, attempts: all.length };
}

async function score(ai: Ai, id: string, version: string): Promise<MeetingScore> {
  const path = transcriptFile(id);
  const t = parseTranscript(readProjectFile(path));
  const expected = JSON.parse(readProjectFile(path.replace('transcripts', 'expected').replace('.txt', '.json')));
  const ask = () => { const prompt = reportPrompt(t, version); return askModel(ai, prompt, (r) => [...reportProblems(r, t), ...copiedInstructions(r, prompt.system)]); };
  const { output: report, model, attempts } = version === '1.0.0' ? firstVersion(t) : await ask();
  const citations = checkCitations(report, t);
  const { pairs, ...decisions } = pair(expected.decisions, report.decisions, sharesLine);
  const { pairs: _, ...actions } = pair(expected.action_items, report.action_items, sameAction);
  const missing = expected.decisions.filter((e: Item) => e.rationale && !pairs.find(([x]) => x === e)?.[1].rationale);
  return {
    id, type: expected.transcript_type, model, attempts, report, citations: citations.length,
    quotes: citations.filter((c) => c.quoteFound).length, speakers: citations.filter((c) => c.speakerRight).length, decisions, actions,
    reasons: { expected: expected.decisions.filter((e: Item) => e.rationale).length, found: expected.decisions.filter((e: Item) => e.rationale).length - missing.length, missing },
  };
}

/**
 * A report that failed its checks twice is a result too. It is listed, and the other reports are still scored. With `strict`,
 * any other error stops the test, because a service that is down says nothing about a prompt.
 */
export async function evaluateVersion(ai: Ai, version: string, strict = false): Promise<Evaluation> {
  const settled = await Promise.allSettled(MEETINGS.map((id) => score(ai, id, version)));
  const outage = settled.find((s) => s.status === 'rejected' && !(s.reason instanceof PermanentError)) as PromiseRejectedResult | undefined;
  if (strict && outage) throw outage.reason;
  const results = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
  const rejected = settled.flatMap((s, i) => (s.status === 'rejected' ? [{ id: MEETINGS[i]!, reason: String(s.reason?.message ?? s.reason) }] : []));
  if (!results.length) throw new Error(rejected[0]!.reason);
  const total = (k: 'decisions' | 'actions') => (['matched', 'expected', 'reported'] as const).map((f) => results.reduce((n, r) => n + r[k][f], 0));
  const reasons = (['found', 'expected'] as const).map((f) => results.reduce((n, r) => n + r.reasons[f], 0));
  return { version, results, rejected, scores: { model: results[0]!.model, scored: results.length, rejected: rejected.map((r) => r.id), decisions: total('decisions'), actions: total('actions'), reasons } };
}

/** A line of a meeting that a person missed in the report. `reason` means that the line explains a decision. */
export type Example = { meeting_id: string; timestamp: string; missing: 'decision' | 'reason' };
export const exampleSolved = (e: Example, results: MeetingScore[]): boolean =>
  Boolean(results.find((r) => r.id === e.meeting_id)?.report.decisions.some((d: Item) => (e.missing === 'decision' || d.rationale) && d.citations.some((c) => c.timestamp === e.timestamp)));

/** Sorts versions such as 1.10.0 after 1.9.0. */
export const isNewer = (version: string, than: string): boolean => version.localeCompare(than, 'en', { numeric: true }) > 0;

/** Precision and recall in one number. */
export const f1 = ([found, expected, reported]: number[]): number => (expected! + reported! ? Math.round((200 * found!) / (expected! + reported!)) : 100);

/**
 * The rule for a new version, written before the first test of 1.3.0 (D-29). Every line must hold.
 * It only recommends. A person decides about the release.
 */
export function compareVersions(before: Evaluation, after: Evaluation, examples: Example[]): { check: string; passed: boolean; detail: string }[] {
  const [a, b] = [before.scores, after.scores];
  const notWorse = (name: string, x: number, y: number) => ({ check: `${name} are not worse`, passed: y >= x, detail: `F1 ${x}% before, ${y}% after` });
  const solved = examples.filter((e) => exampleSolved(e, after.results));
  return [
    { check: 'Every report passes its checks', passed: !after.rejected.length, detail: after.rejected.length ? `Rejected: ${after.rejected.map((r) => r.id).join(', ')}` : `${b.scored} of ${MEETINGS.length} reports` },
    { check: 'Every reported example is solved', passed: solved.length === examples.length, detail: `${examples.filter((e) => exampleSolved(e, before.results)).length} of ${examples.length} before, ${solved.length} after` },
    notWorse('Decisions', f1(a.decisions), f1(b.decisions)), notWorse('Actions', f1(a.actions), f1(b.actions)),
    { check: 'Reasons of decisions are not lost', passed: b.reasons[0]! * a.reasons[1]! >= a.reasons[0]! * b.reasons[1]!, detail: `${a.reasons[0]} of ${a.reasons[1]} before, ${b.reasons[0]} of ${b.reasons[1]} after` },
  ];
}
