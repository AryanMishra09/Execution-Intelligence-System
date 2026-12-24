import { readdirSync, readFileSync } from 'node:fs';
import type { Context } from '../../src/context.ts';
import { DOCUMENTS } from '../../src/organisation.ts';

export type Section = { document: string; path: string; section: string; text: string; score: number; state: 'approved source' | 'working document, not approved' };
const ROOT = new URL('../../', import.meta.url);
const COMMON = new Set('the a an and or of to in on for with is are be was that this it as at by from not no if its their they will must should can has have which when who what'.split(' '));
export const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !COMMON.has(w)).map((w) => w.replace(/(ies|ing|ed|es|s)$/, ''));

/** The headings of a Markdown text with what stands below each of them. */
const sectionsOf = (text: string) => [...text.matchAll(/^#{1,3} (.+)\n([\s\S]*?)(?=^#{1,3} |$(?![\s\S]))/gm)].map((m) => ({ section: m[1]!, text: m[2]!.trim() })).filter((s) => s.text);

/** Everything that is approved knowledge or a rule of work: the project documents in GitHub, the SOPs and the skills. */
async function library(ctx: Context): Promise<{ id: string; path: string; text: string }[]> {
  const project = await Promise.all(Object.entries(DOCUMENTS).map(async ([id, d]) => ({ id, path: d.path, text: await ctx.ports.github.readFile(d.path) })));
  const own = ['sops', 'skills'].flatMap((folder) => readdirSync(new URL(`${folder}/`, ROOT), { recursive: true, encoding: 'utf8' }).filter((f) => /(-sop|\.skill|governance)\.?m?d?/.test(f) && f.endsWith('.md')).map((f) => {
    const text = readFileSync(new URL(`${folder}/${f}`, ROOT), 'utf8');
    return { id: text.match(/SOP-[A-Z]+-\d+/)?.[0] ?? text.match(/^id: (.+)$/m)?.[1] ?? f.replace('.md', ''), path: `${folder}/${f}`, text };
  }));
  return [...project, ...own];
}

type Text = { id: string; path: string; text: string; state: Section['state'] };
/** Finds the sections that share the most words with the question. Rare words count more than words that stand everywhere. */
function best(texts: Text[], query: string, limit: number): Section[] {
  const all = texts.flatMap((d) => sectionsOf(d.text).map((s) => ({ document: d.id, path: d.path, state: d.state, ...s, words: new Set(words(`${s.section} ${s.text}`)) })));
  const wanted = [...new Set(words(query))];
  const weight = new Map(wanted.map((w) => [w, Math.log(1 + all.length / (1 + all.filter((s) => s.words.has(w)).length))]));
  return all.map(({ words: has, ...s }) => ({ ...s, score: Math.round(wanted.reduce((n, w) => n + (has.has(w) ? weight.get(w)! : 0), 0) * 10) / 10 }))
    .filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
const approved = async (ctx: Context): Promise<Text[]> => (await library(ctx)).map((d) => ({ ...d, state: 'approved source' }));

/** For people and tools: the approved sources and the working documents in Drive. Each result says which of the two it is. */
export async function searchDocuments(ctx: Context, query: string, limit = 5): Promise<Section[]> {
  const drive = await ctx.ports.drive.search([...new Set(words(query))]);
  return best([...(await approved(ctx)), ...drive.map((d): Text => ({ id: d.title, path: d.ref, text: d.text, state: 'working document, not approved' }))], query, limit);
}

/** Which of the project documents talk about this change, the best match first. */
export async function documentsAbout(ctx: Context, change: string): Promise<string[]> {
  return [...new Set(best(await approved(ctx), change, 40).map((s) => s.document).filter((d) => DOCUMENTS[d]))];
}

/** A report can say that a requirement changes without naming the document. The best match decides, if it is one of the documents of this kind. */
export async function documentFor(ctx: Context, change: string, prefix: string): Promise<string | undefined> {
  return best(await approved(ctx), change, 40).find((s) => s.document.startsWith(prefix))?.document;
}
