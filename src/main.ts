import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { work } from '../agents/orchestration/orchestrator.ts';
import { loadConfig, type Config } from './config.ts';
import { enqueue } from './jobs.ts';
import { createService } from './server.ts';
import { createContext, openRun } from './setup.ts';
import { iso, istDate } from './time.ts';
import { serveMcp } from '../integrations/mcp/server.ts';
import { runScenario, saveTrace, SCENARIOS } from './scenario.ts';

const USAGE = 'Usage: main.ts serve | scenario <a|b|c|d|e|f|all> | mcp [run]';

function showModes(config: Config): void {
  console.log('Modes: ' + Object.entries(config.modes).map(([name, mode]) => `${name}=${mode === 'live' ? 'LIVE' : 'simulated'}`).join('  '));
}

/** With APPROVER_MODE=live a person answers in the terminal. */
async function askPerson(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) throw new Error('APPROVER_MODE=live needs a terminal in which a person can answer');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try { return /^y(es)?$/i.test((await terminal.question(`\n>>> ${question} [y/n] `)).trim()); } finally { terminal.close(); }
}

async function scenarios(config: Config, which: string): Promise<boolean> {
  const names = which === 'all' ? SCENARIOS : SCENARIOS.filter((n) => n === which);
  if (!names.length) throw new Error(USAGE);
  let ok = true;
  for (const name of names) {
    console.log(`\n=== Scenario ${name.toUpperCase()} ===`);
    showModes(config);
    const run = await runScenario(name, config, console.log, { approve: askPerson });
    if (run.stopped) { console.log(`\n${run.stopped}`); ok = false; await run.ctx.db.close(); continue; }
    console.log('\nChecks against the expected outcome');
    for (const c of run.checks) console.log(`  ${c.passed ? 'PASS' : 'FAIL'}  ${c.name}${c.passed ? '' : `: found ${JSON.stringify(c.found)}`}`);
    console.log(`Trace: ${await saveTrace(name, run)}   Database schema: ${run.ctx.db.schema}`);
    ok &&= run.checks.every((c) => c.passed);
    await run.ctx.db.close();
  }
  return ok;
}

/** One line of JSON for each event, message and error, so that a log tool can search and filter them. */
const logJson = (level: 'info' | 'error', more: object) => console[level === 'error' ? 'error' : 'log'](JSON.stringify({ logged_at: new Date().toISOString(), level, ...more }));

async function serve(config: Config): Promise<void> {
  const ctx = await createContext(config, 'service', null, undefined, (line, record) => logJson('info', record ?? { message: line.trim() }));
  const server = createService(ctx, { webhook: process.env.WEBHOOK_SECRET, mcp: process.env.MCP_TOKEN });
  server.listen(config.port, config.host, () => { showModes(config); console.log(`Service ready. Dashboard: http://localhost:${config.port}`); });
  let running = true;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { running = false; });
  // The worker takes one job after another. A restart loses nothing, because jobs and timers are in the database.
  while (running) {
    try {
      await enqueue(ctx, `retention:${istDate(ctx.clock.now())}`, 'propose_retention', {});
      await enqueue(ctx, `watch:${iso(ctx.clock.now()).slice(0, 13)}`, 'watch', {});
      if (!(await work(ctx))) await sleep(1000);
    } catch (error) { logJson('error', { message: error instanceof Error ? error.stack : String(error) }); await sleep(5000); }
  }
  server.closeAllConnections();
  server.close();
  await ctx.db.close();
}

const [command, argument = 'all'] = process.argv.slice(2);
try {
  const config = loadConfig();
  if (command === 'serve') await serve(config);
  else if (command === 'scenario') process.exitCode = (await scenarios(config, argument.toLowerCase())) ? 0 : 1;
  else if (command === 'mcp') serveMcp(await openRun(config, process.argv[3], console.error)); // Standard output belongs to the protocol.
  else throw new Error(USAGE);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
