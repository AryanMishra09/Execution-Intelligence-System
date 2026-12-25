# Question Log

This log records each question, the module it affects, why it matters, the assumption in use, the answer with its date, and the resulting change. The full wording is in [Requirements, Clarifying Questions and Assumptions](docs/00-requirements-gathering.md), and the numbering here matches that document.

I ask first about scope cuts, real or production-like data, and changes to canonical documents. For details that are cheap to change, I record an assumption and continue.

**Status:** all questions are open as of 24 December 2026. Work continues with the working assumptions.

## Questions

| ID | Module | Question | Why it matters | Working assumption | Answer and date | Change made |
|---|---|---|---|---|---|---|
| Q1 | 3, 5 | Can you provide a Google Workspace test tenant? | Chat is a P0 integration and needs a Workspace account. SQ-3 assumes the Interviewer provides one. | Both modes are built. Chat and Meet run simulated until a tenant is available. | Open | None |
| Q2 | 3, 8 | Who reviews and approves, and can the repository be public? | Approval needs a named person. Branch protection depends on visibility. | The Interviewer approves. The repository is public since 23 December, with synthetic data only. | Open | Made public (D-14). I later decided to leave `main` unprotected, because this is a test repository (D-27) |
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
| Q19 | 1, 7 | Can you provide a Claude API key, or a budget for one? | The Claude API has no free tier, and the brief rules out paid plans. | An OpenAI model is used until a Claude key or budget is provided (D-12). I already had the key. The model stays behind one interface. | Open | None |
| Q20 | 1 | Is Gemini or Grok access available? | It decides whether findings can be tested. | Public information, marked as not tested. Same transcript if access is given. | Open | None |

## Scope clarifications in Section 12 of the brief

The brief lists 15 points with a default. I use every default. Where I also asked a question, it is named.

| ID | Subject | Used now | Question |
|---|---|---|---|
| SQ-1 | Window, length of the demonstration, checkpoints | Values in Section 4.1 | Q7, Q9 |
| SQ-2 | System of record for execution | Fibery | Q6 |
| SQ-3 | Google Workspace test tenant | Not available yet. Chat and Meet are simulated | Q1 |
| SQ-4 | The "B" alternative to Slack | Berty is not assumed | Q18 |
| SQ-5 | Real recordings | Synthetic transcripts only | None |
| SQ-6 | Language, database, runtime | TypeScript on Node.js, PostgreSQL, Docker Compose | None |
| SQ-7 | Gemini plan and native notes | Not tested, no access | Q20 |
| SQ-8 | Reviewer and approver | The Interviewer | Q2, Q14 |
| SQ-9 | Company Context OS V4 | Design only | Q4 |
| SQ-10 | Protected scenarios | A, B and E came first. C, D and an added F followed | Q9 |
| SQ-11 | AI coding assistants | Used and disclosed in the journal | None |
| SQ-12 | "CLCI/CD" | Read as CI/CD | None |
| SQ-13 | Claude Meetings and Claude Duet | Public information only | None |
| SQ-14 | Organisation | Section 3.4, with a name for each role | None |
| SQ-15 | Scenario D and five dashboard views are P2 | Yes. Both are built | None |

## Assumptions

Assumptions A1 to A23, with their basis and what changes if they are wrong, are in [Section 3 of the requirements document](docs/00-requirements-gathering.md#3-assumptions). All are in use as of 23 December 2026. Assumption A14 says that a free-tier model is used. I now use an OpenAI key that I already had.

Added while building:

| ID | Assumption | If it is wrong |
|---|---|---|
| A24 | A transcript is late after 15 minutes | Change one setting |
| A25 | Everyone accepts a follow-up meeting before it is booked, and the system stops after three proposals | Change the scheduling rule |
| A26 | The Product Manager approves the deletion of old transcripts | Change one role |
| A27 | A receiver who accepts a handoff gives the approval that level 2 needs | Add an approval by the lead |

## Changes to P0 scope

None agreed. Three items would be P0 changes if the defaults stand:

- Running Google Chat in simulated mode only (depends on Q1).
- Using an OpenAI model instead of Claude in the main workflow (depends on Q19). This is a decision about access and cost, not about quality.
- Versioning as GitHub conventions, only in part. Every SOP, skill and prompt has a version field, and a pull request form exists. The versions so far were committed directly to `main`, which is unprotected in this test repository, and no approved version has a tag, because the final approval by the interviewer is open (depends on Q2, see L5, L38 and L48).

## Dropped or moved P1 and P2 work

- Zulip and Rocket.Chat were not assessed. The shortlist follows the window minimum of Module 1 (L43).
- `.env.example` has defaults for settings that are not secret, for example the modes and the port. The brief asks for names only. With the defaults, a new copy starts in simulated mode after only the database fields are filled in. Fields for keys, tokens and passwords are empty.
- The integration code was started before a Day 1 checkpoint took place, because no checkpoint was scheduled. The decision is D-11 in the [Day 2 decisions](docs/day2/01-decisions.md).
