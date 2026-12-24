import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { googleAuth, SCOPES } from '../integrations/google-workspace/auth.ts';
import { googleCalendar } from '../integrations/google-workspace/calendar.ts';
import { request } from '../integrations/http.ts';
import { atIst } from './time.ts';

/** One browser sign-in. The refresh token goes straight into .env and is never printed. Then the test calendar is prepared. */
const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = process.env;
const ENV = new URL('../.env', import.meta.url);

function saveToEnv(name: string, value: string): void {
  const lines = readFileSync(ENV, 'utf8').split('\n');
  const i = lines.findIndex((l) => l.startsWith(`${name}=`));
  if (i < 0) lines.push(`${name}=${value}`); else lines[i] = `${name}=${value}`;
  writeFileSync(ENV, lines.join('\n'), { mode: 0o600 });
  process.env[name] = value;
}

async function signIn(): Promise<string> {
  const state = randomBytes(16).toString('hex');
  const verifier = randomBytes(48).toString('base64url');
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/') return void res.writeHead(404).end();
    // An answer with another state did not come from the page this script opened.
    if (url.searchParams.get('state') !== state) return void res.writeHead(400).end('This answer does not belong to the current sign-in.');
    res.end('Finished. You can close this page and return to the terminal.');
    const code = url.searchParams.get('code');
    if (code) resolve(code); else reject(new Error(`Google refused: ${url.searchParams.get('error')}`));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const redirect = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const query = new URLSearchParams({ client_id: clientId!, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
  console.log(`Open this address in your browser and sign in with the test account:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?${query}\n`);
  try {
    const code = await promise;
    const reply = await request('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect }) }, { service: 'Google sign-in' });
    if (!reply.refresh_token) throw new Error('Google sent no refresh token');
    return reply.refresh_token;
  } finally { server.closeAllConnections(); server.close(); }
}

if (!clientId || !clientSecret) {
  console.error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing in .env');
  process.exitCode = 1;
} else {
  if (!process.env.GOOGLE_REFRESH_TOKEN) { saveToEnv('GOOGLE_REFRESH_TOKEN', await signIn()); console.log('Signed in. The refresh token is saved in .env.'); }
  const token = googleAuth({ clientId, clientSecret, refreshToken: process.env.GOOGLE_REFRESH_TOKEN });
  if (!process.env.GOOGLE_CALENDAR_ID) console.log('Next: create a calendar named "Execution Intelligence Test", copy its calendar ID into GOOGLE_CALENDAR_ID in .env, and run this again.');
  else {
    const { calendars } = JSON.parse(readFileSync(new URL('../tests/fixtures/scenarios/scenario-a.json', import.meta.url), 'utf8'));
    const calendar = googleCalendar(token, process.env.GOOGLE_CALENDAR_ID, 'setup');
    for (const [user, slots] of Object.entries(calendars.busy as Record<string, [string, string][]>)) for (const [from, to] of slots) await calendar.addBusy(user, atIst(calendars.date, from), atIst(calendars.date, to));
    console.log(`The test calendar has the busy times of Scenario A on ${calendars.date}. Set CALENDAR_MODE=live and DRIVE_MODE=live to use it.`);
  }
}
