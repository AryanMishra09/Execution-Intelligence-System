import type { Ai } from '../../integrations/ports.ts';
import { readProjectFile } from '../../integrations/simulated.ts';
import { replay } from '../../agents/communication/moderation.ts';
import { THRESHOLDS } from '../../agents/observability/agent.ts';
import { agentCost, kpis, type Kpi } from '../../agents/observability/reporting.ts';
import { EXPECTED, preparedMeetings } from '../../src/evaluate-moderation.ts';
import type { Context } from '../../src/context.ts';
import { all, count, type Item, MODULES, SHOW, type State } from './assignment.ts';
import { PITCH } from './demo-page.ts';
import { hub } from './graphics.ts';
import { STORY } from './story.ts';
import { capital, face, h, type Html, icon, page, road, table, words } from './ui.ts';

const PLACES: Record<string, string> = { meeting: 'Said in the meeting', private: 'Written to one person', later: 'Kept for the end', none: 'Stayed silent' };
const NAMES: Record<State, string> = { done: 'Built', partly: 'Partly', open: 'Open' };
const share = (items: Item[]) => h`<div class="parts" role="img" aria-label="${(['done', 'partly', 'open'] as const).map((s) => `${count(items, s)} ${NAMES[s].toLowerCase()}`).join(', ')}">${(['done', 'partly', 'open'] as const).filter((s) => count(items, s)).map((s) => h`<i class="${s}" style="flex:${count(items, s)}"></i>`)}</div>`;
const key = h`<div class="key">${(['done', 'partly', 'open'] as const).map((s) => h`<span class="${s}">${NAMES[s]}: ${count(all, s)}</span>`)}</div>`;

/** What the product is, in one screen. */
export const homePage = () => page('/', 'Meetings turn into finished work', 'The system reads a meeting, drafts the work, asks a person before it commits anyone, and then watches the clock. A delay is noticed before somebody has to ask.', h`
  <section class="card">${road([{ icon: 'meeting', name: 'Meeting', note: 'People talk' }, { icon: 'report', name: 'Report', note: 'Every quote checked' }, { icon: 'decision', name: 'Decision', note: 'Only proposed' }, { icon: 'approve', name: 'Person approves', note: 'Nothing binds before', now: true }, { icon: 'task', name: 'Task', note: 'Owner and date' }, { icon: 'document', name: 'Document', note: 'Pull request' }, { icon: 'result', name: 'Result', note: 'Checked by a reviewer' }, { icon: 'learn', name: 'Learning', note: 'Tested changes' }].map((s) => ({ ...s, on: true })) as Parameters<typeof road>[0])}
    <div class="row" style="justify-content:center;margin-top:22px"><a class="button main" href="/demo">${icon('play', 18)}Watch it work</a><a class="button" href="/assignment">Check it against the assignment</a></div></section>
  <div class="split"><section class="card"><h2>The problem</h2><p>Work is spread over many tools. People carry every decision from one to the next, and things get lost on the way.</p>${hub(false)}</section>
  <section class="card"><h2>The answer</h2><p>One system links the tools and keeps the links up to date. People only decide.</p>${hub(true)}</section></div>
  <section class="card"><h2>Who does what</h2><div class="three"><div><h3><span class="face agent">${icon('brain')}</span>The model reads</h3><p>It understands language: who promised what, what was decided, what is still open.</p></div><div><h3><span class="face agent">${icon('code')}</span>The code decides</h3><p>It checks quotes, permissions, time limits and duplicates. The same case always gives the same answer.</p></div><div><h3><span class="face agent">${icon('approve')}</span>People commit</h3><p>A task, a meeting or a document change counts only after the right person said yes.</p></div></div></section>
  <h2>Questions it answers</h2><div class="wrap"><table><tbody>${Object.entries(PITCH).map(([k, p]) => h`<tr><td style="width:52px"><span class="face agent">${icon(p.icon)}</span></td><td><a href="/demo"><strong>${p.question}</strong></a><br>${STORY[k]!.proves}</td><td class="t"><small>${p.brief}</small></td></tr>`)}</tbody></table></div>`);

/** The brief, module by module. */
export const assignmentPage = () => page('/assignment', 'Assignment check', 'Each module of the brief, what it asks for and where to see it. What is open is listed as openly as what is built.', h`
  <section class="card"><h2>${count(all, 'done')} of ${all.length} points are built</h2>${share(all)}${key}</section>
  <section class="card"><h2>The ten modules</h2>${MODULES.map((m, i) => h`<details class="module"${i ? '' : h` open`}><summary><b>${i + 1}</b><span><strong>${m.name}</strong><br><small>${m.outcome}</small></span>${share(m.items)}<small>${count(m.items, 'done')} of ${m.items.length}</small></summary><ul>${m.items.map(([s, text, where]) => h`<li><span class="tag ${s}">${NAMES[s]}</span><span>${text}<br><small>${where.startsWith('/') ? h`<a href="${where}">See it here</a>` : where}, Section ${m.section}</small></span></li>`)}</ul></details>`)}</section>
  <section class="card"><h2>What the live demonstration has to show</h2><p class="quiet">Section 11.2 of the brief, in its order.</p>${table(['#', 'Required', 'Where to click', 'State'], SHOW.map(([s, what, where, url], i) => h`<tr><td>${i + 1}</td><td><strong>${what}</strong></td><td><a href="${url}">${where}</a></td><td><span class="tag ${s}">${NAMES[s]}</span></td></tr>`), '')}</section>`);

/** A prepared meeting, line by line, with what the assistant would have done at that moment and why. */
export async function meetingPage(ai: Ai, wanted: string | null): Promise<string> {
  const all = preparedMeetings();
  const m = all.find((x) => x.id === wanted) ?? all[0]!;
  const r = await replay(ai, m.people, m.lines);
  const missed = EXPECTED[m.id]!.must_notice.filter((k) => !r.notes.some((n) => n.kind === k));
  const number = (place: string) => r.notes.filter((n) => n.place === place).length;
  return page('/meeting', 'Live meeting assistant', 'It hears the meeting minute by minute and never knows what comes later. The model names a signal, and a fixed table decides whether to speak. The meetings are prepared, and this has not run in Google Meet.', h`
  <form class="row" style="margin-bottom:16px"><label>Meeting <select name="id" data-go>${all.map((x) => h`<option value="${x.id}"${x.id === m.id ? h` selected` : ''}>${capital(EXPECTED[x.id]!.types[0]!)}${x.id.startsWith('MTG') ? `, ${x.id}` : ''}</option>`)}</select></label><noscript><button>Show</button></noscript></form>
  <section class="card"><h2>It recognised: ${words(r.classification.type)}</h2><p>${r.classification.reason}</p>
    <div class="tiles" style="margin:0">${(['meeting', 'private', 'later', 'none'] as const).map((p) => h`<div class="tile"><b>${number(p)}</b>${PLACES[p]}</div>`)}</div>${missed.length ? h`<p><strong>Missed:</strong> ${missed.map(words).join(', ')}. A person expected this signal.</p>` : ''}</section>
  <section class="card"><div class="row" style="margin-bottom:16px"><button class="main" id="play" type="button">Play the meeting</button><button id="all" type="button">Show everything</button></div>
    <div id="lines" class="lines">${m.lines.map((l) => h`<div><div class="said">${face(l.speaker)}<div><header><b>${l.speaker}</b> ${l.timestamp}</header>${l.text}</div></div>${r.notes.filter((n) => n.timestamp === l.timestamp).map((n) => h`<div class="note ${n.place === 'none' ? 'quietly' : ''}"><span class="face s agent">${icon('bot', 14)}</span><div><strong>${PLACES[n.place]}</strong>${n.text && n.place !== 'none' ? h`: "${n.text}"` : `: ${n.summary}`}<br><small>${capital(n.kind)}. ${n.reason}</small></div></div>`)}</div>`)}</div></section>
  ${r.open_points.length ? h`<section class="card"><h2>Still open at the end</h2><ul>${r.open_points.map((p) => h`<li>${p}</li>`)}</ul></section>` : ''}`);
}

const GROUPS: [string, number[]][] = [['Does it understand meetings?', [1, 2, 3]], ['Do people answer in time?', [5, 6, 7, 11, 0]], ['Does the work get finished?', [8, 9, 10, 12, 13]], ['Are failures caught?', [14, 15]], ['Does it improve?', [4, 16, 17]]];
const value = (k: Kpi | undefined) => (!k || k.value === null ? h`<span class="quiet">–</span>` : h`<span title="${k.cases} ${k.cases === 1 ? 'case' : 'cases'}">${k.value}${k.unit === '%' ? '%' : ' min'}</span>`);

/** The KPIs of the newest run of each scenario. */
export async function measuresPage(runs: { scenario: string; schema: string; ctx: Context }[]): Promise<string> {
  const found = await Promise.all(runs.map(async (r) => ({ ...r, kpis: await kpis(r.ctx), cost: await agentCost(r.ctx) })));
  const byId = new Map(found.flatMap((r) => r.kpis.map((k) => [k.id, k])));
  const lead = 'The newest finished run of each scenario. People answer from a script, so the figures show that the measures work. They do not show how a real team performs.';
  if (!found.length) return page('/measures', 'Measures', lead, h`<p class="empty">No finished run yet. <a href="/demo">Start a scenario</a>, and its measures appear here.</p>`);
  const limit = THRESHOLDS.acknowledgement.critical as number;
  const answers = found.flatMap((r) => { const k = r.kpis.find((x) => x.id === 5); return k?.value ? [{ scenario: r.scenario, minutes: k.max ?? k.value }] : []; });
  const [top, most] = [Math.max(limit, ...answers.map((a) => a.minutes)) * 1.25, Math.max(1, ...found.map((r) => r.cost.actionsWithoutAPerson)) * 1.15];
  return page('/measures', 'Measures', lead, h`
  <div class="split">${answers.length ? h`<section class="card"><h2>How long until a task was accepted?</h2><p class="quiet">Acknowledgement latency, longest case, in working minutes. The dark line is the limit for critical work: ${limit} minutes.</p>${answers.map((a) => h`<div class="bar" style="grid-template-columns:96px 1fr" title="Scenario ${a.scenario}: ${a.minutes} minutes"><span>Scenario ${a.scenario}</span><div class="track"><div class="fill" style="width:${(a.minutes / top) * 100}%${a.minutes > limit ? ';background:var(--critical)' : ''}"></div><div class="limit" style="left:${(limit / top) * 100}%"></div><span class="val" style="left:${(Math.max(a.minutes, a.minutes > limit - 6 && a.minutes <= limit ? limit : 0) / top) * 100}%">${a.minutes}${a.minutes > limit ? ', too late' : ''}</span></div></div>`)}</section>` : ''}
  <section class="card"><h2>Does it save work or create work?</h2><p class="quiet">Actions the agents did alone, compared with requests that a person had to answer.</p>${found.map((r) => h`<div class="bar" style="grid-template-columns:96px 1fr" title="Scenario ${r.scenario}: ${r.cost.actionsWithoutAPerson} alone, ${r.cost.peopleAsked} requests"><span>Scenario ${r.scenario}</span><div><div class="track" style="height:20px"><div class="fill" style="top:4px;height:12px;width:${(r.cost.actionsWithoutAPerson / most) * 100}%"></div><span class="val" style="top:0;left:${(r.cost.actionsWithoutAPerson / most) * 100}%">${r.cost.actionsWithoutAPerson}</span></div><div class="track" style="height:20px"><div class="fill" style="top:2px;height:12px;background:var(--ink2);width:${(r.cost.peopleAsked / most) * 100}%"></div><span class="val" style="top:-2px;left:${(r.cost.peopleAsked / most) * 100}%">${r.cost.peopleAsked}</span></div></div></div>`)}<div class="key" style="--good:var(--accent);--axis:var(--ink2)"><span>Done alone</span><span class="open">Asked a person</span></div></section></div>
  ${GROUPS.map(([name, ids]) => h`<h2>${name}</h2>${table(['Measure', ...found.map((r) => `#${r.scenario}`), 'How to read it'], ids.flatMap((id) => { const k = byId.get(id); return k ? [h`<tr><td><strong>${k.name}</strong></td>${found.map((r) => h`<td class="n">${value(r.kpis.find((x) => x.id === id))}</td>`)}<td><small>${id === 2 || id === 3 ? 'F1 on the eight test meetings, for the prompt version in use at the end of the run' : k.note}</small></td></tr>`] : []; }), '')}`)}
  <p class="quiet">Times are in working minutes. The two failure measures are in normal minutes. A dash means that the scenario has no such case.${found.map((r) => h` <a href="/runs/${r.schema}/kpis">Details of ${r.scenario}</a>`)}</p>`);
}

/** Reads limitations.md, so the page and the document cannot differ. */
export function limitsPage(): string {
  const text = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('`', '');
  const parts: Html[] = [];
  for (const part of readProjectFile('limitations.md').split(/^## /m).slice(1)) {
    const [title, ...lines] = part.split('\n');
    const rows = lines.filter((l) => l.startsWith('|')).map((l) => l.slice(1, -1).split(' | ').map((c) => text(c.trim())));
    if (rows.length > 2) parts.push(h`<details class="card"><summary><strong>${title}</strong> <small>${rows.length - 2} points</small></summary>${table(rows[0]!, rows.slice(2).map((r) => h`<tr>${r.map((c) => h`<td>${c}</td>`)}</tr>`), '')}</details>`);
  }
  const human = [['branch', 'Merging a document', 'Its owner is responsible for the meaning.'], ['person', 'Choosing an owner', 'For work that nobody accepted, a person decides.'], ['clock', 'Judging why somebody is late', 'The system names a delay and its recorded cause, and never a reason about the person.'], ['lock', 'Deleting data', 'It can be proposed, and a person has to agree.']] as const;
  return page('/limits', 'Limits, and where people are needed', 'What was not tested, what is simulated and what did not work.', h`<section class="card"><h2>Where automation is not appropriate</h2><div class="owe">${human.map(([i, name, why]) => h`<div><span class="face agent">${icon(i)}</span><div><strong>${name}</strong><br><small>${why}</small></div></div>`)}</div></section>
  <section class="card"><h2>What did not work</h2><ul><li>Two new versions of the report prompt did not pass the rule that was written before the test. The older one stays in use.</li><li>The live assistant missed two signals in 14 meetings: a quiet disagreement and a knowledge gap.</li><li>The report still writes one retry time in an unclear way. The proposed document change corrects it.</li></ul></section>
  ${parts}<p class="quiet">The tables come from the file limitations.md.</p>`);
}
