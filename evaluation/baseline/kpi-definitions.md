# KPI Definitions

**Status:** draft, version 0.3.0. The first [baseline](baseline.md) comes from synthetic runs, so it describes the system's behaviour and not business results.

**Targets:** none are set, because a target from scripted people would mean nothing. The general method for a real team:

1. Measure for two weeks without a target.
2. Take the median, not the best value, as the baseline.
3. The owner sets a target for one KPI at a time, together with a KPI that must not get worse. For example: faster acknowledgement, without more reminders.
4. Look at it again after four weeks. If people work for the number and not for the result, drop it.

The last two columns of the table apply this method to each KPI. They are my proposals, and the owner of the KPI decides. "Extra" is a measure of mine that is not in the list of the brief. Some of the figures in the last column are not measured yet: approvals that are reversed, false alarms, and defects found after acceptance.

| # | KPI | Formula | Source | Frequency | Owner | Target method | Must not get worse |
|---|---|---|---|---|---|---|---|
| 1 | Transcript processing success rate | Reports that pass all checks ÷ transcripts received | Events | Each run | Technical Lead | A fixed minimum, because a lost transcript is lost work. The roadmap proposes 95 of 100 | KPI 2 and 3 |
| 2 | Decision extraction accuracy | F1 score against expected decisions | Evaluation | Each prompt version | Technical Lead | The score of the version in use. A new version must not be lower | KPI 3 |
| 3 | Action-item extraction accuracy | F1 score against expected actions | Evaluation | Each prompt version | Technical Lead | The score of the version in use. A new version must not be lower | KPI 2 |
| 4 | Approved changes correctly incorporated | Approved changes merged without correction ÷ approved changes | GitHub, document changes | Weekly | Product Manager | A fixed target of 100%, because the owner approved that text | Approval latency |
| 5 | Average acknowledgement latency | Mean of acknowledged − assigned | Events | Daily | Technical Lead | Median of two weeks for each priority, then below the limit of that priority | Number of reminders, KPI 9 |
| 6 | Average response latency | Mean of meaningful reply − request | Communication events | Daily | Product Manager | Median of two weeks for each kind of request | KPI 7 |
| 7 | Unresolved communication requests | Requests past due without an outcome ÷ requests | Communication events | Daily | Product Manager | Median of two weeks, then lower in small steps | Number of messages sent |
| 8 | Tasks with complete ownership and timeline | Tasks with owner, reviewer and due date ÷ all open tasks, including drafts. Assigned tasks always have them, so the value shows how many drafts still wait | Service database | Daily | Technical Lead | Median of two weeks. Drafts should be decided within one working day | Owners corrected by a person |
| 9 | On-time delivery rate | Tasks accepted by the original due date ÷ tasks accepted | Events | Weekly | Technical Lead | Median of two weeks, counted with the first due date | KPI 13 |
| 10 | Repeated status updates | Updates without new information ÷ updates | Task updates | Weekly | Technical Lead | Median of two weeks, then lower in small steps | KPI 12, because blockers must still be reported |
| 11 | Handoff acceptance latency | Mean of accepted − initiated | Events | Weekly | Technical Lead | Median of two weeks, then below the limit for a handoff | Handoffs that are refused or incomplete |
| 12 | Blocker resolution time | Mean of resolved − raised | Events | Weekly | Technical Lead | Median of two weeks, separately for blockers inside and outside the team | KPI 13 |
| 13 | First-pass acceptance rate | Tasks accepted at first validation ÷ tasks validated | Events | Weekly | QA Engineer | Median of two weeks. A value near 100% can mean that reviews are too easy | KPI 9, and defects found after acceptance |
| 14 | Time to detect a missing transcript | Mean of detected − time the transcript was due. Other failed steps are recorded in the moment they fail, so their time to detect is zero by design | Events | Each missing transcript | Technical Lead | A fixed maximum: one interval of the regular check after the due time | False alarms |
| 15 | Time to recover from failures | Mean of recovery verified − failure detected | Events | Each failure | Technical Lead | Median of the first ten failures, because failures are rare | Duplicates after a recovery, which must stay at zero |
| 16 | Actionable feedback | Items with a behaviour, evidence and impact ÷ feedback items | Feedback records | Weekly | Product Manager | Median of the first 20 feedback items | Number of feedback items, because a strict form can stop people from writing |
| 17 | Improvement effectiveness | Share of released versions that got fewer confirmed complaints for each report than the version before. A version is judged after at least five reports made with it, or when it is taken back | Feedback and events | Each improvement | Product Manager | No target before five versions were judged. Then more than half should help | KPI 2 and 3 |
| Extra | Approval latency | Mean of decided − requested. Steps that are approved in the moment they are requested do not count | Approvals | Weekly | Product Manager | Median of two weeks for each priority. The first target is that nine of ten approvals stay within their limit | Approvals that are later reversed |

The F1 score combines precision and recall in one number. Averages are reported with the number of cases and the highest value, because a small set can hide one long delay. KPIs with no cases are reported as "no data", not as zero.

## Cost of the agents

The brief asks whether the agents create more work than they save. Four counts from each run will support the answer:

- Corrections made by a person to a report, task or proposal
- Approvals requested, and how many were rejected
- Reminders that were not needed
- Failures that needed a person

The answer is in the [evaluation report](../performance/evaluation-report.md).
