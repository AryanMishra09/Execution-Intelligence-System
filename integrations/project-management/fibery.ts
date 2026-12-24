import { randomUUID } from 'node:crypto';
import { request, type HttpOptions } from '../http.ts';
import type { Tasks } from '../ports.ts';

export const SPACE = 'Execution Intelligence';
export const TASK = `${SPACE}/Execution Task`;
export const STATUS_ENUM = `${SPACE}/Status_${TASK}`;
export const field = (name: string) => `${SPACE}/${name}`;
const DOCUMENT_SECRET = 'Collaboration~Documents/secret';
/** The documentation I read names no limit. Three requests a second is a careful choice. */
const MIN_GAP_MS = 350;

export type Fibery = { command<T = any>(command: string, args?: object): Promise<T>; writeDocument(secret: string, markdown: string): Promise<void> };

export function fiberyClient(host: string | undefined, token: string | undefined, options: Partial<HttpOptions> = {}): Fibery {
  if (!host || !token) throw new Error('Live tasks need FIBERY_HOST and FIBERY_API_TOKEN');
  const base = `https://${host.replace(/^https?:\/\//, '').replace(/\/$/, '')}/api`;
  let nextAt = 0;
  async function call(path: string, method: string, body: object) {
    const now = Date.now();
    const pause = Math.max(0, nextAt - now);
    nextAt = Math.max(now, nextAt) + MIN_GAP_MS;
    if (pause) await new Promise((r) => setTimeout(r, pause));
    return request(`${base}${path}`, { method, headers: { authorization: `Token ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) }, { service: 'Fibery', ...options });
  }
  return {
    async command(command, args) {
      const reply = await call('/commands', 'POST', args ? { command, args } : { command });
      const result = Array.isArray(reply) ? reply[0] : reply;
      // Fibery can refuse a command inside a successful HTTP response.
      if (!result?.success) throw new Error(`Fibery refused ${command}: ${result?.result?.name ?? 'unknown'} ${result?.result?.message ?? ''}`.trim().slice(0, 300));
      return result.result;
    },
    async writeDocument(secret, markdown) { await call(`/documents/${secret}?format=md`, 'PUT', { content: markdown }); },
  };
}

const bullets = (items: unknown) => (Array.isArray(items) ? items.map((i) => `- ${i}`).join('\n') : String(items));
/** The longer task fields go into the description, so a person can read the task as one page. */
function description(f: Record<string, any>): string | undefined {
  const parts: [string, unknown][] = [
    ['Problem', f.problem_statement], ['Intended outcome', f.intended_outcome], ['Scope', f.scope], ['Out of scope', f.out_of_scope], ['Acceptance criteria', f.acceptance_criteria],
    ['Expected work product', f.expected_work_product], ['Validation requirements', f.validation_requirements], ['Estimated effort', f.estimated_effort], ['Start date', f.start_date],
    ['Contributors', f.contributors], ['Dependencies', f.dependencies], ['Required inputs', f.required_inputs], ['Reference documents', f.reference_documents], ['Meetings', f.meetings],
    ['Decisions', f.decisions], ['Work products', f.work_products], ['Validation results', f.validation_results], ['Document changes', f.document_changes], ['Milestones', f.milestones], ['Notes', f.notes],
  ];
  const used = parts.filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length));
  return used.length ? used.map(([title, v]) => `## ${title}\n\n${bullets(v)}`).join('\n\n') : undefined;
}

/**
 * Live tasks. `run` separates scenario runs, because each run repeats the same synthetic meetings.
 * `nameOf` turns a user ID into a name that people recognise in Fibery.
 */
export function fiberyTasks(client: Fibery, run: string, nameOf: (userId: string) => string): Tasks {
  const refOf = (publicId: string) => `fibery-task-${publicId}`;
  let statuses: Promise<Map<string, string>> | undefined;
  const statusId = async (name: string) => {
    statuses ??= client.command('fibery.entity/query', { query: { 'q/from': STATUS_ENUM, 'q/select': ['fibery/id', 'enum/name'], 'q/limit': 50 } })
      .then((rows: any[]) => new Map(rows.map((r) => [r['enum/name'], r['fibery/id']])));
    const id = (await statuses).get(name);
    if (!id) throw new Error(`Fibery has no status "${name}". Run npm run setup:fibery`);
    return { 'fibery/id': id };
  };
  const query = async (name: string, value: string, select: unknown = ['fibery/id', 'fibery/public-id']) =>
    (await client.command<any[]>('fibery.entity/query', { query: { 'q/from': TASK, 'q/select': select, 'q/where': ['=', [name], '$value'], 'q/limit': 1 }, params: { $value: value } }))[0];
  const byRef = async (ref: string, select?: unknown) => {
    const row = await query('fibery/public-id', ref.replace('fibery-task-', ''), select);
    if (!row) throw new Error(`Fibery has no task ${ref}`);
    return row;
  };

  async function toEntity(f: Record<string, any>) {
    const e: Record<string, unknown> = {};
    const set = (name: string, value: unknown) => { if (value !== undefined) e[field(name)] = value; };
    set('Name', f.title);
    set('Meeting', f.meeting);
    set('Priority', f.priority);
    set('Category', f.category);
    set('Project', f.project);
    set('Blocked by', f.blocked_by);
    if (f.depends_on) set('Depends on', { 'fibery/id': (await byRef(f.depends_on))['fibery/id'] });
    if (f.status) set('Status', await statusId(f.status));
    if (f.owner) set('Owner', nameOf(f.owner));
    if (f.reviewer) set('Reviewer', nameOf(f.reviewer));
    if (f.due) set('Due', new Date(f.due).toISOString());
    return e;
  }

  return {
    async create(key, fields) {
      // The key is a unique field in Fibery. Even two simultaneous requests leave one task.
      const entity = { 'fibery/id': randomUUID(), [field('Idempotency Key')]: `${run}:${key}`, ...(await toEntity(fields)) };
      await client.command('fibery.entity.batch/create-or-update', { type: TASK, entities: [entity], 'conflict-field': field('Idempotency Key'), 'conflict-action': 'skip-create' });
      const created = await this.findByKey(key);
      if (!created) throw new Error('Fibery confirmed the task, but it cannot be found');
      return created;
    },
    async findByKey(key) {
      const row = await query(field('Idempotency Key'), `${run}:${key}`);
      return row && refOf(row['fibery/public-id']);
    },
    async update(ref, fields) {
      const row = await byRef(ref, { id: ['fibery/id'], secret: [field('Description'), DOCUMENT_SECRET] });
      const entity = await toEntity(fields);
      if (Object.keys(entity).length) await client.command('fibery.entity/update', { type: TASK, entity: { 'fibery/id': row.id, ...entity } });
      const text = description({ ...fields, ...(Array.isArray(fields.contributors) ? { contributors: fields.contributors.map((c) => nameOf(c as string)) } : {}) });
      if (text) await client.writeDocument(row.secret, text);
    },
    async read(ref) { const { status, owner, due } = await byRef(ref, { status: [field('Status'), 'enum/name'], owner: field('Owner'), due: field('Due') }); return { status, owner: owner ?? null, due: due ?? null }; },
  };
}
