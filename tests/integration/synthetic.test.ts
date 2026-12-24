import { expect, test } from 'vitest';
import { fromChatEvent, toChatEvent } from '../../integrations/google-workspace/chat-format.ts';
import { transcriptFromMeet } from '../../integrations/google-workspace/meet-format.ts';
import type { Db } from '../../src/db.ts';
import { DOCUMENTS } from '../../src/organisation.ts';
import { meetFile, readProjectFile, simulatedGitHub, startingDocument, transcriptFile } from '../../integrations/simulated.ts';
import { MEETINGS } from '../../src/evaluation.ts';

const at = new Date('2027-01-04T15:52:00+05:30');
test('the synthetic Google Meet records give exactly the scripted transcripts', () => {
  for (const id of MEETINGS) expect(transcriptFromMeet(JSON.parse(readProjectFile(meetFile(id)))), id).toBe(readProjectFile(transcriptFile(id)));
});
test('a line of somebody who was not in the meeting is refused', () => {
  const record = JSON.parse(readProjectFile(meetFile('MTG-001')));
  record.entries[0].participant = 'conferenceRecords/other/participants/1';
  expect(() => transcriptFromMeet(record)).toThrow('not in the meeting');
});
test('a chat message and a button give the same input as the script', () => {
  const reply = { kind: 'chat_reply' as const, user: 'USR-04', task_id: 'TSK-1', text: 'I need the retry rules first: "how many?"' };
  const button = { kind: 'validation_result' as const, user: 'USR-03', task_id: 'TSK-1', result: 'accepted' as const, text: 'All five are covered.' };
  expect(toChatEvent(reply, at, 1).type).toBe('MESSAGE');
  expect(toChatEvent(button, at, 2).type).toBe('CARD_CLICKED');
  for (const input of [reply, button]) expect(fromChatEvent(JSON.parse(JSON.stringify(toChatEvent(input, at, 1))))).toEqual(input);
});
test('nobody can answer for somebody else, and strangers are refused', () => {
  const event = toChatEvent({ kind: 'task_acknowledged', user: 'USR-04', task_id: 'TSK-1', text: 'ok' }, at, 1);
  event.common!.parameters.user = '"USR-01"';
  event.common!.parameters.kind = '"validation_result"';
  expect(fromChatEvent(event)).toMatchObject({ user: 'USR-04', kind: 'task_acknowledged' });
  expect(() => fromChatEvent({ ...event, user: { ...event.user, email: 'x@example.com' } })).toThrow('not a team member');
});
test('a simulated run reads the starting documents, so a merged proposal cannot break it', async () => {
  const github = simulatedGitHub({} as Db);
  for (const { path } of Object.values(DOCUMENTS)) expect(await github.readFile(path)).toBe(readProjectFile(startingDocument(path)));
  expect(startingDocument(DOCUMENTS['PRD-ONB-001']!.path)).not.toBe(DOCUMENTS['PRD-ONB-001']!.path);
  expect(await github.readFile(DOCUMENTS['PRD-ONB-001']!.path)).toContain('The payment provider automatically retries a failed payment');
});
