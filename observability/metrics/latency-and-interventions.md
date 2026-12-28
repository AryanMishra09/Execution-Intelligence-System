# Latency, Anomalies and Interventions

**Status:** version 0.9.0. All ten kinds of latency are measured for each task or meeting. The limits are my decision (Q12), and real data will show if they are right. They count working hours, 10:00 to 19:00 IST, without weekends and public holidays. The service reads them from [thresholds.json](thresholds.json).

## Latency metrics

| Metric | Starts | Ends | Critical | Normal | Low |
|---|---|---|---|---|---|
| Acknowledgement | `task_assigned` | `task_acknowledged` | 30 min | 4 h | 1 day |
| Response | Request sent | Meaningful reply | 1 h | 4 h | 1 day |
| Decision | Decision requested | Final decision | 4 h | 1 day | 3 days |
| Handoff | `handoff_initiated` | `handoff_accepted` | 2 h | 1 day | 3 days |
| Execution | `work_started`, or the acceptance if no start was reported | `deliverable_submitted` | Task due date | Task due date | Task due date |
| Validation | `deliverable_submitted` | Validation result | 4 h | 1 day | 3 days |
| Resolution | `dependency_raised` | `dependency_resolved` | 2 h | 1 day | 3 days |
| Scheduling | `follow_up_identified` | `meeting_scheduled` | 3 h | 1 day | 3 days |
| Documentation | Decision made | Approved change merged | 2 days | 5 days | 10 days |
| Approval (A22) | Approval requested | Approval or rejection | 4 h | 1 day | 3 days |

Three more limits belong to the regular check:

| Limit | Critical | Normal | Low |
|---|---|---|---|
| Accepted, but no start reported | 4 h | 1 day | 3 days |
| No word from the owner | 1 day | 2 days | 3 days |
| Warning before the due date | 2 h | 4 h | 1 day |

The kind of message and the context change a limit:

- A meeting proposal has to be answered in 2 hours. An approval, a handoff and a report have their own response times in the file.
- A task with the context "incident", "payment risk" or "privacy risk" uses the critical column for everything.
- A verification, a consultation and a knowledge transfer have their own response times in the file.

**Escalation after a limit**

| Level | Who | Waits | Example: a critical task is not accepted |
|---|---|---|---|
| 0 | The person who has to answer | Until the limit | 30 min |
| 1 | Technical Lead | Half the limit, at least 15 min | 45 min |
| 2 | Product Manager | One full limit, at least 15 min | 75 min |
| 3 | Product Manager and Architect | Not at all, for an incident or a payment risk. For a privacy risk, until the lead or the Product Manager agrees | 30 min |

A reminder names the earlier of two times: its own response limit, or the moment when the next level is told. So nobody is escalated before the time that they were given.

An assignment of more than five working days needs milestones. This limit is in the same file.

A meaningful reply answers the question, gives a date or names a blocker. "OK" to a question does not stop the clock.

## Real problem or expected delay?

| Situation | Treated as |
|---|---|
| The task waits on a recorded dependency that is not yet due, or for which somebody promised a date | Expected delay |
| The dependency is past its due time | Problem for the dependency owner, not the task owner |
| Progress is reported, but there is no work product for three days | Problem to investigate |
| An update is empty or repeats an earlier one | Request for a meaningful update |
| The scope changed after assignment | Scope delay, reported separately |

## Interventions

| Condition | Action | Autonomy level | Window |
|---|---|---|---|
| Assignment not acknowledged | Send a contextual reminder | 1 | Implement |
| Clarification pending | Remind the person who can answer, then tell the lead, then the Product Manager | 1 | Implement |
| Drafts without a decision (added) | Ask the lead to assign or dismiss them, one message for each meeting | 1 | Implement |
| No answer to a meeting proposal (added) | Remind each missing person once and tell somebody who has answered | 1 | Implement |
| Dependency overdue | Alert its owner and the affected task owner | 1 | Implement for Scenario B |
| Handoff rejected | Reopen coordination with the missing items listed | 1 | Implement |
| Update without information | Ask for what is missing | 1 | Implement |
| Deadline missed | Ask for the work or a new date, and tell the lead | 1. Changing the date is 3 | Implement |
| Deadline at risk | Ask the owner and the lead to confirm the date or propose a new one, and tell the person the task waits for | 1. Changing the date is 3 | Implement |
| Repeated validation failure | Ask the lead for a deeper review with the owner and the reviewer, and an expert for advice | 1 | Implement |
| Action without an owner (added) | Ask the lead for an owner, or whether it is needed | 1 | Implement |
| Document changed directly on GitHub (added) | Ask the owners of open tasks that name it | 1 | Implement |
| Milestone missed (added) | Ask the owner and the lead whether the final date is at risk | 1 | Implement |
| Review or blocker still open after the reminder (added) | Tell the next level | 1 | Implement |
| Decision pending too long | Escalate to the decision-maker | 1 | Implement |
| Documentation not updated | Open a change proposal, and tell the document owner if it stays open too long | 1 | Implement |
| Accepted but not started, no update, or progress without a work product (added) | Ask the owner for a specific update | 1 | Implement |
| Date moves repeatedly, work slower than similar work, follow-up not booked, questions still open, meeting not processed (added) | Ask the lead how to continue | 1 | Implement |

A request without its own limit uses the response limit of its task, or the normal one without a task. A condition triggers one reminder. The next action is the next escalation level, not another copy of the reminder.

## Findings

The hourly check applies these rules and sends the message above. A problem is reported once, and again only if it went away and came back. The dashboard and the MCP tool `find_anomalies` apply the same rules when they are opened.

| Rule in the brief | How it is found |
|---|---|
| Tasks not started despite assignment | "Not acknowledged", and "Accepted but not started" |
| Tasks without any update | "No update". Silence that is explained by a dependency does not count |
| Updates without progress | From the second empty update. Also "Progress without a work product" after three working days |
| Missing deliverables | Past the due date without submitted work |
| Handoffs that stay unaccepted | One reminder, then the lead and the sender are told |
| Overdue dependencies | "Expected delay" before the limit, a problem after it. Work that waits for a draft has the limit of a blocker |
| Decisions that stay pending | Open approvals past their limit |
| Completion dates that move repeatedly | From the second move |
| Repeated validation failures | From the second failure |
| Meetings not scheduled | A follow-up that was needed and is not booked |
| Document changes not incorporated | Pull requests that are open too long |
| Work slower than similar earlier work | More than twice the median of at least three closed tasks of the same category |

Added: missed milestones, deadline at risk, late after a change of scope, reviews and clarifications without an answer, open questions from a meeting, meetings that were not processed, booked meetings of which nothing was heard, actions without an owner, and steps that stopped. Approvals, documents and follow-ups without a task use the priority of the most urgent task of their meeting.

## Bottlenecks

The dashboard adds up what people waited for, by cause and by role of the person who was asked. Only causes that appear at least twice are shown. Names are left out, because the table shows where the process is slow and does not rank people.
