# KPI Definitions

**Status:** draft, version 0.1.0. No baselines exist yet. They will come from synthetic runs on Days 4 and 5, so they will describe the system's behaviour and not business results.

**Targets:** none are set. After the first runs, the owner sets a target from the baseline and reviews it once real usage data exists.

| # | KPI | Formula | Source | Frequency | Owner |
|---|---|---|---|---|---|
| 1 | Transcript processing success rate | Reports that pass all checks ÷ transcripts received | Events | Each run | Technical Lead |
| 2 | Decision extraction accuracy | F1 score against expected decisions | Evaluation | Each prompt version | Technical Lead |
| 3 | Action-item extraction accuracy | F1 score against expected actions | Evaluation | Each prompt version | Technical Lead |
| 4 | Approved changes correctly incorporated | Approved changes merged without correction ÷ approved changes | GitHub, document changes | Weekly | Product Manager |
| 5 | Average acknowledgement latency | Mean of acknowledged − assigned | Events | Daily | Technical Lead |
| 6 | Average response latency | Mean of meaningful reply − request | Communication events | Daily | Product Manager |
| 7 | Unresolved communication requests | Requests past due without an outcome ÷ requests | Communication events | Daily | Product Manager |
| 8 | Tasks with complete ownership and timeline | Tasks with owner, reviewer and due date ÷ active tasks | Fibery | Daily | Technical Lead |
| 9 | On-time delivery rate | Tasks accepted by the original due date ÷ tasks accepted | Events | Weekly | Technical Lead |
| 10 | Repeated status updates | Updates without new information ÷ updates | Task updates | Weekly | Technical Lead |
| 11 | Handoff acceptance latency | Mean of accepted − initiated | Events | Weekly | Technical Lead |
| 12 | Blocker resolution time | Mean of resolved − raised | Events | Weekly | Technical Lead |
| 13 | First-pass acceptance rate | Tasks accepted at first validation ÷ tasks validated | Events | Weekly | QA Engineer |
| 14 | Time to detect failures | Mean of detected − time the event was due | Events | Each failure | Technical Lead |
| 15 | Time to recover from failures | Mean of recovery verified − failure detected | Events | Each failure | Technical Lead |
| 16 | Actionable feedback | Items with a behaviour, evidence and impact ÷ feedback items | Feedback records | Weekly | Product Manager |
| 17 | Improvement effectiveness | Change in the target measure after release, compared with before | Evaluation and events | Each improvement | Product Manager |

The F1 score combines precision and recall in one number. Averages are reported with the number of cases and the highest value, because a small set can hide one long delay. KPIs with no cases are reported as "no data", not as zero.

## Cost of the agents

The brief asks whether the agents create more work than they save. Four counts from each run will support the answer:

- Corrections made by a person to a report, task or proposal
- Approvals requested, and how many were rejected
- Reminders that were not needed
- Failures that needed a person

These are compared with the manual steps the run replaced. The method and its limits will be stated with the answer.
