import { HttpError, request, type HttpOptions } from '../http.ts';
import type { GitHub } from '../ports.ts';

export type Repo = { owner?: string; repo?: string; token?: string; base?: string };

/** Live GitHub. It can read, create a branch, commit to that branch and open a pull request. It cannot merge. */
export function github(repo: Repo, run: string, options: Partial<HttpOptions> = {}): GitHub {
  const { owner, repo: name, token, base = 'main' } = repo;
  if (!owner || !name || !token) throw new Error('Live GitHub needs GITHUB_TOKEN, GITHUB_OWNER and GITHUB_REPO');
  const call = (method: string, path: string, body?: object) => request(`https://api.github.com/repos/${owner}/${name}${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'execution-intelligence', 'content-type': 'application/json' },
  }, { service: 'GitHub', ...options });
  const filePath = (path: string) => `/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  const fileAt = (path: string, ref: string): Promise<{ content: string; sha: string }> => call('GET', `${filePath(path)}?ref=${encodeURIComponent(ref)}`);
  const decode = (content: string) => Buffer.from(content, 'base64').toString('utf8');
  /** The branch name comes from the key, so a repeated request finds the same branch and pull request. */
  const branchFor = (key: string) => `proposal/${run}/${key}`.toLowerCase().replace(/[^a-z0-9/_-]+/g, '-');
  const alreadyExists = (e: unknown) => e instanceof HttpError && e.status === 422;

  const pullsOf = (key: string): Promise<{ number: number; html_url: string; labels?: { name: string }[] }[]> => call('GET', `/pulls?state=all&head=${encodeURIComponent(`${owner}:${branchFor(key)}`)}`);

  const adapter: GitHub = {
    async readFile(path) { return decode((await fileAt(path, base)).content); },
    async readProposal(key, path) { return decode((await fileAt(path, branchFor(key))).content); },
    async findPullRequest(key, labels = []) {
      const [found] = await pullsOf(key);
      if (found && labels.some((l) => !found.labels?.some((x) => x.name === l))) await call('POST', `/issues/${found.number}/labels`, { labels });
      return found?.html_url;
    },
    async proposalState(key) {
      const [found] = await pullsOf(key);
      if (!found) throw new Error('GitHub has no pull request for this change');
      const pull = await call('GET', `/pulls/${found.number}`); // Only the single pull request names the person who merged it.
      return { state: pull.merged ? 'merged' : pull.state === 'closed' ? 'closed' : 'open', head: pull.head.sha, by: pull.merged_by?.login ?? null, byPerson: pull.merged_by?.type === 'User' };
    },
    async openPullRequest(key, pr) {
      const branch = branchFor(key);
      if (branch === base) throw new Error('A proposal can never be written to the base branch');
      const { object } = await call('GET', `/git/ref/heads/${base}`);
      try {
        await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: object.sha });
      } catch (error) {
        if (!alreadyExists(error)) throw error; // An earlier attempt created the branch. Continue from there.
      }
      const current = await fileAt(pr.path, branch);
      if (decode(current.content) !== pr.content) {
        await call('PUT', filePath(pr.path), { message: pr.title, content: Buffer.from(pr.content).toString('base64'), sha: current.sha, branch });
      }
      let pull: { number: number; html_url: string } | undefined;
      try {
        pull = await call('POST', '/pulls', { title: pr.title, body: pr.body, head: branch, base });
      } catch (error) {
        pull = alreadyExists(error) ? (await pullsOf(key))[0] : undefined;
        if (!pull) throw error;
      }
      // Also for a pull request from an earlier attempt, which may have stopped before its labels were set.
      await call('POST', `/issues/${pull!.number}/labels`, { labels: pr.labels });
      return pull!.html_url;
    },
  };
  return adapter;
}

/**
 * A copy of the main branch for one demonstration run. A person can really merge into it, and the documents in main stay
 * as they are, so the demonstration can be repeated.
 */
export async function createDemoBranch(repo: Repo, run: string): Promise<string> {
  const { owner, repo: name, token, base = 'main' } = repo;
  if (!owner || !name || !token) throw new Error('Live GitHub needs GITHUB_TOKEN, GITHUB_OWNER and GITHUB_REPO');
  const call = (method: string, path: string, body?: object) => request(`https://api.github.com/repos/${owner}/${name}${path}`, { method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'execution-intelligence', 'content-type': 'application/json' } }, { service: 'GitHub' });
  const { object } = await call('GET', `/git/ref/heads/${encodeURIComponent(base)}`);
  await call('POST', '/git/refs', { ref: `refs/heads/demo/${run}`, sha: object.sha });
  return `demo/${run}`;
}
