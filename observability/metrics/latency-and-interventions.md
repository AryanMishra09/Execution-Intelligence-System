# Latency, Anomalies and Interventions

**Status:** design draft, version 0.1.0. Thresholds are proposals until Q12 is answered. They count working hours, 10:00 to 19:00 IST.

## Latency metrics

| Metric | Starts | Ends | Critical | Normal | Low |
|---|---|---|---|---|---|
| Acknowledgement | `task_assigned` | `task_acknowledged` | 30 min | 4 h | 1 day |
| Response | Request sent | Meaningful reply | 1 h | 4 h | 1 day |
| Decision | Decision requested | Final decision | 4 h | 1 day | 3 days |
| Handoff | `handoff_initiated` | `handoff_accepted` | 2 h | 1 day | 3 days |
| Execution | `work_started` | `deliverable_submitted` | Task due date | Task due date | Task due date |
| Validation | `deliverable_submitted` | Validation result | 4 h | 1 day | 3 days |
| Resolution | `dependency_raised` | `dependency_resolved` | 2 h | 1 day | 3 days |
| Scheduling | `follow_up_identified` | `meeting_scheduled` | 3 h | 1 day | 3 days |
| Documentation | Decision made | Approved change merged | 2 days | 5 days | 10 days |
| Approval (A22) | Approval requested | Approval or rejection | 4 h | 1 day | 3 days |

Communication type and context can override these values. For example, every threshold in an incident uses the critical column.

A meaningful reply answers the question, gives a date or names a blocker. "OK" to a question does not stop the clock.

## Real problem or expected delay?

| Situation | Treated as |
|---|---|
| The task waits on a recorded dependency that is not yet due | Expected delay |
| The dependency is past its due time | Problem for the dependency owner, not the task owner |
| Progress is reported, but there is no work product for three days | Problem to investigate |
| Two updates in a row carry no new information | Request for a meaningful update |
| The scope changed after assignment | Scope delay, reported separately |

## Interventions

| Condition | Action | Autonomy level | Window |
|---|---|---|---|
| Assignment not acknowledged | Send a contextual reminder | 1 | Implement |
| Clarification pending | Notify the person who can answer | 1 | Document |
| Dependency overdue | Alert its owner and the affected task owner | 1 | Implement for Scenario B |
| Handoff rejected | Reopen coordination with the missing items listed | 1 | Document |
| Deadline at risk | Propose a new timeline and notify stakeholders | 3 for the change | Document |
| Repeated validation failure | Request a deeper review | 2 | Document |
| Decision pending too long | Escalate to the decision-maker | 1 | Document |
| Documentation not updated | Open a change proposal | 1 | Implement for the PRD |

A condition triggers one reminder. The next action is the next escalation level, not another copy of the reminder.
