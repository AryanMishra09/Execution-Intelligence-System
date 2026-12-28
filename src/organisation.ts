import { readFileSync } from 'node:fs';
import { InputRefused } from './validate.ts';

export type User = { id: string; name: string; role: string; responsibility: string; email: string };
type Organisation = {
  organisation: { id: string; name: string }; team: { id: string; name: string }; project: { id: string; name: string };
  working_hours: { start: string; end: string; days: string[]; holidays?: string[] }; users: User[]; document_owners: Record<string, string>;
};

export const organisation: Organisation = JSON.parse(readFileSync(new URL('../tests/fixtures/organisation.json', import.meta.url), 'utf8'));

export const DOCUMENTS: Record<string, { title: string; scope: string; path: string }> = {
  'PRD-ONB-001': { title: 'Customer Onboarding: Product Requirements', scope: 'what the customer can do during onboarding: details, document upload, first payment, confirmation', path: 'sample-project/customer-onboarding/onboarding-prd.md' },
  'SPEC-PAY-001': { title: 'Payment Integration: Technical Specification', scope: 'how the backend takes the first payment through SamplePay', path: 'sample-project/customer-onboarding/payment-integration-spec.md' },
  'SOP-REL-001': { title: 'Release Approval SOP', scope: 'who checks and approves a release', path: 'sample-project/customer-onboarding/release-approval-sop.md' },
};

export function userById(id: string): User {
  const user = organisation.users.find((u) => u.id === id);
  if (!user) throw new InputRefused(`Unknown user: ${id}`);
  return user;
}
/** Finds a team member by full name. "Rohan Desai (Technical Lead)" also matches. */
export const userByName = (name: string) => organisation.users.find((u) => u.name === name.replace(/\s*\(.*\)$/, '').trim());
export function userByRole(role: string): User {
  const user = organisation.users.find((u) => u.role === role);
  if (!user) throw new Error(`Nobody has the role ${role}`);
  return user;
}
export const teamList = () => organisation.users.map((u) => `- ${u.name}, ${u.role}`).join('\n');
export const documentList = () => Object.entries(DOCUMENTS).map(([id, d]) => `- ${id}: ${d.title}. Scope: ${d.scope}`).join('\n');
