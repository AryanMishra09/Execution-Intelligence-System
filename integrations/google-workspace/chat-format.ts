import type { Input } from '../../agents/orchestration/orchestrator.ts';
import { organisation, userById } from '../../src/organisation.ts';
import { iso } from '../../src/time.ts';
import { InputRefused } from '../../src/validate.ts';

/**
 * What a person does in Google Chat, in the form of a Google Chat interaction event: a written message (MESSAGE) or a button
 * on a card (CARD_CLICKED). A live connection would receive the same events at a web address.
 */
export type ChatEvent = {
  type: 'MESSAGE' | 'CARD_CLICKED'; eventTime: string; space: { name: string; type: 'DM' };
  user: { name: string; displayName: string; email: string; type: 'HUMAN' };
  message: { name: string; text: string; thread: { name: string; threadKey: string } };
  common?: { invokedFunction: string; parameters: Record<string, string> };
};
type FromPerson = Extract<Input, { user: string }>;

export function toChatEvent(input: FromPerson, at: Date, number: number): ChatEvent {
  const person = userById(input.user);
  const { kind, user: _, ...rest } = input;
  const space = `spaces/synthetic-dm-${person.id.toLowerCase()}`;
  const threadKey = 'task_id' in input ? input.task_id : 'meeting_id' in input ? input.meeting_id : 'general';
  const happened = { eventTime: iso(at), space: { name: space, type: 'DM' as const }, user: { name: `users/synthetic-${person.id.toLowerCase()}`, displayName: person.name, email: person.email, type: 'HUMAN' as const }, message: { name: `${space}/messages/${number}`, text: 'text' in input ? input.text : 'happened' in input ? input.happened : '', thread: { name: `${space}/threads/${threadKey}`, threadKey } } };
  if (kind === 'chat_reply') return { type: 'MESSAGE', ...happened };
  // Google sends only text as parameter values.
  return { type: 'CARD_CLICKED', ...happened, common: { invokedFunction: kind, parameters: Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => [k, JSON.stringify(v)])) } };
}

/** The person is always the one who Google says wrote the message. A name inside the parameters is not believed. */
export function fromChatEvent(e: ChatEvent): Input {
  const person = organisation.users.find((u) => u.email === e.user.email);
  if (!person) throw new InputRefused('This person is not a team member');
  if (e.type === 'MESSAGE') return { kind: 'chat_reply', user: person.id, task_id: e.message.thread.threadKey, text: e.message.text };
  if (!e.common) throw new InputRefused('This event has no action');
  const values = Object.fromEntries(Object.entries(e.common.parameters).map(([k, v]) => [k, JSON.parse(v)]));
  return { ...values, kind: e.common.invokedFunction, user: person.id } as Input;
}
