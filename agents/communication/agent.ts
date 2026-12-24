import type { Context } from '../../src/context.ts';
import { askModel } from '../../src/ask-model.ts';
import { emit } from '../../src/events.ts';
import { act, decide, requestApproval } from '../../src/governance.ts';
import { once } from '../../src/idempotency.ts';
import { enqueue } from '../../src/jobs.ts';
import { DOCUMENTS, organisation, teamList, userById, userByName, userByRole, type User } from '../../src/organisation.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { addWorkingMinutes, iso, istDate, istTime } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { dueAt, limitFor } from '../observability/agent.ts';
import { firstCommonSlot } from './scheduling.ts';

const ACTOR = 'Communication';
const RESPONSE_WINDOW_MINUTES = limitFor('response', 'normal', { type: 'meeting_proposal' });
const DEFAULT_MEETING_MINUTES = 30;
export const when = (d: Date) => `${istDate(d)} ${istTime(d)} IST`;

export type Message = { key: string; type: string; to: string; text: string; expected: string; action: string; taskId?: string; meetingId?: string; responseDue?: Date };

/** Sends one message. The key makes a repeated call harmless. Only team members can receive a message. */
export async function send(ctx: Context, m: Message): Promise<void> {
  const to = userById(m.to);
  await act(ctx, 'communication', m.action, m.key, async () => {
    const conversation = `CNV-${to.id}`;
    await ctx.db.q(`INSERT INTO conversation (id, team_id, channel, is_private) VALUES ($1,$2,'chat',true) ON CONFLICT DO NOTHING`, [conversation, organisation.team.id]);
    const ref = await ctx.ports.chat.send(m.key, to.email, m.text);
    await ctx.db.q(
      `INSERT INTO communication_event (id, task_id, meeting_id, external_id, type, initiator, responder_id, expected_outcome, body, sent_at, response_due_at, conversation_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING`,
      [`COM-${m.key}`, m.taskId ?? null, m.meetingId ?? null, ref, m.type, ACTOR, m.to, m.expected, m.text, ctx.clock.now(), m.responseDue ?? (m.expected === 'None' ? null : dueAt('response', 'normal', ctx.clock.now(), { type: m.type })), conversation]);
  });
}

type FollowUp = { description: string; required_participants: string[]; duration_minutes: number | null };
type Proposal = { target: string; people: string[]; from: string; to: string; minutes: number; title: string; source_meeting: string; accepted: string[]; round: number; expired?: boolean; event_ref?: string; also?: string[] };
const MAX_ROUNDS = 3;
const OPEN = `action = 'create_calendar_event' AND decision IS NULL AND NOT coalesce((payload->>'expired')::boolean, false)`;

/** Starts the coordination of a follow-up that a report found. */
export async function proposeMeeting(ctx: Context, sourceMeetingId: string, index: number, f: FollowUp): Promise<void> {
  const people = [...new Set(f.required_participants.map((name) => userByName(name)!.id))];
  await emit(ctx, { type: 'follow_up_identified', actor: 'Meeting Intelligence', meetingId: sourceMeetingId, evidence: `${f.description} (${f.required_participants.join(', ') || 'nobody named'})` });
  const target = `${sourceMeetingId}-F${index + 1}`;
  if (people.length < 2) {
    return send(ctx, { key: `${target}:people`, type: 'clarification', action: 'send_request', to: userByRole('Technical Lead').id, meetingId: sourceMeetingId, expected: 'Name the people who are needed', text: `${sourceMeetingId} needs a follow-up: "${f.description}". The meeting did not say who has to attend, so I have not proposed a time. Who should be there?` });
  }
  const text = `${sourceMeetingId} needs a follow-up: "${f.description}".`;
  // Two people and ten minutes: a message is enough, and nobody loses time to a meeting.
  if (people.length === 2 && f.duration_minutes && f.duration_minutes <= 10) {
    await emit(ctx, { type: 'follow_up_identified', actor: ACTOR, meetingId: sourceMeetingId, to: 'settled_by_message', evidence: `"${f.description}" concerns two people and at most ten minutes, so I asked them in writing` });
    for (const person of people) await send(ctx, { key: `${target}:message:${person}`, type: 'clarification', action: 'send_request', to: person, meetingId: sourceMeetingId, expected: 'Settle it by message', text: `${text} It looks short enough for a message to ${people.filter((p) => p !== person).map((p) => userById(p).name).join('')}. If you need a meeting, tell me.` });
    return;
  }
  // Somebody may already have asked for the same people. Then the topic joins that meeting instead of taking another half hour.
  const [same] = await ctx.db.q(`SELECT id, payload->>'target' AS target, payload->>'title' AS title FROM approval WHERE action = 'create_calendar_event' AND coalesce(decision, 'approved') = 'approved' AND NOT coalesce((payload->>'expired')::boolean, false) AND payload->>'event_ref' IS NULL AND payload->'people' @> $1::jsonb AND (payload->>'from')::timestamptz > $2 AND payload->>'target' <> $3 ORDER BY requested_at LIMIT 1`, [JSON.stringify(people), ctx.clock.now(), target]);
  if (same) {
    await ctx.db.q(`UPDATE approval SET payload = jsonb_set(payload, '{also}', coalesce(payload->'also', '[]') || $2::jsonb) WHERE id = $1`, [same.id, JSON.stringify([`${f.description} (from ${sourceMeetingId})`])]);
    await emit(ctx, { type: 'follow_up_identified', actor: ACTOR, meetingId: sourceMeetingId, to: 'joined_another_meeting', evidence: `The same people are already asked for ${same.target}, "${same.title}". This topic was added to it` });
    for (const person of people) await send(ctx, { key: `${target}:joined:${person}`, type: 'reporting', action: 'send_request', to: person, meetingId: sourceMeetingId, expected: 'None', text: `${text} You are already asked for "${same.title}" (${same.target}), so I added it there instead of proposing a second meeting.` });
    return;
  }
  await proposeSlot(ctx, { target, people, minutes: f.duration_minutes ?? DEFAULT_MEETING_MINUTES, title: f.description, source_meeting: sourceMeetingId, round: 1 }, addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES));
}

/** Proposes the first time from `earliest` that suits everyone. Nothing is booked yet. */
async function proposeSlot(ctx: Context, p: Pick<Proposal, 'target' | 'people' | 'minutes' | 'title' | 'source_meeting' | 'round'>, earliest: Date): Promise<void> {
  const deadline = addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES);
  const calendars = new Map<string, string[]>();
  const slot = p.round <= MAX_ROUNDS ? await firstCommonSlot(p.people, p.minutes, earliest, async (user, date) => {
    const busy = await ctx.ports.calendar.busy(user, date);
    calendars.set(user, [...(calendars.get(user) ?? []), ...busy.map((b) => `${calendars.has(user) ? `${date} ` : ''}${istTime(b.from)}-${istTime(b.to)}`)]);
    return busy;
  }) : undefined;
  if (calendars.size) await emit(ctx, { type: 'availability_checked', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, evidence: `Busy: ${[...calendars].map(([user, busy]) => `${userById(user).name} (${userById(user).role}) ${busy.join(', ') || 'nothing'}`).join('; ')}. Earliest start ${when(earliest)}` });
  if (!slot) {
    await emit(ctx, { type: 'step_failed', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, error: p.round > MAX_ROUNDS ? `No agreement after ${MAX_ROUNDS} proposals` : 'No common free slot in the next ten working days' });
    return send(ctx, { key: `${p.target}:no-slot`, type: 'escalation', action: 'escalate', to: p.people[0]!, meetingId: p.source_meeting, expected: 'Choose a time or settle it by message', text: `I could not find a time that works for "${p.title}". Please choose a time or settle it by message.` });
  }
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

const nextRound = (p: Proposal) => ({ ...p, target: `${p.target.replace(/-R\d+$/, '')}-R${p.round + 1}`, round: p.round + 1 });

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
    return proposeSlot(ctx, nextRound(p), wish ?? new Date(Math.max(new Date(p.to).getTime(), addWorkingMinutes(ctx.clock.now(), RESPONSE_WINDOW_MINUTES).getTime())));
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
  if (p.event_ref) return;
  const outcome = await act(ctx, 'communication', 'create_calendar_event', p.target, async () => {
    const { ref } = await once(ctx, { meetingId: p.source_meeting, itemId: p.target, target: 'calendar' },
    (key) => ctx.ports.calendar.findEvent(key),
    async (key) => ctx.ports.calendar.createEvent(key, {
      title: p.title, from: new Date(p.from), to: new Date(p.to), attendees: p.people.map((id) => userById(id).email),
      description: await invitation(ctx, p),
    }));
    await ctx.db.q('UPDATE approval SET payload = payload || $2 WHERE id = $1', [approvalId, { event_ref: ref }]);
    return ref;
  }, approvalId);
  if (!outcome.done) return;
  await emit(ctx, { type: 'meeting_scheduled', actor: ACTOR, source: 'calendar', meetingId: p.source_meeting, evidence: `${outcome.result} (${p.target}) at ${when(new Date(p.from))}. Everyone accepted.` });
}

/** No reply means no booking. At the deadline the organiser is told who has not answered. */
export async function proposalDeadline(ctx: Context, target: string): Promise<void> {
  const [open] = await ctx.db.q(`SELECT payload FROM approval WHERE ${OPEN} AND payload->>'target' = $1`, [target]);
  if (!open) return;
  const p = open.payload as Proposal;
  const waiting = p.people.filter((id) => !p.accepted.includes(id));
  await send(ctx, { key: `${target}:deadline`, type: 'escalation', action: 'escalate', to: p.people[0]!, meetingId: p.source_meeting, expected: 'Choose how to continue', text: `No answer yet from ${waiting.map((id) => userById(id).name).join(', ')} about "${p.title}". Nothing has been booked.` });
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
