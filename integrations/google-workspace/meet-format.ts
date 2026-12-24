import { iso } from '../../src/time.ts';

/**
 * A finished meeting in the form in which the Google Meet API describes it (conferenceRecords, participants and transcript
 * entries). `details` holds what Meet does not know: our meeting number, the type and the consent. A live connection would
 * read the same objects from Google, so only the reading has to be written for it.
 */
export type MeetRecord = {
  details: [string, string][];
  conferenceRecord: { name: string; startTime: string; endTime: string; space: string };
  participants: { name: string; signedinUser: { user: string; displayName: string } }[];
  transcript: { name: string; state: 'FILE_GENERATED'; startTime: string; endTime: string };
  entries: { name: string; participant: string; text: string; languageCode: string; startTime: string; endTime: string }[];
};

/** The text form that the rest of the system reads. The time in brackets counts from the start of the meeting. */
export function transcriptFromMeet(r: MeetRecord): string {
  const start = Date.parse(r.conferenceRecord.startTime);
  const nameOf = new Map(r.participants.map((p) => [p.name, p.signedinUser.displayName]));
  const lines = r.entries.map((e) => {
    const speaker = nameOf.get(e.participant);
    if (!speaker) throw new Error(`${e.name} names a participant who is not in the meeting`);
    return `[${new Date(Date.parse(e.startTime) - start).toISOString().slice(11, 19)}] ${speaker}: ${e.text}`;
  });
  return [...r.details.map(([k, v]) => `${k}: ${v}`), '', '---', '', ...lines, ''].join('\n');
}

/** Turns a scripted transcript into the Google form. Used by `npm run synthetic`. */
export function meetFromTranscript(content: string): MeetRecord {
  const [head, body] = content.split('\n---\n') as [string, string];
  const details = [...head.matchAll(/^([^:\n]+): (.+)$/gm)].map((m): [string, string] => [m[1]!, m[2]!]);
  const field = (name: string) => details.find(([k]) => k === name)![1];
  const start = new Date(`${field('Date')}T${field('Start time').slice(0, 5)}:00+05:30`).getTime();
  const spoken = [...body.matchAll(/^\[(\d\d):(\d\d):(\d\d)\] ([^:]+): (.+)$/gm)].map((m) => ({ at: start + (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000, speaker: m[4]!, text: m[5]! }));
  const time = (ms: number) => iso(new Date(ms));
  const id = `conferenceRecords/synthetic-${field('Meeting ID').toLowerCase()}`;
  const end = time(spoken.at(-1)!.at + 10_000);
  const people = [...new Set([...field('Participants').split(/,\s*(?![^(]*\))/).map((p) => p.replace(/\s*\(.*\)$/, '')), ...spoken.map((s) => s.speaker)])];
  const participant = (name: string) => `${id}/participants/${people.indexOf(name) + 1}`;
  return {
    details, conferenceRecord: { name: id, startTime: time(start), endTime: end, space: `spaces/synthetic-${field('Meeting ID').toLowerCase()}` },
    participants: people.map((name) => ({ name: participant(name), signedinUser: { user: `users/synthetic-${name.toLowerCase().replaceAll(' ', '-')}`, displayName: name } })),
    transcript: { name: `${id}/transcripts/1`, state: 'FILE_GENERATED', startTime: time(start), endTime: end },
    entries: spoken.map((s, i) => ({ name: `${id}/transcripts/1/entries/${i + 1}`, participant: participant(s.speaker), text: s.text, languageCode: /[\u0900-\u097F]/.test(s.text) ? 'hi-IN' : 'en-IN', startTime: time(s.at), endTime: spoken[i + 1] ? time(spoken[i + 1]!.at) : end })),
  };
}
