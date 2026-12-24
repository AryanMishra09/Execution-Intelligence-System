import type { Demo, Session } from '../../src/demo.ts';
import { connectable } from '../../src/demo.ts';
import { ACTIONS } from '../../src/governance.ts';
import { workingMinutesBetween } from '../../src/time.ts';
import type { Mode, System } from '../../src/config.ts';
import { at, duration, h, type Html, page, PLACES, site, state, table, words } from './dashboard.ts';
import { EXPLAIN, STAGES, STORY, type StoredEvent } from './story.ts';

export const CSS = `main,header{max-width:1480px}button,select,input{font:inherit}button{background:var(--surface);color:var(--ink);border:1px solid var(--axis);border-radius:8px;padding:8px 14px;cursor:pointer}button:hover{border-color:var(--ink)}button:disabled{opacity:.45;cursor:default}button.main{background:var(--ink);color:var(--page);border-color:var(--ink)}:focus-visible{outline:2px solid var(--series);outline-offset:2px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin:0 0 16px}.card h2{margin:0 0 10px;font-size:15px}.pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:12px}.pick button{text-align:left;padding:14px 16px;display:flex;flex-direction:column;gap:4px;border-radius:12px;border-color:var(--line)}.pick b{font-size:16px}.pick small{line-height:1.4}
.bar2{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:0 0 16px}.bar2 .clock{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.bar2 .grow{flex:1;min-width:220px}
.cols{display:grid;grid-template-columns:minmax(250px,300px) minmax(0,1fr) minmax(270px,330px);gap:16px;align-items:start}@media(max-width:1100px){.cols{grid-template-columns:1fr}}
.steps{list-style:none;margin:0;padding:0;counter-reset:s}.steps li{counter-increment:s;display:grid;grid-template-columns:26px 1fr;gap:8px;padding:5px 0;color:var(--ink2)}.steps li::before{content:counter(s);width:24px;height:24px;border-radius:50%;border:1px solid var(--axis);display:grid;place-items:center;font-size:12px}.steps .done{color:var(--ink)}.steps .done::before{content:"✓";border-color:var(--good);color:var(--good);font-weight:700}.steps .last::before{background:var(--good);color:var(--surface)}
.now{min-height:190px}.now .what{font-size:24px;line-height:1.25;font-weight:600;margin:6px 0 8px}.now .why{font-size:16px;margin:0 0 8px}.strip{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}.strip span{padding:2px 8px;border-radius:99px;border:1px solid var(--line);color:var(--ink2);font-size:13px}.strip .on{background:var(--ink);color:var(--page);border-color:var(--ink)}.strip b{font-weight:500;font-size:13px;color:var(--ink2);width:58px;align-self:center}
.chain{display:flex;flex-wrap:wrap;gap:8px 0;margin:0 0 6px}.chain a,.chain span.node{display:block;min-width:92px;padding:8px 10px;border:1px dashed var(--axis);border-radius:8px;color:var(--ink2);text-decoration:none;font-size:13px}.chain .has{border:1px solid var(--series);color:var(--ink)}.chain b{display:block;font-size:18px;font-weight:600}.chain i{align-self:center;padding:0 5px;color:var(--ink2);font-style:normal}
.feed{list-style:none;margin:0;padding:0;max-height:420px;overflow:auto}.feed li{display:grid;grid-template-columns:52px 1fr auto;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.feed li:first-child{border-top:0}.feed time{color:var(--ink2);font-variant-numeric:tabular-nums}.chip{font-size:12px;border:1px solid var(--axis);border-radius:99px;padding:0 8px;height:20px;line-height:19px;white-space:nowrap;color:var(--ink2)}.chip.live{border-color:var(--good);color:var(--ink)}.chip.live::before{content:"● ";color:var(--good)}
.sys{display:grid;grid-template-columns:1fr auto;gap:2px 10px;padding:7px 0;border-top:1px solid var(--line)}.sys:first-of-type{border-top:0}.sys small{grid-column:1/-1}.wait{padding:8px 0;border-top:1px solid var(--line)}.wait:first-of-type{border-top:0}.meter{height:8px;border-radius:4px;background:var(--line);margin:6px 0 2px;overflow:hidden}.meter i{display:block;height:100%;background:var(--series)}.meter.over i{background:var(--critical)}
.ask{border:2px solid var(--series)}.ask p{font-size:18px}.diff{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:800px){.diff{grid-template-columns:1fr}}.diff div{border:1px solid var(--line);border-radius:8px;padding:10px 12px;overflow-wrap:anywhere;font-size:14px}.diff .old{border-left:4px solid var(--critical)}.diff .new{border-left:4px solid var(--good)}.wait .state{white-space:normal}.row{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}label.opt{display:inline-flex;gap:6px;align-items:center;margin-right:14px}.lines p{margin:0;padding:6px 0;max-width:none}.lines .note{margin:4px 0 8px 74px;padding:8px 12px;border-left:3px solid var(--series);background:var(--page);border-radius:0 8px 8px 0}.lines .quietly{border-left-color:var(--axis)}#problem{color:var(--ink);border-color:var(--critical)}[hidden]{display:none!important}`;

const AGENTS = ['Meeting Intelligence', 'Communication', 'Project Management', 'Documentation', 'Observability', 'Orchestration'];
/** The service itself writes some events. They belong to the agent that keeps the order of the steps. */
const who = (e: StoredEvent) => (AGENTS.includes(e.actor) ? e.actor : e.source_system === 'meet' && e.actor === 'Google Meet' ? 'Google Meet' : 'A person');
const SYSTEMS: [System | 'mcp', string][] = [['ai', 'AI model'], ['fibery', 'Fibery, tasks'], ['github', 'GitHub, documents'], ['calendar', 'Google Calendar'], ['drive', 'Google Drive'], ['chat', 'Google Chat'], ['meet', 'Google Meet'], ['mcp', 'MCP']];
const chip = (mode: Mode, detail = '') => h`<span class="chip ${mode}">${mode === 'live' ? 'Live' : detail || 'Simulated'}</span>`;
const link = (url: unknown, text: unknown) => (/^https:\/\//.test(String(url)) ? h`<a href="${url}" target="_blank" rel="noreferrer">${text}</a>` : h`${text}`);

export function demoShell(): string {
  return page('Demonstration', h`<header><h1>Execution Intelligence System</h1><p class="quiet">From a conversation to an accepted result. The model reads, the code decides, and people commit. All people, meetings and data are synthetic.</p>${site('/')}</header>
  <main id="demo"><p id="problem" class="card" role="alert" hidden></p><div id="view" aria-live="polite"><p class="quiet">Loading…</p></div></main>`, CSS);
}

function chooser(demo: Demo): Html {
  const open = connectable();
  return h`<form class="card" id="start"><h2>Choose what to show</h2>
    <p style="max-width:none">${open.length ? h`Use the real service for: ${open.map((c) => h`<label class="opt"><input type="checkbox" name="live" value="${c.system}"> ${c.name}</label>`)}` : 'No keys were found, so every service is simulated.'}</p>
    <p class="quiet">Everything that is not ticked is simulated. Then the AI model gives answers that were recorded from the real model. Google Chat and Google Meet are always simulated.</p>
    <p><label class="opt"><input type="checkbox" name="ask" value="1"> Ask me at the main approvals. The others are scripted</label> <label class="opt"><input type="checkbox" name="auto" value="1"> Play without clicking</label></p>
    <div class="pick">${Object.entries(STORY).map(([k, v]) => h`<button name="scenario" value="${k}"><b>${k.toUpperCase()}. ${v.title}</b><small>${v.proves}</small></button>`)}</div></form>
  <section class="card"><h2>Connections</h2><p>One read-only call to each real service, now.</p><button data-do="connections">Check all connections</button>
    ${demo.connections ? h`<pre>${demo.connections.lines.join('\n')}</pre><small>Checked at ${at(demo.connections.at)} IST</small>` : ''}</section>`;
}

const STATUS: Record<Session['status'], string> = { starting: 'Starting', running: 'Working', waiting: 'Waiting for the next step', question: 'Waiting for your decision', finished: 'Finished', stopped: 'Stopped', failed: 'Failed' };

function controls(s: Session, clock: Date | undefined, active: boolean): Html {
  return h`<div class="bar2"><strong>Scenario ${s.name.toUpperCase()}. ${STORY[s.name]!.title}</strong><span class="clock">${clock ? at(clock) : ''}</span>
    <span class="grow">${s.mergeRef ? h`Waiting for a person: ${link(s.mergeRef, 'open the pull request on GitHub')} and merge it.` : s.next && s.status === 'waiting' ? h`<span class="quiet">Next, at ${at(s.next.at).slice(11)}:</span> ${s.next.what}` : STATUS[s.status]}</span>
    ${active ? h`<button class="main" data-do="step"${s.status === 'waiting' ? '' : h` disabled`}>Next step</button><button data-do="pace" data-auto="${s.auto ? '' : '1'}">${s.auto ? 'Pause' : 'Play'}</button>
    <label>Speed <select id="seconds" name="seconds">${[[6, 'Slow'], [3, 'Normal'], [1, 'Fast']].map(([v, t]) => h`<option value="${v}"${v === s.seconds ? h` selected` : ''}>${t}</option>`)}</select></label><button data-do="stop">Stop</button>` : h`<button class="main" data-do="new">New run</button>`}</div>`;
}

/** What happened in the last step. Several events of one moment are shown together, the most important one large. */
const QUIET = new Set(['action_queued_for_approval', 'approval_recorded', 'transcript_processing_started', 'validation_initiated', 'working_document_saved', 'availability_checked', 'task_change_requested']);
function now(s: Session, events: StoredEvent[]): Html {
  const fresh = events.slice(s.before);
  const recent = fresh.length ? fresh : events.slice(-1);
  // An event that completes a step of the story says more than what follows from it.
  const e = recent.findLast((x) => STORY[s.name]!.steps.some(([, match]) => match(x))) ?? recent.findLast((x) => !QUIET.has(x.type)) ?? recent.at(-1);
  const [stage, what, why] = e ? EXPLAIN[e.type]! : ['Observe', 'The run is ready', 'Click "Next step" to see what happens first.'];
  const active = new Set(recent.map(who));
  return h`<section class="card now"><h2>What is happening</h2><div class="strip"><b>Stage</b>${STAGES.map((x) => h`<span class="${x === stage ? 'on' : ''}">${x}</span>`)}</div><div class="strip"><b>Working</b>${['A person', ...AGENTS].map((x) => h`<span class="${active.has(x) ? 'on' : ''}">${x}</span>`)}</div>
    <p class="what">${what}</p><p class="why">${why}</p>${e ? h`<p class="quiet">${e.actor}, ${at(e.occurred_at)}: ${e.error ?? e.evidence ?? ''}</p>` : ''}</section>`;
}

function story(s: Session, events: StoredEvent[]): Html {
  const done = STORY[s.name]!.steps.map(([, match]) => events.findIndex(match));
  const newest = Math.max(...done);
  return h`<section class="card"><h2>${s.name === 'f' ? 'Steps' : 'Steps in the brief'}</h2><ol class="steps">${STORY[s.name]!.steps.map(([text], i) => h`<li class="${done[i]! >= 0 ? 'done' : ''} ${newest >= 0 && done[i] === newest ? 'last' : ''}"><span>${text}</span></li>`)}</ol></section>`;
}

async function chain(s: Session): Promise<Html> {
  const { db } = s.ctx!;
  const [c] = await db.q(`SELECT (SELECT count(*) FROM meeting)::int AS meetings, (SELECT count(*) FROM transcript)::int AS transcripts, (SELECT count(*) FROM transcript_report)::int AS reports, (SELECT count(*) FROM decision)::int AS decisions, (SELECT count(*) FROM task)::int AS tasks,
    (SELECT count(*) FROM document_change)::int AS changes, (SELECT count(*) FROM handoff)::int AS handoffs, (SELECT count(*) FROM deliverable)::int AS results, (SELECT count(*) FROM validation WHERE result IS NOT NULL)::int AS reviews, (SELECT count(*) FROM improvement_proposal)::int AS improvements, (SELECT id FROM task ORDER BY status = 'draft', id LIMIT 1) AS task`);
  const base = `/runs/${db.schema}`;
  const task = c!.task ? `${base}/chronology?task=${c!.task}` : undefined;
  const nodes: [string, number, string | undefined][] = [['Meetings', c!.meetings, `${base}/workspace`], ['Transcripts', c!.transcripts, `${base}/workspace`], ['Reports', c!.reports, `${base}/events?type=report_generated`], ['Decisions', c!.decisions, `${base}/events?type=intelligence_extracted`], ['Tasks', c!.tasks, `${base}/overview`], ['Document changes', c!.changes, `${base}/events?type=document_change_proposed`],
    ['Handoffs', c!.handoffs, `${base}/events?type=handoff_initiated`], ['Results', c!.results, `${base}/events?type=deliverable_submitted`], ['Reviews', c!.reviews, `${base}/events?type=validation_initiated`], ['Improvements', c!.improvements, `${base}/kpis`]];
  return h`<section class="card"><h2>From the conversation to the result</h2><div class="chain">${nodes.map(([name, n, url], i) => h`${i ? h`<i aria-hidden="true">→</i>` : ''}${n ? h`<a class="has" href="${url}" target="_blank"><b>${n}</b>${name}</a>` : h`<span class="node"><b>0</b>${name}</span>`}`)}</div>
    <small>Every box opens the stored records.${task ? h` <a href="${task}" target="_blank">Trace one task backwards and forwards</a>` : ''}</small></section>`;
}

async function waits(s: Session): Promise<Html> {
  const now = s.ctx!.clock.now();
  const rows = await s.ctx!.db.q(`SELECT c.expected_outcome, c.sent_at, c.response_due_at, u.name FROM communication_event c JOIN app_user u ON u.id = c.responder_id WHERE c.responded_at IS NULL AND c.expected_outcome <> 'None' AND c.response_due_at IS NOT NULL ORDER BY c.response_due_at LIMIT 6`);
  return h`<section class="card"><h2>Who has to answer</h2>${rows.length ? rows.map((r) => {
    const [used, all] = [workingMinutesBetween(r.sent_at, now), Math.max(1, workingMinutesBetween(r.sent_at, r.response_due_at))];
    const over = r.response_due_at < now;
    return h`<div class="wait"><strong>${r.name}</strong><br><small>${r.expected_outcome}</small><div class="meter ${over ? 'over' : ''}"><i style="width:${Math.min(100, Math.round((used / all) * 100))}%"></i></div><small>${over ? state('critical', `Late: ${duration(used)} of ${duration(all)}`) : `${duration(used)} of ${duration(all)}`}</small></div>`;
  }) : h`<p class="quiet">Nobody. Everyone has answered.</p>`}</section>`;
}

/** The newest reference of each service, so a live record can be opened. */
async function systems(s: Session, events: StoredEvent[], extras: Session['extras']): Promise<Html> {
  const refs = Object.fromEntries((await s.ctx!.db.q(`SELECT DISTINCT ON (target_system) target_system, result_ref FROM idempotency_key WHERE result_ref IS NOT NULL ORDER BY target_system, created_at DESC`)).map((r) => [r.target_system === 'tasks' ? 'fibery' : r.target_system, r.result_ref]));
  return h`<section class="card"><h2>Connections</h2>${SYSTEMS.map(([system, name]) => {
    if (system === 'mcp') return h`<div class="sys"><span>${name}</span>${chip('live')}<small>${extras.some((x) => x.title.startsWith('An MCP')) ? 'Answered a client in this run' : 'Ready. Ask it when the run has ended'}</small></div>`;
    const last = events.findLast((e) => e.source_system === system);
    return h`<div class="sys"><span>${name}</span>${chip(s.config.modes[system], system === 'ai' ? 'Recorded' : '')}<small>${last ? h`Last used ${at(last.occurred_at)}${refs[system] ? h`: ${link(refs[system], /^https/.test(refs[system]) ? 'open the record' : refs[system])}` : ''}` : 'Not used yet'}</small></div>`;
  })}</section>`;
}

const feed = (events: StoredEvent[]) => h`<section class="card"><h2>Everything so far</h2><ul class="feed" data-keep="feed">${events.toReversed().map((e) => h`<li><time>${at(e.occurred_at).slice(11)}</time><div>${e.status === 'error' ? state('critical', '') : ''}<strong>${EXPLAIN[e.type]![1]}</strong><br><small>${e.actor}: ${e.error ?? e.evidence ?? ''}</small>${e.model || e.skill_version ? h`<details data-key="${e.seq}"><summary><small>Versions</small></summary><small>${[e.model && `Model ${e.model}`, e.prompt_version && `Prompt ${e.prompt_version}`, e.skill_version && `Skill ${e.skill_version}`].filter(Boolean).join(' · ')}</small></details>` : ''}</div>${chip(e.mode as Mode, e.source_system === 'ai' ? 'Recorded' : '')}</li>`)}</ul></section>`;

/** Without the signs of a Markdown table. */
const bare = (t: string) => t.replace(/^\s*\|\s*|\s*\|\s*$/g, '').replaceAll(' | ', ': ');
async function documents(s: Session): Promise<Html | ''> {
  const changes = await s.ctx!.db.q('SELECT * FROM document_change WHERE proposal IS NOT NULL ORDER BY id');
  if (!changes.length) return '';
  const decisions = new Map((await s.ctx!.db.q('SELECT id, statement, citations FROM decision')).map((d) => [d.id, d]));
  return h`${changes.map((c) => h`<section class="card"><h2>${c.document_id}: ${c.state === 'merged' ? 'merged by a person' : `proposed change, state "${c.state}"`}</h2><p>${c.proposal.summary} ${c.pull_request_url ? link(c.pull_request_url, /^https/.test(c.pull_request_url) ? 'Open the pull request' : `Simulated pull request ${c.pull_request_url}`) : ''}</p>
    ${(c.proposal.findings ?? []).length ? h`<details data-key="findings-${c.id}"><summary>What the comparison found (${c.proposal.findings.length})</summary><ul>${c.proposal.findings.map((f: any) => h`<li><strong>${words(f.kind)}</strong>: ${f.explanation}</li>`)}</ul></details>` : ''}
    ${c.proposal.edits.map((e: any) => h`<div class="diff"><div class="old"><small>Approved text today</small><br>${bare(e.find)}</div><div class="new"><small>Proposed text</small><br>${bare(e.replace)}</div></div>
    ${e.decision_ids.map((id: string) => decisions.get(id)).filter(Boolean).map((d: any) => h`<p class="quiet">Because of ${d.id}: ${d.statement} "${d.citations[0]?.quote}" (${d.citations[0]?.speaker}, ${d.citations[0]?.timestamp})</p>`)}`)}</section>`)}`;
}

async function permissions(s: Session): Promise<Html> {
  const rows = await s.ctx!.db.q(`SELECT a.*, u.name FROM approval a LEFT JOIN app_user u ON u.id = a.decided_by ORDER BY a.requested_at DESC, a.id LIMIT 12`);
  return h`<section class="card"><h2>What an agent may not do alone</h2>${rows.length ? rows.map((a) => h`<div class="wait"><strong>${words(a.action).replace(/^./, (c) => c.toUpperCase())}</strong> <small>level ${a.autonomy_level}, ${a.payload.target}</small><br>${a.decision ? state(a.decision === 'approved' ? 'good' : 'critical', `${a.decision === 'approved' ? 'Approved' : 'Rejected'} by ${a.name}${a.simulated ? ', scripted' : ', answered by you'}`) : state('wait', a.autonomy_level === 4 ? 'Waits. Only a person can do it' : 'Waits for a person')}</div>`) : h`<p class="quiet">No approval was needed yet.</p>`}
    <p class="quiet">Level 1: the agent acts alone. 2: after a person acknowledged it. 3: after an approval. 4: only a person acts. ${Object.values(ACTIONS).filter((a) => a.level === 1).length} of ${Object.keys(ACTIONS).length} actions are level 1.</p></section>`;
}

const PROOFS = [['merge', 'Let an agent try to merge'], ['unknown', 'Let an agent try something forbidden'], ['again', 'Deliver the transcript again'], ['mcp', 'Ask through MCP']] as const;
const result = (s: Session) => h`${s.message ? h`<section class="card"><h2>${STATUS[s.status]}</h2><p>${s.message}</p></section>` : ''}
  ${s.checks.length ? h`<section class="card"><h2>${s.checks.filter((c) => c.passed).length} of ${s.checks.length} checks passed</h2><p class="quiet">The expected results were written in the scenario file before the run.</p>${table(['Check', 'Result'], s.checks.map((c) => h`<tr><td>${c.name}</td><td>${c.passed ? state('good', 'Passed') : state('critical', `Found ${JSON.stringify(c.found)}`)}</td></tr>`), '')}</section>` : ''}
  ${s.status === 'finished' ? h`<section class="card"><h2>Try it yourself</h2><div class="row">${PROOFS.map(([k, text]) => h`<button data-do="extra" data-kind="${k}">${text}</button>`)}</div>${s.extras.map((x) => h`<h3>${state(x.good ? 'good' : 'critical', x.title)}</h3><pre>${x.lines.join('\n')}</pre>`)}</section>` : ''}`;

export async function demoView(demo: Demo): Promise<string> {
  return demo.read(async () => {
  const s = demo.session;
  if (!s) return chooser(demo).text;
  if (!s.ctx) return h`${controls(s, undefined, demo.active)}${s.message ? result(s) : ''}`.text;
  const events = await s.ctx.db.q<StoredEvent>('SELECT * FROM execution_event ORDER BY seq');
  const [nodes, open, links, docs, rights] = await Promise.all([chain(s), waits(s), systems(s, events, s.extras), documents(s), permissions(s)]);
  const notes = await s.ctx.db.q('SELECT said_at, signal, summary, place, reason FROM moderation_note ORDER BY id');
  return h`${controls(s, s.ctx.clock.now(), demo.active)}
    ${s.question ? h`<section class="card ask"><h2>Your decision</h2><p>${s.question}</p><div class="row"><button class="main" data-do="reply" data-yes="1">Yes</button><button data-do="reply">No</button></div></section>` : ''}
    ${demo.active ? '' : result(s)}
    <div class="cols"><div>${story(s, events)}</div><div>${now(s, events)}${nodes}${notes.length ? h`<section class="card"><h2>The assistant in the running meeting</h2>${notes.map((n) => h`<p><strong>${PLACES[n.place]}</strong>: ${words(n.signal)}, ${n.summary}<br><small>${n.said_at}. ${n.reason}</small></p>`)}</section>` : ''}${docs}${feed(events)}</div><div>${open}${links}${rights}</div></div>
`.text;
  });
}
