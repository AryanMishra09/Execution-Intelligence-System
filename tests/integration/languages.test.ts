import { expect, test } from 'vitest';
import { recordedAi } from '../../integrations/ai/recorded.ts';
import { hindiReport } from '../../src/evaluate-hindi.ts';

test('a meeting entirely in Hindi gives a report whose quotes are all in the transcript', async () => {
  const { report, attempts, citations } = await hindiReport(recordedAi);
  expect(attempts).toBe(1);
  expect(citations).toHaveLength(35);
  expect(citations.filter((c) => !c.quoteFound || !c.speakerRight)).toEqual([]);
  expect(report.decisions).toHaveLength(1);
  expect(new Set(report.action_items.map((a: { commitment: string }) => a.commitment))).toEqual(new Set(['firm', 'tentative', 'unassigned']));
});
