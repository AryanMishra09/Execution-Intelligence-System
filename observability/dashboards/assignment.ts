/** Every module of the brief, what it asks for, and what exists. A test checks that each file named here is in the repository. */
export type State = 'done' | 'partly' | 'open';
export type Item = [State, string, string];
export type Module = { section: string; name: string; outcome: string; items: Item[] };

export const MODULES: Module[] = [
  { section: '9.1', name: 'Discovery and technology selection', outcome: 'A justified stack', items: [
    ['done', 'Weighted comparison of chat, project and AI platforms, with costs and limits', 'research/technology-assessment/report.md'], ['done', 'A decision record for every layer', 'research/architecture-decisions/README.md'], ['done', 'The 16 sources of the brief checked again. Three could not be opened. Both conflicts are settled', 'research/technology-assessment/report.md'], ['done', 'Integration inventory, each line verified or assumed', 'research/technology-assessment/integration-inventory.md'],
    ['partly', 'Claude, Gemini and Grok compared. Only from public information, because there are no keys for them', 'research/architecture-decisions/10-research-comparison.md']] },
  { section: '9.2', name: 'Communication', outcome: 'It is clear who owes whom an answer', items: [
    ['done', 'Taxonomy, contracts, eight meeting protocols, escalation matrix', 'sops/communication/communication-sop.md'], ['done', 'Meeting assistant with fixed rules for when to speak', '/meeting'], ['done', 'Time limits by priority and three escalation levels, as data', 'observability/metrics/thresholds.json'], ['partly', 'Absence, deputies and public holidays. The rules are written and not built', 'sops/communication/communication-sop.md'],
    ['done', 'Meeting time found, proposed, and booked only after everyone accepted (Scenario A). A booked meeting can be moved or cancelled', 'agents/communication/scheduling.ts'], ['done', 'Private matters go to a higher level only after an approval', 'agents/communication/escalation.ts'], ['done', 'Written answers: a question of an owner, an open question of a meeting, a meeting that somebody asks for', 'agents/communication/questions.ts'], ['done', 'Verification, consultation and knowledge transfer as own messages', 'agents/communication/contracts.ts'], ['open', 'The assistant inside a real Google Meet call. Needs a Workspace account', 'limitations.md']] },
  { section: '9.3', name: 'Meeting intelligence', outcome: 'A transcript becomes checked knowledge', items: [
    ['done', 'Report with twelve sections. Code checks every quote against the transcript', 'agents/meeting-intelligence/transcript.ts'], ['done', 'All seven kinds of transcript in the test. A script scores decisions, actions, speakers and quotes for five prompt versions', 'prompts/evaluation/rubric.md'], ['done', 'English, Hindi-English and one meeting fully in Hindi', 'src/evaluate-hindi.ts'],
    ['done', 'Document change as a pull request, with the decision behind each edit', 'agents/documentation/agent.ts'], ['partly', 'The other measures of the rubric. AI reviewers scored them for the version in use, and a person still has to', 'prompts/evaluation/review-four-parameters-1.1.0.md'], ['open', 'Transcripts read from Google Meet. Needs a Workspace account', 'limitations.md']] },
  { section: '9.4', name: 'Project management', outcome: 'Every task has an owner, a date and a check', items: [
    ['done', 'Lifecycle, 22 fields, delegation, handoff and closure rules', 'sops/project-management/project-management-sop.md'], ['done', 'Tasks in Fibery with key, dependency and meeting reference', 'integrations/project-management/fibery.ts'], ['done', 'Vague updates are questioned, and handoffs need eight parts (Scenarios A and F)', 'agents/project-management/handoff.ts'],
    ['done', 'A new date or owner needs the lead, a new scope needs the Product Manager. The history is kept', 'agents/project-management/change.ts'], ['done', 'Milestones for long work, and test evidence before a review', 'agents/project-management/progress.ts']] },
  { section: '9.5', name: 'Agents, skills and integrations', outcome: 'Six agents with clear permissions', items: [
    ['done', 'Nine agents of the brief combined into six, with reasons', 'architecture/agent-orchestration/README.md'], ['done', 'All 18 skills with eleven elements, versioned and built', 'skills/README.md'], ['done', 'MCP server with a registry of tools, scopes and owners', 'integrations/mcp/registry.ts'],
    ['done', 'Live connections: Fibery, GitHub, Google Calendar, Google Drive, AI model. The model is from OpenAI, because I have no Claude key', '/demo'], ['open', 'Live Google Chat. Needs a Workspace account, so messages are simulated', 'limitations.md']] },
  { section: '9.6', name: 'Observability', outcome: 'Delays are noticed before anyone asks', items: [
    ['done', 'All 17 events of the brief, with every required field', 'observability/event-schemas/execution-event.schema.json'], ['done', 'Chronology of a task, made from events', 'observability/execution-traces/scenario-a.md'], ['done', 'Nine kinds of delay, twelve kinds of problem, expected delays kept apart', 'agents/observability/anomalies.ts'],
    ['done', 'Every row of the intervention matrix', 'observability/metrics/latency-and-interventions.md'], ['done', 'Five dashboard views, each linked to its events', '/runs']] },
  { section: '9.7', name: 'Feedback and improvement', outcome: 'Complaints become tested changes', items: [
    ['done', 'Feedback with 14 fields and a quality check', 'sops/feedback/feedback-sop.md'], ['done', 'From complaint to pattern, proposal, test and release (Scenario D)', 'agents/observability/improvement.ts'], ['done', 'Backlog with four levels and an iteration plan', 'evaluation/improvement-roadmap/README.md'],
    ['partly', 'Effect after a release. Needs real use over time', 'evaluation/performance/evaluation-report.md']] },
  { section: '9.8', name: 'Governance and versions', outcome: 'Nobody has to trust the AI blindly', items: [
    ['done', 'Eight SOPs, classified and mapped to agents and skills', 'sops/governance.md'], ['done', 'Four permission levels, enforced in one place, with an audit log', 'src/governance.ts'], ['done', 'Every run stores the version of model, prompt and skill', 'src/skills.ts'], ['done', 'Consent is needed, one-to-ones are not kept, and the words of a confidential meeting are not copied', 'agents/meeting-intelligence/agent.ts'],
    ['partly', 'Approval. I approved the SOPs and skills as their author. The final approval by the interviewer and version 1.0 are open', 'sops/changelog.md'],
    ['partly', 'Tags. The freeze tag exists. The version tags come after the final approval', 'limitations.md'], ['open', 'Protection of the main branch. Off by my decision, because this is a test repository', 'limitations.md']] },
  { section: '9.9', name: 'End-to-end scenarios', outcome: 'The parts work together', items: [
    ['done', 'A: stand-up to closed task', '/demo'], ['done', 'B: missing answer', '/demo'], ['done', 'E: failure and recovery without duplicates', '/demo'], ['done', 'D: feedback to improvement', '/demo'], ['done', 'C: document correction. In a live run, I merged the pull request myself', 'observability/execution-traces/scenario-c-live.md']] },
  { section: '9.10', name: 'KPIs and impact', outcome: 'Honest evidence', items: [
    ['done', '17 KPIs with formula, source, owner and target method', 'evaluation/baseline/kpi-definitions.md'], ['done', 'Baseline from the runs', 'evaluation/baseline/baseline.md'], ['done', 'Ten impact questions answered with evidence', 'evaluation/performance/evaluation-report.md'], ['partly', 'Figures from real people. All runs use scripted people', 'limitations.md']] },
];

/** What the live run has to show (Section 11.2), and where to click. */
export const SHOW: [State, string, string, string][] = [
  ['partly', 'Every integration connected', 'Scenarios, "Check all connections". Google Chat and Meet are simulated', '/demo'],
  ['done', 'One task traced backwards and forwards', 'Scenario A, tab "Task board", then the link below the board', '/demo'],
  ['done', 'A delay detected and acted on', 'Scenario B', '/demo'],
  ['done', 'A failure detected and recovered, no duplicate', 'Scenario E, then "Deliver the transcript again"', '/demo'],
  ['done', 'A pull request that the agent cannot merge', 'Scenario A, tab "Document change", then "Let an agent try to merge"', '/demo'],
  ['done', 'A permission boundary', 'Scenario A, tab "Approvals": the merge waits at level 4', '/demo'],
  ['done', 'Versions of skill and prompt in a run', 'Any scenario, tab "Event log", then "Versions"', '/demo'],
  ['done', 'What did not work, and where people are needed', 'Limits', '/limits'],
];
export const all = MODULES.flatMap((m) => m.items);
export const count = (items: Item[], s: State) => items.filter(([x]) => x === s).length;
