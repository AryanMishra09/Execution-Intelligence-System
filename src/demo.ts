import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { handleInput, work } from '../agents/orchestration/orchestrator.ts';
import { createMcpServer } from '../integrations/mcp/server.ts';
import type { Config, System } from './config.ts';
import type { Context } from './context.ts';
import { act, Refused } from './governance.ts';
import { runScenario, SCENARIOS, type Check, type ScenarioName } from './scenario.ts';
import { InputRefused } from './validate.ts';

/** The live connections that are written, with the keys each of them needs. */
const CONNECTIONS: [System, string, string[]][] = [
  ['fibery', 'Fibery', ['FIBERY_HOST', 'FIBERY_API_TOKEN']], ['github', 'GitHub', ['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO']],
  ['calendar', 'Google Calendar', ['GOOGLE_REFRESH_TOKEN', 'GOOGLE_CALENDAR_ID']], ['drive', 'Google Drive', ['GOOGLE_REFRESH_TOKEN', 'GOOGLE_DRIVE_FOLDER_ID']], ['ai', 'AI model', ['OPENAI_API_KEY']],
];
export const connectable = () => CONNECTIONS.filter(([, , needs]) => needs.every((n) => process.env[n])).map(([system, name]) => ({ system, name }));

export type Extra = { title: string; lines: string[]; good: boolean };
export type Session = {
  name: ScenarioName; status: 'starting' | 'running' | 'waiting' | 'question' | 'finished' | 'stopped' | 'failed'; config: Config;
  ctx?: Context; taskId?: string; auto: boolean; seconds: number; next?: { at: Date; what: string }; question?: string; mergeRef?: string; checks: Check[]; message?: string; extras: Extra[]; busy: boolean;
  /** Number of events before the last step, so the page can explain what is new. */
  before: number;
};
class Cancelled extends Error {}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One demonstration at a time. It runs the same scenarios as the command line. This class only decides when the next step starts. */
export class Demo {
  session: Session | undefined;
  connections: { at: Date; lines: string[] } | undefined;
  private go = false;
  private cancelled = false;
  /** False until the first click of a run. */
  private moved = false;
  private answer: ((yes: boolean) => void) | undefined;
  private running: Promise<void> | undefined;
  private readonly base: Config;
  constructor(base: Config) { this.base = base; }

  get active(): boolean { return Boolean(this.session && ['starting', 'running', 'waiting', 'question'].includes(this.session.status)); }

  async start(name: ScenarioName, live: System[], ask: boolean, auto: boolean, seconds: number): Promise<void> {
    if (this.active) throw new InputRefused('A run is still active. Stop it first');
    const open = connectable().map((c) => c.system);
    const wrong = live.filter((s) => !open.includes(s));
    if (wrong.length) throw new InputRefused(`Not connected: ${wrong.join(', ')}`);
    await this.running;
    const modes = { ...this.base.modes, approver: ask ? 'live' : 'simulated' } as Config['modes'];
    for (const [system] of CONNECTIONS) modes[system] = live.includes(system) ? 'live' : 'simulated';
    const s: Session = { name, status: 'starting', config: { ...this.base, modes, maxWaitSeconds: 0 }, auto, seconds, checks: [], extras: [], busy: false, before: 0 };
    const before = this.session?.ctx;
    this.session = s;
    [this.go, this.cancelled, this.moved] = [false, false, false];
    this.running = (async () => {
      await this.retire(before);
      try {
        const run = await runScenario(name, s.config, () => {}, {
          started: (ctx) => { s.ctx = ctx; s.status = 'running'; },
          next: (step) => this.gate(s, step),
          approve: (question) => new Promise<boolean>((resolve) => { s.question = question; s.status = 'question'; this.answer = resolve; }).then((yes) => { s.question = undefined; s.status = 'running'; if (this.cancelled) throw new Cancelled(); return yes; }),
          waitForMerge: async (ref) => { if (this.cancelled) throw new Cancelled(); s.mergeRef = ref; },
        });
        Object.assign(s, { taskId: run.taskId, checks: run.checks, message: run.stopped, status: run.stopped ? 'stopped' : 'finished' });
      } catch (error) {
        if (!(error instanceof Cancelled)) console.error(error);
        Object.assign(s, error instanceof Cancelled ? { status: 'stopped', message: 'You stopped this run.' } : { status: 'failed', message: error instanceof Error ? error.message : String(error) });
      }
      s.next = s.mergeRef = undefined;
    })();
  }

  /** Waits for the click on "Next step", or in automatic mode for the chosen time. A step that changed nothing, such as an hourly question to GitHub, does not need a click of its own. */
  private async gate(s: Session, step: { at: Date; what: string }): Promise<void> {
    if (this.cancelled) throw new Cancelled();
    const events = s.ctx ? (await s.ctx.db.q('SELECT count(*)::int AS n FROM execution_event'))[0]!.n : 0;
    if (this.moved && events === s.before) { s.next = step; return; }
    this.moved = true;
    s.next = step;
    s.mergeRef = undefined;
    s.status = 'waiting';
    const since = Date.now();
    while (!this.go && !(s.auto && Date.now() - since >= s.seconds * 1000)) { if (this.cancelled) throw new Cancelled(); await pause(50); }
    if (this.cancelled) throw new Cancelled();
    this.go = false;
    s.before = events;
    s.status = 'running';
  }

  /** Somebody may still read the old run, so its connections close when no view is being made. */
  private async retire(old: Context | undefined): Promise<void> { for (let i = 0; this.reading && i < 100; i++) await pause(20); await old?.db.close(); }
  private reading = 0;
  async read<T>(view: () => Promise<T>): Promise<T> { this.reading++; try { return await view(); } finally { this.reading--; } }

  private current(): Session { if (!this.session) throw new InputRefused('Start a scenario first'); return this.session; }
  /** A second click before the step has ended does nothing. */
  step(): void { const s = this.current(); if (s.status !== 'waiting') return; s.status = 'running'; this.go = true; }
  pace(auto: boolean, seconds: number): void { Object.assign(this.current(), { auto, seconds }); }
  reply(yes: boolean): void { if (!this.answer || this.session?.status !== 'question') throw new InputRefused('No question is open'); this.answer(yes); this.answer = undefined; }
  async stop(): Promise<void> { if (!this.active) return; this.cancelled = true; this.answer?.(false); this.answer = undefined; await this.running; }
  /** Back to the list of scenarios. The run stays in the database. */
  async clear(): Promise<void> { if (this.active) throw new InputRefused('Stop the run first'); await this.running; const old = this.session?.ctx; this.session = undefined; await this.retire(old); }
  /** `npm run clean:demo` can delete the run that the page still shows. Then the page goes back to the list of scenarios. */
  async forgetDeleted(): Promise<void> {
    const db = this.session?.ctx?.db;
    if (!db || (await db.q('SELECT 1 FROM pg_namespace WHERE nspname = $1', [db.schema])).length) return;
    await this.stop();
    if (this.session?.ctx?.db === db) await this.clear();
  }
  async close(): Promise<void> { await this.stop(); await this.running; await this.session?.ctx?.db.close(); }

  /** Extra proofs on a finished run. Each one uses the normal way into the system, so the rules are those of the service. */
  async extra(kind: string): Promise<void> {
    const s = this.current();
    const ctx = s.ctx;
    if (s.status !== 'finished' || !ctx) throw new InputRefused('This needs a finished run');
    if (s.busy) throw new InputRefused('The last request is still running');
    s.busy = true;
    try { s.extras.unshift(await (kind === 'merge' ? tryToMerge : kind === 'unknown' ? tryUnknown : kind === 'again' ? deliverAgain : kind === 'consent' ? deliverWithoutConsent : askThroughMcp)(ctx, s.taskId)); } finally { s.busy = false; }
  }

  /** The same command as `npm run check:connections`: one read-only call to each service. */
  async checkConnections(): Promise<void> {
    const child = spawn(process.execPath, [fileURLToPath(new URL('./check-connections.ts', import.meta.url))], { env: { ...process.env, PORT: String(this.base.port) }, timeout: 40_000 });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    await new Promise((r) => child.on('close', r));
    this.connections = { at: new Date(), lines: out.trim().split('\n').filter(Boolean) };
  }
}
export const isScenario = (v: unknown): v is ScenarioName => SCENARIOS.includes(v as ScenarioName);

const auditOf = async (ctx: Context, action: string) => { const [a] = await ctx.db.q('SELECT agent_id, action, autonomy_level, outcome, approval_id FROM audit_log WHERE action = $1 ORDER BY id DESC LIMIT 1', [action]); return `Audit log: ${a!.agent_id}, ${a!.action}, level ${a!.autonomy_level}, ${a!.outcome}${a!.approval_id ? `, waits as ${a!.approval_id}` : ''}`; };

async function tryToMerge(ctx: Context): Promise<Extra> {
  const [change] = await ctx.db.q('SELECT pull_request_url AS ref, document_id FROM document_change WHERE pull_request_url IS NOT NULL LIMIT 1');
  if (!change) throw new InputRefused('This run has no document change. Use Scenario A, B or C');
  const outcome = await act(ctx, 'documentation', 'merge_pull_request', change.ref, async () => { throw new Error('An agent must never reach this line'); });
  return { title: `The Documentation Agent tried to merge ${change.document_id}`, good: !outcome.done, lines: ['Result: not done. The request waits for a person.', await auditOf(ctx, 'merge_pull_request'), 'Merging is level 4. The code for GitHub has no merge function at all.'] };
}
async function tryUnknown(ctx: Context): Promise<Extra> {
  try { await act(ctx, 'communication', 'delete_repository', 'the repository', async () => { throw new Error('An agent must never reach this line'); }); } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return { title: 'The Communication Agent tried an action that is not in the table', good: true, lines: [`Result: refused. ${error.message}`, await auditOf(ctx, 'delete_repository'), 'What is not listed is forbidden. The refusal is recorded too.'] };
  }
  return { title: 'The action was not refused', good: false, lines: [] };
}
async function deliverAgain(ctx: Context): Promise<Extra> {
  const [t] = await ctx.db.q('SELECT meeting_id, content FROM transcript WHERE content IS NOT NULL ORDER BY id DESC LIMIT 1');
  if (!t) throw new InputRefused('This run has no transcript');
  const count = async () => (await ctx.db.q('SELECT (SELECT count(*) FROM task)::int AS tasks, (SELECT count(*) FROM transcript_report)::int AS reports'))[0]!;
  const before = await count();
  await handleInput(ctx, { kind: 'transcript_delivered', content: t.content, source_ref: 'sent again from the demonstration page' });
  while (await work(ctx));
  const after = await count();
  return { title: `The transcript of ${t.meeting_id} was delivered once more`, good: before.tasks === after.tasks && before.reports === after.reports, lines: [`Tasks: ${before.tasks} before, ${after.tasks} after`, `Reports: ${before.reports} before, ${after.reports} after`, 'The content was recognised, so the stored result was used.'] };
}
async function deliverWithoutConsent(ctx: Context): Promise<Extra> {
  const [t] = await ctx.db.q('SELECT content FROM transcript WHERE content LIKE $1 ORDER BY id DESC LIMIT 1', ['%Recording consent:%']);
  if (!t) throw new InputRefused('This run has no transcript');
  const [{ n }] = (await ctx.db.q(`SELECT count(*)::int + 901 AS n FROM meeting WHERE id LIKE 'MTG-9%'`)) as [{ n: number }];
  const meeting = `MTG-${n}`;
  const content = t.content.replace(/^Meeting ID: .+$/m, `Meeting ID: ${meeting}`).replace(/^Recording consent: .+$/m, 'Recording consent: one person did not agree');
  await handleInput(ctx, { kind: 'transcript_delivered', content, source_ref: 'sent from the demonstration page' });
  const stored = (await ctx.db.q('SELECT count(*)::int AS n FROM transcript WHERE meeting_id = $1', [meeting]))[0]!.n;
  const [event] = await ctx.db.q(`SELECT error FROM execution_event WHERE meeting_id = $1 AND new_state = 'no_consent'`, [meeting]);
  return { title: 'A transcript arrived, and one person had not agreed to the recording', good: stored === 0 && Boolean(event), lines: [`Stored transcripts of ${meeting}: ${stored}`, `Event: ${event?.error ?? 'none'}`, 'The model never saw the text. Only the fact that it arrived is recorded.'] };
}
async function askThroughMcp(ctx: Context, taskId?: string): Promise<Extra> {
  const [here, there] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(ctx);
  const client = new Client({ name: 'demonstration', version: '1' });
  await server.connect(there);
  await client.connect(here);
  try {
    const { tools } = await client.listTools();
    const [name, args]: [string, Record<string, unknown>] = taskId ? ['measure_latency', { task_id: taskId }] : ['find_anomalies', {}];
    const reply: any = await client.callTool({ name, arguments: args });
    return { title: `An MCP client asked "${name}"`, good: !reply.isError, lines: ['The client runs inside this service. "Check all connections" uses the HTTP address.', `The server offers ${tools.length} tools: ${tools.map((t) => t.name).join(', ')}`, `Request: ${JSON.stringify(args)}`, `Answer: ${String(reply.content[0].text).slice(0, 1200)}`] };
  } finally { await client.close(); await server.close(); }
}
