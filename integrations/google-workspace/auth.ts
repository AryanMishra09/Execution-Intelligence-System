import { request, type HttpOptions } from '../http.ts';

export type GoogleKeys = { clientId?: string; clientSecret?: string; refreshToken?: string };
/** The smallest access that works: events in calendars, and only the Drive files this service created. */
export const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/drive.file'];

/** Exchanges the stored refresh token for a short access token and renews it one minute before it ends. */
export function googleAuth(keys: GoogleKeys, options: Partial<HttpOptions> = {}, now: () => number = Date.now) {
  const { clientId, clientSecret, refreshToken } = keys;
  if (!clientId || !clientSecret || !refreshToken) throw new Error('Live Google needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN. Run: npm run setup:google');
  let current: { token: Promise<string>; until: number } | undefined;
  const renew = async () => {
    const reply = await request('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }) }, { service: 'Google sign-in', ...options });
    current!.until = now() + (reply.expires_in - 60) * 1000;
    return reply.access_token as string;
  };
  return async (): Promise<string> => {
    if (!current || now() >= current.until) {
      current = { token: undefined as never, until: Infinity };
      current.token = renew().catch((error) => { current = undefined; throw error; });
    }
    return current.token;
  };
}
export type GoogleToken = ReturnType<typeof googleAuth>;
