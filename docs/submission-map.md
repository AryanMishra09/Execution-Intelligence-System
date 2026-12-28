# Submission Map

The 18 items in Section 10.2 of the brief, and where they are. I approved the SOPs and skills as their author on 25 December 2026. Five SOPs and the governance model changed on 28 December, and these changes are not approved yet. The approval by the interviewer is open (Q2).

| No. | Item | Where | State |
|---|---|---|---|
| 1 | Research report | [Technology assessment](../research/technology-assessment/report.md), [decision records](../research/architecture-decisions/README.md) | Complete from documentation, with hands-on checks where I had access. 20 decision records. The 16 sources of the brief were checked again |
| 2 | Architecture | [System architecture](../architecture/system-architecture/README.md), [integrations](../architecture/integrations/README.md) | Complete |
| 3 | Communication SOP | [SOP](../sops/communication/communication-sop.md) | Complete, approved by the author: 16 interaction types, 8 meeting protocols |
| 4 | Project Management SOP | [SOP](../sops/project-management/project-management-sop.md) | Complete, approved by the author |
| 5 | Product Management SOP | [SOP](../sops/product-management/product-management-sop.md) | Complete, approved by the author, short: all 16 parts of the specification |
| 6 | Meeting Intelligence SOP | [SOP](../sops/meeting-intelligence/meeting-intelligence-sop.md) | Complete, approved by the author |
| 7 | Observability SOP | [SOP](../sops/observability/observability-sop.md), [metrics](../observability/metrics/latency-and-interventions.md) | Complete, approved by the author |
| 8 | Feedback and CI/CD framework | [Feedback](../sops/feedback/feedback-sop.md), [continuous improvement](../sops/continuous-improvement/continuous-improvement-sop.md) | Complete, approved by the author, short: all 16 parts of the specification. Two improvements tested. Scenario D shows the whole path |
| 9 | Agent specifications | [Agents](../architecture/agent-orchestration/README.md), [governance](../sops/governance.md) | Complete. Six agents, with reasons for combining the nine |
| 10 | Agent skills | [18 skills](../skills/README.md) | All 18 built |
| 11 | Prompt library | [Prompts](../prompts/), [rubric and results](../prompts/evaluation/rubric.md), [live assistant](../prompts/evaluation/live-assistant-1.0.0.md) | 6 prompts in 14 versions, 5 evaluations of the report prompt |
| 12 | Source code | [src](../src/), [agents](../agents/), [integrations](../integrations/) | Complete for six scenarios |
| 13 | Data architecture | [Data model](../architecture/data-model/README.md), [migrations](../migrations/) | Complete |
| 14 | Integrations | [Integration code](../integrations/) | Model, GitHub, Fibery, Calendar, Drive and MCP used live. Traces of live runs are saved for [Scenario A](../observability/execution-traces/scenario-a-live.md) and [Scenario C](../observability/execution-traces/scenario-c-live.md), with simulated approvals. Live runs opened [thirteen pull requests](https://github.com/AryanMishra09/Execution-Intelligence-System/pulls?q=is%3Apr), for example [number 9](https://github.com/AryanMishra09/Execution-Intelligence-System/pull/9). **Chat and Meet are simulated, so this item does not meet the P0 requirement yet** |
| 15 | Dashboard | [Demonstration page](../observability/dashboards/demo-page.ts), [dashboard](../observability/dashboards/dashboard.ts), `http://localhost:3000` | An overview with pictures, a page that runs the scenarios step by step, the five views of the brief, a check of every module, and pages for Chat and Meet, KPIs, the live assistant and limits |
| 16 | Test suite | [Tests](../tests/) | Unit, integration and end to end. A test against the real services is started by hand |
| 17 | Demonstration | [Script](demonstration.md), [traces](../observability/execution-traces/) | Scenarios A to E, and F for functions that the first five do not show |
| 18 | Evaluation report | [Report](../evaluation/performance/evaluation-report.md), [baseline](../evaluation/baseline/baseline.md), [roadmap](../evaluation/improvement-roadmap/README.md) | Complete for synthetic runs. Scores by a person are open |

Also required: [execution journal](../execution-journal.md), [question log](../question-log.md), [limitations](../limitations.md) and [.env.example](../.env.example).

The check of every section of the brief is in the [review record](day2/03-review.md#check-of-every-section-of-the-brief-24-december-2026).
