# Demonstration Script

45 minutes: 10 for the walkthrough, 25 for the live run and 10 for questions. Everything is shown in the browser at `http://localhost:3000`. It starts with one command:

```bash
docker compose up -d --build
```

## The pages

| Page | Use it for |
|---|---|
| Overview | Who does what. Only if somebody asks for the background |
| Scenarios | The live run |
| Live meeting | Play one of 14 meetings and see when the assistant speaks |
| Assignment check | Any question of the type "did you build this?" |
| Measures, Limits, All runs | Evidence, open points and the dashboard of each stored run |

### The scenario page, from top to bottom

| Part | What it shows |
|---|---|
| Six stories | Each starts one run. Tick a service to use the real one. Everything else is simulated |
| "Ask me at the main approvals" | You answer for the lead and the reviewer. Other answers are marked "scripted" |
| "Next step" and "Play" | One click goes on until something happens. "Play" does it alone, at three speeds |
| The road | How far the conversation has come, from the meeting to the result (Section 8.6) |
| The large card | What just happened, why, the evidence, the agent at work and the lifecycle stage (Section 8.4) |
| Who has to answer | Each open request with its time limit |
| Steps of the assignment | The steps of Section 9.9, ticked when the event behind each one is stored |
| Speaker notes | What to say in this story. Keep it closed on a shared screen |
| Tabs | Task board, meeting report, who did what, document change, messages, approvals, connections, event log |
| "Now try to break it" | Up to five proofs after a run: merge, forbidden action, second delivery, transcript without consent, MCP |

## Before the demonstration

1. Run `docker compose up -d --build` and open Scenarios.
2. Run `npm run clean:demo`, look at the list, then `npm run clean:demo -- --yes`. Every line must say "none left".
3. Run `npm test`, then click "Check all connections". Note which services answer.
4. Practise Scenario C once with GitHub ticked, including the merge. It goes into a copy of `main` (D-28). Then clean up again. Do not merge the pull request of a live Scenario A or B: it goes to `main`, and the next live run would find the PRD already corrected. If it happens, use "Revert" on the merged pull request in GitHub.
5. Run Scenario A once, simulated, with "Play", and leave the finished run open. The walkthrough starts there. Run Scenario B once too, so that a stored run is ready if I am late.
6. Open tabs for Fibery, the test calendar on 4 January 2027, the Drive folder and the GitHub repository. Close `.env`.

## Walkthrough, 10 minutes

| Minutes | Show | Main point |
|---|---|---|
| 2 | The finished Scenario A: tab "Task board", then "Trace one task from the meeting to the result" | One decision, followed to accepted work. The model reads, the code decides, people commit |
| 2 | [Architecture](../architecture/system-architecture/README.md) | One service, one database, live or simulated connections |
| 1 | [Stack decisions](../research/architecture-decisions/README.md) | Google Chat narrowly before Slack, because the team uses Workspace. Fibery before Zoho, because of custom fields on the free plan. PostgreSQL from the start. Claude recommended, OpenAI in use |
| 2 | Authority table and core terms on the same page | Each kind of information has one owner system. SOP, agent, skill and execution instance, each with an example |
| 2 | Scenarios, the eight stages in the large card | Each lifecycle stage and its component |
| 1 | [Summary](summary.md), then the [rubric](../prompts/evaluation/rubric.md) | The one measure that decides, and one choice I would make differently, see below |

**The choice I would make differently.** I would approve the expected results before the first scoring run. I approved them on 25 December 2026, when the scores were already known. AI reviewers also checked them only after the first run, and corrected some. One gap is still open: an action in MTG-002 is missing, and the result of prompt 1.3.0 depends on it. So the scores are useful to compare versions, and they are weak proof of quality. Next time a person approves the answers first, and nobody sees a score before that.

Do not explain the background of the assignment. Start with the result, the decisions and what is still missing.

The table [Lifecycle](../architecture/system-architecture/README.md#lifecycle) names the component of each stage and its example in Scenario A. The page lights up the same stages.

## Live run, 25 minutes

Steps 1 to 7 and 9 take 22 minutes and cover all eight items of Section 11.2. Step 8 is extra. The three minutes for it are my reserve, because a live connection can be slow.

| If I am late | Then |
|---|---|
| After step 2, by more than two minutes | Leave out step 8 |
| After step 5, by more than four minutes | Leave out step 8, and show the stored run of Scenario B under "All runs" instead of a new one |
| At any time | Never leave out step 4, step 7 or step 9. They show the limits of the system, and nobody can see those in a slide |

| # | Min | On the page | What to point at | Item in Section 11.2 |
|---|---|---|---|---|
| 1 | 2 | "Check all connections" | Which services answer. State clearly that Google Chat and Meet are simulated | 1 |
| 2 | 8 | Tick Fibery, GitHub, Calendar and Drive, and "Ask me at the main approvals". Start A. A live step takes about three seconds. If time runs short, use "Play" after the second meeting | You are asked before anything is assigned. Open the pull request, the Drive report, the task in Fibery and the meeting at 15:00 | 1, 5, 6 |
| 3 | 2 | Tab "Task board", then "Trace one task from the meeting to the result" | From the stand-up to the review, with the handoff from Karan to Nikhil. Then tab "Event log", and open "Versions" at one event: model, prompt and skill | 2, 7 |
| 4 | 2 | "Let an agent try to merge" | Level 4: the request is queued, not executed. The code for GitHub has no merge function | 5, 6 |
| 5 | 1 | "Ask through MCP" | An MCP client inside the service asks for the latency of this task. The connection check used the HTTP address | 1 |
| 6 | 3 | Start B, simulated, "Play" | Late at 16:13, one reminder in the same minute, 41 minutes against a limit of 30 | 3 |
| 7 | 2 | Start E, simulated, then "Deliver the transcript again" | Failure, retry, recovery. The second delivery creates nothing | 4 |
| 8 | 3, optional | Start D or F, simulated, "Play" | D: a complaint becomes a tested change. F: the assistant in a meeting, a new date and a failed review | 8 |
| 9 | 2 | "Limits", then "Measures" | What did not work, where automation is not appropriate and where a person is needed | 8 |

Scenario C with live GitHub shows a real merge by a person. The page waits up to 15 minutes for it. I show it if there is time or if somebody asks. It needs about four minutes.

Any step can be run again. A new run does not change an earlier one.

## Governance in eight places

If somebody asks "where is this enforced?", this table answers it.

| Topic | Code | Test | Where to click |
|---|---|---|---|
| Consent | [agent.ts](../agents/meeting-intelligence/agent.ts) | [safety.test.ts](../tests/integration/safety.test.ts) | "Send a transcript without consent" |
| Private and confidential talks | [confidential.ts](../src/confidential.ts) | [fourth-check.test.ts](../tests/integration/fourth-check.test.ts) | No scenario. Show the test |
| Permission levels | [governance.ts](../src/governance.ts) | [rules.test.ts](../tests/unit/rules.test.ts) | "Let an agent try to merge", and the forbidden action |
| Approval by a person | [governance.ts](../src/governance.ts) | [safety.test.ts](../tests/integration/safety.test.ts) | Scenario A with "Ask me at the main approvals" |
| Duplicates | [idempotency.ts](../src/idempotency.ts) | [safety.test.ts](../tests/integration/safety.test.ts) | "Deliver the transcript again" |
| Versions | [skills.ts](../src/skills.ts) | [skills.test.ts](../tests/unit/skills.test.ts) | Tab "Event log", then "Versions" |
| Audit | [governance.ts](../src/governance.ts) | [safety.test.ts](../tests/integration/safety.test.ts) | Tab "Approvals" |
| Secrets and personal data | [redact.ts](../src/redact.ts) | [rules.test.ts](../tests/unit/rules.test.ts) | Nothing to click. `.env` is not in Git, and replies and transcripts are cleaned before they are stored |

## Questions, 10 minutes

- [Question log](../question-log.md). Eight questions were answered by the brief, nine are my decisions, and three are open and not needed. The one that shaped the design most is Q1, about the Workspace account. I had none, so every connection has a live and a simulated version behind the same interface.
- One limitation: live Google Chat (L2).
- The weakest point of the design: the Technical Lead confirms every task. If the lead is away, new work stops. The rules for a deputy are written and not built (L52, D-62). I did not add them this close to the demonstration, because they change who may approve something in about 45 places.
- The next step: measure how many drafts a real lead confirms without a change.

## If something fails

The page shows the error, and the event is stored. Say what it means, then run the same scenario without ticking the service. Say clearly that it is simulated. Do not hide the failed attempt.

## The same without the page

| Purpose | Command |
|---|---|
| All scenarios in Docker | `docker compose run --rm app node src/main.ts scenario all` |
| One scenario | `npm run scenario a` |
| One scenario with live services, approvals in the terminal | `TASKS_MODE=live GITHUB_MODE=live CALENDAR_MODE=live DRIVE_MODE=live APPROVER_MODE=live npm run scenario a`. Its trace is saved as `scenario-a-live.md`, next to the simulated one |
| Slower, for an audience | `DEMO_CLOCK_SCALE=60 DEMO_MAX_WAIT_SECONDS=2 npm run scenario b` |
| Tests | `npm test` |
| Prompt scores, live assistant, Hindi meeting | `npm run evaluate`, `npm run evaluate:moderation`, `npm run evaluate:hindi` |
| Baseline | `npm run report` |
| Connections | `npm run check:connections` |
| Show or delete what test runs left behind | `npm run clean:demo`, `npm run clean:demo -- --yes` |
| MCP server for a local client | `npm run mcp` |
