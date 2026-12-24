import { readFileSync } from 'node:fs';
import { AGENTS } from './governance.ts';
import type { Config } from './config.ts';
import type { Context } from './context.ts';
import { Db } from './db.ts';
import { organisation, userById } from './organisation.ts';
import { SKILLS, sops, SOP_SKILLS } from './skills.ts';
import { Clock } from './time.ts';
import { openAi } from '../integrations/ai/openai.ts';
import { recordedAi, recording, savedFirst } from '../integrations/ai/recorded.ts';
import { github } from '../integrations/github/github.ts';
import { fiberyClient, fiberyTasks } from '../integrations/project-management/fibery.ts';
import { googleAuth } from '../integrations/google-workspace/auth.ts';
import { googleCalendar } from '../integrations/google-workspace/calendar.ts';
import { googleDrive } from '../integrations/google-workspace/drive.ts';
import type { Ai, Meet, Ports } from '../integrations/ports.ts';
import { simulatedCalendar, simulatedChat, simulatedDrive, simulatedGitHub, simulatedMeet, simulatedTasks } from '../integrations/simulated.ts';

/** Stops at the start if a live connection was asked for that does not exist yet. It never falls back to simulated. */
function refuseUnbuilt(config: Config): void {
  const built = new Set(['ai', 'fibery', 'github', 'approver', 'calendar', 'drive']);
  const missing = Object.entries(config.modes).filter(([name, mode]) => mode === 'live' && !built.has(name)).map(([name]) => name);
  if (missing.length) throw new Error(`Live mode is not built yet for: ${missing.join(', ')}`);
}

export function createAi(config: Config): Ai {
  if (config.modes.ai !== 'live') return recordedAi;
  const live = recording(openAi(process.env.OPENAI_API_KEY, config.model));
  return process.env.AI_REUSE_SAVED === 'true' ? savedFirst(live) : live;
}

export type Simulation = { failures?: string[]; meet?: Meet; busy?: Record<string, [string, string][]>; date?: string; githubBase?: string };

export async function createContext(config: Config, schema: string, scenario: string | null, startAt: Date | undefined, log: Context['log'], simulation: Simulation = {}): Promise<Context> {
  refuseUnbuilt(config);
  const env = process.env;
  const db = new Db(config.databaseUrl, schema);
  await db.migrate();
  await seed(db);
  const executionId = `EXE-${schema}`;
  await db.q(`INSERT INTO execution_instance (id, scenario, started_at, status) VALUES ($1,$2,$3,'running') ON CONFLICT DO NOTHING`, [executionId, scenario, startAt ?? new Date()]);
  const google = config.modes.calendar === 'live' || config.modes.drive === 'live' ? googleAuth({ clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, refreshToken: env.GOOGLE_REFRESH_TOKEN }) : undefined;
  const ports: Ports = {
    ai: createAi(config), meet: simulation.meet ?? simulatedMeet(db, log, simulation.failures), chat: simulatedChat(db, log),
    calendar: config.modes.calendar === 'live' ? googleCalendar(google!, env.GOOGLE_CALENDAR_ID, schema) : simulatedCalendar(db, simulation.busy, simulation.date),
    drive: config.modes.drive === 'live' ? googleDrive(google!, env.GOOGLE_DRIVE_FOLDER_ID, schema) : simulatedDrive(db),
    tasks: config.modes.fibery === 'live' ? fiberyTasks(fiberyClient(env.FIBERY_HOST, env.FIBERY_API_TOKEN), schema, (id) => userById(id).name) : simulatedTasks(db),
    github: config.modes.github === 'live' ? github({ owner: env.GITHUB_OWNER, repo: env.GITHUB_REPO, token: env.GITHUB_TOKEN, base: simulation.githubBase ?? (env.GITHUB_DEFAULT_BRANCH || 'main') }, schema) : simulatedGitHub(db),
  };
  return { config, db, clock: new Clock(startAt), ports, executionId, correlationId: `COR-${schema}`, log };
}

/** Opens an earlier run again, at the time of its last event. Without a name, it takes the newest run. */
export async function openRun(config: Config, name: string | undefined, log: (line: string) => void): Promise<Context> {
  const admin = new Db(config.databaseUrl, 'service');
  try {
    const runs = (await admin.q(`SELECT nspname AS name FROM pg_namespace WHERE nspname LIKE 'run\\_%'`)).map((r) => r.name as string);
    const schema = name ?? runs.sort((a, b) => a.slice(6).localeCompare(b.slice(6))).at(-1);
    if (!schema || !runs.includes(schema)) throw new Error('There is no such run. Run a scenario first.');
    const [last] = await admin.q(`SELECT max(occurred_at) AS at FROM ${schema}.execution_event`);
    const calendars = schema.startsWith('run_e') ? {} : JSON.parse(readFileSync(new URL('../tests/fixtures/scenarios/scenario-a.json', import.meta.url), 'utf8')).calendars;
    return await createContext(config, schema, null, last!.at, log, calendars);
  } finally {
    await admin.close();
  }
}

async function seed(db: Db): Promise<void> {
  const { organisation: org, team, users } = organisation;
  await db.q('INSERT INTO organisation (id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING', [org.id, org.name]);
  await db.q('INSERT INTO team (id, organisation_id, name) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [team.id, org.id, team.name]);
  for (const u of users) await db.q('INSERT INTO app_user (id, team_id, name, role, email) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING', [u.id, team.id, u.name, u.role, u.email]);
  for (const [id, a] of Object.entries(AGENTS)) await db.q('INSERT INTO agent (id, name, write_scope) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [id, a.name, a.writes]);
  const rows = (r: { id: string; version: string; path: string }[], pathOf = (p: string) => p) => [r.map((x) => x.id), r.map((x) => x.version), r.map((x) => pathOf(x.path))];
  for (const [entity, values] of [['skill', rows([...SKILLS.values()], (p) => `skills/${p}`)], ['sop', rows(sops())]] as const) await db.q(`INSERT INTO ${entity} (id, version, path, status) SELECT i, v, p, 'draft' FROM unnest($1::text[], $2::text[], $3::text[]) AS x(i, v, p) ON CONFLICT DO NOTHING`, values as unknown[]);
  const skills = [...SKILLS.values()];
  await db.q(`UPDATE skill s SET agent_id = a.id FROM unnest($1::text[], $2::text[]) AS x(skill, owner) JOIN agent a ON a.name = x.owner WHERE s.id = x.skill AND s.agent_id IS NULL`, [skills.map((s) => s.id), skills.map((s) => s.owner)]);
  const links = sops().flatMap((sop) => (SOP_SKILLS[sop.id] ?? []).map((id) => [sop.id, sop.version, id, SKILLS.get(id)!.version]));
  await db.q('INSERT INTO sop_skill SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) ON CONFLICT DO NOTHING', [0, 1, 2, 3].map((i) => links.map((l) => l[i])));
}
