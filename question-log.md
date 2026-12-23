# Question Log

This log records each question, the module it affects, why it matters, the assumption in use, the answer with its date, and the resulting change. The full wording is in [Requirements, Clarifying Questions and Assumptions](docs/00-requirements-gathering.md), and the numbering here matches that document.

I ask first about scope cuts, real or production-like data, and changes to canonical documents. For details that are cheap to change, I record an assumption and continue.

**Status:** all questions are open as of 23 December 2026.

## Questions

| ID | Module | Question | Why it matters | Working assumption | Answer and date | Change made |
|---|---|---|---|---|---|---|
| Q1 | 3, 5 | Can you provide a Google Workspace test tenant? | Chat is a P0 integration and needs a Workspace account. SQ-3 assumes the Interviewer provides one. | Both modes are built. Chat and Meet run simulated until a tenant is available. | Open | None |
| Q2 | 3, 8 | Who reviews and approves, and can the repository be public? | Approval needs a named person. Branch protection depends on visibility. | The Interviewer approves. The repository stays private. | Open | None |
| Q3 | 3 | Is the Hindi-English transcript P0 or P1? | It appears in both tiers. | One transcript in P0, deeper evaluation in P1. | Open | None |
| Q4 | 8 | What exists of Company Context OS V4 today? | This system is its initial implementation, so existing structures should be followed. | Treated as the first implementation. Connections shown as design only. | Open | None |
| Q5 | All | Which problem costs the team most? | It decides where to add depth. | Slow acknowledgements and lost decisions. | Open | None |
| Q6 | 1, 4 | Does the team use Zoho Projects now? | Moving tools has an adoption cost. | Fibery, with a comparison. | Open | None |
| Q7 | All | How will you judge the result? | It affects how effort is divided. | Reliable P0, then reasoning, then breadth. | Open | None |
| Q8 | 8 | Should governance follow a specific regulation or policy? | It shapes consent, retention and access. | General privacy principles. | Open | None |
| Q9 | All | What should I cut first if time runs short? | Sections 2.4 and 4.1 point in different directions. | P2 is dropped first. P0 is protected. | Open | None |
| Q10 | 4, 9 | Who owns the specification task? | The brief names two different roles. | Backend Developer drafts, Architect owns and reviews. | Open | None |
| Q11 | 5 | Which skills must be available through MCP? | P0 and P1 imply different amounts of work. | All implemented skills. | Open | None |
| Q12 | 2, 6 | Are the proposed response-time thresholds reasonable? | They trigger every reminder and escalation. | Proposed table, configurable. | Open | None |
| Q13 | 6, 9 | Can thresholds be shortened in the demonstration? | A 30-minute wait does not fit the live run. | Visible demonstration clock. | Open | None |
| Q14 | 3, 8 | Who can turn a proposal into approved knowledge? | An agent's summary must not become an official decision. | Owner reviews, named approver approves. | Open | None |
| Q15 | 2, 4 | Are the escalation and scheduling rules acceptable? | They define who is contacted and when a meeting is booked. | Proposed rules. Booked only after all required participants accept. | Open | None |
| Q16 | 8, 9 | Will approvals be given live in the demonstration? | It changes how the demonstration is prepared. | Live step with a labelled backup. | Open | None |
| Q17 | 8 | How long should data be kept? | The governance document needs fixed periods. | 90 days, one year, or project life, by data type. | Open | None |
| Q18 | 1 | Which "B" Slack alternative was meant? | It could change the comparison. | Berty is not assumed. | Open | None |
| Q19 | 1, 7 | Can you provide a Claude API key, or a budget for one? | The Claude API has no free tier, and the brief rules out paid plans. | A free-tier model is used until a Claude key or budget is provided. The model stays behind one interface. | Open | None |
| Q20 | 1 | Is Gemini or Grok access available? | It decides whether findings can be tested. | Public information, marked as not tested. Same transcript if access is given. | Open | None |

## Assumptions

Assumptions A1 to A23, with their basis and what changes if they are wrong, are in [Section 3 of the requirements document](docs/00-requirements-gathering.md#3-assumptions). All are in use as of 23 December 2026. Assumptions from the integration inventory will be added here on Day 1.

## Changes to P0 scope

None agreed. Two items would be P0 changes if the defaults stand:

- Running Google Chat in simulated mode only (depends on Q1).
- Using a free-tier model instead of Claude in the main workflow (depends on Q19). This is a cost decision, not a quality one, and would be recorded as such.
