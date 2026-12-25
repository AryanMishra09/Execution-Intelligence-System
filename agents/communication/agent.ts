import { createHash } from 'node:crypto';
import type { Context } from '../../src/context.ts';
import { askModel } from '../../src/ask-model.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { enqueue } from '../../src/jobs.ts';
import { DOCUMENTS, organisation, teamList, userById, userByName, userByRole, type User } from '../../src/organisation.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { addWorkingMinutes, atIst, iso, istDate, istTime } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { dueAt, limitFor } from '../observability/agent.ts';
import { words } from '../documentation/search.ts';
import { refreshMeetingLinks } from '../project-management/agent.ts';
import { firstCommonSlot } from './scheduling.ts';

const ACTOR = 'Communication';
const RESPONSE_WINDOW_MINUTES = limitFor('response', 'normal', { type: 'meeting_proposal' });
const DEFAULT_MEETING_MINUTES = 30;
export const when = (d: Date) => `${istDate(d)} ${istTime(d)} IST`;

export type Message = { key: string; type: string; to: string; text: string; expected: string; action: string; taskId?: string; meetingId?: string; responseDue?: Date; askedBy?: string; about?: object };

/** Sends one message. `askedBy` is the person behind it, if there is one. The time to answer follows from the priority of the task, and the person is told. The key makes a repeated call harmless. Only team members can receive a message. */
export async function send(ctx: Context, m: Message): Promise<void> {
  const to = userById(m.to);
  const now = ctx.clock.now();
  const [task] = m.taskId ? await ctx.db.q(`SELECT priority, details->>'context' AS context FROM task WHERE id = $1`, [m.taskId]) : [];
  const due = m.expected === 'None' ? null : m.responseDue ?? dueAt('response', task?.priority ?? 'normal', now, { type: m.type, context: task?.context });
  const text = due && !/answer by/i.test(m.text) ? `${m.text}\nPlease answer by ${when(due)}.` : m.text;
  await act(ctx, 'communication', m.action, m.key, async () => {
    const conversation = `CNV-${to.id}`;
    await ctx.db.q(`INSERT INTO conversation (id, team_id, channel, is_private) VALUES ($1,$2,'chat',true) ON CONFLICT DO NOTHING`, [conversation, organisation.team.id]);
    const ref = await ctx.ports.chat.send(m.key, to.email, text);
    await ctx.db.q(
      `INSERT INTO communication_event (id, task_id, meeting_id, external_id, type, initiator, responder_id, expected_outcome, body, sent_at, response_due_at, conversation_id, asked_by, about)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT DO NOTHING`,
      [`COM-${m.key}`, m.taskId ?? null, m.meetingId ?? null, ref, m.type, ACTOR, m.to, m.expected, text, now, due, conversation, m.askedBy ?? null, m.about ?? null]);
  });
}

type FollowUp = { description: string; required_participants: string[]; duration_minutes: number | null; preferred_date?: string | null };
type Proposal = { target: string; people: string[]; from: string; to: string; minutes: number; title: string; source_meeting: string; accepted: string[]; round: number; expired?: boolean; event_ref?: string; also?: string[]; extra?: string[]; cancel?: { by: string; reason: string; again: boolean; suggested?: string }; cancelled?: boolean };
type Plan = Pick<Proposal, 'target' | 'people' | 'minutes' | 'title' | 'source_meeting' | 'round' | 'also'>;
/** What a message about a meeting has to remember, so that the answer can continue the planning. */
export type AboutMeeting = Omit<Plan, 'round'> & { step: 'people' | 'message' | 'no-slot' | 'deadline' };
const MAX_ROUNDS = 3;
const OPEN = `action = 'create_calendar_event' AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`;

/** Words that say nothing about the subject of a meeting. */
const GENERAL = new Set(words('meeting discussion discuss decide decision agree follow followup talk call review question questions about separate clarify confirm session sync need whether'));
/** Two requests are about the same subject if they share a third of the telling words of the shorter one. */
export function sameSubject(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => new Set(words(s).filter((w) => !GENERAL.has(w)))) as [Set<string>, Set<string>];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared > 0 && shared >= Math.min(x.size, y.size) / 3;
}

/** Starts the coordination of a follow-up that a report found. */
export const proposeMeeting = (ctx: Context, sourceMeetingId: string, index: number, f: FollowUp): Promise<void> => ctx.db.tx(async () => {
  // Each follow-up is planned completely or not at all. After a failure the job runs again, and what is planned stays as it is.
  if ((await ctx.db.q('SELECT 1 FROM communication_event WHERE starts_with(id, $1)', [`COM-${sourceMeetingId}-F${index + 1}:`])).length) return;
  const people = [...new Set(f.required_participants.map((name) => userByName(name)!.id))];
  await emit(ctx, { type: 'follow_up_identified', actor: 'Meeting Intelligence', meetingId: sourceMeetingId, evidence: `${f.description} (${f.required_participants.join(', ') || 'nobody named'})` });
  const target = `${sourceMeetingId}-F${index + 1}`;
  const minutes = f.duration_minutes ?? DEFAULT_MEETING_MINUTES;
  const about = (step: AboutMeeting['step']): AboutMeeting => ({ step, target, people, minutes, title: f.description, source_meeting: sourceMeetingId });
  if (people.length < 2) {
    return send(ctx, { key: `${target}:people`, type: 'clarification', action: 'send_request', to: userByRole('Technical Lead').id, meetingId: sourceMeetingId, expected: 'Name the people who are needed', about: about('people'), text: `${sourceMeetingId} needs a follow-up: "${f.description}". The meeting did not say who has to attend, so I have not proposed a time. Who should be there?` });
  }
  const text = `${sourceMeetingId} needs a follow-up: "${f.description}".`;
  // Two people and ten minutes: a message is enough, and nobody loses time to a meeting.
  if (people.length === 2 && f.duration_minutes && f.duration_minutes <= 10) {
    await emit(ctx, { type: 'follow_up_identified', actor: ACTOR, meetingId: sourceMeetingId, to: 'settled_by_message', evidence: `"${f.description}" concerns two people and at most ten minutes, so I asked them in writing` });
    for (const person of people) await send(ctx, { key: `${target}:message:${person}`, type: 'clarification', action: 'send_request', to: person, meetingId: sourceMeetingId, expected: 'Settle it by message', about: about('message'), text: `${text} It looks short enough for a message to ${people.filter((p) => p !== person).map((p) => userById(p).name).join('')}. If you need a meeting, tell me.` });
    return;
  }
  // A date that was named in the meeting can only move the search to a later day.
  const wished = /^\d{4}-\d\d-\d\d$/.test(f.preferred_date ?? '') ? atIst(f.preferred_date!, organisation.working_hours.start) : undefined;
  await coordinate(ctx, { target, people, minutes, title: f.description, source_meeting: sourceMeetingId, round: 1 }, wished);
}, `meeting:${sourceMeetingId}`, true);

/** Two people of the same meeting are enough to see that two topics belong together. A person can also ask for a meeting that no report names. */
export async function requestMeeting(ctx: Context, user: User, meetingId: string, subject: string, people: string[], minutes?: number, date?: string): Promise<void> {
  if (!(await ctx.db.q('SELECT 1 FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [meetingId])).length) throw new InputRefused(`${meetingId} has no report yet`);
  const everybody = [...new Set([user.id, ...people.map((p) => userById(p).id)])];
  if (everybody.length < 2) throw new InputRefused('A meeting needs at least one other person');
  // P marks a request of a person. The report numbers its own follow-ups with F, so the two never share a number.
  const [{ n }] = (await ctx.db.q(`SELECT count(*)::int + 1 AS n FROM execution_event WHERE meeting_id = $1 AND type = 'follow_up_identified' AND new_state IS NULL`, [meetingId])) as [{ n: number }];
  await emit(ctx, { type: 'follow_up_identified', actor: user.name, source: 'chat', meetingId, evidence: `${subject} (${everybody.map((p) => userById(p).name).join(', ')})` });
  await coordinate(ctx, { target: `${meetingId}-P${n}`, people: everybody, minutes: minutes ?? DEFAULT_MEETING_MINUTES, title: subject, source_meeting: meetingId, round: 1 }, date ? atIst(date, organisation.working_hours.start) : undefined);
}

/** Joins a meeting about the same subject, or proposes a time. */
const coordinate = (ctx: Context, plan: Plan, wished?: Date): Promise<void> => ctx.db.tx(async () => {
  const { target, people, minutes, title, source_meeting: source } = plan;
  // The people have time to answer first.
  const window = addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES);
  // Somebody may already have asked some of these people about the same subject. Then it stays one meeting, also if that one is booked.
  const planned = await ctx.db.q(`SELECT id, decision, payload FROM approval WHERE action = 'create_calendar_event' AND coalesce(decision, 'approved') = 'approved' AND NOT coalesce((payload->>'expired')::boolean, false) AND NOT payload ? 'cancel' AND (payload->>'from')::timestamptz > $1 AND payload->>'target' <> $2 ORDER BY requested_at FOR UPDATE`, [ctx.clock.now(), target]);
  // The subject of a confidential meeting is not shown to people of another meeting.
  const secret = (await ctx.db.q('SELECT id FROM meeting WHERE confidential')).map((m) => m.id);
  const apart = (other: string) => other !== source && (secret.includes(other) || secret.includes(source));
  const same = planned.find((x) => !apart(x.payload.source_meeting) && (x.payload as Proposal).people.filter((p) => people.includes(p)).length >= 2 && [x.payload.title, ...(x.payload.also ?? [])].some((t) => sameSubject(t, title)));
  if (!same) return proposeSlot(ctx, plan, wished && wished > window ? wished : window, wished);
  const p = same.payload as Proposal;
  const also = [...(p.also ?? []), `${title} (from ${source})`];
  const longer = minutes > p.minutes;
  const added = people.filter((x) => !p.people.includes(x));
  await emit(ctx, { type: 'follow_up_identified', actor: ACTOR, meetingId: source, to: 'joined_another_meeting', evidence: `${added.length ? 'Several of these people' : 'The same people'} are already asked for ${p.target}, "${p.title}", about the same subject. This topic was added to it` });
  // A proposal that is not agreed yet gets the people and the time that both topics need. It is not a new round, because nobody declined.
  const again = !same.decision && (added.length > 0 || (longer && !p.accepted.length));
  const extra = [...new Set([...(p.extra ?? []), ...added])];
  await ctx.db.q('UPDATE approval SET payload = payload || $2 WHERE id = $1', [same.id, again ? { expired: true } : { also, ...(extra.length ? { extra } : {}) }]);
  const text = `${source} needs a follow-up: "${title}".`;
  for (const person of again ? new Set([...people, ...p.people]) : people) {
    const isNew = added.includes(person);
    const next = again ? ` ${added.length ? `${added.map((x) => userById(x).name).join(' and ')} should attend too` : `Both topics need ${minutes} minutes`}, so I propose a new time.` : longer ? ` It may need ${minutes} minutes, and ${p.minutes} are planned. A participant can ask for another time.` : '';
    await send(ctx, { key: `${target}:joined:${person}`, type: 'reporting', action: 'send_request', to: person, meetingId: source, expected: 'None', text: `${text} ${isNew ? `${userById(p.people[0]!).name} and others already plan` : 'You are already asked for'} "${p.title}" (${p.target}), so I added it there instead of proposing a second meeting.${next}${isNew && !again ? ` It is on ${when(new Date(p.from))}. I have asked ${userById(p.people[0]!).name} to include you.` : ''}${p.event_ref ? ' The calendar entry itself does not change, so please keep this message.' : ''}` });
  }
  if (again) return proposeSlot(ctx, { ...nextRound(p), round: p.round, people: [...p.people, ...added], minutes: Math.max(minutes, p.minutes), also }, wished && wished > window ? wished : window, wished);
  // An agreed meeting is not changed without the people who agreed to it.
  if (added.length) await send(ctx, { key: `${target}:include`, type: 'clarification', action: 'send_request', to: p.people[0]!, meetingId: source, expected: 'Say whether they can join at this time', text: `"${p.title}" on ${when(new Date(p.from))} is agreed. ${source} added the topic "${title}", which also needs ${added.map((x) => userById(x).name).join(' and ')}. Please tell them to join, or ask for another time. If the meeting moves, I invite them too.` });
}, 'planning', true); // Two topics that belong together must see each other.

/** The answer to a message about a meeting continues the planning. Returns what happened, in words for the record. */
export async function continueMeeting(ctx: Context, user: string, about: AboutMeeting, text: string, more: { people?: string[]; time?: string; meeting?: boolean }): Promise<string> {
  const { step, planned: _planned, ...plan } = about as AboutMeeting & { planned?: boolean };
  const time = more.time ? new Date(more.time) : undefined;
  if (time && !(/T.*(Z|[+-]\d\d:\d\d)$/.test(more.time!) && time > ctx.clock.now())) throw new InputRefused('The time needs a time zone and must be in the future');
  const people = more.people ? [...new Set(more.people.map((p) => userById(p).id))] : plan.people;
  const now = ctx.clock.now();
  if (step === 'message') {
    // The other person asked for a meeting first. Then a time is already proposed, or the topic is part of another meeting.
    const [planned] = await ctx.db.q(`SELECT 1 FROM communication_event WHERE starts_with(id, $1) AND about ? 'planned'`, [`COM-${plan.target}:message:`]);
    const tell = async (next: string) => { for (const other of plan.people.filter((p) => p !== user)) await send(ctx, { key: `${plan.target}:settled:${other}`, type: 'reporting', action: 'send_request', to: other, meetingId: plan.source_meeting, expected: 'None', text: `${userById(user).name} about "${plan.title}": "${text}"${next}` }); };
    if (planned) {
      await tell('');
      if (more.meeting || time || more.people) await send(ctx, { key: `${plan.target}:already:${user}`, type: 'reporting', action: 'send_request', to: user, meetingId: plan.source_meeting, expected: 'None', text: `A meeting about "${plan.title}" is already being planned. Please use that proposal. With a refusal you can name another time.` });
      return 'A meeting was already being planned.';
    }
    // Both got the same message. One answer settles it for both, and the other person hears what was said.
    await ctx.db.q(`UPDATE communication_event SET responded_at = $2 WHERE starts_with(id, $1) AND responded_at IS NULL`, [`COM-${plan.target}:message:`, now]);
    await tell(more.meeting ? ' I propose a time for a meeting.' : '');
    if (!more.meeting && !time && !more.people) return 'Settled by message.';
  } else if (!time && !more.people && !more.meeting) {
    if (step === 'deadline') return 'The proposal stays open.';
    await emit(ctx, { type: 'follow_up_identified', actor: userById(user).name, source: 'chat', meetingId: plan.source_meeting, to: 'settled_by_message', evidence: `${plan.target}, "${plan.title}", needs no meeting` });
    return 'No meeting is needed.';
  }
  if (people.length < 2) throw new InputRefused('A meeting needs at least two people');
  if (step === 'message') {
    await ctx.db.q(`UPDATE communication_event SET about = about || '{"planned": true}' WHERE starts_with(id, $1)`, [`COM-${plan.target}:message:`]);
    // It counted as settled in writing. Now it needs a meeting after all.
    await emit(ctx, { type: 'follow_up_identified', actor: userById(user).name, source: 'chat', meetingId: plan.source_meeting, to: 'needs_a_meeting', evidence: `${plan.target}, "${plan.title}", needs a meeting after all` });
  }
  // The proposal that waited for answers is replaced. Its target gets the next number, so the old answers cannot count for the new time.
  const [open] = await ctx.db.q(`UPDATE approval SET payload = payload || '{"expired": true}' WHERE ${OPEN} AND payload->>'target' = $1 RETURNING id`, [plan.target]);
  if (step === 'deadline' && !open) throw new InputRefused(`${plan.target} does not wait for answers any more`);
  const next: Plan = { ...plan, people, round: 1, target: step === 'people' || step === 'message' ? plan.target : nextRound({ ...plan, round: 1 }).target };
  if (step === 'people' || (step === 'message' && !time)) await coordinate(ctx, next, time);
  else await proposeSlot(ctx, next, time ?? addWorkingMinutes(now, RESPONSE_WINDOW_MINUTES), time);
  return 'A time is proposed to everyone.';
}

/** Proposes the first time from `earliest` that suits everyone. Nothing is booked yet. */
async function proposeSlot(ctx: Context, p: Plan, earliest: Date, wished?: Date): Promise<void> {
  // An earlier attempt may have stopped after some people had read their message. Then everybody gets the time that was named there.
  const plan = createHash('sha256').update(JSON.stringify([p.people, p.minutes, p.title, wished ?? null])).digest('hex'); // Not the words of the meeting.
  const [named] = await ctx.db.outside('SELECT starts_at, ends_at, answer_by FROM proposed_slot WHERE target = $1 AND plan = $2 AND answer_by > $3', [p.target, plan, ctx.clock.now()]);
  const deadline: Date = named?.answer_by ?? addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES);
  const calendars = new Map<string, string[]>();
  const slot = named ? { from: named.starts_at as Date, to: named.ends_at as Date } : p.round <= MAX_ROUNDS ? await firstCommonSlot(p.people, p.minutes, earliest, async (user, date) => {
    const busy = await ctx.ports.calendar.busy(user, date);
    calendars.set(user, [...(calendars.get(user) ?? []), ...busy.map((b) => `${calendars.has(user) ? `${date} ` : ''}${istTime(b.from)}-${istTime(b.to)}`)]);
    return busy;
  }) : undefined;
  if (calendars.size) await emit(ctx, { type: 'availability_checked', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, evidence: `Busy: ${[...calendars].map(([user, busy]) => `${userById(user).name} (${userById(user).role}) ${busy.join(', ') || 'nothing'}`).join('; ')}. Earliest start ${when(earliest)}` });
  if (!slot) {
    await emit(ctx, { type: 'step_failed', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, error: p.round > MAX_ROUNDS ? `No agreement after ${MAX_ROUNDS} proposals` : 'No common free slot in the next ten working days' });
    return send(ctx, { key: `${p.target}:no-slot`, type: 'escalation', action: 'escalate', to: p.people[0]!, meetingId: p.source_meeting, expected: 'Choose a time or settle it by message', about: { ...aboutOf(p), step: 'no-slot' }, text: `I could not find a time that works for "${p.title}". Please choose a time or settle it by message.` });
  }
  if (!named) await ctx.db.outside('INSERT INTO proposed_slot (target, plan, starts_at, ends_at, answer_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (target, plan) DO UPDATE SET starts_at = $3, ends_at = $4, answer_by = $5', [p.target, plan, slot.from, slot.to, deadline]);
  await requestApproval(ctx, 'communication', 'create_calendar_event', p.target, { ...p, from: iso(slot.from), to: iso(slot.to), accepted: [] });
  for (const person of p.people) {
    await send(ctx, {
      key: `${p.target}:proposal:${person}`, type: 'meeting_proposal', action: 'propose_meeting', to: person, meetingId: p.source_meeting, responseDue: deadline, expected: 'Accept or decline',
      text: `Follow-up from ${p.source_meeting}: ${p.title}\nProposed: ${when(slot.from)}, ${p.minutes} minutes (${p.target}). Please answer by ${istTime(deadline)}. If you decline, I will suggest the next free time. You can also name a time that suits you better. Nothing is booked until everyone accepts.`,
    });
  }
  await emit(ctx, { type: 'meeting_proposed', actor: ACTOR, source: 'chat', meetingId: p.source_meeting, evidence: `${p.target}: ${when(slot.from)} to ${istTime(slot.to)}, reply by ${istTime(deadline)}` });
  await enqueue(ctx, `deadline:${p.target}`, 'proposal_deadline', { target: p.target }, deadline);
}

/** The plan without the answers, for a message about it. */
const aboutOf = ({ target, people, minutes, title, source_meeting, also }: Plan) => ({ target, people, minutes, title, source_meeting, ...(also ? { also } : {}) });
const nextRound = <T extends Plan>(p: T) => ({ ...p, target: `${p.target.replace(/-R\d+$/, '')}-R${Number(p.target.match(/-R(\d+)$/)?.[1] ?? 1) + 1}`, round: p.round + 1 });

/** Records one answer. The event is created only when every required participant has accepted. */
export async function answerProposal(ctx: Context, user: User, accepted: boolean, text: string, target?: string, suggested?: string): Promise<void> {
  const open = await ctx.db.q(`SELECT payload->>'target' AS target, payload->>'source_meeting' AS meeting FROM approval WHERE ${OPEN} AND payload->'people' ? $1 AND ($2::text IS NULL OR payload->>'target' = $2)`, [user.id, target ?? null]);
  const wish = suggested ? new Date(suggested) : undefined;
  if (wish && (accepted || !(wish > ctx.clock.now()))) throw new InputRefused('Another time can only be suggested with a refusal, and it must be in the future');
  if (open.length > 1) throw new InputRefused(`${user.name} has ${open.length} open proposals. The answer must name one: ${open.map((o) => o.target).join(', ')}`);
  if (!open[0]) return;

  // The lock keeps simultaneous answers from overwriting each other.
  const { id, p, complete } = await ctx.db.tx(async (t) => {
    const [row] = await t.q(`SELECT id, payload FROM approval WHERE ${OPEN} AND payload->>'target' = $1 FOR UPDATE`, [open[0]!.target]);
    if (!row) return { id: '', p: undefined, complete: false };
    const p = row.payload as Proposal;
    if (accepted && !p.accepted.includes(user.id)) p.accepted.push(user.id);
    await t.q('UPDATE approval SET payload = $2 WHERE id = $1', [row.id, p]);
    return { id: row.id as string, p, complete: accepted && p.accepted.length === p.people.length };
  });
  if (!p) return;
  await ctx.db.q('UPDATE communication_event SET responded_at = $2 WHERE id = $1 AND responded_at IS NULL', [`COM-${p.target}:proposal:${user.id}`, ctx.clock.now()]);
  await emit(ctx, { type: 'proposal_answered', actor: user.name, source: 'chat', meetingId: p.source_meeting, to: accepted ? 'accepted' : 'rejected', evidence: `"${text}"${wish ? ` Suggested instead: ${when(wish)}` : ''}` });
  if (!accepted) {
    await decide(ctx, id, user, 'rejected', 'create_calendar_event');
    return proposeSlot(ctx, nextRound(p), wish ?? new Date(Math.max(new Date(p.to).getTime(), addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES).getTime())), wish);
  }
  if (!complete) return;

  // Calendars can change while people answer, and a late answer can arrive after the proposed time.
  const [from, to] = [new Date(p.from), new Date(p.to)];
  const again = from > ctx.clock.now() ? await firstCommonSlot(p.people, p.minutes, from, (u, date) => ctx.ports.calendar.busy(u, date)) : undefined;
  if (again?.from.getTime() !== from.getTime()) {
    await ctx.db.q(`UPDATE approval SET payload = payload || '{"expired": true}' WHERE id = $1`, [id]);
    await emit(ctx, { type: 'step_failed', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, error: `The time ${when(from)} is no longer possible. A new time is proposed.` });
    return proposeSlot(ctx, nextRound(p), addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES));
  }
  await decide(ctx, id, user, 'approved', 'create_calendar_event');
  await enqueue(ctx, `book:${p.target}`, 'book_meeting', { approvalId: id, meetingId: p.source_meeting });
}

/** The event tells people why they meet, what should come out of it and what to read before. */
async function invitation(ctx: Context, p: Proposal): Promise<string> {
  const [report] = await ctx.db.q('SELECT r.id, r.body FROM transcript_report r JOIN transcript t ON t.id = r.transcript_id WHERE t.meeting_id = $1', [p.source_meeting]);
  const [secret] = await ctx.db.q('SELECT 1 FROM meeting WHERE id = $1 AND confidential', [p.source_meeting]);
  if (secret) return `Requested by: ${p.source_meeting}. That meeting is confidential, so its content is not repeated here.`;
  const names = p.people.map((id) => userById(id).name);
  const topics = (report?.body.discussion_topics ?? []).filter((t: any) => t.citations.filter((c: any) => names.includes(c.speaker)).length >= 2).slice(0, 2);
  const questions = (report?.body.unresolved_questions ?? []) as { description: string }[];
  const tasks = await ctx.db.q('SELECT id, title FROM task WHERE meeting_id = $1 AND owner_id = ANY($2) ORDER BY id', [p.source_meeting, p.people]);
  const named = JSON.stringify(report?.body ?? {});
  const documents = Object.entries(DOCUMENTS).filter(([id, d]) => named.includes(id) || (/^PRD/.test(id) && /\bPRD\b/.test(named)) || (/^SPEC/.test(id) && /\bspec(ification)?\b/i.test(named)) || named.includes(d.title));
  const list = (title: string, items: string[]) => (items.length ? ['', title, ...items.map((i) => `- ${i}`)] : []);
  return [
    `Objective: ${p.title}`, 'Expected outcome: a decision with its reason, or an open question with an owner and a date.', `Requested by: ${p.source_meeting}${report ? ` (report ${report.id})` : ''}`,
    ...list('Also on the agenda', p.also ?? []), ...list('Questions to answer', questions.slice(0, 4).map((q) => q.description)), ...list('What was said before', topics.map((t: any) => t.summary)),
    ...list('Related tasks', tasks.map((t) => `${t.id}: ${t.title}`)), ...list('Please read before', documents.map(([id, d]) => `${id}: ${d.title} (${d.path})`)),
  ].join('\n');
}

/** Creates the calendar event for an accepted proposal. It runs as a job, so a calendar failure is retried. */
export async function bookMeeting(ctx: Context, approvalId: string): Promise<void> {
  const [row] = await ctx.db.q('SELECT payload FROM approval WHERE id = $1', [approvalId]);
  const p = row!.payload as Proposal;
  if (p.cancel) return;
  if (p.event_ref) return refreshMeetingLinks(ctx, p.source_meeting); // Booked before. Only the links of the tasks can be missing.
  const [secret] = await ctx.db.q('SELECT 1 FROM meeting WHERE id = $1 AND confidential', [p.source_meeting]);
  const outcome = await act(ctx, 'communication', 'create_calendar_event', p.target, async () => {
    const { ref } = await once(ctx, { meetingId: p.source_meeting, itemId: p.target, target: 'calendar' },
    (key) => ctx.ports.calendar.findEvent(key),
    async (key) => {
      // Somebody may have cancelled in this moment. Then the next attempt ends without an event.
      if ((await ctx.db.q('SELECT payload FROM approval WHERE id = $1', [approvalId]))[0]!.payload.cancel) throw new Error(`${p.target} was cancelled before it was booked`);
      return ctx.ports.calendar.createEvent(key, {
      title: secret ? `Follow-up of ${p.source_meeting}` : p.title, from: new Date(p.from), to: new Date(p.to), attendees: p.people.map((id) => userById(id).email),
      description: await invitation(ctx, p),
      });
    });
    const [saved] = await ctx.db.q('UPDATE approval SET payload = payload || $2 WHERE id = $1 RETURNING payload', [approvalId, { event_ref: ref }]);
    return saved!.payload.cancelled ? undefined : ref;
  }, approvalId);
  if (!outcome.done || !outcome.result) return;
  await emit(ctx, { type: 'meeting_scheduled', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, evidence: `${outcome.result} (${p.target}) at ${when(new Date(p.from))}. Everyone accepted.` });
  await refreshMeetingLinks(ctx, p.source_meeting);
}

/**
 * The organiser can cancel a meeting. A required participant can ask for another time, which starts a new proposal.
 * The request of the entitled person is the approval that level 3 needs. The calendar is changed by a job, so a failure is retried.
 */
export async function cancelMeeting(ctx: Context, user: User, target: string, reason: string, again = false, suggested?: string): Promise<void> {
  const [row] = await ctx.db.q(`SELECT id, payload, decision FROM approval WHERE action = 'create_calendar_event' AND payload->>'target' = $1 ORDER BY requested_at DESC LIMIT 1 FOR UPDATE`, [target]);
  const p = row?.payload as Proposal | undefined;
  if (!p || p.expired || row!.decision === 'rejected') throw new InputRefused(`${target} is not a planned meeting`);
  if (p.cancel) return; // Cancelled before.
  const organiser = p.people[0]!;
  if (again ? !p.people.includes(user.id) : user.id !== organiser) throw new InputRefused(again ? 'Only a participant can ask for another time' : `Only ${userById(organiser).name} can cancel this meeting, not ${user.name}. A participant can ask for another time`);
  if (again && !row!.decision) throw new InputRefused('This meeting is not agreed yet. Please decline the proposal and name another time');
  if (new Date(p.from) <= ctx.clock.now()) throw new InputRefused('This meeting has already started');
  if (suggested && !(again && new Date(suggested) > ctx.clock.now())) throw new InputRefused('Another time needs a request to move the meeting, and it must be in the future');
  await ctx.db.q('UPDATE approval SET payload = payload || $2 WHERE id = $1', [row!.id, { cancel: { by: user.id, reason, again, suggested } }]);
  if (!row!.decision) await decide(ctx, row!.id, user, 'rejected', 'create_calendar_event');
  const permission = await requestApproval(ctx, 'communication', 'cancel_calendar_event', target, { source_meeting: p.source_meeting });
  await decide(ctx, permission, user, 'approved', 'cancel_calendar_event');
  await enqueue(ctx, `cancel:${target}`, 'cancel_meeting', { approvalId: row!.id, permission, meetingId: p.source_meeting });
}

/** Takes the event out of the calendar, tells everybody and proposes a new time if one was asked for. A repeated job changes nothing twice. */
export const withdrawMeeting = (ctx: Context, approvalId: string, permission: string): Promise<void> => ctx.db.tx(async () => {
  const [row] = await ctx.db.q('SELECT payload FROM approval WHERE id = $1 FOR UPDATE', [approvalId]);
  const p = row!.payload as Proposal;
  if (p.cancelled || !p.cancel) return;
  const { by, reason, again, suggested } = p.cancel;
  let booked = p.event_ref;
  const outcome = await act(ctx, 'communication', 'cancel_calendar_event', p.target, async () => {
    // The event can exist although its reference was never saved, because the reply was lost. The lock waits for a booking that is running.
    const key = `${p.source_meeting}:${p.target}:calendar`;
    booked ??= await ctx.db.tx(() => ctx.ports.calendar.findEvent(key), key, true);
    if (booked) await ctx.ports.calendar.cancelEvent(booked);
    await ctx.db.q(`UPDATE approval SET payload = payload || '{"cancelled": true}' WHERE id = $1`, [approvalId]);
  }, permission);
  if (!outcome.done) return;
  await emit(ctx, { type: 'meeting_cancelled', actor: userById(by).name, source: 'calendar', meetingId: p.source_meeting, from: booked ? 'booked' : 'proposed', to: again ? 'rescheduled' : 'cancelled', evidence: `${p.target}, planned for ${when(new Date(p.from))}: "${reason}"` });
  if (booked) await refreshMeetingLinks(ctx, p.source_meeting);
  for (const person of p.people) await send(ctx, { key: `${p.target}:cancelled:${person}`, type: 'reporting', action: 'send_request', to: person, meetingId: p.source_meeting, expected: 'None', text: `"${p.title}" on ${when(new Date(p.from))} is cancelled. ${userById(by).name}: "${reason}"${again ? ' I will propose another time.' : p.also?.length ? `\nThese topics were planned for it too and need another place:\n${p.also.map((t) => `- ${t}`).join('\n')}` : ''}` });
  // An agreed meeting that has to move gets the full number of rounds again.
  if (again) await proposeSlot(ctx, { target: nextRound(p).target, people: [...new Set([...p.people, ...(p.extra ?? [])])], minutes: p.minutes, title: p.title, source_meeting: p.source_meeting, round: 1, ...(p.also ? { also: p.also } : {}) }, suggested ? new Date(suggested) : addWorkingMinutes(new Date(Math.max(new Date(p.to).getTime(), ctx.clock.now().getTime())), 0));
}, undefined, true);

/** No reply means no booking. At the deadline each missing person gets one reminder, and somebody who is not late hears about it. */
export async function proposalDeadline(ctx: Context, target: string): Promise<void> {
  const [open] = await ctx.db.q(`SELECT payload FROM approval WHERE ${OPEN} AND payload->>'target' = $1`, [target]);
  if (!open) return;
  const p = open.payload as Proposal;
  const waiting = p.people.filter((id) => !p.accepted.includes(id));
  const names = waiting.map((id) => userById(id).name).join(', ');
  for (const person of waiting) await send(ctx, { key: `${target}:deadline:${person}`, type: 'meeting_proposal', action: 'send_reminder', to: person, meetingId: p.source_meeting, expected: 'None', text: `Reminder: "${p.title}" on ${when(new Date(p.from))} (${target}) still needs your answer. Without it, nothing is booked.` });
  const [lead, manager] = [userByRole('Technical Lead').id, userByRole('Product Manager').id];
  const to = [p.people[0]!, ...p.accepted, lead, manager].find((id) => !waiting.includes(id));
  if (to) await send(ctx, { key: `${target}:deadline`, type: 'escalation', action: 'escalate', to, meetingId: p.source_meeting, expected: 'Choose how to continue', about: { ...aboutOf(p), step: 'deadline' }, text: `No answer yet from ${names} about "${p.title}". I reminded them once. Nothing has been booked. You can wait, name another time, or name the people who are really needed.` });
  await emit(ctx, { type: 'threshold_exceeded', actor: 'Observability', meetingId: p.source_meeting, evidence: `Scheduling: no answer from ${waiting.length} of ${p.people.length} people` });
}

export type Triage = { acknowledges: boolean; blocker: { description: string; needed_from: string | null } | null; resolves_dependency: boolean; resumes_work: boolean };

export async function triageReply(ctx: Context, task: any, author: User, text: string): Promise<{ triage: Triage; model: string; prompt: string }> {
  const open = await ctx.db.q('SELECT description, owner_id FROM dependency WHERE task_id = $1 AND resolved_at IS NULL AND needs_task_id IS NULL', [task.id]);
  const prompt = loadPrompt('reply-triage', {
    task: task.title, owner: userById(task.owner_id).name, status: task.status, team_list: teamList(), author: author.name, reply: text,
    dependencies: open.map((d) => `- ${d.description}, needed from ${d.owner_id ? userById(d.owner_id).name : 'unknown'}`).join('\n') || '- none',
  });
  const { output, model } = await askModel(ctx.ports.ai, prompt, (o: Triage) => (o.blocker?.needed_from && !userByName(o.blocker.needed_from) ? [`needed_from is not a team member: ${o.blocker.needed_from}`] : []));
  return { triage: output, model, prompt: prompt.ref };
}
