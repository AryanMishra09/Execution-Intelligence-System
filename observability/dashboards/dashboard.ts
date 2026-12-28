import { withoutSecrets } from '../../src/confidential.ts';
import { bottlenecks, findAnomalies } from '../../agents/observability/anomalies.ts';
import { latencies, THRESHOLDS } from '../../agents/observability/agent.ts';
import { agentCost, kpis } from '../../agents/observability/reporting.ts';
import type { Context } from '../../src/context.ts';
import { iso } from '../../src/time.ts';
import { boardOf, conversation, lanes, reportsOf, talk, timeline } from './graphics.ts';
import { STORY } from './story.ts';
import { at, duration, face, h, Html, type Icon, page, road, short, state, table, words } from './ui.ts';

const VIEWS = { overview: 'Execution overview', report: 'Meeting reports', communication: 'Communication health', dependencies: 'Dependency map', chronology: 'Execution chronology', latency: 'Latency and anomalies', workspace: 'Chat and Meet', kpis: 'KPIs and improvements' } as const;
export type View = keyof typeof VIEWS | 'events';
export const isView = (v: string): v is View => v in VIEWS || v === 'events';

const tile = (href: string, value: unknown, label: string) => h`<a class="tile" href="${href}"><b>${value}</b>${label}</a>`;

export type RunInfo = { schema: string; scenario: string | null; status: string | null; events: number; last: Date | null; /** Number of applied migrations. */ version: number };
/** A stored run is a record, so it is not converted. Its tables miss columns that the pages of today read. */
export const olderRunPage = (run: RunInfo) => page('/runs', 'This run is from an older version', 'The pages of today cannot read it.', h`<p>The run ${run.scenario ? `of Scenario ${run.scenario} ` : ''}was stored before the last change of the database. Its ${run.events} events are kept as they were. Start the scenario again under <a href="/demo">Scenarios</a> to see it here.</p><p class="quiet">Record: ${run.schema}</p>`);
export const runsPage = (runs: RunInfo[]) => page('/runs', 'All runs', 'Every run keeps its own records. Open one to see its dashboard. All people and meetings are synthetic.', table(['Scenario', 'State', '#Events', 'Last event (IST)', 'Record'],
  runs.map((r) => h`<tr><td><a href="/runs/${r.schema}/overview">${r.scenario ? `${r.scenario}. ${STORY[r.scenario.toLowerCase()]?.title ?? ''}` : 'Running service'}</a></td><td>${!r.scenario ? '' : r.status === 'completed' ? state('good', 'Completed') : r.status === 'failed' ? state('critical', 'Stopped or failed') : state('wait', 'Not finished')}</td><td class="n">${r.events}</td><td class="t">${at(r.last)}</td><td><small>${r.schema}</small></td></tr>`), 'No runs yet. Start one under "Scenarios".'));

export async function dashboardPage(ctx: Context, view: View, query: URLSearchParams): Promise<string> {
  const base = `/runs/${ctx.db.schema}`;
  const events = (label: unknown, filter: Record<string, string>) => h`<a href="${base}/events?${new URLSearchParams(filter)}">${label}</a>`;
  const body = await { overview, report: (c: Context) => reportsOf(c), communication, dependencies, chronology, latency, workspace, kpis: kpiView, events: eventList }[view](ctx, base, events, query);
  const [modes] = await ctx.db.q(`SELECT count(*) FILTER (WHERE mode = 'live')::int AS live, count(*)::int AS n FROM execution_event`);
  const [run] = await ctx.db.q('SELECT scenario FROM execution_instance LIMIT 1');
  return page('/runs', view === 'events' ? 'Events' : VIEWS[view], h`<p class="lead">${run?.scenario ? `Scenario ${run.scenario}: ${STORY[run.scenario.toLowerCase()]?.title ?? ''}` : 'Running service'}. ${modes!.live} of ${modes!.n} events are live, the others are simulated. State at ${short(ctx.clock.now())}.</p>`, h`${body}<footer>Synthetic data. The links open the stored records behind a figure. The accuracy of the extraction comes from the evaluation and not from this run.</footer>`,
    { refresh: true, tabs: h`<nav class="tabs pagetabs" aria-label="Views of this run">${Object.entries(VIEWS).map(([k, name]) => h`<a href="${base}/${k}"${k === view ? new Html(' aria-current="page"') : ''}>${name}</a>`)}</nav>` });
}
type Part = (ctx: Context, base: string, events: (label: unknown, filter: Record<string, string>) => Html, query: URLSearchParams) => Promise<Html>;

const overview: Part = async (ctx, base, events) => {
  const tasks = await ctx.db.q(`SELECT t.*, o.name AS owner, r.name AS reviewer FROM task t LEFT JOIN app_user o ON o.id = t.owner_id LEFT JOIN app_user r ON r.id = t.reviewer_id ORDER BY t.status = 'draft' OR t.details ? 'dismissed', t.due_at, t.id`);
  const n = (...s: string[]) => tasks.filter((t) => s.includes(t.status) && !t.details.dismissed).length;
  return h`<div class="tiles">${tile(`${base}/events?type=task_created`, tasks.length, 'Tasks')}${tile('#board', n('assigned', 'acknowledged', 'in_progress', 'submitted', 'in_validation'), 'Active')}${tile(`${base}/dependencies`, n('blocked'), 'Blocked')}${tile(`${base}/events?type=task_closed`, n('closed'), 'Closed')}${tile(`${base}/events?type=task_created`, n('draft'), 'Drafts waiting for a person')}</div>
  <div id="board">${await boardOf(ctx)}</div><h2>All details</h2>
  ${table(['Task', 'Status', 'Owner', 'Reviewer', 'Due (IST)', 'From'], tasks.map((t) => h`<tr><td><a href="${base}/chronology?task=${t.id}">${t.title}</a></td><td class="t">${t.details.dismissed ? 'closed, not needed' : words(t.status)}</td><td>${t.owner ?? 'Nobody yet'}</td><td>${t.reviewer ?? ''}</td><td class="t">${t.due_at ? at(t.due_at) : ''}</td><td class="t">${events(t.meeting_id, { meeting: t.meeting_id })}</td></tr>`), 'No tasks in this run.')}`;
};

const communication: Part = async (ctx, base, events, query) => {
  const now = ctx.clock.now();
  const messages = await withoutSecrets(ctx, await ctx.db.q(`SELECT c.*, u.name FROM communication_event c LEFT JOIN app_user u ON u.id = c.responder_id ORDER BY c.sent_at, c.id`), ['body', 'answer']);
  const asks = messages.filter((m) => m.expected_outcome !== 'None');
  const open = asks.filter((m) => !m.responded_at);
  const late = open.filter((m) => m.response_due_at && m.response_due_at < now);
  const reports = await ctx.db.q(`SELECT r.body, t.meeting_id, (SELECT min(next.id) FROM meeting next JOIN transcript nt ON nt.meeting_id = next.id JOIN transcript_report nr ON nr.transcript_id = nt.id WHERE next.requested_by_meeting_id = t.meeting_id) AS followed FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id JOIN meeting m ON m.id = t.meeting_id WHERE NOT m.confidential ORDER BY t.meeting_id`);
  const questions = reports.flatMap((r) => r.body.unresolved_questions.map((q: any) => ({ ...q, meeting: r.meeting_id, followed: r.followed, answer: messages.find((m) => m.about?.question === q.description && m.meeting_id === r.meeting_id && m.answer) })));
  const unanswered = questions.filter((q) => !q.followed && !q.answer);
  const people = [...new Set(asks.map((m) => m.name as string))].map((name) => [name, asks.filter((m) => m.name === name).length, asks.filter((m) => m.name === name && m.responded_at).length, asks.find((m) => m.name === name)!.responder_id] as [string, number, number, string]).sort((x, y) => y[1] - x[1]);
  const most = Math.max(1, ...people.map(([, n]) => n));
  // A figure for one person opens the messages behind it.
  const chosen = messages.find((m) => m.responder_id === query.get('person'));
  const shown = chosen ? messages.filter((m) => m.responder_id === chosen.responder_id) : messages;
  const link = (m: any) => events('Events', m.task_id ? { task: m.task_id } : { meeting: m.meeting_id ?? '' });
  return h`<div class="tiles">${tile('#open', open.length, 'Requests without an answer')}${tile('#open', late.length, 'Past their due time')}${tile('#questions', unanswered.length, 'Open questions from meetings')}${tile('#all', messages.length, 'Messages sent')}</div>
  ${people.length ? h`<h2>Requests for each person</h2><div class="bars">${people.map(([name, all, done, id]) => h`<div class="bar" title="${name}: ${done} of ${all} answered"><span class="row">${face(name)} ${name}</span><div class="track"><div class="fill" style="width:${(all / most) * 70}%;background:var(--axis)"></div><div class="fill" style="width:${(done / most) * 70}%"></div><span class="val" style="left:${(all / most) * 70}%"><a href="${base}/communication?person=${id}#all">${done} of ${all} answered</a></span></div></div>`)}</div>` : ''}
  <h2 id="open">Requests without an answer</h2>${table(['To', 'Asked to', 'Sent (IST)', 'State', 'Source'], open.map((m) => h`<tr><td class="t">${m.name}</td><td>${m.expected_outcome}</td><td class="t">${at(m.sent_at)}</td><td>${late.includes(m) ? state('critical', `Due ${at(m.response_due_at)}`) : state('wait', m.response_due_at ? `Due ${at(m.response_due_at)}` : 'No due time')}</td><td>${link(m)}</td></tr>`), 'Everyone has answered.')}
  <h2 id="questions">Questions that a meeting left open</h2>${table(['Question', 'State', 'Meeting'], questions.map((q) => h`<tr><td>${q.description}</td><td>${q.answer ? state('good', `${q.answer.name}: ${q.answer.answer}`) : q.followed ? h`${state('good', 'Followed up in')} ${events(q.followed, { meeting: q.followed })}` : state('wait', 'Open')}</td><td class="t">${events(q.meeting, { meeting: q.meeting })}</td></tr>`), 'No open questions.')}
  <h2 id="all">${chosen ? `Messages to ${chosen.name}` : 'All messages'}</h2>${chosen ? h`<p><a href="${base}/communication#all">Show all messages</a></p>` : ''}${table(['Sent (IST)', 'To', 'Type', 'Message', 'Answer', 'Source'], shown.map((m) => h`<tr><td class="t">${at(m.sent_at)}</td><td class="t">${m.name}</td><td class="t">${words(m.type)}</td><td><details><summary>${m.body.split('\n')[0].slice(0, 90)}</summary><pre>${m.body}</pre></details></td><td class="t">${m.expected_outcome === 'None' ? 'Not needed' : m.responded_at ? at(m.responded_at) : 'Waiting'}</td><td>${link(m)}</td></tr>`), 'No messages.')}`;
};

const dependencies: Part = async (ctx, base, events) => {
  const rows = await withoutSecrets(ctx, await ctx.db.q(`SELECT d.*, t.meeting_id, t.title, n.title AS needed, n.status AS needed_status, u.name FROM dependency d JOIN task t ON t.id = d.task_id LEFT JOIN task n ON n.id = d.needs_task_id LEFT JOIN app_user u ON u.id = d.owner_id ORDER BY d.resolved_at IS NOT NULL, d.raised_at, d.id`), ['description']);
  if (!rows.length) return h`<p class="empty">No dependencies in this run.</p>`;
  return h`<p>The work on the left cannot finish before the thing on the right.</p>${rows.map((d) => h`<div class="link"><a class="ticket" href="${base}/chronology?task=${d.task_id}">${d.title}</a><span>${d.resolved_at ? state('good', `resolved ${short(d.resolved_at)}`) : state('wait', `waits since ${short(d.raised_at)}`)}</span>
    ${d.needs_task_id ? h`<a class="ticket" href="${base}/chronology?task=${d.needs_task_id}">${d.needed}<p>${d.name ? h`${face(d.name, 's')}${d.name}` : 'Nobody named'} · ${words(d.needed_status)}</p></a>` : h`<div class="ticket">${d.description}<p>${d.name ? h`${face(d.name, 's')}${d.name}` : 'Nobody named'} · ${events('events', { task: d.task_id })}</p></div>`}</div>`)}`;
};

const eventRows = (rows: any[]) => timeline(rows, (e) => h`<details><summary><small>Stored record</small></summary><pre>${JSON.stringify({ event_id: e.id, sequence: Number(e.seq), time: iso(e.occurred_at), mode: e.mode, source: e.source_system, task: e.task_id, meeting: e.meeting_id, stakeholder: e.stakeholder, model: e.model, prompt: e.prompt_version, skills: e.skill_version, correlation_id: e.correlation_id, evidence: e.evidence }, null, 2)}</pre></details>`);

const chronology: Part = async (ctx, base, _events, query) => {
  const tasks = await ctx.db.q(`SELECT id, title FROM task ORDER BY status = 'draft' OR details ? 'dismissed', id`);
  if (!tasks.length) return h`<p>This run has no tasks. The events of the whole run are below.</p>${await eventList(ctx, base, _events, new URLSearchParams())}`;
  const id = tasks.some((t) => t.id === query.get('task')) ? query.get('task')! : tasks[0]!.id;
  const [chain] = await ctx.db.q('SELECT * FROM task_chain WHERE task_id = $1', [id]);
  const decisions = await withoutSecrets(ctx, await ctx.db.q(`SELECT DISTINCT d.id, d.statement, d.knowledge_state, regexp_replace(d.id, '-D\\d+$', '') AS meeting_id FROM decision d JOIN task t ON t.id = $1 AND (d.id = t.decision_id OR t.details->'decision_ids' ? d.id) ORDER BY d.id`, [id]), ['statement']);
  const rows = await withoutSecrets(ctx, await ctx.db.q(`SELECT * FROM execution_event WHERE task_id = $1 OR (task_id IS NULL AND meeting_id IN ($2, $3)) ORDER BY occurred_at, seq`, [id, chain!.meeting_id, chain!.origin_meeting_id]), ['evidence', 'error']);
  const c = chain!;
  const way: [Icon, string, unknown, string?][] = [['meeting', 'Meeting', c.origin_meeting_id && c.origin_meeting_id !== c.meeting_id ? `${c.origin_meeting_id}, then ${c.meeting_id}` : c.meeting_id, `events?meeting=${c.meeting_id}`], ['report', 'Transcript and report', c.report_id, `events?meeting=${c.meeting_id}&type=report_generated`], ['decision', 'Decision', decisions.length ? decisions.map((d) => d.id).join(', ') : null], ['task', 'Task', c.action_item_id, `events?task=${id}`],
    ['document', 'Document change', c.document_id && `${c.document_id}, sections ${c.section}`, `events?meeting=${c.meeting_id}&type=document_change_proposed`], ['handoff', 'Handoff', c.handoffs.length ? c.handoffs.map((x: any) => `${x.from} to ${x.to}: ${x.accepted_at ? `accepted ${short(new Date(x.accepted_at))}` : x.rejected_reason ? 'not accepted' : 'waits'}`).join('; ') : null, `events?task=${id}&type=handoff_initiated`], ['result', 'Deliverable', c.deliverables.length ? c.deliverables.map((x: any) => x.url).join('; ') : null, `events?task=${id}&type=deliverable_submitted`], ['approve', 'Validation', c.deliverables.some((x: any) => x.validation) ? c.deliverables.map((x: any) => x.validation ?? 'waits').join(', then ') : null, `events?task=${id}&type=validation_initiated`]];
  return h`<form><label>Task <select name="task" onchange="this.form.submit()">${tasks.map((t) => h`<option value="${t.id}"${t.id === id ? new Html(' selected') : ''}>${t.title}</option>`)}</select></label> <noscript><button>Show</button></noscript></form>
  <section class="card">${road(way.map(([icon, name, v, view]) => ({ icon, name, note: v || 'none', on: Boolean(v), href: v && view ? `${base}/${view}` : undefined })))}</section>
  ${decisions.length ? h`<h2>Decisions behind it</h2><ul>${decisions.map((d) => h`<li>${d.statement} <small>(${d.id}, ${d.knowledge_state})</small></li>`)}</ul>` : ''}<h2>What happened, in order</h2>${eventRows(rows)}`;
};

const eventList: Part = async (ctx, _base, _events, query) => {
  const f = [query.get('task') || null, query.get('meeting') || null, query.get('type') || null];
  const rows = await withoutSecrets(ctx, await ctx.db.q<any>('SELECT * FROM execution_event WHERE ($1::text IS NULL OR task_id = $1) AND ($2::text IS NULL OR meeting_id = $2) AND ($3::text IS NULL OR type = $3) ORDER BY occurred_at, seq', f), ['evidence', 'error']);
  return h`${f.some(Boolean) ? '' : h`<section class="card">${lanes(rows)}</section>`}${eventRows(rows)}`;
};

/** The events behind each cause. Answers in the chat are listed on the page about communication. */
const CAUSES: Record<string, string> = { 'A blocker': 'dependency_raised', 'Another task': 'dependency_resolved', 'A review': 'validation_initiated', 'A handoff': 'handoff_initiated' };
const latency: Part = async (ctx, base, events) => {
  const found = await withoutSecrets(ctx, await findAnomalies(ctx), ['detail']);
  const slow = await bottlenecks(ctx);
  const tasks = await ctx.db.q(`SELECT id, title FROM task WHERE status <> 'draft' AND NOT details ? 'dismissed' ORDER BY id`);
  const measured = (await Promise.all(tasks.map(async (t) => (await latencies(ctx, t.id)).map((l) => ({ ...l, task: t }))))).flat();
  const share = (l: { minutes: number; threshold: number }) => (l.minutes / l.threshold) * 100;
  const max = Math.max(125, ...measured.map(share)) * 1.15; // Room for the label of the longest bar.
  return h`<h2>What needs attention</h2>${table(['State', 'Finding', 'Detail', 'Since (IST)', 'Source'], found.map((a) => h`<tr><td>${a.expected ? state('wait', 'Expected delay') : state('critical', 'Problem')}</td><td class="t">${a.kind}</td><td>${a.detail}</td><td class="t">${at(a.since)}</td><td>${a.taskId || a.meetingId ? events('Events', a.taskId ? { task: a.taskId } : { meeting: a.meetingId! }) : a.target}</td></tr>`), 'Nothing needs attention.')}
  <h2>Delay compared with its limit</h2><p class="quiet">Working time as a share of the limit for that priority. The line is the limit, 100%.</p>
  ${measured.length ? h`<div class="bars">${measured.map((l) => h`<div class="bar" title="${l.metric}: ${duration(l.minutes)} of ${duration(l.threshold)}"><span>${l.metric[0]!.toUpperCase() + l.metric.slice(1)}<br><small>${l.task.title}</small></span><div class="track"><div class="fill" style="width:${(share(l) / max) * 100}%"></div><div class="limit" style="left:${(100 / max) * 100}%"></div><span class="val" style="left:${(share(l) / max) * 100}%">${Math.round(share(l))}%</span></div></div>`)}</div>` : ''}
  <p></p>${table(['Delay', 'Task', '#Measured', '#Limit', 'Result'], measured.map((l) => h`<tr><td>${l.metric}</td><td><a href="${base}/chronology?task=${l.task.id}">${l.task.title}</a></td><td class="n">${duration(l.minutes)}</td><td class="n">${duration(l.threshold)}</td><td>${l.exceeded ? state('critical', 'Over the limit') : state('good', 'Within the limit')}</td></tr>`), 'No delay has been measured yet.')}
  <h2>Recurring bottlenecks</h2><p class="quiet">What people waited for at least twice, by cause and role. Names are left out on purpose.</p>${table(['Cause', 'Role that was asked', '#Times', '#Waited together'], slow.map((b) => h`<tr><td>${CAUSES[b.cause] ? events(b.cause, { type: CAUSES[b.cause]! }) : h`<a href="${base}/communication#all">${b.cause}</a>`}</td><td>${b.role}</td><td class="n">${b.times}</td><td class="n">${duration(b.minutes)}</td></tr>`), 'Nothing was waited for twice in this run.')}
  <p class="quiet">Limits by priority are in observability/metrics/thresholds.json. The acknowledgement limit is ${duration(THRESHOLDS.acknowledgement.critical)} for critical work and ${duration(THRESHOLDS.acknowledgement.normal)} for normal work.</p>`;
};

const PLACES: Record<string, string> = { meeting: 'Said in the meeting', private: 'Written to one person', later: 'Kept for the end', none: 'Stayed silent' };
const notesTable = (notes: any[]) => table(['Time', 'Signal', 'What was noticed', 'Assistant', 'Reason'], notes.map((n) => h`<tr><td class="t">${n.timestamp}</td><td class="t">${words(n.kind)}</td><td>${n.summary}</td><td class="t">${PLACES[n.place]}</td><td>${n.reason}${n.text && n.place !== 'none' ? h`<br><small>"${n.text}"</small>` : ''}</td></tr>`), 'Nothing was noticed.');

/** The simulated Google Workspace: what was said in the meetings and what was written in the chat. */
const workspace: Part = async (ctx, base, events, query) => {
  const people = await ctx.db.q('SELECT id, name, email FROM app_user ORDER BY id');
  const chosen = people.find((p) => p.id === query.get('person'));
  const all = await conversation(ctx, chosen?.id);
  const meetings = await ctx.db.q('SELECT m.id, m.title, m.starts_at, m.confidential, t.content, r.prompt_version FROM meeting m JOIN transcript t ON t.meeting_id = m.id LEFT JOIN transcript_report r ON r.transcript_id = t.id ORDER BY m.starts_at');
  const notes = await withoutSecrets(ctx, await ctx.db.q(`SELECT meeting_id, said_at AS timestamp, signal AS kind, summary, place, reason, text FROM moderation_note ORDER BY meeting_id, said_at, id`), ['summary', 'reason', 'text']);
  return h`<p>${state('wait', 'Simulated.')} Nothing on this page went through Google Chat or Google Meet. The people and the meetings are scripted, in the message formats of Google.</p>
  <h2>Meetings</h2>${table(['Start (IST)', 'Meeting', 'What was said', 'Report made with', 'Source'], meetings.map((m) => h`<tr><td class="t">${at(m.starts_at)}</td><td>${m.title}</td><td>${m.confidential ? 'Confidential, not shown' : h`<details><summary>Transcript</summary><pre>${m.content?.split('\n---\n')[1]?.trim() ?? 'Deleted after its retention time'}</pre></details>`}</td><td>${m.prompt_version ?? ''}</td><td class="t">${events(m.id, { meeting: m.id })}</td></tr>`), 'No meetings in this run.')}
  ${notes.length ? h`<h2>What the assistant did during the meeting</h2>${notesTable(notes)}` : ''}
  <h2>Chat</h2><form><label>Person <select name="person" onchange="this.form.submit()"><option value="">Everyone</option>${people.map((p) => h`<option value="${p.id}"${p.id === chosen?.id ? new Html(' selected') : ''}>${p.name}</option>`)}</select></label> <noscript><button>Show</button></noscript></form>
  ${talk(all, 'In order. The people answer from a script.')}`;
};

const kpiView: Part = async (ctx, base, events) => {
  const values = await kpis(ctx);
  const cost = await agentCost(ctx);
  const log = (await ctx.db.q('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500')).reverse();
  const proposals = await ctx.db.q(`SELECT p.*, (SELECT json_agg(json_build_object('v', r.version, 'by', u.name, 'at', r.released_at) ORDER BY r.number) FROM prompt_release r JOIN app_user u ON u.id = r.released_by WHERE r.proposal_id = p.id) AS releases FROM improvement_proposal p ORDER BY p.id`);
  const source: Record<number, string> = { 4: 'document_change_merged', 5: 'task_acknowledged', 11: 'handoff_accepted', 12: 'dependency_resolved', 13: 'validation_initiated', 14: 'expected_event_missing', 15: 'recovery_verified', 16: 'feedback_checked', 17: 'release_measured', 1: 'report_generated', 8: 'task_assigned', 9: 'task_accepted', 10: 'update_requested', 0: 'approval_recorded' };
  const chat: Record<number, string> = { 6: 'all', 7: 'open' };
  // Each figure opens the records behind it.
  const behind: Record<string, string> = { messagesSent: 'communication#all', peopleAsked: 'communication#all', approvalsRequested: 'events?type=action_queued_for_approval', approvalsRejected: 'events?type=approval_recorded', approvalsWaiting: 'latency', ownersCorrectedByAPerson: 'events?type=task_assigned', stepsThatNeededAPerson: 'events?type=step_failed', refusedMergeRequests: 'events?type=action_queued_for_approval', draftsLeftOpen: 'overview#board', remindersSent: 'events?type=reminder_sent' };
  return h`<h2>Measures</h2>${table(['KPI', 'Measure', '#Value', '#Cases', 'Note'], values.map((k) => h`<tr><td class="n">${k.id || ''}</td><td>${source[k.id] ? events(k.name, { type: source[k.id]! }) : chat[k.id] ? h`<a href="${base}/communication#${chat[k.id]}">${k.name}</a>` : k.name}</td><td class="n">${k.value === null ? 'No data' : `${k.value} ${k.unit}`}</td><td class="n">${k.cases}</td><td>${k.note}${k.max !== undefined ? `${k.note ? '. ' : ''}Median: ${k.median}. Longest: ${k.max}` : ''}</td></tr>`), '')}
  <h2>What the agents asked of people</h2>${table(['Count', '#Value'], Object.entries(cost).map(([k, v]) => h`<tr><td>${behind[k] ? h`<a href="${base}/${behind[k]}">${k.replace(/([A-Z])/g, ' $1').toLowerCase()}</a>` : h`<a href="#audit">${k.replace(/([A-Z])/g, ' $1').toLowerCase()}</a>`}</td><td class="n">${v}</td></tr>`), '')}
  <h2>Improvements</h2>${table(['Proposal', 'Level', 'Why', 'Test of the last version', 'State'], proposals.map((p) => h`<tr><td>${events(p.id, { type: 'improvement_logged' })}</td><td>${p.level}</td><td>${p.reason}</td><td>${p.test ? h`${p.from_version} to ${p.to_version}<br>${p.test.checks.map((c: any) => h`${state(c.passed ? 'good' : 'critical', c.check)}<br><small>${c.detail}</small><br>`)}` : 'Not tested'}</td><td>${p.status}${(p.releases ?? []).map((r: any) => h`<br><small>${r.v} released by ${r.by}, ${at(new Date(r.at))}</small>`)}${p.decision_text ? h`<br><small>"${p.decision_text}"</small>` : ''}</td></tr>`), 'No improvement was proposed in this run.')}
  <h2 id="audit">Audit log</h2><p class="quiet">Every action behind these counts. It cannot be changed afterwards. The newest 500 are shown.</p>${table(['Time (IST)', 'Agent', 'Action', '#Level', 'Outcome', 'Target', 'Approval'], log.map((l) => h`<tr><td class="t">${at(l.occurred_at)}</td><td>${l.agent_id}</td><td>${words(l.action)}</td><td class="n">${l.autonomy_level}</td><td>${l.outcome}</td><td>${l.target_ref}</td><td class="t">${l.approval_id ?? ''}</td></tr>`), 'No action was taken yet.')}
  <p class="quiet">The plan for the next iterations is in evaluation/improvement-roadmap/README.md.</p>`;
};
