import { randomUUID } from 'node:crypto';
import { request, type HttpOptions } from '../http.ts';
import type { Drive } from '../ports.ts';
import type { GoogleToken } from './auth.ts';

/** Live Google Drive. It creates working documents and can see only files that it created itself. */
export function googleDrive(token: GoogleToken, folderId: string | undefined, run: string, options: Partial<HttpOptions> = {}): Drive {
  const call = async (method: string, url: string, body?: string, type = 'application/json', tries?: number) => request(url, { method, body, headers: { authorization: `Bearer ${await token()}`, 'content-type': type } }, { service: 'Google Drive', ...options, ...(tries ? { tries } : {}) });
  const link = (id: string) => `https://docs.google.com/document/d/${id}`;
  return {
    async findDocument(key) {
      const q = `appProperties has { key='key' and value='${`${run}:${key}`.replaceAll("'", '')}' } and trashed = false`;
      const reply = await call('GET', `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q, fields: 'files(id)' })}`);
      return reply.files[0] ? link(reply.files[0].id) : undefined;
    },
    async saveDocument(key, title, markdown) {
      const boundary = randomUUID();
      const metadata = { name: title, mimeType: 'application/vnd.google-apps.document', appProperties: { key: `${run}:${key}` }, ...(folderId ? { parents: [folderId] } : {}) };
      const body = [`--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata), `--${boundary}`, 'Content-Type: text/markdown; charset=UTF-8', '', markdown, `--${boundary}--`, ''].join('\r\n');
      return link((await call('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', body, `multipart/related; boundary=${boundary}`, 1)).id); // One attempt. The job tries again and looks for the document first.
    },
    async search(words) {
      if (!words.length) return [];
      const any = words.slice(0, 8).map((w) => `fullText contains '${w.replace(/[\\']/g, '')}'`).join(' or ');
      const reply = await call('GET', `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q: `(${any}) and mimeType = 'application/vnd.google-apps.document' and trashed = false`, fields: 'files(id,name,appProperties)', pageSize: '100' })}`);
      const own = (reply.files as { id: string; name: string; appProperties?: { key?: string } }[]).filter((f) => f.appProperties?.key?.startsWith(`${run}:`)).slice(0, 10);
      return Promise.all(own.map(async (f) => ({ ref: link(f.id), title: f.name, text: String(await call('GET', `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/markdown`)) })));
    },
  };
}
