# Project Management SOP

| Field | Value |
|---|---|
| ID and version | SOP-PM-001, 0.7.0 |
| Status | Draft. The author, Aryan Mishra, approved version 0.6.1 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
| Owner | Technical Lead |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Turn decisions into work with a clear owner, evidence and an accepted result |
| 2 | Scope | Engineering and documentation tasks in Customer Onboarding |
| 3 | Inputs | Confirmed action items, decisions, requirements and blockers |
| 4 | Outputs | Tasks, updates, deliverables, validations and closure records |
| 5 | Triggers | A confirmed action item, a new requirement or a failed validation |
| 6 | Dependencies | Communication and Observability SOPs, governance model |
| 7 | Stakeholders | Task owner, contributors, reviewer, Technical Lead and Product Manager |
| 8 | Decision rights | The Technical Lead assigns. The Product Manager approves scope. The reviewer accepts the work |
| 9 | Human responsibilities | Acknowledge, do the work, provide evidence and review |
| 10 | Agent responsibilities | Draft tasks, link sources, check updates and find delays |
| 11 | Tools | Fibery, GitHub, Google Chat, service database |
| 12 | Validation | Required fields are present and the reviewer accepted the deliverable |
| 13 | Metrics | On-time delivery, first-pass acceptance, blocker resolution time and complete ownership |
| 14 | Failure conditions | No owner, no evidence, duplicate task or closure without validation |
| 15 | Escalation | Uses the matrix in the Communication SOP |
| 16 | Improvement | Repeated rework or delay goes to the improvement backlog |

## Task lifecycle

```mermaid
flowchart TD
  A[1. Requirement or observation] --> B[2. Scope and clarification]
  B --> C[3. Task creation]
  C --> D[4. Ownership and delegation]
  D --> E[5. Acknowledgement]
  E --> F[6. Execution]
  F --> G[7. Progress and evidence]
  G --> H{8. Blocker or dependency?}
  H -- Yes --> R[Resolve or escalate] --> F
  H -- No --> I[9. Work product submission]
  I --> J[10. Validation and verification]
  J --> K{11. Accepted?}
  K -- No --> W[Rework or clarification] --> F
  K -- Yes --> L[12. Closure and documentation]
  L --> M[13. Learning and metrics]
```

## Task fields

M = mandatory at assignment, S = mandatory at submission, O = optional.

| # | Field | Engineering | Documentation |
|---|---|:-:|:-:|
| 1 | Unique task identifier | M | M |
| 2 | Project and workstream, in one field, such as "Customer Onboarding / Payments" | M | M |
| 3 | Title | M | M |
| 4 | Problem statement | M | O |
| 5 | Intended outcome | M | M |
| 6 | Scope | M | M |
| 7 | Out of scope | O | O |
| 8 | Acceptance criteria | M | M |
| 9 | Primary owner | M | M |
| 10 | Contributors | O | O |
| 11 | Reviewer and approver | M | M |
| 12 | Priority | M | M |
| 13 | Start date | O | O |
| 14 | Target completion date | M | M |
| 15 | Estimated effort | M | O |
| 16 | Dependencies | M, or "none" | O |
| 17 | Required inputs | O | O |
| 18 | Reference documents | O | M |
| 19 | Relevant meetings | M, if created from a meeting | M, if created from a meeting |
| 20 | Expected work product | M | M |
| 21 | Validation requirements | M | O |
| 22 | Current status | M | M |

At submission, a link to the work product is mandatory for both categories. Engineering tasks also need test evidence: which tests ran, and with what result. Without it, the system asks for it, and the status does not change. The reviewer judges whether the evidence is good enough.

A task with a missing mandatory field stays a draft. The system asks for the missing information and does not invent it.

## Progress updates

An update states:

1. What was planned
2. What is complete
3. The work product
4. The evidence
5. What remains
6. The next action
7. Who or what is blocking progress
8. The new completion date, if it changed

| Update | Result |
|---|---|
| "Almost complete." | Returned. It gives no work product, evidence or next step |
| "The retry table is drafted in SPEC-PAY-001, Section 6. The intervals still need a review. I will submit it today at 18:00. No blocker." | Accepted |

The system compares each update with the previous one. An update needs at least one fact that somebody can check: a work product, what is left or a date. Two updates without new information trigger a finding.

## Delegation and handoff rules

| # | Question | Rule |
|---|---|---|
| 1 | How is work assigned? | By the Technical Lead, or by the agent after the lead confirms the item |
| 2 | How is ownership acknowledged? | A reply or button in Chat, recorded as an event |
| 3 | How is scope clarified? | The owner asks in the chat, and the lead gets the question. The answer is added to the task. Until then, nobody is reminded to accept it |
| 4 | How is work transferred? | With the eight-item handoff in the Communication SOP |
| 5 | How is acceptance recorded? | As an event with the receiver's name and time |
| 6 | How is work divided? | One primary owner. Contributors have named parts |
| 7 | Who validates? | The named reviewer, who is never the owner |
| 8 | Who approves completion? | The reviewer. The Product Manager also approves a change to a requirement |
| 9 | What if someone is unavailable? | For a short absence, the deputy answers and the owner stays. If the work cannot wait, the lead names a new owner, who must accept. See [When somebody is away](../communication/communication-sop.md#when-somebody-is-away) |
| 10 | What if a dependency is late? | Its owner is alerted and the task is marked as a dependency delay |
| 11 | How are overdue tasks escalated? | Through the matrix in the Communication SOP |

**Work during an absence**

- Before a planned absence, the owner hands over each task that is due before the return, with the eight-item handoff. The other tasks stay, and their dates are checked with the lead.
- The lead does not assign a critical task to somebody who is away.
- If the lead owns a task, the deputy agrees to a new date. Nobody approves their own change.
- An absence adds no fourth cause of delay. Work that waits for somebody who is away is a dependency delay. It is not reported as an execution delay of the owner.

## Causes of delay

| Cause | Condition | Responsible |
|---|---|---|
| Execution | Work can continue, but the due date is missed | Task owner |
| Dependency | Work cannot continue without someone else | Dependency owner |
| Scope | Requirements changed after assignment | Person who approved the change |

## Changing a task after assignment

| Change | Who may ask | Who agrees | What follows |
|---|---|---|---|
| Due date | Owner or Technical Lead | Technical Lead | The timer moves, and people with dependent tasks are told |
| Scope | Owner, Technical Lead or Product Manager | Product Manager. The lead is told | Later delay is counted as a scope delay |
| Owner | Technical Lead | Technical Lead, then the new owner accepts | The time for acceptance starts again. An owner who wants to pass work on uses a handoff |

Only one change of a task can be open at a time. A date in the past is refused.

## Who does what

R = does the work, A = accountable, C = consulted, I = informed.

| Step | Task owner | Technical Lead | Product Manager | Reviewer | Agent |
|---|:-:|:-:|:-:|:-:|:-:|
| Draft the task | C | A | I | | R |
| Confirm and assign | I | A, R | C | I | |
| Do the work and report | A, R | I | | | I |
| Change the date or the owner | R | A | I | I | R, records it |
| Change the scope | R | I | A | I | R, records it |
| Validate | C | I | | A, R | |
| Close | I | I | I | A | R, after acceptance |
| Find delays and remind | I | I | | I | A, R |

An agent is accountable only for reminders and records, never for a decision.

## Reporting rhythm and milestones

- A critical task gets an update at least every working day, a normal one every two days and a low one every three days. The hourly check asks when an update is missing.
- A blocker is reported at once, not with the next update.
- A milestone is a named result inside a larger assignment, with its own date before the due date.
- An assignment that lasts longer than five working days needs at least one milestone. Without it, the task stays a draft. The same rule applies when the due date moves, and the request can bring the milestones with it. The limit is in [thresholds.json](../../observability/metrics/thresholds.json).
- The owner reports a milestone when it is reached. The hourly check reports a missed one once, to the owner and the Technical Lead.

## Closure

A task closes only when:

- the work product is linked,
- the reviewer has checked every acceptance criterion and accepted it,
- related document changes are proposed, and
- no dependency of the task is open.

If the reviewer accepts and one of the last two points is missing, the task stays **accepted** and the lead gets the list. It closes by itself when the last point is settled. The lead can say that a dependency no longer matters. An open dependency gets a new time limit at the acceptance, so it is not forgotten. If the step for a document change finally fails, the lead is told and the task closes without it.

"Done" from the task owner moves the task to submitted, not closed.

## After the meeting: what the lead can decide

| Decision | What follows |
|---|---|
| Confirm the items | The tasks are assigned, and the decisions count as reviewed |
| Give an owner to an action that nobody promised | It becomes a task like the others |
| Say that an action or a draft needs no task | It is closed with the reason and not asked about again. Tasks that waited for it can continue |
| Name who decides an open question | This person gets the question. The answer goes back to the lead and appears on the dashboard |
| Reject a decision | It stays in the record as rejected, and no document follows it. Tasks no longer name it, and their owners are asked. If a pull request with this decision is open, it has to be closed first |

A second document in Drive then shows the report with these decisions. The first report is not changed. If nobody takes an action within one working day, the lead is asked once. The same happens for drafts that were neither assigned nor dismissed, in one message for each meeting.

After a corrected report, the lead is asked for one sentence about it. The same kind of correction in two meetings becomes an entry in the improvement backlog.

## Changes in the task platform

Fibery owns the status, so people may change a task there. The service compares every open task once an hour, and before each step. If one of its own steps stopped half-way and is not repeated within an hour, the state in Fibery counts, and everybody hears about it like about any other change there.

| Change in Fibery | What the service does |
|---|---|
| Another status before the work is submitted | Takes it over |
| Submitted, in validation or accepted | Sets it back and tells the owner and the lead. These steps need the work and the answer of the reviewer |
| Closed | Takes it over once work was submitted. Before that, it is set back |
| Another owner | The new owner has to accept, with the usual time limit. The old owner and the lead are told. The reviewer cannot become the owner |
| Another date | Takes it over and moves the timer |

## Dates for a blocker

The person who has to resolve a blocker, or the lead, can give a date. The owner of the task is told, also when the date is later than the due date. Until then, waiting is expected. After it, both are asked again, and the escalation starts.

## Links to documents

Each task links to its source meeting, decision, documents, pull request and validation. When an approved document changes, the system finds the tasks from the same decisions and other open tasks that name the document. It asks the owner whether the task needs a change. This also works when a person changes a document directly on GitHub: the service compares the documents once an hour. The task page links the meeting report and the follow-up meetings.

## What the system does today

| Rule | State |
|---|---|
| Lifecycle from draft to closed, including blocked work and rework | Built |
| Mandatory fields for each category | Built. An incomplete task stays a draft, and the lead is told what is missing |
| Closure only after the reviewer accepts | Built |
| Empty and repeated updates get a question | Built. Plain rules decide, so a vague update with details can pass |
| Overdue work, with dependency delays separated | Built |
| Scope delays | Built. A change of scope is recorded, and later delay is counted separately |
| Change of date, scope or owner with approval | Built. Part of Scenario F for the date |
| Work during an absence | Written only. Handoff and change of owner are built, and the lead starts them by hand (L52) |
| Reporting rhythm | Built. The hourly check asks for a missing update |
| Contributors, start date, required inputs and out of scope | Stored and shown on the task page. No rule uses them yet |
| Milestones | Built for one assignment. A milestone across several tasks is not built |
| Finding tasks affected by a changed document | Built, for merged proposals and for direct changes on GitHub |
| Changes made in Fibery, questions of the owner to the lead, drafts without a decision | Built. Tested, and the dismissal of drafts is part of Scenarios A and C |
| Owner for an open action, rejected decision, date for a blocker, closure with open points | Built. They have tests, and no scenario shows them |
| Test evidence for engineering tasks | Built. Plain rules see whether tests are mentioned. They do not check whether the tests ran |
