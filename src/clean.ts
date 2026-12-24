import { calendarLeftovers, driveLeftovers, fiberyLeftovers, githubLeftovers, isRun, type Leftover } from '../integrations/cleanup.ts';
import { googleAuth } from '../integrations/google-workspace/auth.ts';
import { fiberyClient } from '../integrations/project-management/fibery.ts';
import { loadConfig } from './config.ts';
import { Db } from './db.ts';

/**
 * Removes what earlier scenario runs left behind, so that a demonstration starts clean. Without --yes it only shows the list.
 * It works for every service whose keys are in .env, also when the mode of that service is simulated now.
 */
const env = process.env;
const really = process.argv.includes('--yes');
const google = env.GOOGLE_REFRESH_TOKEN ? googleAuth({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, refreshToken: env.GOOGLE_REFRESH_TOKEN }) : undefined;
const db = new Db(loadConfig().databaseUrl, 'service');

const localRuns = async (): Promise<Leftover[]> => (await db.q(`SELECT nspname AS name FROM pg_namespace WHERE nspname LIKE 'run\\_%' OR nspname ~ '^test_[0-9a-f]{12}$' ORDER BY 1`))
  .filter(({ name }) => isRun(name) || name.startsWith('test_')).map(({ name }) => ({ system: 'Local run', name, remove: () => db.q(`DROP SCHEMA "${name}" CASCADE`) }));

const places: [string, boolean, () => Promise<Leftover[]>][] = [
  ['Fibery', Boolean(env.FIBERY_HOST && env.FIBERY_API_TOKEN), () => fiberyLeftovers(fiberyClient(env.FIBERY_HOST, env.FIBERY_API_TOKEN))],
  ['Google Calendar', Boolean(google && env.GOOGLE_CALENDAR_ID), () => calendarLeftovers(google!, env.GOOGLE_CALENDAR_ID!)],
  ['Google Drive', Boolean(google), () => driveLeftovers(google!)],
  ['GitHub', Boolean(env.GITHUB_TOKEN && env.GITHUB_OWNER && env.GITHUB_REPO), () => githubLeftovers({ owner: env.GITHUB_OWNER, repo: env.GITHUB_REPO, token: env.GITHUB_TOKEN })],
  ['Local database', true, localRuns],
];

/** One place that cannot be reached does not stop the others, but the command then ends with an error. */
async function clean([place, connected, find]: (typeof places)[number]): Promise<string> {
  if (!connected) return `${place}: not connected, skipped`;
  const found = await find();
  if (!really) return `${place}: ${found.length} to delete${found.map((f) => `\n  ${f.system}  ${f.name}`).join('')}`;
  for (const f of found) await f.remove();
  const left = (await find()).length;
  if (left) throw new Error(`${left} of ${found.length} are still there`);
  return `${place}: ${found.length} deleted, none left`;
}
const results = await Promise.allSettled(places.map(clean));
for (const [i, r] of results.entries()) {
  if (r.status === 'fulfilled') console.log(r.value);
  else { console.error(`${places[i]![0]}: failed. ${r.reason?.message ?? r.reason}`); process.exitCode = 1; }
}
if (!really) console.log('\nNothing was deleted. To delete this list, run: npm run clean:demo -- --yes');
await db.close();
