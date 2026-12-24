# Communication & Execution Intelligence System

An AI-powered execution intelligence system that turns conversations into structured
organisational knowledge, turns meetings into accountable work, keeps tasks and documents
consistent with decisions, and detects execution delays before people report them.

Built for the interview assignment (brief v2.0, 22 December 2026).

## Status

All five scenarios of the brief, A to E, run from start to end with one command. I added Scenario F for handoffs, rework and the live meeting assistant. The language model, GitHub, Fibery, Google Calendar and Google Drive also run live. Google Chat and Meet are simulated until there is a Workspace account.

| Read first | Content |
|---|---|
| [How it works](docs/07-how-it-works.md) | The system in plain language |
| [Submission map](docs/submission-map.md) | The 18 required items and where they are |
| [Demonstration script](docs/demonstration.md) | What is shown, and in which order |
| [Evaluation report](evaluation/performance/evaluation-report.md) | Results, baselines and honest answers about impact |
| [Limitations](limitations.md) | What is missing, and why |

## Quick start

```bash
# 1. Copy the template and enter your own values (never commit the real file)
cp .env.example .env
# Required: POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, DATABASE_URL

# 2. Start the database, the service and the dashboard
docker compose up -d --build

# 3. Open the demonstration page, choose a scenario and click "Next step"
open http://localhost:3000

# Or run all six scenarios in the terminal
docker compose run --rm app node src/main.ts scenario all
```

No account and no key is needed for this. Without other settings, everything runs in simulated mode with recorded answers from a real model.

## Development

| Command | Purpose |
|---|---|
| `docker compose up -d db` | Only the database |
| `npm ci`, then `npm test` | All tests |
| `npm run scenario a` | One scenario |
| `npm run evaluate` | Scores of the report prompt |
| `npm run evaluate:moderation`, `npm run evaluate:hindi` | The live meeting assistant, and a meeting in Hindi |
| `npm run report` | Baseline of the KPIs |
| `npm run check:connections` | One read-only call to each service |
| `npm run setup:fibery`, `npm run setup:google` | Prepare the live connections |
| `npm run mcp` | MCP server for a local client |
| `npm run synthetic` | Write the synthetic Google Meet records again |
| `npm run clean:demo` | Show what test runs left in the connected services. Add `-- --yes` to delete it |

## Live and simulated modes

Each integration can use the real service or prepared synthetic data. The mode is visible on screen and recorded in every event. See [demonstration modes](docs/01-demo-modes.md).

## HTTP addresses

| Address | Purpose | Protection |
|---|---|---|
| `GET /` | Demonstration page | Opens only on this computer |
| `GET /runs`, `/meeting`, `/measures`, `/limits` | Dashboard of each run, live assistant, KPIs, limitations | Opens only on this computer |
| `POST /demo/do` | Buttons of the demonstration page | Only from the page itself, on this computer |
| `GET /health` | State of the service | None |
| `POST /webhooks/transcript` | Receive a transcript | HMAC signature |
| `POST /inputs` | Receive an answer from a person | HMAC signature |
| `POST /mcp` | MCP over HTTP | Token |

A signed request has the headers `x-timestamp` (milliseconds) and `x-signature`, the HMAC-SHA256 of `timestamp.body` with `WEBHOOK_SECRET`.

## What this is (and isn't)

- **Is:** an execution layer written as code. It has a webhook, a worker, an MCP server, API connections, agents and skills.
- **Is not:** a chat platform, a meeting bot, a general chatbot or a production deployment. It uses synthetic data only.

## Repository layout

| Path | Contents |
|---|---|
| `src/` | Shared service code: database, events, permissions, jobs and the scenario runner |
| `migrations/` | Database schema |
| `docs/` | Guide, requirements, scope, plan, demonstration script and daily records |
| `sample-project/` | Synthetic PRD, specification and SOP. Added to the structure in Section 10.3 |
| `research/` | Technology assessment + per-layer decision records |
| `architecture/` | System architecture, data model, integration + agent-orchestration design |
| `sops/` | Eight SOPs and the governance model |
| `agents/` | Agent code (meeting-intelligence, communication, project-management, documentation, observability, orchestration) |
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
