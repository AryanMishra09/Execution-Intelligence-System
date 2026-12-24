import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Prompt } from '../../src/prompts.ts';
import type { Ai } from '../ports.ts';

const FOLDER = new URL('../../tests/fixtures/recordings/', import.meta.url);

/** The name depends on the whole request, so a changed prompt can never replay an old answer. */
function fileFor(prompt: Prompt): URL {
  const hash = createHash('sha256').update(JSON.stringify([prompt.system, prompt.user, prompt.schema])).digest('hex').slice(0, 16);
  return new URL(`${prompt.id}/${prompt.version}-${hash}.json`, FOLDER);
}

/** Simulated mode: replays an answer that a real model gave earlier to exactly this request. */
export const recordedAi: Ai = {
  async complete(prompt) {
    const file = fileFor(prompt);
    if (!existsSync(file)) throw new Error(`No recorded answer for ${prompt.ref}. Run the same command once with AI_MODE=live to record it.`);
    const { output, model } = JSON.parse(readFileSync(file, 'utf8'));
    return { output, model };
  },
};

/** Asks the model only for answers that are not saved yet. Used to record a new prompt version without changing the rest. */
export const savedFirst = (ai: Ai): Ai => ({ complete: async (prompt) => (existsSync(fileFor(prompt)) ? recordedAi : ai).complete(prompt) });

/**
 * Live mode: calls the model and keeps the answer for later simulated runs. A saved answer is never replaced,
 * because published scores and the simulated demonstration depend on it.
 */
export function recording(ai: Ai): Ai {
  return {
    async complete(prompt) {
      const result = await ai.complete(prompt);
      const file = fileFor(prompt);
      mkdirSync(new URL('.', file), { recursive: true });
      if (!existsSync(file)) writeFileSync(file, JSON.stringify({ prompt: prompt.ref, model: result.model, recorded_at: new Date().toISOString(), output: result.output }, null, 2) + '\n');
      return result;
    },
  };
}
