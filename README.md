# Communication & Execution Intelligence System

An AI-powered execution intelligence system that turns conversations into structured
organisational knowledge, turns meetings into accountable work, keeps tasks and documents
consistent with decisions, and detects execution delays before people report them.

Built for the interview assignment (brief v2.0, 22 December 2026).

## Status

Planning, sample data and the first design drafts are ready. The system is not built yet. See [`docs/`](docs/README.md) for scope and plan, and [`limitations.md`](limitations.md) for known limits.

## Quick start (planned)

> These commands do not work yet. The service is built from Day 2.

```bash
# 1. Copy the template and enter your own values (never commit the real file)
cp .env.example .env

# 2. Start the service and the PostgreSQL database
docker compose up
```

## Live and simulated modes

Each integration can use the real service or prepared synthetic data. The mode is visible on screen and recorded in every event. See [demonstration modes](docs/01-demo-modes.md).

## What this is (and isn't)

- **Is:** an integration/execution layer written as code — webhook receiver, worker loop,
  MCP server, API clients, agents and skills — over Google Workspace, GitHub, a task
  platform (Fibery) and the Claude API.
- **Is not:** a chat platform, a meeting bot, a general-purpose chatbot, or a production
  deployment. Synthetic data only.

## Repository layout

| Path | Contents |
|---|---|
| `docs/` | Requirements, scope, plan, demonstration modes, architecture sketch and risks |
| `sample-project/` | Synthetic PRD, specification and SOP. Added to the structure in Section 10.3 |
| `research/` | Technology assessment + per-layer decision records |
| `architecture/` | System architecture, data model, integration + agent-orchestration design |
| `sops/` | The SOP set (communication, project-management, product-management, meeting-intelligence, observability, feedback, continuous-improvement) |
| `agents/` | Agent specifications (meeting-intelligence, communication, project-management, documentation, observability, orchestration) |
| `skills/` | Versioned, reusable skill definitions |
| `prompts/` | Prompt library (transcript-report, intelligence-extraction, evaluation) |
| `integrations/` | Google Workspace, GitHub, project-management and MCP integration code |
| `observability/` | Event schemas, execution traces, metrics, dashboards |
| `tests/` | Unit, integration and end-to-end tests, and the synthetic [test data](tests/fixtures/README.md) |
| `evaluation/` | Baseline, performance and the improvement roadmap |

### Project records

- [`execution-journal.md`](execution-journal.md) — daily record of how the work was done.
- [`question-log.md`](question-log.md) — clarifying questions, assumptions, answers, resulting changes.
- [`limitations.md`](limitations.md) — every incomplete item and every simulated step.
- [`.env.example`](.env.example) — environment variable **names only**, never values.

## Secrets

No credential is ever committed. `.env` is git-ignored. Secrets are loaded from a local
`.env` file and rotated after the assignment window. See `.env.example` for the variable names.

## Skills folder note

The brief's `skills/` tree lists seven subfolders while 18 skills are required. Each skill
is placed in the closest folder (or a new folder is added), and the skill→folder mapping is
recorded in `skills/README.md`.
