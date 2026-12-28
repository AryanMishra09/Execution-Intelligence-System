# How the System Works

A plain guide to the running system. It follows one real run of Scenario A, then explains each part and where its code is.

## In one paragraph

A meeting transcript arrives. A language model turns it into a structured report, and the code checks every quote in that report against the transcript. From the report, the system drafts tasks, proposes a follow-up meeting and proposes a correction to an outdated document. People approve the steps that commit someone. The system then watches the clock: if nobody accepts a task in time, it reminds them, and if work is blocked, it tells the person who can unblock it. Every step is stored as an event, so the full story of a task can be rebuilt later.

## The rule behind the design

**The model reads. The code decides. People commit.**

| Who | Does | Example |
|---|---|---|
| Model | Understands language | "I can take it, but my access has expired" means accepted, and blocked |
| Code | Checks facts, permissions, time and duplicates | Only the task owner can accept a task |
| Person | Approves what binds other people | The Technical Lead confirms tasks before they are assigned |

## See it running

Open `http://localhost:3000`. The first page explains the idea with pictures. "Watch it work" leads to the scenarios. Each click on "Next step" shows what happened, which agent worked, who has to answer and what is stored. The page starts the same scenarios as the command line. It has no logic of its own.

## Scenario A, step by step

| Time | What happens | Why it matters |
|---|---|---|
| 4 Jan, 10:05 | The stand-up transcript arrives. The report finds no decision and one follow-up meeting | The system does not invent a decision |
| 10:05 | It checks three calendars and proposes 15:00 | This is the first time that is free for all three and leaves two hours to reply |
| 10:14 | The Technical Lead looks at the three open actions of the stand-up and says that none of them needs a ticket | A small promise in a meeting does not have to become a task |
| 10:20 to 11:34 | Three people accept. Only then is the event created | No reply never counts as yes |
| 15:36 | The second transcript arrives. The report finds four decisions and drafts three tasks | Drafts commit nobody |
| 15:41 | The Technical Lead confirms. A pull request proposes the PRD correction, and the task goes to Karan | The approved PRD itself has not changed |
| 15:52 | Karan accepts | The 30-minute clock stops |
| 5 Jan, 11:30 | Karan hands the task to Nikhil, with the state of the work and the open question | A handoff without its eight parts is refused |
| 11:45 | Nikhil accepts, and becomes the owner | Until then, Karan stays responsible |
| 16:05 | The hourly check finds two open points: a draft that nobody confirmed or dismissed, and a pull request that Meera has not reviewed | Work that nobody mentions is still visible |
| 16:40 | Nikhil submits. Ananya gets the acceptance criteria | "Done" from the owner does not close a task |
| 6 Jan, 11:10 | Ananya accepts, and the task closes | The reviewer is never the owner |
| After | The agent asks to merge the pull request. The request waits for a person | The agent cannot change approved knowledge |

The stored trace is in [scenario-a.md](../observability/execution-traces/scenario-a.md). The [other scenarios](../observability/execution-traces/) have their own.

## The parts

| Part | In simple words | Code |
|---|---|---|
| Orchestrator | Receives every input and decides which agent works next | [orchestrator.ts](../agents/orchestration/orchestrator.ts) |
| Meeting Intelligence | Turns a transcript into a checked report | [agent.ts](../agents/meeting-intelligence/agent.ts), [transcript.ts](../agents/meeting-intelligence/transcript.ts) |
| Communication | Sends messages, finds meeting times, reads replies | [agent.ts](../agents/communication/agent.ts) |
| Project Management | Drafts, assigns and updates tasks | [agent.ts](../agents/project-management/agent.ts) |
| Documentation | Writes the proposed document change | [agent.ts](../agents/documentation/agent.ts) |
| Observability | Knows the time limits, measures delay and builds the chronology | [agent.ts](../agents/observability/agent.ts) |
| Permission check | Every agent action passes through one function | [governance.ts](../src/governance.ts) |
| Duplicate protection | Creates something in another system at most once | [idempotency.ts](../src/idempotency.ts) |
| Job table | A to-do list with times. It also works as the alarm clock | [jobs.ts](../src/jobs.ts) |
| Events | Checks and stores each step. The running service also prints it as one line of JSON | [events.ts](../src/events.ts) |
| Integrations | The connections to other tools, live or simulated | [integrations/](../integrations/ports.ts) |
| Service | Receives signed messages, runs waiting jobs and shows the dashboard | [server.ts](../src/server.ts), [main.ts](../src/main.ts) |
| Scenario page | Runs a scenario step by step and explains each step | [demo.ts](../src/demo.ts), [demo-page.ts](../observability/dashboards/demo-page.ts), [story.ts](../observability/dashboards/story.ts) |
| Dashboard | Pages for one run, read from the stored events | [dashboard.ts](../observability/dashboards/dashboard.ts), [graphics.ts](../observability/dashboards/graphics.ts) |
| Other pages | Overview, assignment check, live meeting, measures and limits | [pages.ts](../observability/dashboards/pages.ts), [assignment.ts](../observability/dashboards/assignment.ts) |
| Live assistant | Reads a meeting minute by minute. The model names a signal, and a table decides whether to speak, write or stay silent | [moderation.ts](../agents/communication/moderation.ts) |
| MCP server | Lets another AI client use the same functions, with the same limits | [registry.ts](../integrations/mcp/registry.ts) |
| Skills | One file for each method: rules, limits and tests | [skills/](../skills/README.md) |

## Ten ideas to understand

**1. Duplicate protection.** Each created item has a key made of the meeting, the item and the target system, for example `MTG-002:MTG-002-A2:tasks`. The system saves the key before it creates anything. If the same request comes again, it returns the first result. If the reply was lost, it searches the other system for the key before it tries again.

**2. Permissions.** Each action has a level from 1 (acts alone) to 4 (only recommends). An approval is valid for one action on one target. Merging a pull request is level 4, and the GitHub interface in the code has no merge operation at all.

**3. The job table.** "Check at 16:13 whether Karan has accepted" is a row in a table. If the service restarts, the row is still there. Each message is saved completely or not at all, so a failure in the middle leaves nothing half-done. A failed job is tried again after 5, 10 and 20 minutes. Then it stops, and a person is told.

**4. The scenario clock.** A scenario covers three days but runs in about a second, because the clock jumps to the next event. Time limits count working minutes, 10:00 to 19:00 on weekdays, without public holidays. `DEMO_CLOCK_SCALE` and `DEMO_MAX_WAIT_SECONDS` slow it down for an audience.

**5. Recorded answers.** Simulated mode replays answers that a real model gave earlier to exactly the same request. If a prompt changes, the old answer no longer fits and the run stops with a message. An old answer can never be shown for a new prompt.

**6. Agent, skill and tool.** An agent is responsible for a kind of work and has its own permissions. A skill is the written method it follows. A tool is how a program calls that method. Example: the Observability Agent uses the skill "latency detection", and an outside client can call it with the tool `measure_latency`.

**7. An expected delay is not a problem.** A task that waits for an answer is listed as an expected delay until the time limit for that answer has passed. After that it is a problem, and it belongs to the person who owes the answer.

**8. Some conversations stay out.** A one-to-one is not kept: no report, no transcript, only a note that it was left out. If somebody does not agree to the recording, nothing is processed. A private matter goes to a higher level only after a person has approved it. A meeting marked as confidential gets its tasks, but its words are not copied to Drive, GitHub, the calendar or the dashboard.

**9. Every request has a way back.** An owner can ask a question, and the lead's answer becomes a note on the task. The lead can say that a draft is not needed. Who gives no answer gets one reminder. It names the time when the next person is told, so nobody is reported before that time. The system does not know yet that somebody is on leave ([L52](../limitations.md)).

**10. Fibery owns the task, but not the approval.** If somebody changes the owner or the date there, the system follows within an hour. If somebody sets a task to "accepted" by hand, the system sets it back, because the reviewer has not answered.

## The six scenarios in one line each

| Scenario | Story |
|---|---|
| A | A stand-up shows a missing decision. The system finds a time for the right people, reads the second meeting, proposes the document change and follows the task through a handoff until it is accepted |
| B | A developer does not answer. The system reminds once, finds the person who can remove the blocker, and measures the delay |
| C | The document owner checks the proposed change and a person merges it. Then the decision counts as approved, and the task and the meeting record name the new text |
| D | Two people complain about reports. The system checks both complaints, sees a pattern, tests a new prompt version and lets the Product Manager decide |
| E | A transcript does not arrive. The system notices it, tries again, and ignores the second copy |
| F | My addition. The assistant helps during a stand-up. Then a task changes hands, moves its date, fails a review and is accepted after rework |

## A good example of what went wrong

In the meeting, Rohan asks: "What gap between them?" Ananya answers: "One minute, then five, then fifteen." The retries therefore start after about 1, 6 and 21 minutes. The system wrote "at 1, 5 and 15 minutes", which reads as times from the start.

My first fix changed the report prompt. It did not help and made other results worse, so I returned to the earlier version. The real cause was that the documentation step never saw the question. It now receives the lines around each decision. Even then, one sentence could be read in two ways, and a reviewer found it. The proposal now says "1 minute, 5 minutes and 15 minutes after the failed attempt that they follow". The full story is [IMP-001](../evaluation/improvement-roadmap/README.md).

## What is real and what is simulated today

| Part | Today |
|---|---|
| Database, jobs, permissions, duplicate protection, events, time limits | Real |
| Model answers | Real answers from an OpenAI model, replayed by default, live with `AI_MODE=live` |
| GitHub pull request | Simulated by default. It has been opened live several times. Merging is always done by a person |
| Fibery | Simulated by default. Scenarios A to E have also run with live tasks |
| Calendar, Drive | Simulated by default. Used live since 24 December 2026 |
| Chat, Meet | Simulated, with content in the formats of Google. The dashboard shows it on its own page |
| People's replies | Scripted in the scenario files |
| Approvals | Scripted, or by you on the demonstration page or in the terminal |

## Run it

```bash
docker compose up -d --build                                   # database and service
docker compose run --rm app node src/main.ts scenario all      # all six scenarios
```

For development, start only the database with `docker compose up -d db`, then use `npm run scenario a`, `npm test`, `npm run evaluate` and `npm run check:connections`. All pages are at `http://localhost:3000`.

To run slowly for an audience, set `DEMO_CLOCK_SCALE=60` and `DEMO_MAX_WAIT_SECONDS=2` in `.env`. Each pause is then at most two seconds.
