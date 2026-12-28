# Observability SOP

| Field | Value |
|---|---|
| ID and version | SOP-OBS-001, 0.4.1 |
| Status | Draft. The author, Aryan Mishra, approved version 0.4.0 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
| Owner | Technical Lead |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Show what is really happening in the work, and notice delays before people ask |
| 2 | Scope | Every process that emits execution events |
| 3 | Inputs | Execution events, task records, thresholds and working hours |
| 4 | Outputs | Chronology, delays, findings, reminders and measures |
| 5 | Triggers | An event is stored, a timer ends or a job fails |
| 6 | Dependencies | None. The other SOPs depend on this one |
| 7 | Stakeholders | Everyone who owns or waits for work |
| 8 | Decision rights | The Technical Lead sets thresholds. The Product Manager approves them |
| 9 | Human responsibilities | Answer reminders, give reasons for delay and correct wrong findings |
| 10 | Agent responsibilities | Emit events, compare times with thresholds, separate expected delays from problems and ask for help |
| 11 | Tools | Service database, dashboard, Chat |
| 12 | Validation | Every figure opens the events behind it |
| 13 | Metrics | Time to detect, time to recover, and reminders that were not needed |
| 14 | Failure conditions | An event is missing, a threshold is wrong for the context, or a person gets the same reminder twice |
| 15 | Escalation | Uses the matrix in the Communication SOP |
| 16 | Improvement | A threshold that leads to unnecessary reminders is reviewed |

## Rules

1. An event is written when something happens, not when somebody reports it.
2. An event is never changed. A correction is a new event.
3. Each event states whether the step was live or simulated.
4. Time counts in working minutes, without weekends and public holidays. A task assigned at 18:50 is not late at 19:20.
5. A delay belongs to its cause. If a task waits for someone else, its owner is not reported as late.
6. One condition leads to one reminder. After that comes the next level, not another reminder.
7. Timers find a missing answer at the exact minute. Once an hour, a check of all open work finds problems without a timer, such as silence or a date that keeps moving.
8. A problem is reported once. It is reported again only if it went away and came back.
9. The limits are data, in [thresholds.json](../../observability/metrics/thresholds.json). Changing one needs no change of code.
10. A summary of bottlenecks names causes and roles, not people.
11. A date that somebody promised for a blocker replaces the general limit.
12. The running service writes one line of JSON for each event, message and error, so a log tool can read it.
13. If one message of the hourly check fails, the other findings are still sent. The failed one is tried again.
14. An unanswered request goes from a reminder to the Technical Lead and then to the Product Manager, never to the person who is late. A question about private data stops at the lead.

The events are in the [event description](../../observability/event-schemas/README.md). The thresholds, findings and actions are in [latency and interventions](../../observability/metrics/latency-and-interventions.md).

## Reading the dashboard

| Question | View |
|---|---|
| What is open, and who has it? | Execution overview |
| Who is waiting for an answer? | Communication health |
| What blocks what? | Dependency map |
| What happened to this task? | Execution chronology |
| Where do we lose time? | Latency and anomalies |
