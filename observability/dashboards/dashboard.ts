import { bottlenecks, findAnomalies } from '../../agents/observability/anomalies.ts';
import { latencies, THRESHOLDS } from '../../agents/observability/agent.ts';
import { agentCost, kpis } from '../../agents/observability/reporting.ts';
import type { Context } from '../../src/context.ts';
import { iso, istDate, istTime } from '../../src/time.ts';

/** Every value goes through `h`, because transcripts and replies are text that other people wrote. */
export class Html { readonly text: string; constructor(text: string) { this.text = text; } }
const escape = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const render = (v: unknown): string => (v instanceof Html ? v.text : Array.isArray(v) ? v.map(render).join('') : escape(v));
export const h = (parts: TemplateStringsArray, ...values: unknown[]) => new Html(parts.reduce((out, part, i) => out + part + (i < values.length ? render(values[i]) : ''), ''));

const VIEWS = { overview: 'Execution overview', communication: 'Communication health', dependencies: 'Dependency map', chronology: 'Execution chronology', latency: 'Latency and anomalies', workspace: 'Chat and Meet', kpis: 'KPIs and improvements' } as const;
export type View = keyof typeof VIEWS | 'events';
export const isView = (v: string): v is View => v in VIEWS || v === 'events';

const CSS = `:root{color-scheme:light;--page:#f9f9f9;--surface:#fff;--ink:#191919;--ink2:#666;--line:#e7e7e7;--axis:#c2c2c2;--series:#257de0;--good:#0aac23;--warning:#fbb315;--critical:#dc3c3d}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#303030;--axis:#474747;--series:#338ced}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:15px/1.5 system-ui,sans-serif}main,header{max-width:1120px;margin:auto;padding:0 24px}header{padding-top:24px}
h1{font-size:22px;margin:0}h2{font-size:17px;margin:32px 0 8px}p{margin:4px 0 12px;max-width:75ch}.quiet,small,th{color:var(--ink2)}a{color:inherit;text-underline-offset:3px}
nav{display:flex;flex-wrap:wrap;gap:4px 20px;margin:16px 0;border-bottom:1px solid var(--line)}nav a{padding:8px 0;text-decoration:none;color:var(--ink2)}nav a[aria-current]{color:var(--ink);box-shadow:inset 0 -2px var(--ink)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}.tile{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:12px 16px;text-decoration:none}.tile b{display:block;font-size:26px;font-weight:600}
.wrap{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:8px}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:8px 12px;border-bottom:1px solid var(--line)}tr:last-child td{border-bottom:0}th{font-weight:500;font-size:13px;white-space:nowrap}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}td.t{white-space:nowrap}
.state{white-space:nowrap}.state::before{content:attr(data-icon);display:inline-block;width:1.2em;font-weight:700}.critical::before{color:var(--critical)}.good::before{color:var(--good)}.wait::before{color:var(--ink2)}
.bars{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:16px}.bar{display:grid;grid-template-columns:minmax(180px,300px) 1fr;gap:12px;align-items:center;padding:4px 0}.track{position:relative;height:28px}.fill{position:absolute;left:0;top:6px;height:16px;border-radius:0 4px 4px 0;background:var(--series);min-width:2px}.val{position:absolute;top:3px;padding-left:6px;font-size:13px;white-space:nowrap}.limit{position:absolute;top:0;bottom:0;border-left:1.5px dashed var(--ink2)}
.chat{white-space:pre-line}details summary{cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;margin:4px 0}footer{margin:40px 0;color:var(--ink2)}@media(max-width:600px){.bar{grid-template-columns:1fr;gap:0}}`;

export const page = (title: string, body: Html, css = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${CSS}${css}</style><script src="/demo.js" defer></script>${body.text}</html>`;
const SITE = { '/': 'Demonstration', '/meeting': 'Live meeting', '/measures': 'Measures', '/limits': 'Limits', '/runs': 'All runs' } as const;
export const site = (here: keyof typeof SITE | '') => h`<nav aria-label="Pages">${Object.entries(SITE).map(([k, name]) => h`<a href="${k}"${k === here ? new Html(' aria-current="page"') : ''}>${name}</a>`)}</nav>`;
export const at = (d: Date | null) => (d ? `${istDate(d)} ${istTime(d)}` : '');
export const duration = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
export const state = (kind: 'good' | 'critical' | 'wait', text: string) => h`<span class="state ${kind}" data-icon="${{ good: '✓', critical: '!', wait: '…' }[kind]}">${text}</span>`;
export const table = (heads: string[], rows: Html[], empty: string) => (rows.length ? h`<div class="wrap"><table><thead><tr>${heads.map((x) => h`<th${x.startsWith('#') ? new Html(' class="n"') : ''}>${x.replace('#', '')}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>` : h`<p class="quiet">${empty}</p>`);
const tile = (href: string, value: unknown, label: string) => h`<a class="tile" href="${href}"><b>${value}</b>${label}</a>`;
export const words = (s: string) => s.replaceAll('_', ' ');

export type RunInfo = { schema: string; scenario: string | null; status: string | null; events: number; last: Date | null };
export const runsPage = (runs: RunInfo[]) => page('Runs', h`<header><h1>All runs</h1>${site('/runs')}<p class="quiet">Choose a run. All people and meetings are synthetic.</p></header><main>${table(['Run', 'Scenario', '#Events', 'Last event (IST)'],
  runs.map((r) => h`<tr><td><a href="/runs/${r.schema}/overview">${r.schema}</a></td><td>${r.scenario ?? 'Service'}</td><td class="n">${r.events}</td><td class="t">${at(r.last)}</td></tr>`), 'No runs yet. Start one with: npm run scenario all')}</main>`);

export async function dashboardPage(ctx: Context, view: View, query: URLSearchParams): Promise<string> {
  const base = `/runs/${ctx.db.schema}`;
  const events = (label: unknown, filter: Record<string, string>) => h`<a href="${base}/events?${new URLSearchParams(filter)}">${label}</a>`;
  const body = await { overview, communication, dependencies, chronology, latency, workspace, kpis: kpiView, events: eventList }[view](ctx, base, events, query);
  const [modes] = await ctx.db.q(`SELECT count(*) FILTER (WHERE mode = 'live')::int AS live, count(*)::int AS n FROM execution_event`);
  return page(`${view === 'events' ? 'Events' : VIEWS[view]}: ${ctx.db.schema}`, h`<header><h1>${view === 'events' ? 'Events' : VIEWS[view]}</h1>
    <p class="quiet"><a href="/">Demonstration</a> · <a href="/runs">All runs</a> · ${ctx.db.schema} · ${modes!.live} of ${modes!.n} events are live, the others are simulated · State at ${at(ctx.clock.now())} IST</p>
    <nav>${Object.entries(VIEWS).map(([k, name]) => h`<a href="${base}/${k}"${k === view ? new Html(' aria-current="page"') : ''}>${name}</a>`)}</nav></header><main data-refresh="1">${body}<footer>Synthetic data. Every link opens the stored events behind a figure.</footer></main>`);
}
type Part = (ctx: Context, base: string, events: (label: unknown, filter: Record<string, string>) => Html, query: URLSearchParams) => Promise<Html>;

const overview: Part = async (ctx, base, events) => {
  const tasks = await ctx.db.q(`SELECT t.*, o.name AS owner, r.name AS reviewer FROM task t LEFT JOIN app_user o ON o.id = t.owner_id LEFT JOIN app_user r ON r.id = t.reviewer_id ORDER BY t.status = 'draft', t.due_at, t.id`);
  const n = (...s: string[]) => tasks.filter((t) => s.includes(t.status)).length;
  return h`<div class="tiles">${tile(`${base}/events?type=task_created`, tasks.length, 'Tasks')}${tile(`${base}/events?type=task_assigned`, n('assigned', 'acknowledged', 'in_progress', 'submitted', 'in_validation'), 'Active')}${tile(`${base}/dependencies`, n('blocked'), 'Blocked')}${tile(`${base}/events?type=task_closed`, n('closed'), 'Closed')}${tile(`${base}/events?type=task_created`, n('draft'), 'Drafts waiting for a person')}</div>
  ${table(['Task', 'Status', 'Owner', 'Reviewer', 'Due (IST)', 'From'], tasks.map((t) => h`<tr><td><a href="${base}/chronology?task=${t.id}">${t.title}</a></td><td class="t">${words(t.status)}</td><td>${t.owner ?? 'Nobody yet'}</td><td>${t.reviewer ?? ''}</td><td class="t">${t.due_at ? at(t.due_at) : ''}</td><td class="t">${events(t.meeting_id, { meeting: t.meeting_id })}</td></tr>`), 'No tasks in this run.')}`;
};

const communication: Part = async (ctx, base, events) => {
  const now = ctx.clock.now();
  const messages = await ctx.db.q(`SELECT c.*, u.name FROM communication_event c LEFT JOIN app_user u ON u.id = c.responder_id ORDER BY c.sent_at, c.id`);
  const asks = messages.filter((m) => m.expected_outcome !== 'None');
  const open = asks.filter((m) => !m.responded_at);
  const late = open.filter((m) => m.response_due_at && m.response_due_at < now);
  const reports = await ctx.db.q(`SELECT r.body, t.meeting_id FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id ORDER BY t.meeting_id`);
  const questions = reports.flatMap((r) => r.body.unresolved_questions.map((q: any) => ({ ...q, meeting: r.meeting_id })));
  const link = (m: any) => events('Events', m.task_id ? { task: m.task_id } : { meeting: m.meeting_id ?? '' });
  return h`<div class="tiles">${tile('#open', open.length, 'Requests without an answer')}${tile('#open', late.length, 'Past their due time')}${tile('#questions', questions.length, 'Open questions from meetings')}${tile('#all', messages.length, 'Messages sent')}</div>
  <h2 id="open">Requests without an answer</h2>${table(['To', 'Asked to', 'Sent (IST)', 'State', 'Source'], open.map((m) => h`<tr><td class="t">${m.name}</td><td>${m.expected_outcome}</td><td class="t">${at(m.sent_at)}</td><td>${late.includes(m) ? state('critical', `Due ${at(m.response_due_at)}`) : state('wait', m.response_due_at ? `Due ${at(m.response_due_at)}` : 'No due time')}</td><td>${link(m)}</td></tr>`), 'Everyone has answered.')}
  <h2 id="questions">Open questions from meetings</h2>${table(['Question', 'Meeting'], questions.map((q) => h`<tr><td>${q.question ?? q.description}</td><td class="t">${events(q.meeting, { meeting: q.meeting })}</td></tr>`), 'No open questions.')}
  <h2 id="all">All messages</h2>${table(['Sent (IST)', 'To', 'Type', 'Message'], messages.map((m) => h`<tr><td class="t">${at(m.sent_at)}</td><td class="t">${m.name}</td><td class="t">${words(m.type)}</td><td><details><summary>${m.body.split('\n')[0].slice(0, 90)}</summary><pre>${m.body}</pre></details></td></tr>`), 'No messages.')}`;
};

const dependencies: Part = async (ctx, base, events) => {
  const rows = await ctx.db.q(`SELECT d.*, t.title, n.title AS needed, n.status AS needed_status, u.name FROM dependency d JOIN task t ON t.id = d.task_id LEFT JOIN task n ON n.id = d.needs_task_id LEFT JOIN app_user u ON u.id = d.owner_id ORDER BY d.resolved_at IS NOT NULL, d.raised_at, d.id`);
  return h`<p>Each row reads from left to right: the task on the left waits for what is on the right.</p>${table(['Waiting task', '', 'Waits for', 'From', 'State', 'Source'], rows.map((d) => h`<tr><td><a href="${base}/chronology?task=${d.task_id}">${d.title}</a></td><td aria-hidden="true">→</td><td>${d.needs_task_id ? h`<a href="${base}/chronology?task=${d.needs_task_id}">${d.needed}</a> (${words(d.needed_status)})` : d.description}</td><td class="t">${d.name ?? 'Nobody named'}</td><td>${d.resolved_at ? state('good', `Resolved ${at(d.resolved_at)}`) : state('wait', `Open since ${at(d.raised_at)}`)}</td><td>${events('Events', { task: d.task_id })}</td></tr>`), 'No dependencies in this run.')}`;
};

const eventRows = (rows: any[]) => table(['Time (IST)', 'Event', 'Actor', 'What happened', 'Mode'], rows.map((e) => h`<tr><td class="t">${at(e.occurred_at)}</td><td class="t">${words(e.type)}</td><td>${e.actor}</td><td>${e.status === 'error' ? state('critical', '') : ''}${e.error ?? e.evidence}${e.new_state ? h`<br><small>${words(e.previous_state ?? 'new')} → ${words(e.new_state)}</small>` : ''}
  <details><summary><small>Record</small></summary><pre>${JSON.stringify({ event_id: e.id, sequence: Number(e.seq), time: iso(e.occurred_at), source: e.source_system, task: e.task_id, meeting: e.meeting_id, stakeholder: e.stakeholder, model: e.model, prompt: e.prompt_version, skills: e.skill_version, correlation_id: e.correlation_id, evidence: e.evidence }, null, 2)}</pre></details></td><td>${e.mode}</td></tr>`), 'No events.');

const chronology: Part = async (ctx, base, _events, query) => {
  const tasks = await ctx.db.q(`SELECT id, title FROM task ORDER BY status = 'draft', id`);
  if (!tasks.length) return h`<p>This run has no tasks. The events of the whole run are below.</p>${await eventList(ctx, base, _events, new URLSearchParams())}`;
  const id = tasks.some((t) => t.id === query.get('task')) ? query.get('task')! : tasks[0]!.id;
  const [chain] = await ctx.db.q('SELECT * FROM task_chain WHERE task_id = $1', [id]);
  const decisions = await ctx.db.q(`SELECT DISTINCT d.id, d.statement, d.knowledge_state FROM decision d JOIN task t ON t.id = $1 AND (d.id = t.decision_id OR t.details->'decision_ids' ? d.id) ORDER BY d.id`, [id]);
  const rows = await ctx.db.q(`SELECT * FROM execution_event WHERE task_id = $1 OR (task_id IS NULL AND meeting_id IN ($2, $3)) ORDER BY occurred_at, seq`, [id, chain!.meeting_id, chain!.origin_meeting_id]);
  const links = [['Meeting that asked for it', chain!.origin_meeting_id], ['Meeting', chain!.meeting_id], ['Transcript', chain!.transcript_id], ['Report', chain!.report_id], ['Action in the report', chain!.action_item_id], ...decisions.map((d) => ['Decision', `${d.statement} (${d.knowledge_state})`]), ['Document change', chain!.document_id && `${chain!.document_id}, sections ${chain!.section}: ${chain!.pull_request_url ?? 'not opened yet'}`], ['Handoff', chain!.handoff_id && `${chain!.handoff_id}, ${chain!.handoff_accepted_at ? `accepted ${at(chain!.handoff_accepted_at)}` : 'not accepted'}`], ['Deliverable', chain!.deliverable_url], ['Validation', chain!.validation_result]].filter(([, v]) => v);
  return h`<form><label>Task <select name="task" onchange="this.form.submit()">${tasks.map((t) => h`<option value="${t.id}"${t.id === id ? new Html(' selected') : ''}>${t.title}</option>`)}</select></label> <noscript><button>Show</button></noscript></form>
  <h2>Where it comes from and where it went</h2>${table(['Link', 'Record'], links.map(([k, v]) => h`<tr><td class="t">${k}</td><td>${v}</td></tr>`), '')}<h2>Events in order</h2>${eventRows(rows)}`;
};

const eventList: Part = async (ctx, _base, _events, query) => {
  const f = [query.get('task') || null, query.get('meeting') || null, query.get('type') || null];
  return eventRows(await ctx.db.q('SELECT * FROM execution_event WHERE ($1::text IS NULL OR task_id = $1) AND ($2::text IS NULL OR meeting_id = $2) AND ($3::text IS NULL OR type = $3) ORDER BY occurred_at, seq', f));
};

const latency: Part = async (ctx, base, events) => {
  const found = await findAnomalies(ctx);
  const slow = await bottlenecks(ctx);
  const tasks = await ctx.db.q(`SELECT id, title FROM task WHERE status <> 'draft' ORDER BY id`);
  const measured = (await Promise.all(tasks.map(async (t) => (await latencies(ctx, t.id)).map((l) => ({ ...l, task: t }))))).flat();
  const share = (l: { minutes: number; threshold: number }) => (l.minutes / l.threshold) * 100;
  const max = Math.max(125, ...measured.map(share)) * 1.15; // Room for the label of the longest bar.
  return h`<h2>What needs attention</h2>${table(['State', 'Finding', 'Detail', 'Since (IST)', 'Source'], found.map((a) => h`<tr><td>${a.expected ? state('wait', 'Expected delay') : state('critical', 'Problem')}</td><td class="t">${a.kind}</td><td>${a.detail}</td><td class="t">${at(a.since)}</td><td>${a.taskId || a.meetingId ? events('Events', a.taskId ? { task: a.taskId } : { meeting: a.meetingId! }) : a.target}</td></tr>`), 'Nothing needs attention.')}
  <h2>Delay compared with its limit</h2><p class="quiet">Working time as a share of the limit for that priority. The dashed line is the limit, 100%.</p>
  ${measured.length ? h`<div class="bars">${measured.map((l) => h`<div class="bar" title="${l.metric}: ${duration(l.minutes)} of ${duration(l.threshold)}"><span>${l.metric[0]!.toUpperCase() + l.metric.slice(1)}<br><small>${l.task.title}</small></span><div class="track"><div class="fill" style="width:${(share(l) / max) * 100}%"></div><div class="limit" style="left:${(100 / max) * 100}%"></div><span class="val" style="left:${(share(l) / max) * 100}%">${Math.round(share(l))}%</span></div></div>`)}</div>` : ''}
  <p></p>${table(['Delay', 'Task', '#Measured', '#Limit', 'Result'], measured.map((l) => h`<tr><td>${l.metric}</td><td><a href="${base}/chronology?task=${l.task.id}">${l.task.title}</a></td><td class="n">${duration(l.minutes)}</td><td class="n">${duration(l.threshold)}</td><td>${l.exceeded ? state('critical', 'Over the limit') : state('good', 'Within the limit')}</td></tr>`), 'No delay has been measured yet.')}
  <h2>Recurring bottlenecks</h2><p class="quiet">What people waited for at least twice, by cause and role. Names are left out on purpose.</p>${table(['Cause', 'Role that was asked', '#Times', '#Waited together'], slow.map((b) => h`<tr><td>${b.cause}</td><td>${b.role}</td><td class="n">${b.times}</td><td class="n">${duration(b.minutes)}</td></tr>`), 'Nothing was waited for twice in this run.')}
  <p class="quiet">Limits by priority are in observability/metrics/thresholds.json. The acknowledgement limit is ${duration(THRESHOLDS.acknowledgement.critical)} for critical work and ${duration(THRESHOLDS.acknowledgement.normal)} for normal work.</p>`;
};

export const PLACES: Record<string, string> = { meeting: 'Said in the meeting', private: 'Written to one person', later: 'Kept for the end', none: 'Stayed silent' };
export const notesTable = (notes: any[]) => table(['Time', 'Signal', 'What was noticed', 'Assistant', 'Reason'], notes.map((n) => h`<tr><td class="t">${n.timestamp}</td><td class="t">${words(n.kind)}</td><td>${n.summary}</td><td class="t">${PLACES[n.place]}</td><td>${n.reason}${n.text && n.place !== 'none' ? h`<br><small>"${n.text}"</small>` : ''}</td></tr>`), 'Nothing was noticed.');

/** The simulated Google Workspace: what was said in the meetings and what was written in the chat. */
const workspace: Part = async (ctx, base, events, query) => {
  const people = await ctx.db.q('SELECT id, name, email FROM app_user ORDER BY id');
  const chosen = people.find((p) => p.id === query.get('person'));
  type Line = { at: Date; text: string; id: string; name: string; button?: string };
  const sent = await ctx.db.q<Line>('SELECT c.sent_at AS at, c.body AS text, u.id, u.name FROM communication_event c JOIN app_user u ON u.id = c.responder_id');
  const written = (await ctx.db.q(`SELECT body->'event' AS e FROM simulated_record WHERE system = 'chat' AND body ? 'event'`)).map(({ e }) => ({ at: new Date(e.eventTime), text: e.message.text as string, button: e.common?.invokedFunction as string | undefined, id: people.find((p) => p.email === e.user.email)?.id, name: e.user.displayName as string }));
  const all = [...sent.map((m) => ({ ...m, from: 'Execution agent', to: m.name, order: 1 })), ...written.map((m) => ({ ...m, text: m.text || `Pressed "${words(m.button ?? '')}"`, from: m.name, to: 'Execution agent', order: 0 }))]
    .filter((m) => !chosen || m.id === chosen.id).sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order);
  const meetings = await ctx.db.q('SELECT m.id, m.title, m.starts_at, t.content, r.prompt_version FROM meeting m JOIN transcript t ON t.meeting_id = m.id LEFT JOIN transcript_report r ON r.transcript_id = t.id ORDER BY m.starts_at');
  const notes = await ctx.db.q(`SELECT said_at AS timestamp, signal AS kind, summary, place, reason, text FROM moderation_note ORDER BY meeting_id, said_at, id`);
  return h`<p>${state('wait', 'Simulated.')} Nothing on this page went through Google Chat or Google Meet. The people and the meetings are scripted, in the message formats of Google.</p>
  <h2>Meetings</h2>${table(['Start (IST)', 'Meeting', 'What was said', 'Report made with', 'Source'], meetings.map((m) => h`<tr><td class="t">${at(m.starts_at)}</td><td>${m.title}</td><td><details><summary>Transcript</summary><pre>${m.content?.split('\n---\n')[1]?.trim() ?? 'Deleted after its retention time'}</pre></details></td><td>${m.prompt_version ?? ''}</td><td class="t">${events(m.id, { meeting: m.id })}</td></tr>`), 'No meetings in this run.')}
  ${notes.length ? h`<h2>What the assistant did during the meeting</h2>${notesTable(notes)}` : ''}
  <h2>Chat</h2><form><label>Person <select name="person" onchange="this.form.submit()"><option value="">Everyone</option>${people.map((p) => h`<option value="${p.id}"${p.id === chosen?.id ? new Html(' selected') : ''}>${p.name}</option>`)}</select></label> <noscript><button>Show</button></noscript></form>
  ${table(['Time (IST)', 'From', 'To', 'Message'], all.map((m) => h`<tr><td class="t">${at(m.at)}</td><td class="t">${m.from}</td><td class="t">${m.to}</td><td><span class="chat">${m.text}</span></td></tr>`), 'No messages.')}`;
};

const kpiView: Part = async (ctx, _base, events) => {
  const values = await kpis(ctx);
  const cost = await agentCost(ctx);
  const proposals = await ctx.db.q(`SELECT p.*, (SELECT json_agg(json_build_object('v', r.version, 'by', u.name, 'at', r.released_at) ORDER BY r.number) FROM prompt_release r JOIN app_user u ON u.id = r.released_by WHERE r.proposal_id = p.id) AS releases FROM improvement_proposal p ORDER BY p.id`);
  const source: Record<number, string> = { 4: 'document_change_merged', 5: 'task_acknowledged', 11: 'handoff_accepted', 12: 'dependency_resolved', 13: 'validation_initiated', 14: 'expected_event_missing', 15: 'recovery_verified', 16: 'feedback_checked', 17: 'release_measured', 1: 'report_generated', 8: 'task_assigned', 9: 'task_accepted' };
  return h`<h2>Measures</h2>${table(['KPI', 'Measure', '#Value', '#Cases', 'Note'], values.map((k) => h`<tr><td class="n">${k.id || ''}</td><td>${source[k.id] ? events(k.name, { type: source[k.id]! }) : k.name}</td><td class="n">${k.value === null ? 'No data' : `${k.value} ${k.unit}`}</td><td class="n">${k.cases}</td><td>${k.note}${k.max !== undefined ? ` Longest: ${k.max}` : ''}</td></tr>`), '')}
  <h2>What the agents asked of people</h2>${table(['Count', '#Value'], Object.entries(cost).map(([k, v]) => h`<tr><td>${k.replace(/([A-Z])/g, ' $1').toLowerCase()}</td><td class="n">${v}</td></tr>`), '')}
  <h2>Improvements</h2>${table(['Proposal', 'Level', 'Why', 'Test of the last version', 'State'], proposals.map((p) => h`<tr><td>${events(p.id, { type: 'improvement_logged' })}</td><td>${p.level}</td><td>${p.reason}</td><td>${p.test ? h`${p.from_version} to ${p.to_version}<br>${p.test.checks.map((c: any) => h`${state(c.passed ? 'good' : 'critical', c.check)}<br><small>${c.detail}</small><br>`)}` : 'Not tested'}</td><td>${p.status}${(p.releases ?? []).map((r: any) => h`<br><small>${r.v} released by ${r.by}, ${at(new Date(r.at))}</small>`)}${p.decision_text ? h`<br><small>"${p.decision_text}"</small>` : ''}</td></tr>`), 'No improvement was proposed in this run.')}
  <p class="quiet">The plan for the next iterations is in evaluation/improvement-roadmap/README.md.</p>`;
};
