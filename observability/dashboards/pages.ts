import type { Ai } from '../../integrations/ports.ts';
import { readProjectFile } from '../../integrations/simulated.ts';
import { replay } from '../../agents/communication/moderation.ts';
import { kpis, type Kpi } from '../../agents/observability/reporting.ts';
import { EXPECTED, preparedMeetings } from '../../src/evaluate-moderation.ts';
import type { Context } from '../../src/context.ts';
import { h, type Html, page, PLACES, site, state, table, words } from './dashboard.ts';
import { CSS } from './demo-page.ts';

/** A prepared meeting, line by line, with what the assistant would have done at that moment and why. */
export async function meetingPage(ai: Ai, wanted: string | null): Promise<string> {
  const all = preparedMeetings();
  const m = all.find((x) => x.id === wanted) ?? all[0]!;
  const r = await replay(ai, m.people, m.lines);
  const missed = EXPECTED[m.id]!.must_notice.filter((k) => !r.notes.some((n) => n.kind === k));
  const count = (place: string) => r.notes.filter((n) => n.place === place).length;
  return page('Live meeting', h`<header><h1>Live meeting assistant</h1><p class="quiet">Each prepared meeting is read minute by minute, so the model never sees what comes later. The model reports a signal, and a fixed table decides what the assistant does. The answers of the model are recorded. This has not run in Google Meet.</p>${site('/meeting')}</header>
  <main><form class="card"><label>Meeting <select name="id" data-go>${all.map((x) => h`<option value="${x.id}"${x.id === m.id ? h` selected` : ''}>${words(EXPECTED[x.id]!.types[0]!)}${x.id.startsWith('MTG') ? `, ${x.id}` : ''}</option>`)}</select></label> <noscript><button>Show</button></noscript>
    <p><span class="quiet">Recognised as</span> <strong>${words(r.classification.type)}</strong> (${r.classification.confidence} confidence). ${r.classification.reason}</p>
    <p>${Object.entries(PLACES).map(([k, name], i) => h`${i ? ' · ' : ''}${name}: <strong>${count(k)}</strong>`)}</p>${missed.length ? h`<p>${state('critical', `Missed: ${missed.map(words).join(', ')}. This signal was expected, and the model did not report it.`)}</p>` : ''}</form>
  <section class="card"><div class="row"><button type="button" class="main" id="play">Play the meeting</button><button type="button" id="all">Show everything</button></div><div class="lines" id="lines">${m.lines.map((l) => h`<div><p><small>${l.timestamp}</small> &nbsp;<strong>${l.speaker}</strong>: ${l.text}</p>
    ${r.notes.filter((n) => n.timestamp === l.timestamp).map((n) => h`<div class="note ${n.place === 'none' ? 'quietly' : ''}"><strong>${PLACES[n.place]}</strong> · ${words(n.kind)}: ${n.summary}<br>${n.text && n.place !== 'none' ? h`"${n.text}"<br>` : ''}<small>${n.reason}</small></div>`)}</div>`)}</div></section>
  ${r.open_points.length ? h`<section class="card"><h2>Still open at the end</h2><ul>${r.open_points.map((p) => h`<li>${p}</li>`)}</ul></section>` : ''}</main>`, CSS);
}

const value = (k: Kpi | undefined) => (!k || k.value === null ? h`<span class="quiet">No data</span>` : h`${k.value}${k.unit === '%' ? '%' : ' min'}<br><small>${k.cases} ${k.cases === 1 ? 'case' : 'cases'}</small>`);

/** The KPIs of the newest run of each scenario, side by side. */
export async function measuresPage(runs: { scenario: string; schema: string; ctx: Context }[]): Promise<string> {
  const found = await Promise.all(runs.map(async (r) => ({ ...r, kpis: await kpis(r.ctx) })));
  const all = new Map(found.flatMap((r) => r.kpis.map((k) => [k.id, k])));
  return page('Measures', h`<header><h1>Measures</h1><p class="quiet">The newest run of each scenario. The people answer from a script, so these figures show that the measures work. They do not show how a real team performs.</p>${site('/measures')}</header>
  <main>${found.length ? table(['KPI', 'Measure', ...found.map((r) => `#Scenario ${r.scenario}`), 'Note'], [...all.values()].map((k) => h`<tr><td class="n">${k.id || ''}</td><td>${k.name}</td>${found.map((r) => h`<td class="n">${value(r.kpis.find((x) => x.id === k.id))}</td>`)}<td><small>${k.id === 2 || k.id === 3 ? 'F1 on the test set, for the prompt version in use at the end of the run' : k.note}</small></td></tr>`), '') : h`<p>No run yet. Start one on the <a href="/">demonstration page</a>.</p>`}
  <p class="quiet">Times are in working minutes, except 14 and 15, which are in normal minutes.${found.map((r) => h` <a href="/runs/${r.schema}/kpis">Details of ${r.scenario}</a>`)}</p></main>`);
}

/** Reads limitations.md, so the page and the document cannot differ. */
export function limitsPage(): string {
  const text = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replaceAll('`', '');
  const parts: Html[] = [];
  for (const part of readProjectFile('limitations.md').split(/^## /m).slice(1)) {
    const [title, ...lines] = part.split('\n');
    const rows = lines.filter((l) => l.startsWith('|')).map((l) => l.slice(1, -1).split(' | ').map((c) => text(c.trim())));
    if (rows.length > 2) parts.push(h`<h2>${title}</h2>${table(rows[0]!, rows.slice(2).map((r) => h`<tr>${r.map((c) => h`<td>${c}</td>`)}</tr>`), '')}`);
  }
  return page('Limits', h`<header><h1>Limits, and where people are needed</h1><p class="quiet">What was not tested, what is simulated and what did not work. The tables come from the file limitations.md, and the first list from the evaluation report.</p>${site('/limits')}</header>
  <main><section class="card"><h2>Where automation is not appropriate</h2><ul><li>Merging a document. Its owner is responsible for the meaning.</li><li>Choosing an owner for work that nobody accepted.</li><li>Judging why somebody is late. The system names a delay and its recorded cause, and never a reason about the person.</li><li>Deleting data.</li></ul></section>${parts}</main>`, CSS);
}
