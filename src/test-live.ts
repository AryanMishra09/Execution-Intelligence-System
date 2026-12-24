import { randomInt } from 'node:crypto';
import { calendarLeftovers, driveLeftovers, fiberyLeftovers, type Leftover } from '../integrations/cleanup.ts';
import { googleAuth } from '../integrations/google-workspace/auth.ts';
import { googleCalendar } from '../integrations/google-workspace/calendar.ts';
import { googleDrive } from '../integrations/google-workspace/drive.ts';
import { github } from '../integrations/github/github.ts';
import { fiberyClient, fiberyTasks } from '../integrations/project-management/fibery.ts';
import { DOCUMENTS, organisation, userById } from './organisation.ts';
import { addMinutes } from './time.ts';

/** Writes one test record to each connected service, reads it back and deletes it. GitHub is only read, because a closed pull request can never be deleted. */
const env = process.env;
const run = `run_t_${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}${randomInt(100, 1000)}`;
const [KEY, title] = ['live-test', 'Connection test, deleted at once'];
const must = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
const google = env.GOOGLE_REFRESH_TOKEN ? googleAuth({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, refreshToken: env.GOOGLE_REFRESH_TOKEN }) : undefined;

async function roundTrip(create: () => Promise<string>, find: () => Promise<string | undefined>, leftovers: () => Promise<Leftover[]>, mine: (l: Leftover) => boolean): Promise<string> {
  try {
    const [first, second] = [await create(), await find()];
    must(first && second === first, 'the record could not be found again');
    return 'one record created, found and deleted';
  } finally {
    for (const l of (await leftovers()).filter(mine)) await l.remove();
    must(!(await leftovers()).some(mine), 'the test record is still there');
  }
}

const TESTS: [string, boolean, () => Promise<string>][] = [
  ['Fibery', Boolean(env.FIBERY_HOST && env.FIBERY_API_TOKEN), () => {
    const client = fiberyClient(env.FIBERY_HOST, env.FIBERY_API_TOKEN);
    const tasks = fiberyTasks(client, run, (id) => userById(id).name);
    return roundTrip(async () => {
      const ref = await tasks.create(KEY, { title, status: 'draft' });
      must((await tasks.create(KEY, { title, status: 'draft' })) === ref, 'the same key created a second task');
      await tasks.update(ref, { status: 'assigned', owner: 'USR-04', due: '2027-01-05T19:00:00+05:30', scope: 'Test' });
      const seen = await tasks.read(ref);
      must(seen.status === 'assigned' && seen.owner === userById('USR-04').name && Date.parse(seen.due!) === Date.parse('2027-01-05T19:00:00+05:30'), 'status, owner or due date came back different');
      return ref;
    }, () => tasks.findByKey(KEY), () => fiberyLeftovers(client), (l) => l.name.endsWith(title));
  }],
  ['Google Calendar', Boolean(google && env.GOOGLE_CALENDAR_ID), () => {
    const calendar = googleCalendar(google!, env.GOOGLE_CALENDAR_ID, run);
    const from = new Date('2027-02-01T11:00:00+05:30');
    return roundTrip(() => calendar.createEvent(KEY, { title, description: 'Test', from, to: addMinutes(from, 15), attendees: [organisation.users[0]!.email] }), () => calendar.findEvent(KEY), () => calendarLeftovers(google!, env.GOOGLE_CALENDAR_ID!), (l) => l.name.includes(title));
  }],
  ['Google Drive', Boolean(google), () => {
    const drive = googleDrive(google!, env.GOOGLE_DRIVE_FOLDER_ID, run);
    return roundTrip(() => drive.saveDocument(KEY, title, '# Test'), () => drive.findDocument(KEY), () => driveLeftovers(google!), (l) => l.name === title);
  }],
  ['GitHub', Boolean(env.GITHUB_TOKEN && env.GITHUB_OWNER && env.GITHUB_REPO), async () => {
    const text = await github({ owner: env.GITHUB_OWNER, repo: env.GITHUB_REPO, token: env.GITHUB_TOKEN, base: env.GITHUB_DEFAULT_BRANCH || 'main' }, run).readFile(DOCUMENTS['PRD-ONB-001']!.path);
    must(text.length > 0, 'the document is empty');
    return `the requirements document was read (${text.length} characters)`;
  }],
];
await Promise.all(TESTS.map(async ([name, connected, test]) => {
  if (!connected) return console.log(`${name.padEnd(16)} NOT TESTED  no keys in .env`);
  try { console.log(`${name.padEnd(16)} OK          ${await test()}`); } catch (error) { console.log(`${name.padEnd(16)} FAILED      ${(error as Error).message}`); process.exitCode = 1; }
}));
