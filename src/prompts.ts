import { readFileSync } from 'node:fs';

const FILES = {
  'transcript-report': { version: '1.1.0', schema: 'report.schema.json' },
  'document-change': { version: '1.3.0', schema: 'change.schema.json' },
  'meeting-classification': { version: '1.0.0', schema: 'classification.schema.json' },
  'live-context': { version: '1.0.0', schema: 'context.schema.json' },
  'document-comparison': { version: '1.0.0', schema: 'comparison.schema.json' },
  'reply-triage': { version: '1.0.0', schema: 'triage.schema.json' },
} as const;
export type PromptId = keyof typeof FILES;
/** The version that is used when nobody has released another one. */
export const defaultVersion = (id: PromptId): string => FILES[id].version;
export type Prompt = { id: PromptId; version: string; ref: string; system: string; user: string; schema: Record<string, unknown> };

/** The prompt file is the source: the two text blocks in it are what the model receives. */
export function loadPrompt(id: PromptId, values: Record<string, string>, version: string = FILES[id].version): Prompt {
  const { schema } = FILES[id];
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`"${version}" is not a prompt version`);
  const read = (name: string) => readFileSync(new URL(`../prompts/${id}/${name}`, import.meta.url), 'utf8');
  const blocks = [...read(`v${version}.md`).matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]!);
  if (blocks.length !== 2) throw new Error(`Prompt ${id} must have a system and a user block`);
  const user = blocks[1]!.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    if (values[name] === undefined) throw new Error(`Prompt ${id} needs a value for ${name}`);
    return values[name];
  });
  return { id, version, ref: `${id}@${version}`, system: blocks[0]!, user, schema: JSON.parse(read(schema)) };
}
