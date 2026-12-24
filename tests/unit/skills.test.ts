import { expect, test } from 'vitest';
import { followUpQuestions, type Feedback } from '../../agents/observability/feedback.ts';
import { HANDOFF_PARTS, missingParts } from '../../agents/project-management/handoff.ts';
import { evaluateProgress } from '../../agents/project-management/progress.ts';
import { TOOLS } from '../../integrations/mcp/registry.ts';
import { redact } from '../../src/redact.ts';
import { readSkill, SKILLS, skillsBehind } from '../../src/skills.ts';

const ELEMENTS = ['Purpose', 'Input requirements', 'Output schema', 'Execution instructions', 'Required context', 'Tool dependencies', 'Decision rules', 'Error handling', 'Validation criteria', 'Human approval requirements', 'Test cases'];
test('all 18 skills have a version, eleven filled elements and an existing tool', () => {
  expect(SKILLS.size).toBe(18);
  for (const skill of SKILLS.values()) {
    const parts = [...readSkill(skill).matchAll(/^## \d+\. (.+)\n\n([\s\S]+?)(?=\n\n## |\n*$(?![\s\S]))/gm)];
    expect(parts.map((p) => p[1]), skill.id).toEqual(ELEMENTS);
    for (const p of parts) expect(p[2]!.trim().length, `${skill.id}: ${p[1]}`).toBeGreaterThan(3);
    expect(skill.version).toMatch(/^\d+\.\d+\.\d+$/);
    if (skill.tool) expect(TOOLS.map((t) => t.name)).toContain(skill.tool);
    if (skill.built) expect(skill.tool, skill.id).not.toBeNull();
  }
  expect(skillsBehind('report_generated')).toMatch(/^transcript-to-report@\d/);
});
test('the five empty updates in the brief are returned, and a specific one is accepted', () => {
  for (const u of ['Work is in progress', 'Research is ongoing', 'Development is being done', 'Almost complete', 'Will finish soon']) {
    const r = evaluateProgress(u, []);
    expect(r.useful, u).toBe(false);
    expect(r.ask, u).toHaveLength(3);
  }
  const good = 'The retry table is drafted in SPEC-PAY-001, Section 6. The intervals still need a review. I will submit it today at 18:00. No blocker.';
  expect(evaluateProgress(good, [])).toEqual({ useful: true, repeated: false, ask: [] });
  expect(evaluateProgress('Almost complete. The table is in SPEC-PAY-001, the review is still open.', []).useful).toBe(true);
});
test('a repeated update is found, and a new number makes it new', () => {
  const old = 'I drafted 3 of the 5 sections in the branch';
  expect(evaluateProgress('I drafted 3 of the 5 sections in the branch.', [old]).repeated).toBe(true);
  expect(evaluateProgress('I drafted 4 of the 5 sections in the branch.', [old]).useful).toBe(true);
});
test('feedback: praise alone needs questions, and the specific example in the brief needs none', () => {
  const base: Feedback = { provided_by: 'USR-02', capability: 'transcript-to-report', goal: 'g', expected: 'e', happened: 'It works very well', worked_well: 'all', did_not_work: null, difficult: null, manual_intervention: null, missing: null, frequency: null, impact: null, suggestion: null, evidence: null };
  expect(followUpQuestions(base)).toHaveLength(3);
  expect(followUpQuestions({ ...base, did_not_work: 'Two commitments had the wrong owner', evidence: 'MTG-002 report', impact: 'I corrected the report by hand' })).toEqual([]);
});
test('a handoff needs all eight parts', () => {
  expect(HANDOFF_PARTS).toHaveLength(8);
  expect(missingParts({ done: 'x', links: ' ' })).toHaveLength(7);
});
test('credentials and card numbers are removed, and ordinary numbers stay', () => {
  const key = `sk-${'a1B2'.repeat(6)}`;
  expect(redact(`the key is ${key} ok`)).toBe('the key is [credential removed] ok');
  expect(redact('password: hunter22 and card 4111 1111 1111 1111')).toBe('password: [credential removed] and card [card number removed]');
  expect(redact('order 1234 5678 9012 3456, retries at 1, 5 and 15 minutes')).toContain('1234 5678 9012 3456');
  expect(redact('the password reset is broken')).toBe('the password reset is broken');
});
