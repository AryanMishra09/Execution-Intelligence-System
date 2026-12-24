import type { Prompt } from '../src/prompts.ts';

/** The interfaces that live and simulated integrations share. Agents see only these. */
export type AiResult = { output: any; model: string };
export interface Ai { complete(prompt: Prompt): Promise<AiResult> }

export class TranscriptNotReady extends Error {}
export type Caption = { timestamp: string; speaker: string; text: string };
export interface Meet {
  fetchTranscript(meetingId: string): Promise<{ content: string; sourceRef: string }>;
  /** What has been said until this moment in a meeting that is still running. Nothing is returned without consent. */
  captions(meetingId: string, until: Date): Promise<{ lines: Caption[]; people: string[]; ended: boolean }>;
  /** Writes one message into the meeting itself, where everybody sees it. */
  post(key: string, meetingId: string, text: string): Promise<string>;
}

export interface Chat { send(key: string, toEmail: string, text: string): Promise<string> }

export type Busy = { from: Date; to: Date };
export interface Calendar {
  busy(userId: string, date: string): Promise<Busy[]>;
  createEvent(key: string, event: { title: string; from: Date; to: Date; attendees: string[]; description: string }): Promise<string>;
  findEvent(key: string): Promise<string | undefined>;
  /** Cancelling an event that is already gone is not an error. */
  cancelEvent(ref: string): Promise<void>;
}

export interface Tasks {
  create(key: string, fields: Record<string, unknown>): Promise<string>;
  findByKey(key: string): Promise<string | undefined>;
  update(ref: string, fields: Record<string, unknown>): Promise<void>;
  /** The platform owns the status, the owner and the due date. The service only keeps a copy. The owner is a name, as people see it there. */
  read(ref: string): Promise<{ status: string; owner: string | null; due: string | null }>;
}

export type PullRequest = { title: string; body: string; path: string; content: string; labels: string[] };
/** `head` names the exact text of the proposal. `by` is a GitHub name, or a user ID in a simulated run. */
export type ProposalState = { state: 'open' | 'closed' | 'merged'; head: string; by: string | null; byPerson: boolean };
/** There is no merge operation here on purpose. Only a person can merge. */
export interface GitHub {
  readFile(path: string): Promise<string>;
  openPullRequest(key: string, pr: PullRequest): Promise<string>;
  /** With labels, a pull request that lost them after a failure gets them. */
  findPullRequest(key: string, labels?: string[]): Promise<string | undefined>;
  /** The document as it would look after the pull request. */
  readProposal(key: string, path: string): Promise<string>;
  proposalState(key: string): Promise<ProposalState>;
}

/** Working documents. The approved version of a document is in GitHub, never here. */
export interface Drive {
  saveDocument(key: string, title: string, markdown: string): Promise<string>;
  findDocument(key: string): Promise<string | undefined>;
  /** Working documents of this run that contain one of the words, with their text. */
  search(words: string[]): Promise<{ ref: string; title: string; text: string }[]>;
}

export type Ports = { ai: Ai; meet: Meet; drive: Drive; chat: Chat; calendar: Calendar; tasks: Tasks; github: GitHub };
