import type { Ai, AiResult } from '../integrations/ports.ts';
import { PermanentError } from './jobs.ts';
import type { Prompt } from './prompts.ts';
import { validator } from './validate.ts';

/** Asks the model, checks the answer, and allows one more attempt that includes the problems found. */
export async function askModel(ai: Ai, prompt: Prompt, findProblems: (output: any) => string[] = () => []): Promise<AiResult & { attempts: number }> {
  const checkSchema = validator(prompt.schema);
  let user = prompt.user;
  for (let attempts = 1; ; attempts++) {
    const result = await ai.complete({ ...prompt, user });
    const schemaProblems = checkSchema(result.output);
    const problems = schemaProblems.length ? schemaProblems : findProblems(result.output);
    if (!problems.length) return { ...result, attempts };
    if (attempts === 2) throw new PermanentError(`${prompt.ref} failed its checks twice: ${problems.join('; ')}`);
    user = `${prompt.user}\n\nYour previous answer had these problems. Answer again in full and correct them:\n${problems.map((p) => `- ${p}`).join('\n')}`;
  }
}
