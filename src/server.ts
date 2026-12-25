import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { comparePlatform, handleInput, type Input } from '../agents/orchestration/orchestrator.ts';
import { createMcpServer } from '../integrations/mcp/server.ts';
import { dashboardPage, isView, olderRunPage, runsPage, type RunInfo } from '../observability/dashboards/dashboard.ts';
import { demoShell, demoView } from '../observability/dashboards/demo-page.ts';
import { assignmentPage, homePage, limitsPage, measuresPage, meetingPage } from '../observability/dashboards/pages.ts';
import { readProjectFile } from '../integrations/simulated.ts';
import { Demo, isScenario } from './demo.ts';
import type { Context } from './context.ts';
import { Db, MIGRATIONS } from './db.ts';
import { Clock } from './time.ts';
import { InputRefused, validator } from './validate.ts';
import { HANDOFF_PARTS } from '../agents/project-management/handoff.ts';
import { FEEDBACK_EXTRAS } from '../agents/observability/feedback.ts';

const MAX_BODY = 1_000_000;
const MAX_AGE_MS = 5 * 60_000;
const id = { type: 'string', minLength: 1, maxLength: 200 };
const text = { type: 'string', minLength: 1, maxLength: 5_000 };
const message = (kind: string, properties: object, optional: object = {}) => ({ type: 'object', additionalProperties: false, required: ['kind', ...Object.keys(properties)], properties: { kind: { const: kind }, ...properties, ...optional } });
/** Every message from outside must match one of these forms. */
const INPUTS = validator({ oneOf: [
  message('meeting_started', { user: id, meeting_id: id }), message('meeting_completed', { meeting_id: id }), message('transcript_delivered', { content: { type: 'string', minLength: 1 }, source_ref: id }),
  message('proposal_response', { user: id, response: { enum: ['accept', 'reject'] }, text }, { proposal: id, suggested: id }),
  message('change_requested', { user: id, task_id: id, text, change: { oneOf: ['due', 'scope', 'owner'].map((f) => ({ type: 'object', additionalProperties: false, required: [f], properties: { [f]: text, ...(f === 'due' ? { milestones: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'due'], properties: { title: text, due: text } } } } : {}) } })) } }), message('change_answered', { user: id, task_id: id, accepted: { type: 'boolean' }, text }),
  message('extraction_confirmed', { user: id, text, meeting_id: id, tasks: { type: 'array', items: { type: 'object', required: ['action_id', 'details'], properties: { action_id: id, details: { type: 'object' } } } } }, { rejected_decisions: { type: 'array', items: id }, dismissed_actions: { type: 'array', items: id }, questions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['question', 'to'], properties: { question: text, to: id } } } }),
  message('message_answered', { user: id, request: id, text }, { people: { type: 'array', items: id }, time: id, meeting: { type: 'boolean' } }),
  message('meeting_requested', { user: id, meeting_id: id, text, people: { type: 'array', minItems: 1, items: id } }, { minutes: { type: 'integer', minimum: 5, maximum: 240 }, date: { type: 'string', pattern: '^\\d{4}-\\d\\d-\\d\\d$' } }),
  message('task_acknowledged', { user: id, task_id: id, text }), message('chat_reply', { user: id, task_id: id, text }),
  message('deliverable_submitted', { user: id, task_id: id, document: id, text }, { test_evidence: text }), message('validation_result', { user: id, task_id: id, result: { enum: ['accepted', 'failed'] }, text }),
  message('handoff_started', { user: id, task_id: id, to: id, package: { type: 'object', additionalProperties: false, properties: Object.fromEntries(HANDOFF_PARTS.map((p) => [p, { type: 'string', maxLength: 5_000 }])) } }), message('handoff_answered', { user: id, task_id: id, accepted: { type: 'boolean' }, text }),
  message('document_reviewed', { user: id, change_id: id, result: { enum: ['approved', 'changes_requested'] }, text }),
  message('feedback_given', { user: id, meeting_id: id, expected: text, happened: text }, Object.fromEntries(FEEDBACK_EXTRAS.map((f) => [f, text]))), message('feedback_answered', { user: id, feedback_id: id, timestamp: { type: 'string', pattern: '^\\d\\d:\\d\\d:\\d\\d$' }, missing: { enum: ['decision', 'reason'] }, text, impact: text }, { frequency: text }),
  message('revision_ready', { user: id, proposal_id: id, version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$' } }), message('improvement_decided', { user: id, proposal_id: id, version: id, accepted: { type: 'boolean' }, text }, { accept_failed_checks: { type: 'boolean' } }),
  message('milestone_reached', { user: id, task_id: id, milestone: text, text }), message('meeting_cancelled', { user: id, proposal: id, text }, { reschedule: { type: 'boolean' }, suggested: id }),
  message('request_answered', { user: id, request: id, result: { enum: ['done', 'problem'] }, text }),
  message('release_reversed', { user: id, proposal_id: id, text }),
  message('dependency_scheduled', { user: id, task_id: id, date: id, text }), message('escalation_answered', { user: id, approval_id: id, accepted: { type: 'boolean' } }),
  message('deletion_answered', { user: id, approval_id: id, accepted: { type: 'boolean' } }),
] });

export const sign = (secret: string, timestamp: string, body: string) => createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };

class Refusal extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

async function read(request: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  // The rest of a large message is read and dropped, up to a limit. Otherwise the connection breaks before the answer arrives.
  for await (const part of request) { size += part.length; if (size <= MAX_BODY) parts.push(part); else if (size > MAX_BODY * 10) break; }
  if (size > MAX_BODY) throw new Refusal(413, 'The message is too large');
  return Buffer.concat(parts).toString('utf8');
}

export type Secrets = { webhook?: string; mcp?: string };

/** The HTTP side of the service. Messages need a signature, and MCP needs a token. The pages answer only on this computer. They only read, except the demonstration page, which starts scenario runs. */
export function createService(ctx: Context, secrets: Secrets): Server {
  const demo = new Demo(ctx.config);
  const mcp = createMcpHandler(() => createMcpServer(ctx), { onerror: () => {} });

  async function signedInput(request: IncomingMessage): Promise<{ input: Input; signature: string }> {
    if (!secrets.webhook) throw new Refusal(503, 'WEBHOOK_SECRET is not set');
    const body = await read(request);
    const [timestamp, signature] = [String(request.headers['x-timestamp'] ?? ''), String(request.headers['x-signature'] ?? '')];
    if (!same(signature, sign(secrets.webhook, timestamp, body))) throw new Refusal(401, 'The signature is wrong');
    if (!(Math.abs(Date.now() - Number(timestamp)) <= MAX_AGE_MS)) throw new Refusal(401, 'The message is too old');
    let input: unknown;
    try { input = JSON.parse(body); } catch { throw new Refusal(400, 'The message is not JSON'); }
    // The database cannot store the zero character.
    if (INPUTS(input).length || JSON.stringify(input).includes('\\u0000')) throw new Refusal(400, 'The message has a wrong form');
    return { input: input as Input, signature };
  }

  /**
   * Handles a message once. The signature and all effects are saved together or not at all. If the same message arrives
   * while the first one is still running, the second waits for the result: it is dropped after a success and handled after a failure.
   */
  const handleOnce = async (input: Input, signature: string) => {
    await comparePlatform(ctx, input);
    return ctx.db.tx(async (t) => {
      const now = new Date();
      const [first] = await t.q('INSERT INTO received_message (signature, received_at) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING signature', [signature, now]);
      if (!first) return;
      await handleInput(ctx, input);
      await t.q('DELETE FROM received_message WHERE signature IN (SELECT signature FROM received_message WHERE received_at < $1 FOR UPDATE SKIP LOCKED)', [new Date(now.getTime() - 4 * MAX_AGE_MS)]);
    }, undefined, true);
  };

  async function runs(only?: string): Promise<RunInfo[]> {
    const names = await ctx.db.q(`SELECT nspname AS name FROM pg_namespace n WHERE (nspname LIKE 'run\\_%' OR nspname = $1) AND EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = n.oid AND c.relname = 'execution_event') AND ($2::text IS NULL OR nspname = $2)`, [ctx.db.schema, only ?? null]);
    // A run can be created or deleted at this moment. Then it is left out of the list.
    const found = await Promise.allSettled(names.map(async ({ name }) => (await ctx.db.q(`SELECT $1::text AS schema, (SELECT scenario FROM ${name}.execution_instance LIMIT 1) AS scenario, (SELECT status FROM ${name}.execution_instance LIMIT 1) AS status, (SELECT count(*)::int FROM ${name}.schema_migration) AS version, count(*)::int AS events, max(occurred_at) AS last FROM ${name}.execution_event`, [name]))[0] as RunInfo));
    const all = found.flatMap((f) => (f.status === 'fulfilled' ? [f.value] : []));
    const stamp = (r: RunInfo) => (r.schema.match(/\d+$/)?.[0] ?? '9');
    return all.sort((a, b) => stamp(b).localeCompare(stamp(a)));
  }

  async function dashboard(url: URL): Promise<string> {
    if (url.pathname === '/') return homePage();
    if (url.pathname === '/demo') return demoShell();
    if (url.pathname === '/assignment') return assignmentPage();
    if (url.pathname === '/runs') return runsPage(await runs());
    if (url.pathname === '/meeting') return meetingPage(ctx.ports.ai, url.searchParams.get('id'));
    if (url.pathname === '/limits') return limitsPage();
    if (url.pathname === '/measures') return measures();
    const [, schema, view] = url.pathname.match(/^\/runs\/([a-z0-9_]+)\/([a-z]+)$/) ?? [];
    const run = schema && view && isView(view) ? (await runs(schema))[0] : undefined;
    if (!run) throw new Refusal(404, 'Not found');
    if (schema === ctx.db.schema) return dashboardPage(ctx, view as any, url.searchParams);
    if (run.version < MIGRATIONS) return olderRunPage(run);
    const db = new Db(ctx.config.databaseUrl, schema!);
    try { return await dashboardPage({ ...ctx, db, clock: new Clock(run.last ?? undefined) }, view as any, url.searchParams); } finally { await db.close(); }
  }

  async function measures(): Promise<string> {
    const newest = new Map<string, RunInfo>();
    for (const r of await runs()) if (r.status === 'completed' && r.version >= MIGRATIONS && r.scenario && !newest.has(r.scenario)) newest.set(r.scenario, r);
    const open = [...newest].sort().map(([scenario, r]) => ({ scenario, schema: r.schema, ctx: { ...ctx, db: new Db(ctx.config.databaseUrl, r.schema), clock: new Clock(r.last ?? undefined) } }));
    try { return await measuresPage(open); } finally { await Promise.all(open.map((r) => r.ctx.db.close())); }
  }

  /** A click on the demonstration page. The extra header cannot be sent by another website, so no other page can start a run. */
  async function click(request: IncomingMessage): Promise<void> {
    if (request.method !== 'POST') throw new Refusal(405, 'Use POST');
    if (request.headers['x-demo'] !== '1' || (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`)) throw new Refusal(403, 'Only the demonstration page can do this');
    let c: any;
    try { c = JSON.parse(await read(request)); } catch (error) { if (error instanceof Refusal) throw error; throw new Refusal(400, 'The message is not JSON'); }
    const seconds = Math.min(30, Math.max(0, Number(c?.seconds) || 0));
    try {
      switch (c?.do) {
        case 'start': if (!isScenario(c.scenario) || !Array.isArray(c.live)) throw new Refusal(400, 'Unknown scenario'); return await demo.start(c.scenario, c.live.map(String), Boolean(c.ask), Boolean(c.auto), seconds);
        case 'step': return demo.step();
        case 'pace': return demo.pace(Boolean(c.auto), seconds);
        case 'reply': return demo.reply(Boolean(c.yes));
        case 'stop': return await demo.stop();
        case 'new': return await demo.clear();
        case 'extra': return await demo.extra(String(c.kind));
        case 'connections': return await demo.checkConnections();
        default: throw new Refusal(400, 'Unknown action');
      }
    } catch (error) { if (error instanceof InputRefused) throw new Refusal(422, error.message); throw error; }
  }

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const json = (status: number, body: object) => void response.writeHead(status, { 'content-type': 'application/json', ...(request.complete ? {} : { connection: 'close' }) }).end(JSON.stringify(body));
    const url = new URL(request.url ?? '/', 'http://localhost');
    try {
      if (url.pathname === '/health') {
        await ctx.db.q('SELECT 1').catch(() => { throw new Refusal(503, 'The database is not available'); });
        return json(200, { status: 'ok', modes: ctx.config.modes });
      }
      if (url.pathname === '/webhooks/transcript' || url.pathname === '/inputs') {
        if (request.method !== 'POST') throw new Refusal(405, 'Use POST');
        const { input, signature } = await signedInput(request);
        if (url.pathname === '/webhooks/transcript' && input.kind !== 'transcript_delivered') throw new Refusal(400, 'This address accepts transcripts only');
        try { await handleOnce(input, signature); } catch (error) {
          if (error instanceof InputRefused) throw new Refusal(422, error.message);
          console.error(error);
          throw new Refusal(503, 'The message could not be handled now. Send it again later');
        }
        return json(202, { status: 'accepted' });
      }
      if (url.pathname === '/mcp') {
        if (!secrets.mcp) throw new Refusal(503, 'MCP_TOKEN is not set');
        if (!same(String(request.headers.authorization ?? ''), `Bearer ${secrets.mcp}`)) throw new Refusal(401, 'The token is wrong');
        const headers = Object.entries(request.headers).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)] as [string, string]]));
        const reply = await mcp.fetch(new Request(url, { method: request.method, headers, ...(request.method === 'POST' ? { body: await read(request) } : {}) }));
        response.writeHead(reply.status, Object.fromEntries(reply.headers));
        if (reply.body) for await (const part of reply.body as any) response.write(part);
        return void response.end();
      }
      // A tunnel makes the webhook public. The dashboard must not become public with it, even if the tunnel changes the host name.
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '') || Object.keys(request.headers).some((h) => h === 'forwarded' || h.startsWith('x-forwarded-'))) throw new Refusal(403, 'The dashboard opens only on this computer');
      if (url.pathname === '/demo/do') { await click(request); return json(200, { status: 'ok' }); }
      if (request.method !== 'GET') throw new Refusal(405, 'Use GET');
      if (url.pathname === '/demo.js') return void response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(readProjectFile('observability/dashboards/demo.js'));
      if (url.pathname === '/demo/view') { await demo.forgetDeleted(); return void response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(await demoView(demo)); }
      const html = await dashboard(url);
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; connect-src 'self'; script-src 'self' 'unsafe-hashes' 'sha256-osjxnKEPL/pQJbFk1dKsF7PYFmTyMWGmVSiL9inhxJY='; form-action 'self'", 'x-content-type-options': 'nosniff' }).end(html);
    } catch (error) {
      if (error instanceof Refusal) return json(error.status, { error: error.message });
      console.error(error);
      if (!response.headersSent) json(500, { error: 'Internal error' }); else response.end();
    }
  }
  const server = createServer((request, response) => void answer(request, response));
  server.on('close', () => { void mcp.close(); void demo.close(); });
  return server;
}
