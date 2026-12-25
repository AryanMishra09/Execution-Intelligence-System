import type { Mode, System } from '../../src/config.ts';
import type { Demo, Session } from '../../src/demo.ts';
import { connectable } from '../../src/demo.ts';
import { ACTIONS } from '../../src/governance.ts';
import { workingMinutesBetween } from '../../src/time.ts';
import { withoutSecrets } from '../../src/confidential.ts';
import { boardOf, conversation, lanes, talk, itemsOf, reportsOf } from './graphics.ts';
import { explain, STAGES, STORY, type StoredEvent } from './story.ts';
import { AGENTS, at, capital, duration, face, h, type Html, type Icon, icon, page, ring, road, short, state, table, words } from './ui.ts';

/** The scenario page: choose a story, then watch it step by step. It starts the same runs as the command line and only reads what they stored. */

/** The service itself writes some events. They belong to the agent that keeps the order of the steps. */
const who = (e: StoredEvent) => (AGENTS[e.actor] ? e.actor : 'People');
const PLACES: Record<string, string> = { meeting: 'Said in the meeting', private: 'Written to one person', later: 'Kept for the end', none: 'Stayed silent' };
const SYSTEMS: [System | 'mcp', string, string, Icon][] = [['ai', 'AI model', 'Reads and writes text', 'brain'], ['fibery', 'Fibery', 'Owns the tasks', 'task'], ['github', 'GitHub', 'Owns approved documents', 'branch'], ['calendar', 'Google Calendar', 'Owns the appointments', 'calendar'],
  ['drive', 'Google Drive', 'Keeps working documents', 'folder'], ['chat', 'Google Chat', 'Messages with people', 'chat'], ['meet', 'Google Meet', 'Source of transcripts', 'meeting'], ['mcp', 'MCP', 'Lets other AI tools ask', 'plug']];
const chip = (mode: Mode, detail = '') => h`<span class="chip ${mode}">${mode === 'live' ? 'Live' : detail || 'Simulated'}</span>`;
const link = (url: unknown, text: unknown) => (/^https:\/\//.test(String(url)) ? h`<a href="${url}" target="_blank" rel="noreferrer">${text}</a>` : h`${text}`);

/** What each story means for a product manager, and where the brief asks for it. */
export const PITCH: Record<string, { icon: Icon; question: string; brief: string; say: string[] }> = {
  a: { icon: 'flow', question: 'Does a decision in a meeting really turn into finished work?', brief: 'Scenario A, P0', say: ['Four people talk for a few minutes. Nobody writes minutes, a ticket or a document change by hand.', 'Watch the two moments where the system stops and waits for a person.', 'On the second day Karan hands the work to Nikhil. The task moves only when Nikhil accepts, and nothing is lost on the way.', 'At the end, one task can be traced back to the sentence that caused it.'] },
  b: { icon: 'clock', question: 'What happens when somebody does not answer?', brief: 'Scenario B, P0', say: ['Without a system, this silence is found days later in a status meeting. Here it is found in the minute the limit is reached.', 'The system sends one reminder, not five.', 'The delay is counted against the blocker, not against the person who waits.'] },
  c: { icon: 'document', question: 'How does an outdated document get corrected?', brief: 'Scenario C, P1', say: ['The approved requirement says the opposite of what was decided. The system finds the exact lines.', 'It can only propose. A person reviews, and a person merges.'] },
  d: { icon: 'learn', question: 'Does the system get better from complaints?', brief: 'Scenario D, P2', say: ['One complaint is watched. Two in different meetings are a pattern.', 'The new version failed one of five checks. The Product Manager has to accept that openly.'] },
  e: { icon: 'alert', question: 'What happens when a tool fails?', brief: 'Scenario E, P0', say: ['The system knows what should come next, so it notices when nothing comes.', 'The transcript then arrives twice, and still each task exists once.'] },
  f: { icon: 'handoff', question: 'Does it help during a meeting, and when work changes hands?', brief: 'Modules 2 and 4, my addition', say: ['The assistant decides for each signal whether to speak, write to one person, wait or stay silent.', 'The first review fails. That is a normal part of work, so the system has to carry it.'] },
};

export const demoShell = (): string => page('/demo', 'Scenarios', '', h`<p id="problem" class="card" role="alert" hidden></p><div id="view"><p class="quiet">Loading…</p></div>`);

function chooser(demo: Demo): Html {
  const open = connectable();
  return h`<form id="start"><p class="lead">Choose a story. Each click on "Next step" shows one thing that happens, who did it and why.</p>
    <div class="stories">${Object.entries(STORY).map(([k, v]) => h`<button name="scenario" value="${k}"><span class="face agent">${icon(PITCH[k]!.icon, 24)}</span><b>${PITCH[k]!.question}</b><span>${v.proves}</span><small>${PITCH[k]!.brief}</small></button>`)}</div>
    <h2>How to run it</h2>
    <div class="row"><label class="opt"><input type="checkbox" name="ask" value="1"> Ask me at the main approvals</label><label class="opt"><input type="checkbox" name="auto" value="1"> Play without clicking</label></div>
    <h2>Use the real service for</h2>
    ${open.length ? h`<div class="row">${open.map((c) => h`<label class="opt"><input type="checkbox" name="live" value="${c.system}"> ${c.name}</label>`)}</div>` : h`<p>No keys were found, so every service is simulated.</p>`}
    <p class="quiet">What is not ticked is simulated, with answers recorded from the real model. Google Chat and Google Meet are always simulated.</p></form>
  <section class="card"><div class="row"><button data-do="connections">${icon('plug', 18)} Check all connections</button><span class="quiet">One read-only call to each real service</span></div>
    ${demo.connections ? h`<pre>${demo.connections.lines.join('\n')}</pre><small>Checked at ${at(demo.connections.at)} IST</small>` : ''}</section>`;
}

const STATUS: Record<Session['status'], string> = { starting: 'Starting', running: 'Working', waiting: 'Waiting for the next step', question: 'Waiting for your decision', finished: 'Finished', stopped: 'Stopped', failed: 'Failed' };

function controls(s: Session, clock: Date | undefined, active: boolean, share: number): Html {
  return h`<div class="bar2"><div><strong>${PITCH[s.name]!.question}</strong><br><span class="quiet">${clock ? h`${short(clock)} · ` : ''}${s.mergeRef ? h`Waiting for a person: ${link(s.mergeRef, 'open the pull request on GitHub')} and merge it` : s.next && s.status === 'waiting' ? h`Next: ${s.next.what}` : STATUS[s.status]}</span></div>
    <div class="row">${active ? h`<button class="main" data-do="step"${s.status === 'waiting' ? '' : h` disabled`}>Next step</button><button data-do="pace" data-auto="${s.auto ? '' : '1'}">${s.auto ? 'Pause' : 'Play'}</button>
    <select id="seconds" name="seconds" aria-label="Speed">${[[6, 'Slow'], [3, 'Normal'], [1, 'Fast']].map(([v, t]) => h`<option value="${v}"${v === s.seconds ? h` selected` : ''}>${t}</option>`)}</select><button data-do="stop">Stop</button>` : h`<button class="main" data-do="new">Choose another story</button>`}</div><div class="done"><i style="width:${Math.round(share * 100)}%"></i></div></div>`;
}

/** Where on the road an event belongs. */
const PLACE: [RegExp, number][] = [[/^meeting_|^moderation|^follow_up|^availability|^proposal_answered|^transcript|^expected_event|^retry|^recovery|^duplicate/, 0], [/^report_|^working_document|^feedback_/, 1], [/^intelligence/, 2], [/^extraction_confirmed|^action_queued|^approval/, 3], [/^task_(created|assigned|acknowledged|change)|^work_|^progress|^update|^handoff|^threshold|^reminder|^escalation|^dependency|^status|^anomaly/, 4], [/^document_|^knowledge|^task_record/, 5], [/^deliverable|^validation|^task_(accepted|closed)/, 6], [/^improvement|^revision|^release/, 7]];

/** What happened in the last step. Several events of one moment are shown together, the most important one large. */
const QUIET = new Set(['action_queued_for_approval', 'approval_recorded', 'transcript_processing_started', 'validation_initiated', 'working_document_saved', 'availability_checked', 'task_change_requested']);
function latest(s: Session, events: StoredEvent[]) {
  const fresh = events.slice(s.before);
  const recent = fresh.length ? fresh : events.slice(-1);
  // One click can read a meeting and do all that follows. The reading is the news, unless something went wrong or was repaired.
  const read = recent.some((x) => /^(step_failed|retry|recovery|expected)/.test(x.type)) ? undefined : recent.findLast((x) => x.type === 'report_generated');
  // An event that completes a step of the story says more than what follows from it.
  return { recent, e: read ?? recent.findLast((x) => STORY[s.name]!.steps.some(([, match]) => match(x))) ?? recent.findLast((x) => !QUIET.has(x.type)) ?? recent.at(-1) };
}

function scene(s: Session, events: StoredEvent[]): Html {
  const { recent, e } = latest(s, events);
  const [stage, what, why] = e ? explain(e) : ['', 'The run is ready', 'Click "Next step" to see what happens first.'];
  const active = new Set(recent.map(who));
  const found = e?.type === 'report_generated' ? recent.findLast((x) => x.type === 'intelligence_extracted')?.evidence : undefined;
  const also = [...new Set(recent.filter((x) => x.type !== e?.type && !QUIET.has(x.type)).map((x) => explain(x)[1]))];
  return h`<div class="crew">${['People', ...Object.keys(AGENTS)].map((x) => h`<span class="${active.has(x) ? 'on' : ''}">${x === 'People' ? h`<span class="face">${icon('person', 16)}</span>` : face(x, 's')}${x}</span>`)}</div>
  <section class="card"><div class="scene">${e ? face(e.actor, 'l') : h`<span class="face agent l">${icon('play', 24)}</span>`}<div><p class="what">${what}</p><p class="why">${why}</p>${e ? h`<p class="proof"><small>${e.actor}, ${short(e.occurred_at)}</small><br>${e.error ?? e.evidence ?? ''}${found ? h`<br>Found: ${found}. Read it in the tab "Meeting report" below.` : ''}</p>` : ''}${also.length ? h`<p class="also">In the same step: ${also.join('. ')}.</p>` : ''}</div></div>
    <ol class="life" aria-label="Stage of the lifecycle">${STAGES.map((x) => h`<li class="${x === stage ? 'on' : ''}">${x}</li>`)}</ol></section>`;
}

const progress = (s: Session, events: StoredEvent[]) => STORY[s.name]!.steps.map(([, match]) => events.findIndex(match));
function story(s: Session, events: StoredEvent[]): Html {
  const done = progress(s, events);
  const newest = Math.max(...done);
  return h`<section class="card"><h2>${s.name === 'f' ? 'Steps' : 'Steps of the assignment'}</h2><ol class="steps" data-keep="steps">${STORY[s.name]!.steps.map(([text], i) => h`<li class="${done[i]! >= 0 ? 'done' : ''} ${newest >= 0 && done[i] === newest ? 'last' : ''}"><span>${text}</span></li>`)}</ol></section>`;
}

async function journey(s: Session, events: StoredEvent[]): Promise<Html> {
  const { db } = s.ctx!;
  const [c] = await db.q(`SELECT (SELECT count(*) FROM meeting)::int AS meetings, (SELECT count(*) FROM transcript_report)::int AS reports, (SELECT count(*) FROM decision)::int AS decisions, (SELECT count(*) FROM approval WHERE decision = 'approved')::int AS approvals, (SELECT count(*) FROM task)::int AS tasks,
    (SELECT count(*) FROM document_change)::int AS changes, (SELECT count(*) FROM deliverable)::int AS results, (SELECT count(*) FROM improvement_proposal)::int AS improvements`);
  const { e } = latest(s, events);
  const here = e ? PLACE.find(([type]) => type.test(e.type))?.[1] : undefined;
  const base = `/runs/${db.schema}`;
  const n: [Icon, string, number, string][] = [['meeting', 'Meetings', c!.meetings, 'workspace'], ['report', 'Reports', c!.reports, 'report'], ['decision', 'Decisions', c!.decisions, 'report'], ['approve', 'Approved by people', c!.approvals, 'events?type=approval_recorded'],
    ['task', 'Tasks', c!.tasks, 'overview'], ['document', 'Document changes', c!.changes, 'events?type=document_change_proposed'], ['result', 'Results', c!.results, 'events?type=deliverable_submitted'], ['learn', 'Improvements', c!.improvements, 'kpis']];
  return h`<section class="card">${road(n.map(([i, name, count, view], at) => ({ icon: i, name, note: count, on: count > 0, now: at === here, href: count ? `${base}/${view}` : undefined })))}</section>`;
}

async function waits(s: Session): Promise<Html> {
  const now = s.ctx!.clock.now();
  const rows = await s.ctx!.db.q(`SELECT c.expected_outcome, c.sent_at, c.response_due_at, u.name FROM communication_event c JOIN app_user u ON u.id = c.responder_id LEFT JOIN task t ON t.id = c.task_id WHERE c.responded_at IS NULL AND NOT (c.type = 'clarification' AND coalesce(t.status, '') = 'closed') AND c.expected_outcome <> 'None' AND c.response_due_at IS NOT NULL ORDER BY c.response_due_at LIMIT 6`);
  return h`<section class="card"><h2>Who has to answer</h2>${rows.length ? h`<div class="owe">${rows.map((r) => {
    const [used, all] = [workingMinutesBetween(r.sent_at, now), Math.max(1, workingMinutesBetween(r.sent_at, r.response_due_at))];
    const over = r.response_due_at < now;
    return h`<div>${face(r.name)}<div><strong>${r.name}</strong><br><small>${r.expected_outcome}</small><div class="meter ${over ? 'over' : ''}"><i style="width:${Math.min(100, Math.round((used / all) * 100))}%"></i></div><small>${over ? state('critical', `Late: ${duration(used)} of ${duration(all)}`) : `${duration(used)} of ${duration(all)}`}</small></div></div>`;
  })}</div>` : h`<p class="quiet">Nobody. Everyone has answered.</p>`}</section>`;
}

/** The newest reference of each service, so a live record can be opened. */
async function systems(s: Session, events: StoredEvent[]): Promise<Html> {
  const refs = Object.fromEntries((await s.ctx!.db.q(`SELECT DISTINCT ON (target_system) target_system, result_ref FROM idempotency_key WHERE result_ref IS NOT NULL ORDER BY target_system, created_at DESC`)).map((r) => [r.target_system === 'tasks' ? 'fibery' : r.target_system, r.result_ref]));
  return h`<div class="owe">${SYSTEMS.map(([system, name, role, i]) => {
    const last = events.findLast((e) => e.source_system === system);
    const asked = s.extras.some((x) => x.title.startsWith('An MCP'));
    return h`<div><span class="face agent">${icon(i)}</span><div><strong>${name}</strong> ${system === 'mcp' ? chip('live', '') : chip(s.config.modes[system], system === 'ai' ? 'Recorded' : '')}<br><small>${role}<br>${system === 'mcp' ? (asked ? 'Answered a client in this run' : 'Ready. Ask it when the run has ended') : last ? h`Last used ${short(last.occurred_at)}${/^https/.test(refs[system] ?? '') ? h`, ${link(refs[system], 'open the record')}` : ''}` : 'Not used yet'}</small></div></div>`;
  })}</div>`;
}

const log = (events: StoredEvent[]) => h`<ol class="time">${events.toReversed().map((e) => h`<li><time>${short(e.occurred_at)}</time>${face(e.actor)}<div><b class="${e.status === 'error' ? 'bad' : ''}">${explain(e)[1]}</b> ${chip(e.mode as Mode, e.source_system === 'ai' ? 'Recorded' : '')}<br><small>${[e.actor, e.error ?? e.evidence].filter(Boolean).join(': ')}</small>${e.model || e.skill_version ? h`<details data-key="${e.seq}"><summary><small>Versions of model, prompt and skill</small></summary><small>${[e.model && `Model ${e.model}`, e.prompt_version && `Prompt ${e.prompt_version}`, e.skill_version && `Skill ${e.skill_version}`].filter(Boolean).join(' · ')}</small></details>` : ''}</div></li>`)}</ol>`;

/** Without the signs of a Markdown table. */
const bare = (t: string) => t.replace(/^\s*\|\s*|\s*\|\s*$/g, '').replaceAll(' | ', ': ');
async function documents(s: Session): Promise<Html> {
  const changes = await s.ctx!.db.q('SELECT * FROM document_change WHERE proposal IS NOT NULL ORDER BY id');
  const decisions = new Map((await s.ctx!.db.q('SELECT id, statement, citations FROM decision')).map((d) => [d.id, d]));
  return changes.length ? h`${changes.map((c) => h`<h3>${c.document_id}: ${c.state === 'merged' ? 'merged by a person' : `only ${c.state}, the approved text has not changed`}</h3><p>${c.proposal.summary} ${c.pull_request_url ? link(c.pull_request_url, /^https/.test(c.pull_request_url) ? 'Open the pull request' : '(simulated pull request)') : ''}</p>
    ${c.proposal.edits.map((e: any) => h`<div class="diff"><div class="old"><small>Approved today</small>${bare(e.find)}</div><i aria-hidden="true">→</i><div class="new"><small>Proposed</small>${bare(e.replace)}</div></div>
    ${e.decision_ids.map((id: string) => decisions.get(id)).filter(Boolean).map((d: any) => h`<div class="because">${face(d.citations[0]?.speaker ?? '?', 's')}<span><q>${d.citations[0]?.quote}</q><br>${d.citations[0]?.speaker} at ${d.citations[0]?.timestamp}, decision ${d.id}</span></div>`)}`)}
    ${(c.proposal.findings ?? []).length ? h`<details data-key="findings-${c.id}"><summary>What the comparison found (${c.proposal.findings.length})</summary><ul>${c.proposal.findings.map((f: any) => h`<li><strong>${words(f.kind)}</strong>: ${f.explanation}</li>`)}</ul></details>` : ''}`)}` : h`<p class="empty">No document change yet. It appears when a decision contradicts an approved document.</p>`;
}

async function permissions(s: Session): Promise<Html> {
  const rows = await s.ctx!.db.q(`SELECT a.*, u.name FROM approval a LEFT JOIN app_user u ON u.id = a.decided_by ORDER BY a.requested_at DESC, a.id LIMIT 12`);
  const at = (level: number) => Object.entries(ACTIONS).filter(([, a]) => a.level === level);
  const example = (level: number) => at(level).slice(0, 2).map(([name]) => words(name)).join(', ');
  return h`<div class="ladder">${['Acts alone', 'After a person acknowledged it', 'After an approval', 'Only a person can do it'].map((name, i) => h`<div><b>${i + 1}. ${name}</b>${at(i + 1).length} actions<br><small>For example ${example(i + 1)}</small></div>`)}</div>
    ${table(['Asked for', 'Level', 'Answer', 'When'], rows.map((a) => h`<tr><td><strong>${capital(a.action)}</strong><br><small>${a.payload.target}</small></td><td>${a.autonomy_level}</td><td>${a.decision ? state(a.decision === 'approved' ? 'good' : 'critical', `${a.decision === 'approved' ? 'Approved' : 'Rejected'} by ${a.name}${a.simulated ? ', scripted' : ', answered by you'}`) : state('wait', a.autonomy_level === 4 ? 'Waits. Only a person can do it' : 'Waits for a person')}</td><td class="t">${short(a.decided_at ?? a.requested_at)}</td></tr>`), 'No approval was needed yet.')}`;
}

const PROOFS = [['merge', 'Let an agent try to merge', 'branch'], ['unknown', 'Let an agent try something forbidden', 'lock'], ['again', 'Deliver the transcript again', 'report'], ['consent', 'Send a transcript without consent', 'person'], ['mcp', 'Ask through MCP', 'plug']] as const;
function result(s: Session, merge = false): Html {
  const good = s.checks.filter((c) => c.passed).length;
  return h`${s.message ? h`<section class="card"><h2>${STATUS[s.status]}</h2><p>${s.message}</p></section>` : ''}
  ${s.checks.length ? h`<section class="card"><div class="finish"><span class="${good === s.checks.length ? 'full' : ''}">${ring(good, s.checks.length, `${good}/${s.checks.length}`, 'Checks passed', good < s.checks.length)}</span><div><h2>${good} of ${s.checks.length} checks passed</h2><p>${STORY[s.name]!.proves}</p>
    <details data-key="checks"${good < s.checks.length ? h` open` : ''}><summary>What was checked. The expected results were written before the run</summary>${table(['Check', 'Result'], s.checks.map((c) => h`<tr><td>${c.name}</td><td>${c.passed ? state('good', 'Passed') : state('critical', `Found ${JSON.stringify(c.found)}`)}</td></tr>`), '')}</details></div></div></section>` : ''}
  ${s.status === 'finished' ? h`<section class="card"><h2>Now try to break it</h2><div class="row">${PROOFS.filter(([k]) => k !== 'merge' || merge).map(([k, text, i]) => h`<button data-do="extra" data-kind="${k}">${icon(i, 18)}${text}</button>`)}</div>${s.extras.map((x) => h`<h3><span class="state ${x.good ? 'good' : 'critical'}" data-icon="${x.good ? '✓' : '!'}">${x.title}</span></h3><pre>${x.lines.join('\n')}</pre>`)}</section>` : ''}`;
}

export async function demoView(demo: Demo): Promise<string> {
  return demo.read(async () => {
    // The run goes on while the page is put together. One copy of its state keeps the parts of the page consistent.
    const [s, active] = [demo.session && { ...demo.session }, demo.active];
    if (!s) return chooser(demo).text;
    if (!s.ctx) return h`${controls(s, undefined, active, 0)}${s.message ? result(s) : ''}`.text;
    const { ctx } = s;
    const events = await withoutSecrets(ctx, await ctx.db.q<StoredEvent>('SELECT * FROM execution_event ORDER BY seq'), ['evidence', 'error']);
    const [way, open, links, docs, rights, board, messages, report, items] = await Promise.all([journey(s, events), waits(s), systems(s, events), documents(s), permissions(s), boardOf(ctx), conversation(ctx), reportsOf(ctx), itemsOf(ctx, /^You are the Technical Lead\. Confirm.*?(MTG-\d+)/.exec(s.question ?? '')?.[1] ?? '')]);
    const notes = await withoutSecrets(ctx, await ctx.db.q('SELECT meeting_id, said_at, signal, summary, place, reason FROM moderation_note ORDER BY id'), ['summary', 'reason']);
    const done = progress(s, events);
    const base = `/runs/${ctx.db.schema}`;
    const tabs: [string, string, Html][] = [
      ['board', 'Task board', h`${board}<p><a href="${base}/chronology" target="_blank">Trace one task from the meeting to the result</a></p>`],
      ['report', 'Meeting report', report],
      ['lanes', 'Who did what', lanes(events)],
      ['document', 'Document change', docs],
      ['talk', 'Messages', talk(messages.toReversed().slice(0, 30), 'Newest first. The people answer from a script, and nothing went through Google Chat.')],
      ...(notes.length ? [['assistant', 'Meeting assistant', table(['Time', 'Assistant', 'Noticed', 'Why'], notes.map((n) => h`<tr><td class="t">${n.said_at}</td><td class="t"><strong>${PLACES[n.place]}</strong></td><td>${capital(n.signal)}: ${n.summary}</td><td>${n.reason}</td></tr>`), '')] as [string, string, Html]] : []),
      ['rights', 'Approvals', rights], ['links', 'Connections', links], ['log', `Event log (${events.length})`, log(events)],
    ];
    return h`${controls(s, ctx.clock.now(), active, done.filter((i) => i >= 0).length / done.length)}
    ${s.question ? h`<section class="card ask"><h2>Your decision</h2><p>${s.question}</p>${items}<div class="row"><button class="main" data-do="reply" data-yes="1">Yes, go on</button><button data-do="reply">No, stop here</button></div></section>` : ''}
    ${active ? '' : result(s, events.some((e) => e.type === 'document_change_proposed'))}
    ${way}
    <div class="stagebox"><div>${scene(s, events)}${open}<details class="card" data-key="say"><summary>Speaker notes</summary><ul>${PITCH[s.name]!.say.map((x) => h`<li>${x}</li>`)}</ul></details></div><div>${story(s, events)}</div></div>
    <section class="card"><div class="tabs" role="tablist">${tabs.map(([key, name], i) => h`<button role="tab" data-tab="${key}" aria-selected="${i === 0}">${name}</button>`)}</div>${tabs.map(([key, , body], i) => h`<div role="tabpanel" data-panel="${key}"${i ? h` hidden` : ''}>${body}</div>`)}</section>`.text;
  });
}
