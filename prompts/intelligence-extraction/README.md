# Intelligence Extraction

There is no separate prompt in this folder. The report prompt extracts decisions, actions, dependencies and document changes in the same call. A second call would cost more, and its results could contradict the report.

| Part | Where |
|---|---|
| Extraction rules | [transcript-report 1.1.0](../transcript-report/v1.1.0.md) |
| Destination of each item, field `documentation_impact` | [report.schema.json](../transcript-report/report.schema.json) |
| Exact change to a document | [document-change 1.3.0](../document-change/v1.3.0.md) |
| Rules as skills | [Decision extraction](../../skills/prompt-engineering/decision-extraction.skill.md), [action-item extraction](../../skills/prompt-engineering/action-item-extraction.skill.md) |
