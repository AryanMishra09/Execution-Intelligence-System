import { readdirSync, readFileSync } from 'node:fs';

/** Skill files are the source for versions. Each run records the version it used. */
export type Skill = { id: string; version: string; status: string; built: boolean; owner: string; tool: string | null; path: string };
const ROOT = new URL('../skills/', import.meta.url);

export const SKILLS: ReadonlyMap<string, Skill> = new Map(readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.skill.md')).sort().map((path) => {
  const text = readFileSync(new URL(path, ROOT), 'utf8');
  const field = (name: string) => {
    const value = text.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]?.trim();
    if (!value) throw new Error(`skills/${path} has no "${name}"`);
    return value;
  };
  const tool = field('tool');
  return [field('id'), { id: field('id'), version: field('version'), status: field('status'), built: field('built') === 'yes', owner: field('owner'), tool: tool === 'none' ? null : tool, path }];
}));

export function skillRef(id: string): string {
  const skill = SKILLS.get(id);
  if (!skill) throw new Error(`Unknown skill ${id}`);
  return `${id}@${skill.version}`;
}

/** The skills behind each kind of event. */
const BEHIND: Record<string, string[]> = {
  meeting_classified: ['meeting-classification'], moderation_decided: ['live-context-analysis', 'meeting-moderation'], anomaly_found: ['latency-detection'], progress_reported: ['progress-evaluation'],
  report_generated: ['transcript-to-report', 'transcript-normalisation'], intelligence_extracted: ['decision-extraction', 'action-item-extraction'],
  document_change_proposed: ['prd-extraction'], task_created: ['task-delegation'], task_assigned: ['task-delegation'],
  handoff_initiated: ['handoff-validation'], handoff_accepted: ['handoff-validation'], handoff_rejected: ['handoff-validation'],
  threshold_exceeded: ['latency-detection'], expected_event_missing: ['latency-detection'], meeting_proposed: ['meeting-scheduling'], meeting_scheduled: ['meeting-scheduling'], meeting_cancelled: ['meeting-scheduling'],
  document_change_merged: ['prd-extraction'], feedback_checked: ['feedback-analysis'], improvement_tested: ['research-to-improvement', 'versioning'], release_measured: ['research-to-improvement'],
  update_requested: ['progress-evaluation'], improvement_logged: ['research-to-improvement'],
};
export const skillsBehind = (eventType: string): string | null => BEHIND[eventType]?.map(skillRef).join(', ') ?? null;
export const readSkill = (skill: Skill): string => readFileSync(new URL(skill.path, ROOT), 'utf8');

/** Which skills carry out which SOP, as in the table of sops/governance.md. */
export const SOP_SKILLS: Record<string, string[]> = {
  'SOP-COM-001': ['latency-detection', 'meeting-scheduling', 'handoff-validation', 'live-context-analysis', 'meeting-moderation'],
  'SOP-PM-001': ['task-delegation', 'progress-evaluation', 'handoff-validation'],
  'SOP-MTG-001': ['transcript-to-report', 'transcript-normalisation', 'decision-extraction', 'action-item-extraction', 'meeting-classification'],
  'SOP-PRD-001': ['prd-extraction', 'sop-extraction'],
  'SOP-OBS-001': ['trace-analysis', 'latency-detection'],
  'SOP-FDB-001': ['feedback-analysis'], 'SOP-IMP-001': ['research-to-improvement', 'versioning'], 'SOP-ENG-001': ['versioning'],
};

/** The SOP files with their versions, for the record of what was in force during a run. */
export const sops = (): { id: string; version: string; path: string }[] => readdirSync(new URL('../sops/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('-sop.md')).sort().map((f) => {
  const [, id, version] = readFileSync(new URL(`../sops/${f}`, import.meta.url), 'utf8').match(/ID and version \| (SOP-[A-Z]+-\d+), (\d+\.\d+\.\d+)/) ?? [];
  if (!id || !version) throw new Error(`sops/${f} has no ID and version`);
  return { id, version, path: `sops/${f}` };
});
