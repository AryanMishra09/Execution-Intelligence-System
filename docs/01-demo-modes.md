# Demonstration Modes: Live and Simulated

**Status:** all simulated modes work. The language model, GitHub, Fibery, Calendar and Drive have run live. If Chat or Meet is set to live, the service stops with a message, because those connections are not built.

Each external integration has two modes behind the same interface. The agents, rules, idempotency checks and event records are the same in both. Only the connection at the edge changes.

- **Live** calls the real service, using synthetic data and test users.
- **Simulated** uses the prepared data in [`tests/fixtures/`](../tests/fixtures/README.md). Live GitHub reads the project documents from [`sample-project/`](../sample-project/README.md).

## What each mode does

| Integration | Setting | Live | Simulated | Live mode needs |
|---|---|---|---|---|
| Google Chat | `CHAT_MODE` | Chat app sends and receives messages | Messages on the page "Chat and Meet" of the dashboard. Scripted people answer through events in the format of Google Chat | Workspace account |
| Google Meet | `MEET_MODE` | Reads a transcript from a test meeting | Reads a synthetic meeting in the format of the Meet API | Workspace Business Standard or higher |
| Google Calendar | `CALENDAR_MODE` | Reads one test calendar and creates the event, without inviting anyone | Uses the calendars in the scenario file | Google account |
| Google Drive | `DRIVE_MODE` | Saves the report as a working document | Saves it in the database | Google account |
| GitHub | `GITHUB_MODE` | Opens a pull request | Creates a local change proposal | GitHub repository |
| Task platform | `TASKS_MODE` | Creates the task in Fibery | Creates the task in a local store | Fibery workspace |
| Language model | `AI_MODE` | Calls the model | Replays a recorded model response | API key and credit |
| Approver | `APPROVER_MODE` | A person answers on the demonstration page or in the terminal | A named simulated approver | The approver's time |

The people are synthetic and have no Google accounts. In live mode, one test calendar holds the busy times of the whole team, and each event names the person it belongs to.

On the demonstration page, the services are chosen with a tick for each run. The settings in `.env` apply to the command line and the running service.

## Rules

1. The page, the start screen and each step show the mode of every integration.
2. Each execution event records the mode, so a trace shows which steps were live.
3. If a live call fails, the system records the failure. It never switches to simulated mode by itself.
4. A simulated result does not count as evidence that the live integration works.
5. Each run has its own database schema, so one run cannot affect another.
6. Every simulated step is listed in [`limitations.md`](../limitations.md).

## Demonstration plan

The order, times and commands are in the [demonstration script](demonstration.md).

## What is ready

| Item | State |
|---|---|
| Eight transcripts, their Google Meet records, expected results and six scenario files | Drafted. Two AI reviewers checked the expected results, and a person still has to review them |
| Sample PRD, specification and SOP | Drafted |
| Simulated connections | Built |
| Live connections | Written and used live for the language model, GitHub, Fibery, Calendar and Drive |
| Recorded model responses | Recorded from the live OpenAI model for all transcripts and scenarios |

## The synthetic Google Workspace

Until there is a Workspace account, Chat and Meet work with content in the repository:

| Part | Where | How it is used |
|---|---|---|
| Eight meetings with participants and spoken lines | [`tests/fixtures/google-meet/`](../tests/fixtures/google-meet/) | The simulated Meet connection reads them. `npm run synthetic` writes them again after a transcript was changed |
| What people answer, and when | [`tests/fixtures/scenarios/`](../tests/fixtures/scenarios/) | Each answer becomes a Google Chat event, a message or a button. Then the service reads the event |
| The conversation | Dashboard, "Chat and Meet" | Shows both sides, for everyone or for one person |

The person behind an answer is always the sender of the event. A name inside the message is ignored. A test checks this.

When a Workspace exists, three things have to be written: reading the Meet records from Google, receiving Chat events with the sign-in check of Google, and sending messages. The rest stays.

## A clean start

| Command | Effect |
|---|---|
| `npm run clean:demo` | Shows what earlier runs left in Fibery, Calendar, Drive, GitHub and the local database. Deletes nothing |
| `npm run clean:demo -- --yes` | Deletes this list and checks that nothing is left |

Only records with the name of a scenario run are deleted. The busy times in the test calendar stay, because Scenario A needs them. GitHub keeps closed pull requests in its history.
