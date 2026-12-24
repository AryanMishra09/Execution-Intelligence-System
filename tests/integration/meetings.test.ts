import { afterEach, beforeEach, expect, test } from 'vitest';
import { proposeMeeting } from '../../agents/communication/agent.ts';
import { handleInput, work } from '../../agents/orchestration/orchestrator.ts';
import { receiveTranscript } from '../../agents/meeting-intelligence/agent.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import type { Context } from '../../src/context.ts';
import { count, dispose, START, testContext } from '../helpers.ts';

let ctx: Context;
const PEOPLE = ['Karan Malhotra', 'Rohan Desai', 'Ananya Iyer'];
const follow = (index: number, required_participants = PEOPLE) => proposeMeeting(ctx, 'MTG-001', index, { description: `Topic ${index}`, required_participants, duration_minutes: 30 });
const answer = (user: string, response: 'accept' | 'reject' = 'accept', proposal?: string) => handleInput(ctx, { kind: 'proposal_response', user, response, text: response, proposal });
const drain = async () => { while (await work(ctx)); };
const booked = () => count(ctx, `simulated_record WHERE system = 'calendar'`);
beforeEach(async () => {
  ctx = await testContext();
  await ctx.db.q(`INSERT INTO meeting (id, team_id, title, meeting_type, starts_at) VALUES ('MTG-001','TEAM-01','T','T',$1)`, [START]);
});
afterEach(() => dispose(ctx));

test('three simultaneous answers are all counted, and one event is booked', async () => {
  await follow(0);
  await Promise.all(['USR-02', 'USR-03', 'USR-04'].map((u) => answer(u)));
  await drain();
  expect(await booked()).toBe(1);
});
test('no event exists until the last person accepts', async () => {
  await follow(0);
  await answer('USR-02'); await answer('USR-02'); await answer('USR-04'); await drain();
  expect(await booked()).toBe(0);
});
test('with two open proposals, an answer must name one', async () => {
  await follow(0); await follow(1, ['Rohan Desai', 'Farah Sheikh', 'Priya Nair']);
  await expect(answer('USR-02')).rejects.toThrow('must name one');
  for (const u of ['USR-02', 'USR-05', 'USR-06']) await answer(u, 'accept', 'MTG-001-F2');
  await drain();
  expect(await booked()).toBe(1);
  expect(await count(ctx, `approval WHERE payload->>'target' = 'MTG-001-F2' AND decision = 'approved'`)).toBe(1);
});
test('a rejected time leads to a later proposal, and after three rounds a person decides', async () => {
  await follow(0);
  for (const target of ['MTG-001-F1', 'MTG-001-F1-R2', 'MTG-001-F1-R3']) await answer('USR-03', 'reject', target);
  const rounds = await ctx.db.q(`SELECT payload->>'from' AS at FROM approval ORDER BY payload->>'from'`);
  expect(new Set(rounds.map((r) => r.at)).size).toBe(3);
  expect(await count(ctx, `communication_event WHERE id LIKE '%:no-slot'`)).toBe(1);
  expect(await booked()).toBe(0);
});
test('a late acceptance does not book a time in the past', async () => {
  await follow(0);
  await answer('USR-02'); await answer('USR-03');
  ctx.clock.moveTo(new Date('2027-01-06T11:00:00+05:30'));
  await answer('USR-04'); await drain();
  expect(await booked()).toBe(0);
  expect(await count(ctx, `approval WHERE payload->>'target' = 'MTG-001-F1-R2'`)).toBe(1);
});
test('a follow-up without named people asks the lead', async () => {
  await follow(0, []);
  expect(await count(ctx, 'approval')).toBe(0);
  expect(await count(ctx, `communication_event WHERE responder_id = 'USR-02'`)).toBe(1);
});
test('an unrelated meeting is not mistaken for the booked one', async () => {
  await follow(0);
  for (const u of ['USR-02', 'USR-03', 'USR-04']) await answer(u);
  await drain();
  await receiveTranscript(ctx, readProjectFile(transcriptFile('MTG-004')), 'x');
  expect(await count(ctx, `meeting WHERE id = 'MTG-004' AND requested_by_meeting_id IS NULL`)).toBe(1);
});
