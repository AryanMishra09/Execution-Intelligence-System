# Communication & Execution Intelligence System

This system turns meetings into finished work. It reads a meeting transcript, finds the decisions and promises, drafts the tasks and the document changes, and asks the right person before anything counts. After that it watches the clock, so a delay is noticed before somebody has to ask.

I built it for an interview assignment (brief v2.0, 22 December 2026). It is a working prototype with synthetic people, meetings and documents. It is not a finished product.

## The problem

A team talks in one tool, plans in a second, writes documents in a third and builds in a fourth. People carry each decision from one tool to the next. On the way, promises have no owner, documents contradict what was decided, and nobody sees a blocker until the date has passed.

## What the system does

```mermaid
flowchart LR
  A[Meeting transcript] --> B[Report<br/>every quote checked]
  B --> C[Drafts<br/>decisions, tasks, document changes]
  C --> D{A person<br/>approves}
  D -->|yes| E[Task in Fibery]
  D -->|yes| F[Meeting in Calendar]
  C --> G[Pull request in GitHub]
  G --> H{The owner<br/>merges}
  E --> I[Work, reminders, review]
  I --> J[Accepted result]
  J --> K[Measures and feedback]
  K -->|tested change| B
```

| Part | Job | Example |
|---|---|---|
| The model reads | Understands language | Finds who promised what in a stand-up |
| The code decides | Checks quotes, permissions, time limits and duplicates | A critical task without an answer is late after 30 minutes |
| People commit | Approve, merge, choose owners | An agent can propose a document change, but it cannot merge it |

Six agents share the work: Meeting Intelligence, Communication, Project Management, Documentation, Observability and Orchestration. Each step is stored as an event with its source, so any result can be traced back to the sentence in the meeting that caused it.

## See it in five minutes

You need Docker. No account and no key is needed.

```bash
cp .env.example .env          # enter POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB and DATABASE_URL
docker compose up -d --build
open http://localhost:3000
```

Click "Watch it work", choose the first story, then click "Next step" until it ends.

| Page | What it answers |
|---|---|
| `/` Overview | What is this, and why does it exist? |
| `/demo` Scenarios | Does it work? Six stories, step by step, with the reason for each step |
| `/meeting` Live meeting | When does the assistant speak in a meeting, and when is it silent? |
| `/assignment` Assignment check | Which points of the brief are built, partly built or open? |
| `/measures` Measures | How fast do people answer, and does the work get finished? |
| `/limits` Limits | What was not tested, and where is a person needed? |
| `/runs` All runs | The stored records and the dashboard of each run |

The same stories run in the terminal with `docker compose run --rm app node src/main.ts scenario all`.

## The scenarios

| | Question | What happens |
|---|---|---|
| A | Does a decision in a meeting turn into finished work? | Stand-up, follow-up meeting, decision, document change, task, handoff, review, closure |
| B | What happens when somebody does not answer? | One reminder, a reported blocker, the right people told, the delay measured |
| C | How does an outdated document get corrected? | Contradiction found, change proposed, owner approves and merges |
| D | Does the system get better from complaints? | Feedback, pattern, proposal, test, approved release |
| E | What happens when a tool fails? | Missing transcript, retry, recovery, no duplicate task |
| F | Does it help in a meeting, and when work changes hands? | My addition: live assistant, handoff, new date, failed review |

## Status

| State | Parts |
|---|---|
| Works with the real service | AI model (OpenAI), Fibery, GitHub, Google Calendar, Google Drive, MCP server |
| Simulated | Google Chat and Google Meet. They need a Google Workspace account. The people in the scenarios answer from a script |
| Waits for a person | Final approval of the SOPs and skills by the interviewer, and the answers to my clarifying questions |

Live Google Chat is a P0 item of the brief, so this gap matters. All gaps are listed in [limitations](limitations.md).

## Read next

| Document | Content |
|---|---|
| [How it works](docs/07-how-it-works.md) | The system in plain language |
| [Submission map](docs/submission-map.md) | The 18 required items and where they are |
| [Demonstration script](docs/demonstration.md) | What is shown, and in which order |
| [Architecture](architecture/system-architecture/README.md) | Components, data and permissions |
| [Evaluation report](evaluation/performance/evaluation-report.md) | Results, baselines and honest answers about impact |

## Development

You need Node.js 24 or newer and Docker. Copy `.env.example` to `.env`, set a database password, and set `DATABASE_URL` to the database on `localhost` with the same password. Then:

```bash
docker compose up -d db
npm ci
npm test
```

| Command | Purpose |
|---|---|
| `docker compose up -d db` | Only the database |
| `npm test` | All tests, without outside services |
| `npm run test:live` | Write, read and delete one test record in Fibery, Calendar and Drive, and read one document from GitHub |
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
| `GET /`, `/demo`, `/meeting`, `/assignment`, `/measures`, `/limits`, `/runs` | The pages described above | Open only on this computer |
| `POST /demo/do` | Buttons of the scenario page | Only from the page itself, on this computer |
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
| `.github/` | Automatic tests on each push, and the pull request form |
| `tests/` | Unit, integration and end-to-end tests, and the synthetic [test data](tests/fixtures/README.md) |
| `evaluation/` | Baseline, performance and the improvement roadmap |

### Project records

- [`execution-journal.md`](execution-journal.md) — daily record of how the work was done.
- [`question-log.md`](question-log.md) — clarifying questions, assumptions, answers, resulting changes.
- [`limitations.md`](limitations.md) — every incomplete item and every simulated step.
- [`.env.example`](.env.example) — all environment variables, with safe defaults and without any secret.

## Secrets

No credential is ever committed. `.env` is git-ignored. Secrets are loaded from a local
`.env` file and rotated after the assignment window. See `.env.example` for the variable names.

## Skills folder note

The brief's `skills/` tree lists seven subfolders while 18 skills are required. Each skill
is placed in the closest folder (or a new folder is added), and the skill→folder mapping is
recorded in `skills/README.md`.
