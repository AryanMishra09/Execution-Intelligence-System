# Skills — folder mapping

The brief's `skills/` tree lists seven subfolders, while 18 skills are required (§5.2, §10.3).
Each of the 18 skills is placed in the closest existing folder, with new folders added where
nothing fits. This table is the authoritative skill → folder mapping.

| # | Skill (§5.2) | Folder |
|---|---|---|
| 1 | Meeting classification | `transcription/` |
| 2 | Live communication context analysis | `transcription/` |
| 3 | Meeting moderation | `transcription/` |
| 4 | Multilingual transcript normalisation | `transcription/` |
| 5 | Transcript-to-report | `transcription/` |
| 6 | Decision extraction | `prompt-engineering/` |
| 7 | Action-item extraction | `prompt-engineering/` |
| 8 | PRD intelligence extraction | `documentation/` |
| 9 | SOP intelligence extraction | `documentation/` |
| 10 | Task creation and delegation | `delegation/` |
| 11 | Task progress evaluation | `delegation/` |
| 12 | Handoff validation | `handoffs/` |
| 13 | Communication latency detection | `latency-detection/` |
| 14 | Meeting scheduling | `scheduling/` *(new folder)* |
| 15 | User feedback analysis | `feedback-analysis/` |
| 16 | Research-to-improvement | `continuous-improvement/` *(new folder)* |
| 17 | Execution trace analysis | `latency-detection/` |
| 18 | SOP and skill versioning | `versioning/` *(new folder)* |

> New folders (`scheduling/`, `continuous-improvement/`, `versioning/`) are created when the
> corresponding skills are implemented.

## Skill standard

Every skill is specified to all eleven elements (§5.3): purpose, input requirements, output
schema, execution instructions, required context, tool dependencies, decision rules,
error-handling, validation criteria, human-approval requirements, test cases. Skills are
version-controlled and reusable across agents.
