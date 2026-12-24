import { createHash } from 'node:crypto';
import { atIst } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { userByName } from '../../src/organisation.ts';

export type Citation = { timestamp: string; speaker: string; quote: string };
export type Transcript = {
  meetingId: string; title: string; type: string; project: string | null; date: string; startsAt: Date; participants: string[]; consent: boolean; confidential: boolean;
  lines: { timestamp: string; speaker: string; text: string }[]; hash: string; forModel: string;
};

/** These header lines describe the test itself. The model must not see them, or the evaluation would be unfair. */
const HIDDEN_FROM_MODEL = /^(Transcript type|Source):.*\n/gm;

export function parseTranscript(content: string): Transcript {
  const field = (name: string) => {
    const value = content.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]?.trim();
    if (!value) throw new InputRefused(`The transcript has no "${name}"`);
    return value;
  };
  const lines = [...content.matchAll(/^\[(\d\d:\d\d:\d\d)\] ([^:]+): (.+)$/gm)].map((m) => ({ timestamp: m[1]!, speaker: m[2]!, text: m[3]! }));
  if (!lines.length) throw new InputRefused('The transcript has no spoken lines');
  const date = field('Date');
  return {
    meetingId: field('Meeting ID'), title: field('Title'), type: field('Meeting type'), project: content.match(/^Project: (.+)$/m)?.[1]?.trim() ?? null, date, startsAt: atIst(date, field('Start time').slice(0, 5)),
    participants: field('Participants').split(/,\s*(?![^(]*\))/).map((p) => p.replace(/\s*\(.*\)$/, '')),
    consent: /^recorded for all participants$/i.test(content.match(/^Recording consent: (.+)$/m)?.[1]?.trim() ?? ''),
    confidential: /^Confidential: *(yes|true)\s*$/im.test(content.split('\n---')[0]!),
    lines, hash: createHash('sha256').update(content).digest('hex'), forModel: content.replace(HIDDEN_FROM_MODEL, ''),
  };
}

/** The words must be exact. Only the shape of quotation marks, spaces and the Hindi full stop may differ. */
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/。/g, '।').replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const citationsIn = (value: unknown): Citation[] =>
  Array.isArray(value) ? value.flatMap(citationsIn)
    : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => (k === 'citations' ? (v as Citation[]) : citationsIn(v))) : [];

/** Checks each citation separately, because the rubric scores speaker and quote on their own. */
export function checkCitations(report: unknown, t: Transcript) {
  return citationsIn(report).map((c) => {
    const at = t.lines.filter((l) => l.timestamp === c.timestamp);
    return { citation: c, quoteFound: plain(c.quote).length > 0 && at.some((l) => plain(l.text).includes(plain(c.quote))), speakerRight: at.some((l) => l.speaker === c.speaker) };
  });
}

const textsIn = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => (k === 'citations' ? [] : textsIn(v))) : [];
/** The model once wrote a rule from its instructions into the report instead of a name. */
export const copiedInstructions = (report: unknown, instructions: string): string[] =>
  textsIn(report).filter((s) => plain(s).split(' ').length >= 5 && plain(instructions).includes(plain(s))).map((s) => `This text is a rule from the instructions and not a fact from the meeting: "${s}"`);

/** Problems that make a report unsafe to use. The list is sent back to the model for its second attempt. */
export function reportProblems(report: any, t: Transcript): string[] {
  const problems = checkCitations(report, t).filter((c) => !c.quoteFound || !c.speakerRight)
    .map(({ citation: c }) => {
      const right = plain(c.quote) ? t.lines.find((l) => plain(l.text).includes(plain(c.quote))) : undefined;
      return `Citation not found in the transcript: [${c.timestamp}] ${c.speaker}: "${c.quote}"${right ? `. These words are at [${right.timestamp}] ${right.speaker}` : ''}`;
    });
  if (report.metadata.meeting_id !== t.meetingId) problems.push(`metadata.meeting_id must be ${t.meetingId}`);
  for (const a of report.action_items) {
    if (a.owner && !userByName(a.owner)) problems.push(`Action owner is not a team member: ${a.owner}`);
    if (a.commitment === 'unassigned' && a.owner) problems.push(`An unassigned action cannot have an owner: ${a.action}`);
    if (a.commitment === 'firm' && !a.owner) problems.push(`A firm action needs an owner: ${a.action}`);
  }
  for (const d of report.decisions) for (const p of d.decision_makers) if (!userByName(p)) problems.push(`Decision-maker is not a team member: ${p}`);
  if (!report.decisions.length) for (const d of report.documentation_impact) if (d.document) problems.push(`A change to ${d.document} needs a decision, and the report has none. Remove it.`);
  for (const m of report.follow_up_meetings) for (const p of m.required_participants) if (!userByName(p)) problems.push(`Meeting participant is not a team member: ${p}`);
  return problems;
}
