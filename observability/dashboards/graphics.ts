import type { Context } from '../../src/context.ts';
import { withoutSecrets } from '../../src/confidential.ts';
import { istDate, istTime } from '../../src/time.ts';
import { explain, type StoredEvent } from './story.ts';
import { AGENTS, capital, duration, face, h, type Html, icon, short, words } from './ui.ts';

/** The pictures of a run. Each one is drawn from stored records only. */

const COLUMNS: [string, string[]][] = [['Draft, waits for the lead', ['draft']], ['Assigned', ['assigned']], ['In progress', ['acknowledged', 'in_progress', 'blocked']], ['In review', ['submitted', 'in_validation']], ['Done', ['accepted', 'closed']]];

/** The tasks as a board. A card opens the whole story of the task. */
export async function boardOf(ctx: Context): Promise<Html> {
  const tasks = await ctx.db.q(`SELECT t.id, t.title, t.status, t.priority, t.due_at, t.details ? 'dismissed' AS dismissed, o.name AS owner, EXISTS (SELECT 1 FROM dependency d WHERE d.task_id = t.id AND d.resolved_at IS NULL) AS waits FROM task t LEFT JOIN app_user o ON o.id = t.owner_id ORDER BY t.due_at, t.id`);
  if (!tasks.length) return h`<p class="empty">No tasks yet. They appear when a meeting report is ready.</p>`;
  return h`<div class="board">${COLUMNS.map(([name, states]) => { const own = tasks.filter((t) => states.includes(t.status)); return h`<section><h3>${name}<span>${own.length}</span></h3>${own.map((t) => h`<a class="ticket ${t.status === 'blocked' ? 'stuck' : ''}" href="/runs/${ctx.db.schema}/chronology?task=${t.id}">${t.title}<p>${t.owner ? h`${face(t.owner, 's')}${t.owner.split(' ')[0]}` : 'Nobody yet'}${t.due_at ? h` · ${short(t.due_at)}` : ''}</p>${t.status === 'blocked' ? h`<p>${icon('alert', 16)} Blocked</p>` : t.dismissed ? h`<p>Not needed as a task</p>` : t.waits ? h`<p>${icon('lock', 16)} Waits for other work</p>` : ''}</a>`)}</section>`; })}</div>`;
}

/** One row for each agent and one for people, one column for each event. */
export function lanes(events: StoredEvent[]): Html {
  if (!events.length) return h`<p class="empty">Nothing has happened yet.</p>`;
  const rows = ['People and tools', ...Object.keys(AGENTS)];
  const [left, top, step, high] = [0, 40, 26, 44];
  const x = (i: number) => left + 18 + i * step;
  const y = (e: StoredEvent) => top + Math.max(0, rows.indexOf(e.actor)) * high + high / 2;
  const width = Math.max(760, x(events.length));
  let [last, day] = [-999, ''];
  const times = events.map((e, i) => {
    if (x(i) - last < 78 || (i && istTime(e.occurred_at) === istTime(events[i - 1]!.occurred_at))) return '';
    last = x(i);
    const text = istDate(e.occurred_at) === day ? istTime(e.occurred_at) : short(e.occurred_at);
    day = istDate(e.occurred_at);
    return h`<text x="${x(i)}" y="20">${text}</text>`;
  });
  return h`<p>Read it from left to right. Each dot is one stored event. The line shows how the work moves between people and agents.</p>
  <div class="swim"><ul style="padding-top:${top}px" aria-hidden="true">${rows.map((name) => h`<li style="height:${high}px">${name}</li>`)}</ul><div class="lanes" data-keep="lanes" data-end="1"><svg width="${width}" height="${top + rows.length * high + 4}" role="img" aria-label="Events in order, by agent. The event log has the same data as text.">
  ${rows.map((_, i) => h`<line x1="0" x2="${width}" y1="${top + i * high}" y2="${top + i * high}"/>`)}${times}
  <polyline points="${events.map((e, i) => `${x(i)},${y(e)}`).join(' ')}"/>
  ${events.map((e, i) => h`<g class="${e.status === 'error' ? 'err' : AGENTS[e.actor] ? '' : 'human'} ${i === events.length - 1 ? 'last' : ''}"><title>${short(e.occurred_at)}, ${e.actor}: ${explain(e)?.[1] ?? words(e.type)}</title><circle cx="${x(i)}" cy="${y(e)}" r="7"/></g>`)}</svg></div></div>`;
}

export type Line = { at: Date; text: string; id?: string; from: string; to: string; bot: boolean };
/** What the system wrote and what people answered, in order. */
export async function conversation(ctx: Context, person?: string): Promise<Line[]> {
  const people = await ctx.db.q('SELECT id, name, email FROM app_user ORDER BY id');
  const sent = await ctx.db.q('SELECT c.sent_at AS at, c.body AS text, c.meeting_id, u.id, u.name FROM communication_event c JOIN app_user u ON u.id = c.responder_id').then((rows) => withoutSecrets(ctx, rows, ['text']));
  const secret = (await ctx.db.q('SELECT id FROM meeting WHERE confidential')).map((m) => m.id as string);
  const written = (await ctx.db.q(`SELECT body->'event' AS e FROM simulated_record WHERE system = 'chat' AND body ? 'event'`)).map(({ e }) => ({ at: new Date(e.eventTime), text: secret.some((m) => JSON.stringify(e).includes(m)) ? 'Confidential, not shown' : (e.message.text as string) || `Pressed "${words(e.common?.invokedFunction ?? '')}"`, id: people.find((p) => p.email === e.user.email)?.id as string | undefined, name: e.user.displayName as string }));
  return [...written.map((m) => ({ ...m, from: m.name, to: 'the assistant', bot: false })), ...sent.map((m) => ({ at: m.at as Date, text: m.text as string, id: m.id as string, from: 'Assistant', to: m.name as string, bot: true }))]
    .filter((m) => !person || m.id === person).sort((a, b) => a.at.getTime() - b.at.getTime() || Number(a.bot) - Number(b.bot));
}
export const talk = (lines: Line[], note: string) => (lines.length ? h`<p class="quiet">${note}</p><div class="talk">${lines.map((m) => h`<div class="said ${m.bot ? 'bot' : ''}">${m.bot ? h`<span class="face agent">${icon('bot')}</span>` : face(m.from)}<div><header><b>${m.from}</b> to ${m.to}, ${short(m.at)}</header>${m.text}</div></div>`)}</div>` : h`<p class="empty">No messages yet.</p>`);

/** Events below each other, with the time that passed between them when it was long. */
export const timeline = (rows: any[], record: (e: any) => Html) => (rows.length ? h`<ol class="time">${rows.map((e, i) => {
  const gap = i ? Math.round((e.occurred_at.getTime() - rows[i - 1].occurred_at.getTime()) / 60_000) : 0;
  return h`<li><time>${short(e.occurred_at)}${gap >= 15 ? h`<br><small>${duration(gap)} later</small>` : ''}</time>${face(e.actor)}<div><b class="${e.status === 'error' ? 'bad' : ''}">${explain(e)?.[1] ?? capital(e.type)}</b> <small>${words(e.type)}${e.mode === 'live' ? ', live' : ''}</small><br>${e.error ?? e.evidence ?? ''}${e.new_state ? h`<br><small>${words(e.previous_state ?? 'new')} → ${words(e.new_state)}</small>` : ''}${record(e)}</div></li>`;
})}</ol>` : h`<p class="empty">No events.</p>`);

type Tool = [string, Parameters<typeof icon>[0], number, number];
const TOOLS: Tool[] = [['Chat', 'chat', 60, 50], ['Meetings', 'meeting', 230, 34], ['Tasks', 'task', 400, 50], ['Calendar', 'calendar', 60, 230], ['Documents', 'document', 230, 246], ['Results', 'result', 400, 230]];
/** The problem and the answer as two pictures with the same tools. */
export const hub = (tidy: boolean) => h`<svg class="hub" viewBox="0 0 460 290" role="img" aria-label="${tidy ? 'The system connects all tools, and people decide' : 'People carry information between six separate tools'}">
  ${tidy ? h`${TOOLS.map(([, , x, y]) => h`<path class="tidy" d="M${x} ${y}L230 140"/>`)}` : h`<path class="mess" d="M60 50L230 246L400 50L60 230L230 34L400 230L60 50M60 230L230 246M230 34L400 50M400 230L230 140L60 50"/>`}
  ${TOOLS.map(([name, i, x, y]) => h`<rect class="box" x="${x - 44}" y="${y - 27}" width="88" height="54" rx="11"/><g transform="translate(${x - 10} ${y - 21})">${icon(i, 20)}</g><text x="${x}" y="${y + 17}">${name}</text>`)}
  ${tidy ? h`<rect class="mid" x="146" y="106" width="168" height="68" rx="15"/><g class="in" transform="translate(218 113)">${icon('flow', 24)}</g><text class="int" x="230" y="160" style="fill:var(--on)">Execution intelligence</text>` : h`<circle class="box" cx="230" cy="140" r="34"/><g transform="translate(218 119)">${icon('person', 24)}</g><text class="int" x="230" y="161">People</text>`}</svg>`;

const COMMITMENT: Record<string, string> = { firm: 'Firm promise, becomes a draft task', tentative: 'Tentative, no task', unassigned: 'Nobody took it, no task' };
const quotes = (c: any[]) => c.map((x) => h`<div class="because">${face(x.speaker, 's')}<span><q>${x.quote}</q><br>${x.speaker} at ${x.timestamp}</span></div>`);
const points = (title: string, items: any[], line: (x: any) => Html, open = false) => h`<details class="part"${open ? h` open` : ''} data-key="${title}"><summary><strong>${title}</strong> <small>${items.length}</small></summary>${items.length ? items.map((x) => h`<div class="point">${line(x)}${quotes(x.citations)}</div>`) : h`<p class="quiet">None in this meeting.</p>`}</details>`;
/** The meeting reports with their twelve sections. Each point has the words from the meeting that prove it. */
export async function reportsOf(ctx: Context, onlyMeeting?: string): Promise<Html> {
  const rows = await ctx.db.q(`SELECT r.body, t.meeting_id, m.title, m.confidential FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id JOIN meeting m ON m.id = t.meeting_id WHERE $1::text IS NULL OR t.meeting_id = $1 ORDER BY r.created_at DESC, t.meeting_id DESC`, [onlyMeeting ?? null]);
  if (!rows.length) return h`<p class="empty">No report yet. It appears when the model has read a transcript.</p>`;
  return h`${rows.map(({ body: b, meeting_id: id, title, confidential }) => confidential ? h`<h3>${id}</h3><p class="quiet">This meeting is confidential. Its report is not shown here.</p>` : h`<h3>${id}: ${title}</h3><p class="quiet">${capital(b.metadata.meeting_type)}, ${b.metadata.date}. ${b.metadata.participants.join(', ')}</p>
  <p><strong>Objective:</strong> ${b.objective}</p><p>${b.executive_summary}</p>
  ${[points(`${id} Decisions`, b.decisions, (x) => h`<b>${x.statement}</b>${x.rationale ? h`<br>Reason: ${x.rationale}` : h`<br>No reason was given in the meeting.`}${x.dissent.map((d: any) => h`<br>${d.person} disagreed: ${d.position}`)}`, true),
    points(`${id} Actions`, b.action_items, (x) => h`<b>${x.action}</b><br>${x.owner ?? 'No owner'}${x.due ? `, due ${x.due}` : ''}. ${COMMITMENT[x.commitment]}.`, true),
    points(`${id} Dependencies`, b.dependencies, (x) => h`<b>${x.description}</b>${x.needed_from.length ? h`<br>Needed from ${x.needed_from.join(', ')}` : ''}`),
    points(`${id} Open questions`, b.unresolved_questions, (x) => h`<b>${x.description}</b>`),
    points(`${id} Risks`, b.risks, (x) => h`<b>${x.description}</b>${x.mitigation ? h`<br>${x.mitigation}` : ''}`),
    points(`${id} Follow-up meetings`, b.follow_up_meetings, (x) => h`<b>${x.description}</b><br>${x.required_participants.join(', ')}${x.duration_minutes ? `, ${x.duration_minutes} minutes` : ''}`),
    points(`${id} Effect on documents`, b.documentation_impact, (x) => h`<b>${x.document ?? capital(x.destination)}</b>${x.section ? `, ${x.section}` : ''}<br>${x.change}`),
    points(`${id} Topics`, b.discussion_topics, (x) => h`<b>${x.topic}</b><br>${x.summary}`),
    points(`${id} Observations`, b.key_observations, (x) => h`<b>${x.description}</b>`)]}`)}`;
}
/** What a person is asked to confirm, in short. */
export async function itemsOf(ctx: Context, meeting: string): Promise<Html> {
  const [row] = await ctx.db.q('SELECT r.body FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id JOIN meeting m ON m.id = t.meeting_id WHERE t.meeting_id = $1 AND NOT m.confidential', [meeting]);
  if (!row) return h``;
  const list = (title: string, items: string[]) => h`<div><strong>${title}</strong>${items.length ? h`<ul>${items.map((x) => h`<li>${x}</li>`)}</ul>` : h`<br>None`}</div>`;
  return h`<div class="split">${list('Decisions it found', row.body.decisions.map((d: any) => d.statement))}${list('Actions it found', row.body.action_items.map((a: any) => `${a.action} (${a.owner ?? 'no owner'}${a.commitment === 'firm' ? '' : `, ${a.commitment}`})`))}</div><p class="quiet">The words behind each item are in the tab "Meeting report".</p>`;
}
