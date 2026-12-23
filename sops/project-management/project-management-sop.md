# Project Management SOP

| Field | Value |
|---|---|
| ID and version | SOP-PM-001, 0.1.0 |
| Status | Draft, awaiting approval |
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
| 2 | Project and workstream | M | M |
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

At submission, a link to the work product is mandatory for both categories. Engineering tasks also need test evidence.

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

The system compares each update with the previous one. Two updates without new information trigger a request for a better one.

## Delegation and handoff rules

| # | Question | Rule |
|---|---|---|
| 1 | How is work assigned? | By the Technical Lead, or by the agent after the lead confirms the item |
| 2 | How is ownership acknowledged? | A reply or button in Chat, recorded as an event |
| 3 | How is scope clarified? | A clarification to the lead before work starts. The answer is added to the task |
| 4 | How is work transferred? | With the eight-item handoff in the Communication SOP |
| 5 | How is acceptance recorded? | As an event with the receiver's name and time |
| 6 | How is work divided? | One primary owner. Contributors have named parts |
| 7 | Who validates? | The named reviewer, who is never the owner |
| 8 | Who approves completion? | The reviewer. The Product Manager also approves a change to a requirement |
| 9 | What if someone is unavailable? | The lead names a new owner, who must accept |
| 10 | What if a dependency is late? | Its owner is alerted and the task is marked as a dependency delay |
| 11 | How are overdue tasks escalated? | Through the matrix in the Communication SOP |

## Causes of delay

| Cause | Condition | Responsible |
|---|---|---|
| Execution | Work can continue, but the due date is missed | Task owner |
| Dependency | Work cannot continue without someone else | Dependency owner |
| Scope | Requirements changed after assignment | Person who approved the change |

## Closure

A task closes only when:

- the work product is linked,
- the reviewer has checked every acceptance criterion and accepted it,
- related document changes are proposed, and
- open points have an owner or a new task.

"Done" from the task owner moves the task to submitted, not closed.

## Links to documents

Each task links to its source meeting, decision, documents, pull request and validation. When an approved document changes, the system finds open tasks that refer to it and asks the owner whether they need an update.
