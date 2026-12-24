import { readFileSync } from 'node:fs';
import type { Db } from '../src/db.ts';
import { userById } from '../src/organisation.ts';
import { atIst } from '../src/time.ts';
import { parseTranscript } from '../agents/meeting-intelligence/transcript.ts';
import { transcriptFromMeet, type MeetRecord } from './google-workspace/meet-format.ts';
import type { ChatEvent } from './google-workspace/chat-format.ts';
import { TranscriptNotReady, type Calendar, type Chat, type Drive, type GitHub, type Meet, type ProposalState, type Tasks } from './ports.ts';

export const transcriptFile = (meetingId: string) => {
  const names: Record<string, string> = {
    'MTG-001': '01-straightforward-standup', 'MTG-002': '02-complex-technical-discussion', 'MTG-003': '03-conflicting-opinions',
    'MTG-004': '04-hindi-english-code-switching', 'MTG-005': '05-repeated-discussion', 'MTG-006': '06-ambiguous-commitments',
    'MTG-007': '07-decision-not-finalised', 'MTG-008': '08-scenario-e-standup',
  };
  const name = names[meetingId];
  if (!name) throw new Error(`No prepared transcript for ${meetingId}`);
  return `tests/fixtures/transcripts/${name}.txt`;
};
export const meetFile = (meetingId: string) => `tests/fixtures/google-meet/${meetingId}.json`;
/** The project documents as they were at the start. A merged proposal changes `sample-project/`, and a simulated run must not depend on that. */
export const startingDocument = (path: string) => `tests/fixtures/documents/${path.split('/').at(-1)}`;
export const readProjectFile = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/**
 * Everything the simulated services hold is kept in one table, so it survives a restart. It is saved outside of any
 * transaction, because a real service also keeps what it received when a step of ours is undone.
 */
function store(db: Db, system: string) {
  return {
    async find(key: string): Promise<string | undefined> {
      return (await db.outside('SELECT ref FROM simulated_record WHERE system = $1 AND key = $2', [system, key]))[0]?.ref;
    },
    async add(key: string, prefix: string, body: object): Promise<string> {
      const [row] = await db.outside(`SELECT nextval('simulated_ref') AS n`);
      const ref = `${prefix}${row!.n}`;
      await db.outside('INSERT INTO simulated_record (system, key, ref, body) VALUES ($1,$2,$3,$4)', [system, key, ref, body]);
      return ref;
    },
    async update(ref: string, body: object): Promise<void> {
      await db.outside('UPDATE simulated_record SET body = body || $3 WHERE system = $1 AND ref = $2', [system, ref, body]);
    },
  };
}

/** `failures` lists what each fetch returns before the transcript is ready, as written in the scenario. */
export function simulatedMeet(db: Db, log: (line: string) => void, failures: string[] = []): Meet {
  const script = [...failures];
  const posts = store(db, 'meet');
  return {
    async fetchTranscript(meetingId) {
      const failure = script.shift();
      if (failure) throw new TranscriptNotReady(`Transcript of ${meetingId}: ${failure}`);
      transcriptFile(meetingId); // Refuses a meeting that is not prepared.
      const record = JSON.parse(readProjectFile(meetFile(meetingId))) as MeetRecord;
      return { content: transcriptFromMeet(record), sourceRef: `${record.transcript.name} (synthetic)` };
    },
    async captions(meetingId, until) {
      transcriptFile(meetingId);
      const record = JSON.parse(readProjectFile(meetFile(meetingId))) as MeetRecord;
      const t = parseTranscript(transcriptFromMeet(record));
      if (!t.consent) throw new Error(`${meetingId}: not everyone agreed to the recording`);
      const said = record.entries.filter((e) => new Date(e.endTime) <= until).length;
      return { lines: t.lines.slice(0, said), people: t.participants, ended: said === record.entries.length };
    },
    async post(key, meetingId, text) {
      const sent = await posts.find(key);
      if (sent) return sent;
      log(`${' '.repeat(18)}in ${meetingId}: ${text}`);
      return posts.add(key, 'sim-meeting-message-', { meetingId, text });
    },
  };
}

export function simulatedChat(db: Db, log: (line: string) => void): Chat {
  const messages = store(db, 'chat');
  return {
    async send(key, toEmail, text) {
      const sent = await messages.find(key);
      if (sent) return sent;
      const ref = await messages.add(key, 'sim-message-', { toEmail, text });
      log(`${' '.repeat(18)}chat to ${toEmail.split('@')[0]}: ${text.replaceAll('\n', `\n${' '.repeat(20)}`)}`);
      return ref;
    },
  };
}

/** Keeps what a person wrote in the simulated chat, so that the whole conversation can be shown. */
export const keepChatEvent = (db: Db, number: number, event: ChatEvent) => store(db, 'chat').add(`in:${number}`, 'sim-reply-', { event });

export function simulatedCalendar(db: Db, busy: Record<string, [string, string][]> = {}, date = ''): Calendar {
  const events = store(db, 'calendar');
  return {
    async busy(userId, day) {
      const prepared = day === date ? (busy[userId] ?? []).map(([from, to]) => ({ from: atIst(day, from), to: atIst(day, to) })) : [];
      const booked = await db.outside(`SELECT body FROM simulated_record WHERE system = 'calendar' AND body->'attendees' ? $1 AND NOT body ? 'cancelled'`, [userById(userId).email]);
      return [...prepared, ...booked.map((b) => ({ from: new Date(b.body.from), to: new Date(b.body.to) }))];
    },
    createEvent: (key, event) => events.add(key, 'sim-calendar-event-', event),
    async findEvent(key) { return (await db.outside(`SELECT ref FROM simulated_record WHERE system = 'calendar' AND key = $1 AND NOT body ? 'cancelled'`, [key]))[0]?.ref; },
    cancelEvent: (ref) => events.update(ref, { cancelled: true }),
  };
}

export function simulatedDrive(db: Db): Drive {
  const documents = store(db, 'drive');
  return { saveDocument: (key, title, markdown) => documents.add(key, 'sim-document-', { title, markdown }), findDocument: documents.find,
    search: async (words) => (await db.outside(`SELECT ref, body->>'title' AS title, body->>'markdown' AS text FROM simulated_record WHERE system = 'drive' AND body->>'markdown' ILIKE ANY($1) ORDER BY ref`, [words.map((w) => `%${w}%`)])) as { ref: string; title: string; text: string }[] };
}

export function simulatedTasks(db: Db): Tasks {
  const tasks = store(db, 'fibery');
  return { create: (key, fields) => tasks.add(key, 'sim-task-', fields), findByKey: tasks.find, update: tasks.update, read: async (ref) => {
    const { status, owner, due } = (await db.outside(`SELECT body->>'status' AS status, body->>'owner' AS owner, body->>'due' AS due FROM simulated_record WHERE system = 'fibery' AND ref = $1`, [ref]))[0]!;
    return { status, owner: owner ? userById(owner).name : null, due };
  } };
}

/** What a person does on the GitHub page. No agent and no port can do this. */
export const closePullRequestAsPerson = (db: Db, ref: string, userId: string, state: 'merged' | 'closed' = 'merged') => store(db, 'github').update(ref, { state, closed_by: userId });

export function simulatedGitHub(db: Db): GitHub {
  const pulls = store(db, 'github');
  return {
    readFile: async (path) => readProjectFile(startingDocument(path)),
    openPullRequest: (key, pr) => pulls.add(key, 'sim-pull-request-', pr),
    findPullRequest: pulls.find,
    proposalState: async (key) => (await db.outside(`SELECT coalesce(body->>'state', 'open') AS state, md5(body->>'content') AS head, body->>'closed_by' AS by, body ? 'closed_by' AS "byPerson" FROM simulated_record WHERE system = 'github' AND key = $1`, [key]))[0] as ProposalState,
    readProposal: async (key) => (await db.outside(`SELECT body->>'content' AS content FROM simulated_record WHERE system = 'github' AND key = $1`, [key]))[0]!.content,
  };
}
