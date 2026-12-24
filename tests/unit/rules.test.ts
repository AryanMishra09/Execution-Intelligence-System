import { expect, test } from 'vitest';
import { firstCommonSlot } from '../../agents/communication/scheduling.ts';
import { editProblems, sectionOf } from '../../agents/documentation/agent.ts';
import { checkCitations, copiedInstructions, parseTranscript, reportProblems } from '../../agents/meeting-intelligence/transcript.ts';
import { missingFields } from '../../agents/project-management/agent.ts';
import { evaluateProgress } from '../../agents/project-management/progress.ts';
import { readProjectFile, transcriptFile } from '../../integrations/simulated.ts';
import { askModel } from '../../src/ask-model.ts';
import { ACTIONS } from '../../src/governance.ts';
import { loadPrompt } from '../../src/prompts.ts';
import { redact } from '../../src/redact.ts';
import { atIst, iso } from '../../src/time.ts';

const t = parseTranscript(readProjectFile(transcriptFile('MTG-002')));
const cite = (timestamp: string, speaker: string, quote: string) => ({ citations: [{ timestamp, speaker, quote }] });

test('the model does not see the header lines that describe the test', () => {
  expect(t.forModel).not.toMatch(/Transcript type|Source:/);
  expect(t.participants).toEqual(['Ananya Iyer', 'Rohan Desai', 'Karan Malhotra']);
});
test('citations: a changed quote and a wrong speaker are found separately', () => {
  const [right, wrongQuote, wrongSpeaker] = checkCitations([cite('00:03:06', 'Rohan Desai', "Good, that's decided."), cite('00:03:06', 'Rohan Desai', 'Five retries.'), cite('00:03:06', 'Ananya Iyer', "Good, that's decided.")], t);
  expect(right).toMatchObject({ quoteFound: true, speakerRight: true });
  expect(wrongQuote).toMatchObject({ quoteFound: false, speakerRight: true });
  expect(wrongSpeaker).toMatchObject({ quoteFound: true, speakerRight: false });
});
test('a report with an invented owner is rejected', () => {
  const report = { metadata: { meeting_id: 'MTG-002' }, decisions: [], documentation_impact: [], follow_up_meetings: [], action_items: [{ action: 'x', owner: 'Somebody Else', commitment: 'firm', ...cite('00:03:06', 'Rohan Desai', 'Good') }] };
  expect(reportProblems(report, t)).toEqual(['Action owner is not a team member: Somebody Else']);
});
test('the model gets one correction, then the step stops', async () => {
  const prompt = loadPrompt('reply-triage', { task: '', owner: '', status: '', dependencies: '', team_list: '', author: '', reply: '' });
  const asked: string[] = [];
  const ai = { complete: async (p: typeof prompt) => { asked.push(p.user); return { output: { acknowledges: 'yes' }, model: 'fake' }; } };
  await expect(askModel(ai, prompt)).rejects.toThrow(/failed its checks twice/);
  expect(asked).toHaveLength(2);
  expect(asked[1]).toContain('previous answer had these problems');
});
test('document edits must match exactly one place and cite a known decision', () => {
  const doc = '## 1. A\nsame\n## 2. B\nsame\nonly';
  const decisions = [{ id: 'D1', statement: '' }];
  expect(editProblems(doc, [{ find: 'only', replace: 'new', decision_ids: ['D1'] }], decisions)).toEqual([]);
  expect(editProblems(doc, [{ find: 'same', replace: 'new', decision_ids: ['D1'] }], decisions)).toHaveLength(1);
  expect(editProblems(doc, [{ find: 'absent', replace: 'new', decision_ids: ['D9'] }], decisions)).toHaveLength(2);
  expect(sectionOf(doc, 'only')).toBe('2. B');
});
test('overlapping edits and empty quotes are refused', () => {
  const edit = (find: string) => ({ find, replace: 'x', decision_ids: ['D1'] });
  expect(editProblems('one two three', [edit('one two'), edit('two three')], [{ id: 'D1', statement: '' }])).toEqual(['Two edits change the same text. Combine them into one edit.']);
  expect(checkCitations(cite('00:03:06', 'Rohan Desai', ' '), t)[0]!.quoteFound).toBe(false);
});
test('mandatory task fields depend on the category', () => {
  const base = { title: 'T', project: 'P', owner: 'USR-04', reviewer: 'USR-03', priority: 'normal' as const, due: '2027-01-05', intended_outcome: 'x', scope: 'x', acceptance_criteria: ['x'], expected_work_product: 'x' };
  expect(missingFields({ ...base, category: 'documentation', reference_documents: ['SPEC-PAY-001'] })).toEqual([]);
  expect(missingFields({ ...base, category: 'engineering' })).toEqual(['problem_statement', 'estimated_effort', 'dependencies', 'validation_requirements']);
  expect(missingFields({ ...base, category: 'documentation', acceptance_criteria: [], reference_documents: ['x'] })).toEqual(['acceptance_criteria']);
});
test('the first common slot respects busy times and moves to the next day when needed', async () => {
  const busy = async (_: string, date: string) => (date === '2027-01-04' ? [{ from: atIst(date, '12:00'), to: atIst(date, '18:45') }] : []);
  const slot = await firstCommonSlot(['USR-01'], 30, new Date('2027-01-04T11:40:00+05:30'), busy);
  expect(iso(slot!.from)).toBe('2027-01-05T10:00:00+05:30');
});
test('no agent can merge a document on its own', () => {
  expect(ACTIONS.merge_pull_request!.level).toBe(4);
});
test('text copied from the instructions is not accepted as a fact', () => {
  const rules = 'Give full names. Use another name only if no person is responsible.';
  expect(copiedInstructions({ needed_from: ['another name only if no person is responsible', 'Rohan Desai'] }, rules)).toHaveLength(1);
  expect(copiedInstructions({ needed_from: ['full names'], citations: [{ quote: 'another name only if no person is responsible' }] }, rules)).toEqual([]);
});
test('secrets are removed in the formats people paste, and normal speech stays', () => {
  for (const secret of ['{"password": "hunter22"}', 'api_key=abcdef123456', 'AKIAIOSFODNN7EXAMPLE', 'ya29.a0AfH6SMBxxxxxxxxxxxx', '4111 1111 1111 1111 12 27', 'the password is hunter22', 'DB_PASSWORD=hunter22', 'OPENAI_API_KEY=abc123def', 'client_secret=hunter', 'access_token: hunter22', 'the password is: hunter22', 'ref 12 4111 1111 1111 1111']) expect(redact(secret), secret).toContain('removed]');
  for (const text of ['The secret is that customers retry twice', 'Order 1234567890123', 'at 1, 5 and 15 minutes', 'API key: Ananya has to send it', 'Token: refresh flow finished']) expect(redact(text)).toBe(text);
  expect(redact(redact('password: hunter22 x'))).toBe(redact('password: hunter22 x'));
});
test('"finished" after "not finished" is news, and a feeling is not progress', () => {
  expect(evaluateProgress('The retry table is finished', ['The retry table is not finished yet, I have 2 rows left']).repeated).toBe(false);
  expect(evaluateProgress('Good progress so far', []).useful).toBe(false);
});
