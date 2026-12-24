/** One read-only call to each service whose credentials are in .env. Prints results, never credentials. */
const env = process.env;
const TIMEOUT_MS = 20_000;

async function check(name: string, needs: string[], call: () => Promise<string>): Promise<void> {
  const missing = needs.filter((n) => !env[n]);
  if (missing.length) return console.log(`${name.padEnd(8)} NOT TESTED  missing ${missing.join(', ')}`);
  try {
    console.log(`${name.padEnd(8)} OK          ${await call()}`);
  } catch (error) {
    console.log(`${name.padEnd(8)} FAILED      ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}

async function json(url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return response.json();
}

await Promise.all([
  check('OpenAI', ['OPENAI_API_KEY'], async () => `${(await json('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` } })).data.length} models available`),
  check('GitHub', ['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO'], async () => {
    const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}`;
    const headers = { authorization: `Bearer ${env.GITHUB_TOKEN}`, 'user-agent': 'connection-check' };
    const repo = await json(url, { headers });
    const branch = await json(`${url}/branches/${repo.default_branch}`, { headers });
    return `repository readable, private: ${repo.private}, ${repo.default_branch} protected: ${branch.protected}`;
  }),
  check('Fibery', ['FIBERY_HOST', 'FIBERY_API_TOKEN'], async () => {
    const host = env.FIBERY_HOST!.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const [reply] = await json(`https://${host}/api/commands`, { method: 'POST', headers: { authorization: `Token ${env.FIBERY_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify([{ command: 'fibery.schema/query' }]) });
    if (!reply.success) throw new Error('the schema query was refused');
    return 'schema readable through the HTTP API';
  }),
  check('Google', ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'], async () => {
    const reply = await json('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, refresh_token: env.GOOGLE_REFRESH_TOKEN!, grant_type: 'refresh_token' }) });
    const headers = { authorization: `Bearer ${reply.access_token}` };
    const events = env.GOOGLE_CALENDAR_ID ? `calendar readable (${(await json(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env.GOOGLE_CALENDAR_ID)}/events?maxResults=50`, { headers })).items.length} events)` : 'no calendar chosen';
    const files = `Drive readable (${(await json('https://www.googleapis.com/drive/v3/files?pageSize=50', { headers })).files.length} own files)`;
    return `access token received, ${events}, ${files}`;
  }),
  check('MCP', ['MCP_TOKEN'], async () => {
    const reply = await fetch(`http://127.0.0.1:${env.PORT || 3000}/mcp`, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { authorization: `Bearer ${env.MCP_TOKEN}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }).catch(() => { throw new Error('the service is not running. Start it with: docker compose up -d'); });
    if (!reply.ok) throw new Error(`status ${reply.status}`);
    return `${(await reply.text()).match(/"inputSchema"/g)?.length ?? 0} tools offered by the running service`;
  }),
]);
console.log('Chat     SIMULATED   no Workspace account, so there is nothing to call');
console.log('Meet     SIMULATED   no Workspace account, so there is nothing to call');
