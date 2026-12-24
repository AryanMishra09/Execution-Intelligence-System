import { fileURLToPath } from 'node:url';
import { reportPrompt } from '../agents/meeting-intelligence/agent.ts';
import { checkCitations, copiedInstructions, parseTranscript, reportProblems } from '../agents/meeting-intelligence/transcript.ts';
import { savedFirst } from '../integrations/ai/recorded.ts';
import type { Ai } from '../integrations/ports.ts';
import { readProjectFile } from '../integrations/simulated.ts';
import { askModel } from './ask-model.ts';
import { loadConfig } from './config.ts';
import { createAi } from './setup.ts';

/** The report of a meeting that is entirely in Hindi. It is kept outside the eight scored meetings, so their scores stay comparable. */
export async function hindiReport(ai: Ai) {
  const t = parseTranscript(readProjectFile('tests/fixtures/languages/hindi.txt'));
  const prompt = reportPrompt(t);
  const { output: report, attempts, model } = await askModel(ai, prompt, (r) => [...reportProblems(r, t), ...copiedInstructions(r, prompt.system)]);
  return { report: report as any, attempts, model, citations: checkCitations(report, t) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await hindiReport(savedFirst(createAi(loadConfig()))), null, 1));
