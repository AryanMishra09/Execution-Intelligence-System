# Feedback SOP

| Field | Value |
|---|---|
| ID and version | SOP-FDB-001, 0.3.0 |
| Status | Draft. Approved by the author, Aryan Mishra, on 25 December 2026. Final approval by the interviewer is open (Q2) |
| Owner | Product Manager |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Collect feedback that somebody can act on |
| 2 | Scope | Feedback about reports, tasks, reminders and proposals of this system |
| 3 | Inputs | What a person says, their corrections and the version they used |
| 4 | Outputs | A feedback record with 14 fields, and an improvement entry if it is actionable |
| 5 | Triggers | After an important step, after a correction, or when a person wants to report something |
| 6 | Dependencies | Communication SOP |
| 7 | Stakeholders | Users, Product Manager, owner of the affected skill |
| 8 | Decision rights | The Product Manager decides what is worked on |
| 9 | Human responsibilities | Say what happened and answer at most three short questions |
| 10 | Agent responsibilities | Record it, ask only for what is missing and link it to a version |
| 11 | Tools | Service database |
| 12 | Validation | The record names a problem, evidence and an effect |
| 13 | Metrics | Share of actionable feedback, and time until a person gets an answer |
| 14 | Failure conditions | Praise without content, a problem without evidence, or feedback that nobody answers |
| 15 | Escalation | A wrong assignment or private content goes to the Technical Lead at once |
| 16 | Improvement | Questions that nobody answers are removed |

## When to ask

- Right after the Technical Lead corrects a report
- After a rejected handoff or proposal
- After the same correction has been made twice

All three are built. The reply to a rejected handoff contains one short question. When the lead rejects a decision or names another owner than the report, the lead is asked for one sentence. The same kind of correction after two meetings becomes an entry in the improvement backlog. A rejected meeting proposal leads to another time and not to a question. Feedback can be given at any time.

Ask in the place where the work happens. Do not send a questionnaire.

## Quality of a record

| Criterion | Question |
|---|---|
| Specific | Does it name one behaviour? |
| Complete | Are the goal and the expected result known? |
| Evidence | Which meeting, task or report shows it? |
| Reproducible | Does it happen again with the same input? |
| Frequency | Once, sometimes or always? |
| Severity | What is the worst result? |
| Effect | What did someone have to do because of it? |
| Actionable | Can someone say what to change? |

The code answers each question from the record with yes or no and stores the eight answers. "Reproducible" means that the complaint was confirmed against the stored report. "Severity" only says whether an effect or extra work was named. How bad it is, a person decides. A record is actionable with a problem, evidence and an effect.

| Feedback | Result |
|---|---|
| "The meeting assistant works very well." | Stored, not actionable. The system asks what did not work, where it shows and what it caused |
| [FB-001](../../evaluation/improvement-roadmap/feedback.json): retry gaps were read as times from the start | Actionable. It led to document-change 1.2.0 and 1.3.0 |

People see what their feedback changed. The improvement entry names the feedback, and the person who gave it is told the result.
