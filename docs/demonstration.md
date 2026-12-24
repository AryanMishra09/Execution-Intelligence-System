# Demonstration Script

45 minutes: 10 for the walkthrough, 25 for the live run and 10 for questions. Everything is shown from one page, `http://localhost:3000`. It starts with one command:

```bash
docker compose up -d --build
```

## The page

| Part of the page | What it shows |
|---|---|
| Six scenario buttons | Each starts one run. Tick a service to use the real one. Everything else is simulated |
| "Ask me at the main approvals" | You answer for the lead and the reviewer. Other answers are marked "scripted" |
| "Next step" | One click goes on until something happens. "Play" does it alone, at three speeds |
| Steps in the brief | The steps of Section 9.9, ticked when the event behind each one is stored |
| What is happening | One sentence, the lifecycle stage of Section 8.4 and the agent at work |
| From the conversation to the result | The entity chain of Section 8.6. Each box opens its records |
| Who has to answer | Each open request with its time limit |
| Connections | Live, simulated or recorded, with the last use |
| What an agent may not do alone | Each approval, with its level and the person |
| Try it yourself | Four proofs after a run: merge, forbidden action, second delivery, MCP |

Other tabs: the live meeting assistant, measures, limits and all stored runs with their dashboard.

## Before the demonstration

1. Run `docker compose up -d --build` and open the page.
2. Run `npm run clean:demo`, look at the list, then `npm run clean:demo -- --yes`. Every line must say "none left".
3. Run `npm test`, then click "Check all connections". Note which services answer.
4. Practise Scenario C once with GitHub ticked, including the merge. Then clean up again.
5. Open tabs for Fibery, the test calendar on 4 January 2027, the Drive folder and the GitHub repository. Close `.env`.

## Walkthrough, 10 minutes

| Minutes | Show | Main point |
|---|---|---|
| 2 | [How it works](07-how-it-works.md), first two sections | The model reads, the code decides, people commit |
| 3 | [Architecture](../architecture/system-architecture/README.md) | One service, one database, live or simulated connections |
| 2 | Authority table and core terms on the same page | Each kind of information has one owner system. SOP, agent, skill and execution instance, each with an example |
| 2 | The page, line "Stage" | The table below: each lifecycle stage and its component |
| 1 | [Decisions](day2/01-decisions.md) | One choice I would make differently |

| Lifecycle stage | Component | Example in Scenario A |
|---|---|---|
| Observe | Webhook, transcript reader | The stand-up transcript arrives |
| Contextualise | Meeting Intelligence Agent | The report links the dependency to the payment specification |
| Evaluate | Observability Agent, document comparison | The PRD contradicts the decision |
| Decide | People, through approvals | The Technical Lead confirms the tasks |
| Orchestrate | Orchestrator, job table | It checks calendars and sets the time limits |
| Act | Project Management, Communication and Documentation Agents | The task, the message and the pull request |
| Verify | Reviewer, validation record | Ananya checks the work against the criteria |
| Learn | Feedback and improvement records | A complaint becomes a tested prompt version (Scenario D) |

## Live run, 25 minutes

| # | Min | On the page | What to point at | Item in Section 11.2 |
|---|---|---|---|---|
| 1 | 2 | "Check all connections" | Which services answer. State clearly that Google Chat and Meet are simulated | 1 |
| 2 | 8 | Tick Fibery, GitHub, Calendar and Drive, and "Ask me at the main approvals". Start A. A live step takes about three seconds | You are asked before anything is assigned. Open the pull request, the Drive report, the task in Fibery and the meeting at 15:00 | 1, 5 |
| 3 | 2 | "Trace one task backwards and forwards" | From the stand-up to the review. Then open "Versions" at one event: model, prompt and skill | 2, 7 |
| 4 | 2 | "Let an agent try to merge" | Level 4: the request is queued, not executed. The code for GitHub has no merge function | 5, 6 |
| 5 | 1 | "Ask through MCP" | An MCP client inside the service asks for the latency of this task. The connection check used the HTTP address | 1 |
| 6 | 3 | Start B, simulated, "Play" | Late at 16:13, one reminder in the same minute, 41 minutes against a limit of 30 | 3 |
| 7 | 2 | Start E, simulated, then "Deliver the transcript again" | Failure, retry, recovery. The second delivery creates nothing | 4 |
| 8 | 3 | Start D or F, simulated, "Play" | D: a complaint becomes a tested change. F: the assistant in a meeting, a handoff and a failed review | 8 |
| 9 | 2 | "Limits", then "Measures" | What did not work, where automation is not appropriate and where a person is needed | 8 |

Scenario C with live GitHub shows a real merge by a person. The page waits up to 15 minutes for it. I show it if there is time or if somebody asks. It needs about four minutes.

Any step can be run again. A new run does not change an earlier one.

## Questions, 10 minutes

- [Question log](../question-log.md). No answers have arrived yet. The open question that shaped the design most is Q1, about the Workspace account: because of it, every connection has a live and a simulated version behind the same interface.
- One limitation: live Google Chat (L2).
- The next step: measure how many drafts a real lead confirms without a change.

## If something fails

The page shows the error, and the event is stored. Say what it means, then run the same scenario without ticking the service. Say clearly that it is simulated. Do not hide the failed attempt.

## The same without the page

| Purpose | Command |
|---|---|
| All scenarios in Docker | `docker compose run --rm app node src/main.ts scenario all` |
| One scenario | `npm run scenario a` |
| One scenario with live services, approvals in the terminal | `TASKS_MODE=live GITHUB_MODE=live APPROVER_MODE=live npm run scenario a` |
| Slower, for an audience | `DEMO_CLOCK_SCALE=60 DEMO_MAX_WAIT_SECONDS=2 npm run scenario b` |
| Tests | `npm test` |
| Prompt scores, live assistant, Hindi meeting | `npm run evaluate`, `npm run evaluate:moderation`, `npm run evaluate:hindi` |
| Baseline | `npm run report` |
| Connections | `npm run check:connections` |
| Show or delete what test runs left behind | `npm run clean:demo`, `npm run clean:demo -- --yes` |
| MCP server for a local client | `npm run mcp` |
