# Demonstration Modes: Live and Simulated

**Status:** design. Implementation starts after the Day 1 checkpoint.

Each external integration has two modes behind the same interface. The agents, rules, idempotency checks and event records are the same in both. Only the connection at the edge changes.

- **Live** calls the real service, using synthetic data and test users.
- **Simulated** uses the prepared data in [`tests/fixtures/`](../tests/fixtures/README.md) and [`sample-project/`](../sample-project/README.md).

## What each mode does

| Integration | Setting | Live | Simulated | Live mode needs |
|---|---|---|---|---|
| Google Chat | `CHAT_MODE` | Chat app sends and receives messages | Local chat view with scripted replies | Workspace account |
| Google Meet | `MEET_MODE` | Reads a transcript from a test meeting | Loads a transcript file | Workspace Business Standard or higher |
| Google Calendar | `CALENDAR_MODE` | Reads availability and creates the event | Uses the calendars in the scenario file | Google account |
| Google Drive | `DRIVE_MODE` | Reads a working document | Reads a local copy | Google account |
| GitHub | `GITHUB_MODE` | Opens a pull request | Creates a local change proposal | GitHub repository |
| Task platform | `TASKS_MODE` | Creates the task in Fibery | Creates the task in a local store | Fibery workspace |
| Claude | `AI_MODE` | Calls the model | Replays a recorded model response | API key and credit |
| Approver | `APPROVER_MODE` | A person approves during the run | A named simulated approver | The approver's time |

With a personal Google account, availability can be checked only for calendars shared with that account. Checking all three participants live needs a Workspace tenant or shared test calendars.

## Rules

1. The start screen and each step show the mode of every integration.
2. Each execution event records the mode, so a trace shows which steps were live.
3. If a live call fails, the system records the failure. It never switches to simulated mode by itself.
4. A simulated result does not count as evidence that the live integration works.
5. Simulated and live runs use separate databases and identifiers, so one cannot affect the other.
6. Every simulated step is listed in [`limitations.md`](../limitations.md).

## Demonstration plan

| Part of the live run | Minutes | Mode |
|---|---|---|
| Show the mode screen, then each live integration working once | 4 | Live |
| Scenario A, from the stand-up to the closed task | 10 | Live where connected, simulated for the rest |
| Scenario B, using the demonstration clock | 4 | Same as Scenario A |
| Scenario E, including the second transcript delivery | 3 | Simulated, because the failure is injected |
| Permission boundary and trace of one task | 2 | Same as Scenario A |
| Repeat one step in the other mode | 2 | Shows that the same logic runs in both |

If a service is unavailable on the day, I restart the affected scenario in simulated mode and say so. The failed live attempt stays in the trace.

## What is ready

| Item | State |
|---|---|
| Eight transcripts, expected results and three scenario files | Drafted. Expected results need my review |
| Sample PRD, specification and SOP | Drafted |
| Live and simulated connections | Not built |
| Recorded model responses | Not available until the first live model run |
