import { request } from '../http.ts';
import type { Ai } from '../ports.ts';

export function openAi(apiKey: string | undefined, model: string): Ai {
  if (!apiKey) throw new Error('AI_MODE=live needs OPENAI_API_KEY');
  return {
    async complete(prompt) {
      const { $schema: _, ...schema } = prompt.schema;
      const reply = await request('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }],
          response_format: { type: 'json_schema', json_schema: { name: prompt.id.replaceAll('-', '_'), strict: true, schema } },
        }),
      }, { service: 'OpenAI', timeoutMs: 180_000 });
      const choice = reply.choices[0];
      if (choice.message.refusal) throw new Error('The model refused the request');
      if (choice.finish_reason !== 'stop') throw new Error(`The answer is incomplete: ${choice.finish_reason}`);
      return { output: JSON.parse(choice.message.content), model: reply.model };
    },
  };
}
