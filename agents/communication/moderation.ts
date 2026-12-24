import type { Context } from '../../src/context.ts';
import type { Ai, Caption } from '../../integrations/ports.ts';
import { askModel } from '../../src/ask-model.ts';
import { emit } from '../../src/events.ts';
import { act } from '../../src/governance.ts';
import { enqueue } from '../../src/jobs.ts';
import { organisation, userById, userByName } from '../../src/organisation.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { redactAll } from '../../src/redact.ts';
import { addMinutes } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';
import { sameSubject, send } from './agent.ts';

export const MEETING_TYPES = ['stand_up', 'technical_discussion', 'product_planning', 'retrospective', 'knowledge_sharing', 'webinar', 'one_to_one', 'incident', 'other'] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];
export const SIGNALS = ['open_question', 'repeated_question', 'vague_update', 'blocker', 'missing_date', 'action_without_owner', 'decision_needed', 'disagreement', 'off_topic', 'needs_own_meeting', 'absent_person_needed', 'scope_change', 'recurring_problem', 'knowledge_gap', 'private_matter', 'urgent_risk'] as const;
export type SignalKind = (typeof SIGNALS)[number];
export type Signal = { timestamp: string; kind: SignalKind; summary: string; for_person: string | null; handled: boolean };
/** Speak in the meeting, write to one person, keep it for the end, or only note it. */
export type Place = 'meeting' | 'private' | 'later' | 'none';
export type Classification = { type: MeetingType; confidence: 'high' | 'low'; purpose: string; reason: string };
export type LiveState = { classification?: Classification; topic?: string; open_points?: string[]; spoke_at?: string; reported?: string[]; asked_severity?: boolean };

/**
 * The intervention rules of the Communication SOP. The model reports what it hears, and this table decides what happens.
 * The first list holds for every meeting. A meeting type changes only the lines that are different for it.
 */
const EVERYWHERE: Record<SignalKind, Place> = {
  urgent_risk: 'meeting', private_matter: 'private', repeated_question: 'private', vague_update: 'private', missing_date: 'private',
  open_question: 'later', action_without_owner: 'later', decision_needed: 'later', disagreement: 'later', off_topic: 'later', needs_own_meeting: 'later', absent_person_needed: 'later',
  scope_change: 'later', blocker: 'later', recurring_problem: 'none', knowledge_gap: 'private',
};
const BY_TYPE: Record<MeetingType, Partial<Record<SignalKind, Place>>> = {
  stand_up: { off_topic: 'meeting', needs_own_meeting: 'meeting', absent_person_needed: 'meeting' },
  technical_discussion: { decision_needed: 'meeting', off_topic: 'meeting' },
  product_planning: { scope_change: 'meeting', decision_needed: 'meeting' },
  retrospective: { recurring_problem: 'later', disagreement: 'none' },
  knowledge_sharing: { knowledge_gap: 'later' },
  webinar: { decision_needed: 'none', disagreement: 'none', off_topic: 'none', knowledge_gap: 'later', repeated_question: 'later' },
  one_to_one: { open_question: 'none', action_without_owner: 'private', decision_needed: 'none', disagreement: 'none', off_topic: 'none', needs_own_meeting: 'none', absent_person_needed: 'none', scope_change: 'none', blocker: 'private', knowledge_gap: 'none', vague_update: 'none' },
  incident: { action_without_owner: 'meeting', decision_needed: 'meeting', blocker: 'meeting', absent_person_needed: 'meeting', off_topic: 'meeting', missing_date: 'later', vague_update: 'meeting' },
  other: {},
};
/** Between two interruptions the people get this much time, except for an urgent risk and in an incident. */
const QUIET_SECONDS = 120;
const seconds = (t: string) => t.split(':').reduce((n, x) => n * 60 + Number(x), 0);

const SAY: Record<SignalKind, (s: Signal) => string> = {
  urgent_risk: (s) => `This cannot wait: ${s.summary} Who takes it now?`,
  off_topic: () => 'This has moved away from the purpose of the meeting. Shall I note it for a separate discussion?',
  needs_own_meeting: (s) => `${s.summary} Shall I find a time for it with the people who are needed?`,
  absent_person_needed: (s) => `${s.summary}${s.for_person ? ` ${s.for_person} is not here.` : ''} Shall I arrange a separate discussion?`,
  decision_needed: (s) => `Before we move on: ${s.summary} Who decides, and when?`,
  action_without_owner: (s) => `Nobody has taken this yet: ${s.summary} Who can?`,
  scope_change: (s) => `This changes what was agreed: ${s.summary} Is that a decision?`,
  blocker: (s) => `${s.summary}${s.for_person ? ` ${s.for_person}, can you help?` : ' Who can help?'}`,
  open_question: (s) => `Still open: ${s.summary}`, disagreement: (s) => `Not settled: ${s.summary}`, repeated_question: (s) => `This was already answered in the meeting: ${s.summary}`,
  vague_update: (s) => `${s.summary} What is finished, what is left and when will it be ready?`, missing_date: (s) => `${s.summary} When can it be ready?`,
  recurring_problem: (s) => `This has happened before: ${s.summary}`, knowledge_gap: (s) => `This may need an explanation: ${s.summary}`, private_matter: () => 'Something was said that is better discussed between the people concerned. I have not noted its content.',
};

/** Decides about one signal. The reason is stored, so that a person can see why the assistant spoke or stayed silent. */
export function moderate(type: MeetingType, s: Signal, spokeAt?: string): { place: Place; text: string | null; reason: string } {
  const own = BY_TYPE[type][s.kind];
  const place = own ?? EVERYWHERE[s.kind];
  const name = type.replaceAll('_', ' ');
  if (s.handled) return { place: 'none', text: null, reason: 'The people dealt with it themselves' };
  if (place === 'none') return { place, text: null, reason: `In this kind of meeting (${name}) this is only noted` };
  if (place === 'private' && !s.for_person && s.kind !== 'private_matter') return { place: 'later', text: SAY[s.kind](s), reason: 'It is for one person, and nobody was named' };
  if (place === 'meeting' && s.kind !== 'urgent_risk' && type !== 'incident' && spokeAt && seconds(s.timestamp) - seconds(spokeAt) < QUIET_SECONDS) {
    return { place: 'later', text: SAY[s.kind](s), reason: 'The assistant spoke less than two minutes ago' };
  }
  return { place, text: SAY[s.kind](s), reason: own ? `Rule for this kind of meeting (${name})` : 'Rule for every meeting' };
}

const spoken = (lines: Caption[]) => lines.map((l) => `[${l.timestamp}] ${l.speaker}: ${l.text}`).join('\n') || '(none)';
const withRoles = (people: string[]) => people.map((p) => `- ${p}${userByName(p) ? `, ${userByName(p)!.role}` : ''}`).join('\n') || '- none';
export const classify = (ai: Ai, people: string[], lines: Caption[]) => askModel(ai, loadPrompt('meeting-classification', { participants: withRoles(people), lines: spoken(lines) }));

/** With low confidence the next minute is used for another try. */
const unsure = (state: LiveState) => state.classification?.confidence !== 'high';

/** One look at the meeting: the picture until now and the new lines go in, the new picture comes out. */
export async function listenTo(ai: Ai, type: MeetingType, people: string[], state: LiveState, earlier: Caption[], fresh: Caption[]) {
  const prompt = loadPrompt('live-context', {
    type: type.replaceAll('_', ' '), purpose: state.classification?.purpose || 'unknown', participants: withRoles(people), absent: withRoles(organisation.users.map((u) => u.name).filter((n) => !people.includes(n))),
    topic: state.topic ?? 'none yet', open_points: state.open_points?.map((p) => `- ${p}`).join('\n') || '- none', reported: state.reported?.map((p) => `- ${p}`).join('\n') || '- none', earlier: spoken(earlier), new_lines: spoken(fresh),
  });
  const answer = await askModel(ai, prompt, (o: { signals: Signal[] }) => o.signals.flatMap((s) => [
    ...(fresh.some((l) => l.timestamp === s.timestamp) ? [] : [`${s.timestamp} is not the time of a new line`]), ...(s.for_person && !userByName(s.for_person) ? [`for_person is not a team member: ${s.for_person}`] : []),
  ]));
  return { ...answer, prompt: prompt.ref, output: answer.output as { topic: string; open_points: string[]; signals: Signal[] } };
}

/** Listening starts only when a participant switches it on. This person gets the notes that are for nobody else. The meeting service returns nothing if one person did not agree. */
export async function startListening(ctx: Context, meetingId: string, organiser: string): Promise<void> {
  const now = ctx.clock.now();
  const [known] = await ctx.db.q('SELECT 1 FROM live_meeting WHERE meeting_id = $1', [meetingId]);
  if (known) throw new InputRefused(`The assistant already follows ${meetingId}`);
  const { people } = await ctx.ports.meet.captions(meetingId, now).catch((e: Error) => { throw new InputRefused(e.message); });
  if (!people.includes(userById(organiser).name)) throw new InputRefused('Only somebody who takes part in the meeting can switch the assistant on');
  await ctx.db.q(`INSERT INTO meeting (id, team_id, execution_id, title, meeting_type, starts_at, project) VALUES ($1,$2,$3,'Title arrives with the transcript','Unknown',$4,$5) ON CONFLICT DO NOTHING`, [meetingId, organisation.team.id, ctx.executionId, now, organisation.project.name]);
  await ctx.db.q('INSERT INTO live_meeting (meeting_id, organiser_id) VALUES ($1,$2)', [meetingId, organiser]);
  await emit(ctx, { type: 'meeting_started', actor: userById(organiser).name, source: 'meet', meetingId, to: 'running', evidence: `${userById(organiser).name} switched the assistant on. Everyone agreed to the recording` });
  await enqueue(ctx, `listen:${meetingId}:1`, 'listen', { meetingId, round: 1 }, addMinutes(now, 1));
}

/** Runs once a minute while the meeting lasts. */
export async function listen(ctx: Context, meetingId: string, round: number): Promise<void> {
  const [live] = await ctx.db.q('SELECT * FROM live_meeting WHERE meeting_id = $1', [meetingId]);
  if (!live || live.ended_at) return;
  const { people, ended, ...heard } = await ctx.ports.meet.captions(meetingId, ctx.clock.now());
  const lines = redactAll(heard.lines);
  const [earlier, fresh] = [lines.slice(0, live.heard), lines.slice(live.heard)];
  const state = live.state as LiveState;
  let found: Awaited<ReturnType<typeof listenTo>> | undefined;
  let classified: Awaited<ReturnType<typeof classify>> | undefined;
  if (fresh.length) {
    if (unsure(state)) { classified = await classify(ctx.ports.ai, people, lines); state.classification = classified.output as Classification; }
    found = await listenTo(ctx.ports.ai, state.classification!.type, people, state, earlier, fresh);
  }
  const severity: string[] = [];
  await ctx.db.tx(async () => {
    const { type, confidence, purpose, reason } = state.classification ?? { type: 'other' as const, confidence: 'low', purpose: '', reason: '' };
    if (classified) {
      await ctx.db.q('UPDATE meeting SET classified_type = $2 WHERE id = $1', [meetingId, type]);
      await emit(ctx, { type: 'meeting_classified', actor: 'Meeting Intelligence', source: 'ai', meetingId, to: type, model: classified.model, prompt: loadPrompt('meeting-classification', { participants: '', lines: '' }).ref, evidence: `${type.replaceAll('_', ' ')}, ${confidence} confidence${type === 'one_to_one' ? '. Content not recorded' : `: ${reason} Purpose: ${purpose}`}` });
    }
    for (const [i, s] of (found?.output.signals ?? []).entries()) {
      const { place, text, reason: why } = moderate(type, s, state.spoke_at);
      const id = `NOTE-${meetingId}-${round}-${i + 1}`;
      // What was said in private stays private, also in our own records.
      const summary = s.kind === 'private_matter' || type === 'one_to_one' ? 'Content not recorded' : s.summary;
      const person = s.for_person ? userByName(s.for_person)!.id : place === 'private' ? live.organiser_id : null;
      await ctx.db.q('INSERT INTO moderation_note (id, meeting_id, said_at, signal, summary, place, person_id, text, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, meetingId, s.timestamp, s.kind, summary, place, person, summary === s.summary ? text : null, why, ctx.clock.now()]);
      if (place === 'meeting') {
        await act(ctx, 'communication', 'speak_in_meeting', id, () => ctx.ports.meet.post(id, meetingId, text!));
        state.spoke_at = s.timestamp;
      }
      if (place === 'private') await send(ctx, { key: id, type: 'clarification', action: 'send_request', to: person!, meetingId, expected: 'None', text: type === 'one_to_one' ? `Only to you, about ${meetingId}: at ${s.timestamp} there was a point that needs a next step. I have not noted its content.` : `Only to you, about ${meetingId}: ${text}` });
      await emit(ctx, { type: 'moderation_decided', actor: 'Communication', source: 'ai', meetingId, stakeholder: person, to: place, model: found!.model, prompt: found!.prompt, evidence: `[${s.timestamp}] ${s.kind.replaceAll('_', ' ')}: ${summary} → ${{ meeting: 'said in the meeting', private: 'written to one person', later: 'kept for the end', none: 'stayed silent' }[place]}. ${why}` });
      (state.reported ??= []).push(`[${s.timestamp}] ${s.kind}: ${summary}`);
    }
    // In an incident the assistant asks once how severe it is, if nobody has said it by the second minute.
    if (type === 'incident' && round > 1 && !ended && !state.asked_severity && !severityOf(lines)) {
      state.asked_severity = true;
      await act(ctx, 'communication', 'speak_in_meeting', `NOTE-${meetingId}-severity`, () => ctx.ports.meet.post(`NOTE-${meetingId}-severity`, meetingId, 'How severe is this? Please name the severity, so that everybody works with the same picture.'));
    }
    // A one-to-one is read without a memory, because even its topic is private.
    if (type === 'one_to_one') Object.assign(state, { topic: undefined, open_points: undefined, classification: { type, confidence, purpose: '', reason: '' } });
    else if (found) Object.assign(state, { topic: found.output.topic, open_points: found.output.open_points });
    await ctx.db.q('UPDATE live_meeting SET state = $2, heard = $3, ended_at = $4 WHERE meeting_id = $1', [meetingId, state, lines.length, ended ? ctx.clock.now() : null]);
    if (!ended) return enqueue(ctx, `listen:${meetingId}:${round + 1}`, 'listen', { meetingId, round: round + 1 }, addMinutes(ctx.clock.now(), 1));
    // In an incident everybody has to know how bad it is. The assistant passes on what was said, and asks if nobody said it.
    if (type === 'incident') { const said = severityOf(lines); severity.push(said ? `Severity, as said at ${said.timestamp} by ${said.speaker}: ${said.level}` : 'Nobody said how severe this is. Please name the severity'); }
    // The picture at the end counts. A question that was answered later in the meeting is no longer in it.
    const loose = await ctx.db.q(`SELECT said_at, text FROM moderation_note WHERE meeting_id = $1 AND place = 'later' AND text IS NOT NULL AND signal IN ('action_without_owner','scope_change') ORDER BY said_at, id`, [meetingId]);
    const noted = await ctx.db.q(`SELECT said_at, text FROM moderation_note WHERE meeting_id = $1 AND place = 'later' AND text IS NOT NULL AND signal IN ('recurring_problem','disagreement','knowledge_gap') ORDER BY said_at, id`, [meetingId]);
    const open = type === 'one_to_one' ? [] : [...loose.map((k) => `[${k.said_at}] ${k.text}`), ...(state.open_points ?? []), ...severity];
    const asked = type !== 'webinar' ? [] : groupQuestions((await ctx.db.q(`SELECT summary FROM moderation_note WHERE meeting_id = $1 AND signal IN ('open_question','repeated_question') ORDER BY said_at, id`, [meetingId])).map((q) => q.summary));
    const also = type === 'one_to_one' ? [] : noted.map((k) => `[${k.said_at}] ${k.text}`);
    if (open.length || also.length || asked.length) await send(ctx, { key: `${meetingId}:closing`, type: 'reporting', action: 'send_request', to: live.organiser_id, meetingId, expected: 'None', text: `${meetingId} has ended.${open.length ? ` These points are still open:\n${open.map((o) => `- ${o}`).join('\n')}` : ''}${also.length ? `\nI also kept these for the end. You may have settled them since:\n${also.map((o) => `- ${o}`).join('\n')}` : ''}${asked.length ? `\nQuestions from the audience, the most asked first:\n${asked.map((q) => `- ${q.question}${q.times > 1 ? ` (${q.times} times)` : ''}`).join('\n')}` : ''}` });
  }, `live:${meetingId}`, true);
}

/** Questions about the same subject count as one. The subject that was asked most often comes first. */
export function groupQuestions(questions: string[]): { question: string; times: number }[] {
  const groups: { question: string; times: number }[] = [];
  for (const q of questions) {
    const known = groups.find((g) => sameSubject(g.question, q));
    if (known) known.times++; else groups.push({ question: q, times: 1 });
  }
  return groups.sort((a, b) => b.times - a.times);
}

/** Only a severity that somebody names counts. The assistant does not judge it. */
export function severityOf(lines: Caption[]): { level: string; timestamp: string; speaker: string } | undefined {
  for (const l of [...lines].reverse()) {
    const level = l.text.match(/\b(sev(?:erity)?[ -]?(?:is )?(?:[0-5]|critical|high|medium|low)|p[0-4]\b|(?:critical|high|medium|low)[ -]severity)/i)?.[0];
    if (level) return { level, timestamp: l.timestamp, speaker: l.speaker };
  }
  return undefined;
}

/** The same steps for a finished transcript, minute by minute. Used by the tools and by the tests of the skills. */
export async function replay(ai: Ai, people: string[], lines: Caption[]) {
  const state: LiveState = {};
  const notes: (Signal & ReturnType<typeof moderate>)[] = [];
  for (let from = 0, minute = 60; from < lines.length; minute += 60) {
    // A line is heard when it is finished, which is when the next one starts.
    const until = lines.findIndex((l, i) => i >= from && (lines[i + 1] ? seconds(lines[i + 1]!.timestamp) : seconds(l.timestamp) + 10) > minute);
    const fresh = lines.slice(from, until < 0 ? undefined : until);
    if (!fresh.length) continue;
    if (unsure(state)) state.classification = (await classify(ai, people, lines.slice(0, from + fresh.length))).output as Classification;
    const { output } = await listenTo(ai, state.classification!.type, people, state, lines.slice(0, from), fresh);
    for (const s of output.signals) {
      const m = moderate(state.classification!.type, s, state.spoke_at);
      if (m.place === 'meeting') state.spoke_at = s.timestamp;
      notes.push({ ...s, ...m });
      (state.reported ??= []).push(`[${s.timestamp}] ${s.kind}: ${s.summary}`);
    }
    Object.assign(state, { topic: output.topic, open_points: output.open_points });
    from += fresh.length;
  }
  return { classification: state.classification!, topic: state.topic!, open_points: state.open_points ?? [], notes };
}
