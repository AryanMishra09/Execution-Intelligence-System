# KPI Definitions

**Status:** draft, version 0.2.0. The first [baseline](baseline.md) comes from synthetic runs, so it describes the system's behaviour and not business results.

**Targets:** none are set, because a target from scripted people would mean nothing. The method for a real team:

1. Measure for two weeks without a target.
2. Take the median, not the best value, as the baseline.
3. The owner sets a target for one KPI at a time, together with a KPI that must not get worse. For example: faster acknowledgement, without more reminders.
4. Look at it again after four weeks. If people work for the number and not for the result, drop it.

| # | KPI | Formula | Source | Frequency | Owner |
|---|---|---|---|---|---|
| 1 | Transcript processing success rate | Reports that pass all checks ÷ transcripts received | Events | Each run | Technical Lead |
| 2 | Decision extraction accuracy | F1 score against expected decisions | Evaluation | Each prompt version | Technical Lead |
| 3 | Action-item extraction accuracy | F1 score against expected actions | Evaluation | Each prompt version | Technical Lead |
| 4 | Approved changes correctly incorporated | Approved changes merged without correction ÷ approved changes | GitHub, document changes | Weekly | Product Manager |
| 5 | Average acknowledgement latency | Mean of acknowledged − assigned | Events | Daily | Technical Lead |
| 6 | Average response latency | Mean of meaningful reply − request | Communication events | Daily | Product Manager |
| 7 | Unresolved communication requests | Requests past due without an outcome ÷ requests | Communication events | Daily | Product Manager |
| 8 | Tasks with complete ownership and timeline | Tasks with owner, reviewer and due date ÷ all open tasks, including drafts. Assigned tasks always have them, so the value shows how many drafts still wait | Service database | Daily | Technical Lead |
| 9 | On-time delivery rate | Tasks accepted by the original due date ÷ tasks accepted | Events | Weekly | Technical Lead |
| 10 | Repeated status updates | Updates without new information ÷ updates | Task updates | Weekly | Technical Lead |
| 11 | Handoff acceptance latency | Mean of accepted − initiated | Events | Weekly | Technical Lead |
| 12 | Blocker resolution time | Mean of resolved − raised | Events | Weekly | Technical Lead |
| 13 | First-pass acceptance rate | Tasks accepted at first validation ÷ tasks validated | Events | Weekly | QA Engineer |
| 14 | Time to detect a missing transcript | Mean of detected − time the transcript was due. Other failed steps are recorded in the moment they fail, so their time to detect is zero by design | Events | Each missing transcript | Technical Lead |
| 15 | Time to recover from failures | Mean of recovery verified − failure detected | Events | Each failure | Technical Lead |
| 16 | Actionable feedback | Items with a behaviour, evidence and impact ÷ feedback items | Feedback records | Weekly | Product Manager |
| 17 | Improvement effectiveness | Share of released versions that got fewer confirmed complaints for each report than the version before. A version is judged after at least five reports made with it, or when it is taken back | Feedback and events | Each improvement | Product Manager |

The F1 score combines precision and recall in one number. Averages are reported with the number of cases and the highest value, because a small set can hide one long delay. KPIs with no cases are reported as "no data", not as zero.

## Cost of the agents

The brief asks whether the agents create more work than they save. Four counts from each run will support the answer:

- Corrections made by a person to a report, task or proposal
- Approvals requested, and how many were rejected
- Reminders that were not needed
- Failures that needed a person

The answer is in the [evaluation report](../performance/evaluation-report.md).
