# Product Management SOP

| Field | Value |
|---|---|
| ID and version | SOP-PRD-001, 0.1.0 |
| Status | Draft. Approved by the author, Aryan Mishra, on 25 December 2026. Final approval by the interviewer is open (Q2) |
| Owner | Product Manager |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Turn needs and decisions into clear requirements, and keep them correct |
| 2 | Scope | Requirements, priorities, PRDs and product decisions in Customer Onboarding |
| 3 | Inputs | Meeting decisions, user feedback, technical limits and open questions |
| 4 | Outputs | PRD versions, prioritised requirements and decision records |
| 5 | Triggers | A new need, a decision that contradicts a PRD, or an open question past its date |
| 6 | Dependencies | Communication and Project Management SOPs, governance model |
| 7 | Stakeholders | Product Manager, Technical Lead, Architect, QA Engineer |
| 8 | Decision rights | The Product Manager decides what and why. The Technical Lead and the Architect decide how |
| 9 | Human responsibilities | State the problem, set priorities, review proposed changes and approve them |
| 10 | Agent responsibilities | Find decisions that affect a PRD, propose the exact edit and link the source |
| 11 | Tools | GitHub for approved PRDs, Drive for working documents, Fibery for tasks |
| 12 | Validation | Each requirement has an ID, a reason and acceptance criteria that can be tested |
| 13 | Metrics | Time from a decision to an updated PRD, and share of proposals merged without correction |
| 14 | Failure conditions | A PRD and a decision disagree, a requirement has no reason, or scope grows without approval |
| 15 | Escalation | A priority conflict goes to the Product Manager. A technical conflict goes to the Architect |
| 16 | Improvement | Requirements that caused rework are reviewed with the evidence |

## From need to requirement

1. Write the problem and who has it. Do not start with the solution.
2. State the outcome and how it will be measured.
3. Check it against existing requirements.
4. Set the priority.
5. Write acceptance criteria that QA can test.
6. Get the approval of the document owner.

## Priorities

| Priority | Meaning | Test |
|---|---|---|
| P0 | The release has no value without it | Would we delay the release for it? |
| P1 | Important, and the release works without it | Would users ask for it in the first weeks? |
| P2 | Useful later | Would anyone notice if it were missing? |

If two items have the same priority, I compare the effect on the user, the cost of delay, the effort and the risk. The reason is written down, so that the order can be questioned later.

## Changing an approved PRD

The Documentation Agent opens a pull request with the old text, the new text and the decision behind it. The document owner reviews it. Only a person merges it. Scenario A shows this with requirement ONB-06.

## Example

The PRD said that the payment provider retries failed payments. The team learned in a stand-up that it does not. The follow-up meeting decided that the backend retries. The proposal corrects ONB-06 and the assumption in Section 6, and leaves the other requirements alone.
