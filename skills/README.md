# Skills

A skill is a reusable instruction with fixed inputs, outputs and rules. An agent uses it, and an SOP says when. The brief asks for 18 skills (Section 5.2). All 18 are specified with the eleven elements in Section 5.3. All 18 are built. The three for running meetings use a simulated caption source, because a live Google Meet source needs a Workspace account.

| # | Skill | Version | Owner agent | MCP tool | Built |
|---|---|---|---|---|---|
| 1 | [Meeting classification](transcription/meeting-classification.skill.md) | 1.0.0 | Meeting Intelligence | `follow_meeting` | Yes |
| 2 | [Live communication context analysis](transcription/live-context-analysis.skill.md) | 1.0.0 | Communication | `follow_meeting` | Yes |
| 3 | [Meeting moderation](transcription/meeting-moderation.skill.md) | 1.0.0 | Communication | `follow_meeting` | Yes |
| 4 | [Multilingual transcript normalisation](transcription/transcript-normalisation.skill.md) | 1.1.0 | Meeting Intelligence | `get_transcript_report` | Yes |
| 5 | [Transcript to report](transcription/transcript-to-report.skill.md) | 1.1.0 | Meeting Intelligence | `get_transcript_report` | Yes |
| 6 | [Decision extraction](prompt-engineering/decision-extraction.skill.md) | 1.1.0 | Meeting Intelligence | `get_transcript_report` | Yes |
| 7 | [Action-item extraction](prompt-engineering/action-item-extraction.skill.md) | 1.1.0 | Meeting Intelligence | `get_transcript_report` | Yes |
| 8 | [PRD intelligence extraction](documentation/prd-extraction.skill.md) | 1.4.0 | Documentation | `propose_document_change` | Yes |
| 9 | [SOP intelligence extraction](documentation/sop-extraction.skill.md) | 1.0.0 | Documentation | `propose_improvement` | Yes |
| 10 | [Task creation and delegation](delegation/task-delegation.skill.md) | 1.2.0 | Project Management | `check_task_details` | Yes |
| 11 | [Task progress evaluation](delegation/progress-evaluation.skill.md) | 1.1.1 | Project Management | `check_progress_update` | Yes |
| 12 | [Handoff validation](handoffs/handoff-validation.skill.md) | 1.1.0 | Project Management | `check_handoff` | Yes |
| 13 | [Communication latency detection](latency-detection/latency-detection.skill.md) | 1.2.0 | Observability | `measure_latency` | Yes |
| 14 | [Meeting scheduling](scheduling/meeting-scheduling.skill.md) | 1.2.0 | Communication | `find_meeting_slot` | Yes |
| 15 | [User feedback analysis](feedback-analysis/feedback-analysis.skill.md) | 1.0.0 | Observability | `check_feedback` | Yes |
| 16 | [Research to improvement](continuous-improvement/research-to-improvement.skill.md) | 1.0.0 | Observability | `propose_improvement` | Yes |
| 17 | [Execution trace analysis](latency-detection/trace-analysis.skill.md) | 1.1.0 | Observability | `find_anomalies` | Yes |
| 18 | [SOP and skill versioning](versioning/versioning.skill.md) | 1.0.0 | Orchestration | `list_skills` | Yes |

I approved all 18 skills as their author on 25 December 2026. Version 1.2.0 of latency detection is newer and not approved yet. They keep the status "draft" until the interviewer gives the final approval (Q2).

## How a skill is used

- The service reads the ID, version, owner and tool from each skill file at the start. A file without them stops the service.
- Each event stores the version of the skill behind it, next to the prompt and model version.
- An MCP client can read every skill file as a resource with the address `skill://<id>`. Built skills also have a tool, listed above. The [registry](../integrations/mcp/registry.ts) states the owner and access of each tool.
- Skills 4 to 7 share one prompt and one model call. Four separate calls would cost more and could contradict each other. They stay separate skills because their rules and tests differ.

## Folders

The brief lists seven folders for 18 skills. Each skill is in the closest one. I added `scheduling/`, `continuous-improvement/` and `versioning/`, because nothing in the list fits.
