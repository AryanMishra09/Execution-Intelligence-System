# Communication & Execution Intelligence System

This system turns meetings into finished work. It reads a meeting transcript, finds the decisions and promises, drafts the tasks and the document changes, and asks the right person before anything counts. After that it watches the clock, so a delay is noticed before somebody has to ask.

I built it for an interview assignment (brief v2.0, 22 December 2026). It is a working prototype with synthetic people, meetings and documents. It is not a finished product.

**Contents:** [Start it](#start-it) · [First look](#first-look-ten-minutes) · [Find your way](#find-your-way) · [What it does](#what-the-system-does) · [Status](#status) · [Commands](#commands) · [Live services](#connect-the-real-services) · [Problems](#if-something-does-not-work) · [Repository](#repository-layout)

## Start it

You need Git and [Docker Desktop](https://www.docker.com/products/docker-desktop/), and it has to be running. No account and no key is needed. Ports 3000 and 5432 must be free.

```bash
git clone https://github.com/AryanMishra09/Execution-Intelligence-System.git
cd Execution-Intelligence-System
cp .env.example .env
```

Add the settings of the local database. The password is only for the database on your computer, so any value works:

```bash
cat >> .env <<'EOF'
POSTGRES_USER=eis
POSTGRES_PASSWORD=local-only
POSTGRES_DB=eis
DATABASE_URL=postgres://eis:local-only@localhost:5432/eis
EOF
```

On Windows without a Unix shell, open `.env` in an editor and fill in these four lines at its end. Then start everything:

```bash
docker compose up -d --build
```

Open **http://localhost:3000**. The first start downloads the images, so it takes longer than the next ones.

| To | Command |
|---|---|
| See whether it runs | `docker compose ps`, or open http://localhost:3000/health |
| Read the log | `docker compose logs -f app` |
| Stop it and keep the data | `docker compose down` |
| Stop it and delete the local data | `docker compose down -v` |

## First look, ten minutes

1. Open **Scenarios** and choose the first story, "Does a decision in a meeting really turn into finished work?" Click **Next step** until it ends, or click **Play**.
2. Under "Now try to break it", click **Let an agent try to merge** and **Deliver the transcript again**. The first is not executed, and the second creates nothing new.
3. In the tab **Task board**, open **Trace one task from the meeting to the result**.
4. Choose another story and play the second one. Somebody does not answer, and the system reacts.
5. Open **Measures** for the figures, and **Limits** for what does not work yet.

Tick "Ask me at the main approvals" before a story to make the decisions yourself.

| Page | What it answers |
|---|---|
| `/` Overview | Who does what in this system? |
| `/demo` Scenarios | Does it work? Six stories, step by step, with the reason for each step |
| `/meeting` Live meeting | When does the assistant speak in a meeting, and when is it silent? |
| `/assignment` Assignment check | Which points of the brief are built, partly built or open? |
| `/measures` Measures | How fast do people answer, and does the work get finished? |
| `/limits` Limits | What was not tested, and where is a person needed? |
| `/runs` All runs | The dashboard of each run, with its five views and all stored events |

## Find your way

**If you have two minutes,** read the [summary](docs/summary.md). **If you have 20 minutes,** read [How it works](docs/07-how-it-works.md), the [architecture](architecture/system-architecture/README.md) and the [evaluation report](evaluation/performance/evaluation-report.md).

| You want to see | Open |
|---|---|
| Each of the 18 required items, and its state | [Submission map](docs/submission-map.md) |
| Why each technology was chosen | [Technology assessment](research/technology-assessment/report.md), [decision records](research/architecture-decisions/README.md) |
| How people and agents should work | [Communication](sops/communication/communication-sop.md), [Project Management](sops/project-management/project-management-sop.md), [Product Management](sops/product-management/product-management-sop.md), [Meeting Intelligence](sops/meeting-intelligence/meeting-intelligence-sop.md), [Observability](sops/observability/observability-sop.md), [Feedback](sops/feedback/feedback-sop.md), [Continuous Improvement](sops/continuous-improvement/continuous-improvement-sop.md), [Agents and Skills](sops/agent-skill-engineering/agent-skill-engineering-sop.md) |
| What an agent may do without a person | [Governance model](sops/governance.md), enforced in [governance.ts](src/governance.ts) |
| The six agents and the 18 skills | [Agents](architecture/agent-orchestration/README.md), [skills](skills/README.md) |
| The main path through the code | [orchestrator.ts](agents/orchestration/orchestrator.ts), it receives each message and starts the agents |
| How a scenario runs | [scenario.ts](src/scenario.ts), its [test data](tests/fixtures/README.md) and the saved [traces](observability/execution-traces/) |
| The data model | [Data model](architecture/data-model/README.md), [migrations](migrations/) |
| The connections and the MCP server | [Integrations](architecture/integrations/README.md), [MCP tools](integrations/mcp/registry.ts) |
| KPIs and their results | [Definitions](evaluation/baseline/kpi-definitions.md), [baseline](evaluation/baseline/baseline.md), [roadmap](evaluation/improvement-roadmap/README.md) |
| What I decided, and why | [Decisions of Day 1](docs/day1/01-decisions.md), [decisions since then](docs/day2/01-decisions.md) |
| What is missing or simulated | [Limitations](limitations.md) |
| Questions and assumptions | [Question log](question-log.md) |
| How the work went, day by day | [Execution journal](execution-journal.md) |
| The order of the live demonstration | [Demonstration script](docs/demonstration.md) |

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
| Simulated | Google Chat and Google Meet, because they need a Google Workspace account. The people in the scenarios answer from a script |
| Different from the brief | The model is OpenAI and not Claude, because I have no Claude key. Claude is still my recommendation |
| Waits for the interviewer | Final approval of the SOPs and skills, and agreement to the two differences above |

Live Google Chat is a P0 item of the brief, so this gap matters. All gaps are listed in [limitations](limitations.md). All results come from synthetic runs, so they show how the system behaves and not how it helps a real team.

## Commands

### In Docker

Nothing else has to be installed.

| Command | Purpose |
|---|---|
| `docker compose run --rm app node src/main.ts scenario all` | All six scenarios in the terminal, with their checks |
| `docker compose run --rm app node src/main.ts scenario b` | One scenario |

### With Node.js

For the tests and for changes of the code you need [Node.js](https://nodejs.org/) 24 or newer. The database still runs in Docker.

```bash
docker compose up -d db
npm ci
npm run typecheck
npm test
```

The tests never call an outside service, whatever is written in `.env`.

| Command | Purpose | Uses real services |
|---|---|---|
| `npm test` | All tests | No |
| `npm run typecheck` | Check the types | No |
| `npm run scenario a` | One scenario, `a` to `f`, or `all` | Only those set to `live` in `.env` |
| `npm start` | The service without Docker. Stop the container first: `docker compose stop app` | Only those set to `live` in `.env` |
| `npm run report` | Calculate the KPI baseline again | No |
| `npm run evaluate` | Scores of the report prompt on eight transcripts | Only with `AI_MODE=live` |
| `npm run evaluate:moderation`, `npm run evaluate:hindi` | The live meeting assistant, and a meeting in Hindi | Only with `AI_MODE=live` |
| `npm run synthetic` | Write the synthetic Google Meet records again | No |
| `npm run mcp` | MCP server for a local client | Only those set to `live` in `.env` |
| `npm run check:connections` | One read-only call to each service | Yes, reads only |
| `npm run test:live` | Write, read and delete one test record in Fibery, Calendar and Drive, and read one document from GitHub | Yes |
| `npm run clean:demo` | List what runs left in the services and in the local database. Add `-- --yes` to delete it | Yes |

## Connect the real services

This is optional. Each service has a mode, `simulated` or `live`. The mode is visible on screen and recorded in every event, see [demonstration modes](docs/01-demo-modes.md).

1. Enter the keys in `.env`. Each variable is explained in [.env.example](.env.example).

   | Service | Variables | Preparation |
   |---|---|---|
   | AI model | `OPENAI_API_KEY` | None |
   | Fibery | `FIBERY_HOST`, `FIBERY_API_TOKEN` | `npm run setup:fibery` |
   | GitHub | `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO` | A token for one test repository |
   | Calendar and Drive | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `npm run setup:google` opens one sign-in and saves `GOOGLE_REFRESH_TOKEN`. Then create a test calendar, enter its ID in `GOOGLE_CALENDAR_ID`, and run the command again |
   | MCP over HTTP | `MCP_TOKEN` | Any long random text |
   | Signed messages | `WEBHOOK_SECRET` | Any long random text |

2. Start the service again with `docker compose up -d --build`.
3. Open **Scenarios** and click **Check all connections**.
4. Tick the services you want before you choose a story. For runs in the terminal, set the modes in `.env`, for example `TASKS_MODE=live`.
5. Clean up with `npm run clean:demo`, look at the list, then `npm run clean:demo -- --yes`.

A run with live GitHub opens a real pull request, and GitHub does not allow anybody to delete it afterwards.

## If something does not work

| What you see | Reason and solution |
|---|---|
| `Cannot connect to the Docker daemon` | Docker Desktop is not running. Start it and try again |
| `set in .env` | The three `POSTGRES_` lines are missing in `.env` |
| `port is already allocated` | Another program uses port 3000 or 5432. Stop it, or change the first port number in `docker-compose.yml` |
| `password authentication failed` | The password in `.env` was changed after the first start. `docker compose down -v` deletes the local data and starts fresh |
| `DATABASE_URL is not set` | A command outside Docker needs the fourth line, `DATABASE_URL` |
| The page is empty under Measures | No scenario has run yet. Play one first |
| A live service fails | Click "Check all connections", then run the same story without ticking that service |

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
| [`agents/`](agents/) | Code of the six agents |
| [`architecture/`](architecture/) | System architecture, data model, integrations and agents |
| [`docs/`](docs/README.md) | Guide, requirements, scope, plan, demonstration script and daily records |
| [`evaluation/`](evaluation/) | KPI definitions, baseline, evaluation report and roadmap |
| [`integrations/`](integrations/) | Google Workspace, GitHub, Fibery, AI model and MCP, each with a simulated version |
| [`migrations/`](migrations/) | Database schema |
| [`observability/`](observability/) | Event schemas, saved traces, time limits and the web pages |
| [`prompts/`](prompts/) | Every version of each prompt, and the evaluations |
| [`research/`](research/) | Technology assessment and decision records |
| [`sample-project/`](sample-project/README.md) | Synthetic PRD, specification and SOP. Added to the structure in Section 10.3 |
| [`skills/`](skills/README.md) | 18 versioned skills. The brief lists seven folders for them, so the page explains which skill is where |
| [`sops/`](sops/) | Eight SOPs, the governance model and the change log |
| [`src/`](src/) | Shared service code: database, events, permissions, jobs and the scenario runner |
| [`tests/`](tests/) | Unit, integration and end-to-end tests, and the synthetic [test data](tests/fixtures/README.md) |
| [`.github/`](.github/) | Automatic tests on each push, and the pull request form |

## Secrets

No key, token or password of a real service is in this repository. They belong in `.env`, which Git ignores. [`.env.example`](.env.example) has all names, with safe defaults. I will replace all keys after the assignment.
