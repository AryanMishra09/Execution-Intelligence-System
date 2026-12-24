import { request } from './http.ts';
import type { GoogleToken } from './google-workspace/auth.ts';
import type { Repo } from './github/github.ts';
import { field, TASK, type Fibery } from './project-management/fibery.ts';

/** One record that a scenario run left in a connected service. */
export type Leftover = { system: string; name: string; remove: () => Promise<unknown> };

/** Every record carries the name of its run. Anything without such a name belongs to a person or to the setup, and stays. */
export const isRun = (text: unknown): boolean => typeof text === 'string' && /^run_[a-z]_\d{14,20}(?=[:/]|$)/.test(text);

export async function fiberyLeftovers(client: Fibery): Promise<Leftover[]> {
  const rows = await client.command<any[]>('fibery.entity/query', { query: { 'q/from': TASK, 'q/select': { id: ['fibery/id'], number: ['fibery/public-id'], name: [field('Name')], key: [field('Idempotency Key')] }, 'q/limit': 1000 } });
  return rows.filter((r) => isRun(r.key)).map((r) => ({ system: 'Fibery task', name: `${r.number}: ${r.name}`, remove: () => client.command('fibery.entity/delete', { type: TASK, entity: { 'fibery/id': r.id } }) }));
}

/** Reads every page of a Google list. */
async function pages(token: GoogleToken, url: string, query: Record<string, string>, field: string): Promise<any[]> {
  const all: any[] = [];
  for (let next: string | undefined = ''; next !== undefined;) {
    const reply: any = await request(`${url}?${new URLSearchParams({ ...query, ...(next ? { pageToken: next } : {}) })}`, { headers: { authorization: `Bearer ${await token()}` } }, { service: 'Google' });
    all.push(...(reply[field] ?? []));
    next = reply.nextPageToken;
  }
  return all;
}
const removeAt = (token: GoogleToken, url: string) => async () => request(url, { method: 'DELETE', headers: { authorization: `Bearer ${await token()}` } }, { service: 'Google' });

/** The busy times from `npm run setup:google` have no run, so they stay. Scenario A needs them. */
export async function calendarLeftovers(token: GoogleToken, calendarId: string): Promise<Leftover[]> {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const events = await pages(token, base, { maxResults: '250' }, 'items');
  return events.filter((e) => e.status !== 'cancelled' && isRun(e.extendedProperties?.private?.run)).map((e) => ({ system: 'Calendar event', name: `${e.summary}, ${e.start?.dateTime ?? e.start?.date}`, remove: removeAt(token, `${base}/${e.id}?sendUpdates=none`) }));
}

/** The access of this service covers only files that it created itself. */
export async function driveLeftovers(token: GoogleToken): Promise<Leftover[]> {
  const base = 'https://www.googleapis.com/drive/v3/files';
  const files = await pages(token, base, { q: 'trashed = false', fields: 'nextPageToken,files(id,name,appProperties)', pageSize: '1000' }, 'files');
  return files.filter((f) => isRun(f.appProperties?.key)).map((f) => ({ system: 'Drive document', name: f.name, remove: removeAt(token, `${base}/${f.id}`) }));
}

/** Deleting the branch closes its pull request. GitHub keeps the closed pull request in the history, and nobody can delete it. */
export async function githubLeftovers({ owner, repo, token }: Repo): Promise<Leftover[]> {
  const call = (method: string, path: string) => request(`https://api.github.com/repos/${owner}/${repo}${path}`, { method, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'execution-intelligence' } }, { service: 'GitHub' });
  const found: Leftover[] = [];
  for (const folder of ['proposal', 'demo']) {
    for (const { ref } of (await call('GET', `/git/matching-refs/heads/${folder}/`)) as { ref: string }[]) {
      const branch = ref.replace('refs/heads/', '');
      if (isRun(branch.slice(folder.length + 1))) found.push({ system: 'GitHub branch', name: branch, remove: () => call('DELETE', `/git/refs/heads/${branch}`) });
    }
  }
  return found;
}
