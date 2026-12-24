export class HttpError extends Error {
  readonly status: number;
  constructor(service: string, status: number, reason: string) {
    super(`${service} returned ${status}: ${reason}`);
    this.status = status;
  }
}

export type HttpOptions = { service: string; timeoutMs?: number; tries?: number; sleep?: (ms: number) => Promise<unknown> };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A limit is a 429, or the 403 that GitHub sends when the quota is used up. */
const limited = (r: Response) => r.status === 429 || (r.status === 403 && (r.headers.has('retry-after') || r.headers.get('x-ratelimit-remaining') === '0'));

/**
 * One request with a time limit. When the service asks to slow down, or fails on its side, it waits as
 * long as the service says, or doubles the wait each time. Callers must make repeated requests safe.
 */
export async function request(url: string, init: RequestInit, o: HttpOptions): Promise<any> {
  const { service, timeoutMs = 30_000, tries = 4, sleep = wait } = o;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if ((limited(response) || response.status >= 500) && attempt < tries) {
      const asked = Number(response.headers.get('retry-after'));
      await sleep(asked > 0 ? asked * 1000 : 1000 * 2 ** (attempt - 1));
      continue;
    }
    const text = await response.text();
    let body: any;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    const reason = [body?.error?.code, body?.error, body?.message, body, response.statusText].find((r) => (typeof r === 'string' && r) || typeof r === 'number') ?? 'no reason given';
    if (!response.ok) throw new HttpError(service, response.status, String(reason).slice(0, 200));
    return body;
  }
}
