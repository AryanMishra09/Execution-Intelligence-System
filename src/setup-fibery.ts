/**
 * Creates the task database in Fibery. It is safe to repeat: if the database exists, nothing changes.
 * It never touches other spaces or databases.
 */
import { randomUUID } from 'node:crypto';
import { field, fiberyClient, STATUS_ENUM, TASK } from '../integrations/project-management/fibery.ts';

const STATUSES = ['draft', 'assigned', 'acknowledged', 'in_progress', 'blocked', 'submitted', 'in_validation', 'accepted', 'closed'];
/** Fibery accepts a secured database only if our own fields are secured too. */
const text = (name: string, meta: object = {}) => ({ 'fibery/name': field(name), 'fibery/type': 'fibery/text', 'fibery/meta': { 'fibery/secured?': true, ...meta } });
const system = (name: string, type: string, meta: object) => ({ 'fibery/name': `fibery/${name}`, 'fibery/type': `fibery/${type}`, 'fibery/meta': { 'fibery/secured?': false, 'fibery/readonly?': true, ...meta } });

const client = fiberyClient(process.env.FIBERY_HOST, process.env.FIBERY_API_TOKEN);
const types = async () => (await client.command('fibery.schema/query'))['fibery/types'].map((t: any) => t['fibery/name']) as string[];

let existing = await types();
if (!existing.includes(TASK)) {
  await client.command('fibery.schema/batch', { commands: [
    { command: 'schema.type/create', args: {
      'fibery/name': TASK, 'fibery/meta': { 'fibery/domain?': true, 'fibery/secured?': true, 'ui/color': '#4A4A9C' },
      'fibery/fields': [
        text('Name', { 'ui/title?': true }),
        system('id', 'uuid', { 'fibery/id?': true }), system('public-id', 'text', { 'fibery/public-id?': true }),
        system('creation-date', 'date-time', { 'fibery/creation-date?': true, 'fibery/default-value': '$now' }),
        system('modification-date', 'date-time', { 'fibery/modification-date?': true, 'fibery/required?': true, 'fibery/default-value': '$now' }),
        text('Idempotency Key', { 'fibery/case-insensitive-text-unique?': true }),
        ...['Meeting', 'Project', 'Owner', 'Reviewer', 'Priority', 'Category', 'Blocked by'].map((n) => text(n)),
        { 'fibery/name': field('Due'), 'fibery/type': 'fibery/date-time', 'fibery/meta': { 'fibery/secured?': true } },
        { 'fibery/name': field('Description'), 'fibery/type': 'Collaboration~Documents/Document', 'fibery/meta': { 'fibery/entity-component?': true, 'fibery/secured?': true } },
      ],
    } },
    { command: 'fibery.app/install-mixins', args: { types: { [TASK]: ['fibery/rank-mixin'] } } },
  ] });
  console.log(`Created ${TASK}`);
}
existing = await types();
if (!existing.includes(STATUS_ENUM)) {
  await client.command('fibery.schema/batch', { commands: [
    { command: 'schema.enum/create', args: { 'fibery/name': STATUS_ENUM } },
    { command: 'schema.field/create', args: { 'fibery/holder-type': TASK, 'fibery/name': field('Status'), 'fibery/type': STATUS_ENUM, 'fibery/meta': { 'fibery/secured?': true } } },
  ] });
  console.log('Created the Status field');
}
const fields = (await client.command('fibery.schema/query'))['fibery/types'].find((t: any) => t['fibery/name'] === TASK)['fibery/fields'].map((f: any) => f['fibery/name']);
if (!fields.includes(field('Depends on'))) {
  const relation = randomUUID();
  await client.command('fibery.schema/batch', { commands: [
    { command: 'schema.field/create', args: { 'fibery/holder-type': TASK, 'fibery/name': field('Depends on'), 'fibery/type': TASK, 'fibery/meta': { 'fibery/relation': relation, 'fibery/secured?': true } } },
    { command: 'schema.field/create', args: { 'fibery/holder-type': TASK, 'fibery/name': field('Needed by'), 'fibery/type': TASK, 'fibery/meta': { 'fibery/relation': relation, 'fibery/collection?': true, 'fibery/secured?': true } } },
  ] });
  console.log('Created the dependency link between tasks');
}
const present = new Set((await client.command<any[]>('fibery.entity/query', { query: { 'q/from': STATUS_ENUM, 'q/select': ['enum/name'], 'q/limit': 50 } })).map((r) => r['enum/name']));
for (const [i, name] of STATUSES.entries()) {
  if (!present.has(name)) await client.command('fibery.entity/create', { type: STATUS_ENUM, entity: { 'fibery/id': randomUUID(), 'enum/name': name, 'fibery/rank': (i + 1) * 1000 } });
}
console.log(`Fibery is ready: ${TASK} with ${STATUSES.length} statuses`);
