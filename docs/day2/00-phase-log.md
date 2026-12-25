# Day 2: Phase Log

**Theme:** the complete system in simulated mode, with the first live connections. Work date: 23 December 2026.

I started before the answers to the clarifying questions arrived. Every open question has a default, and the parts that depend on an answer are settings or connections that can change. This also brought forward the work planned for Days 3 and 4, so this log covers it.

## Phase 1: finish the access setup

- Docker Desktop was closed, so I started it. PostgreSQL 18 runs in a container and accepts connections only from this computer.
- Local database settings were added to `.env`. The file is ignored by Git.
- One read-only call was made to each service with `npm run check:connections`:

| Service | Result |
|---|---|
| OpenAI | Key works |
| GitHub | Repository readable. `main` is not protected. It was private then and is public now |
| Fibery | The HTTP API works on this workspace. This was an open risk |
| Google | Not tested. The refresh token is missing, because it needs one browser sign-in |

## Phase 2: foundation

- Docker setup, first migration, CI workflow and strict TypeScript.
- Clock, events, permission check, duplicate protection and job table.
- Changes to the drafted schema: a draft task may have empty fields, but an assigned task may not. Events have a sequence number and the clock scale.

## Phase 3: agents and simulated connections

- Five agents and the orchestrator, behind interfaces that live connections will also use.
- Two new prompts: [document change](../../prompts/document-change/v1.0.0.md) and [reply triage](../../prompts/reply-triage/v1.0.0.md).
- OpenAI connected as the live model, because I already had a key.

## Phase 4: evaluation and scenarios

- The report prompt ran on all eight transcripts. See the [results](../../prompts/evaluation/transcript-report-1.0.0.md).
- Scenarios A, B and E pass their checks in Docker. B and E also ran with the live model.

## Phase 5: tests

- 27 tests pass: unit, integration with a real PostgreSQL, and the three scenarios from recorded answers.
- To test the tests, I broke five safeguards on purpose in a copy. Four were caught. The duplicate-protection test did not notice its missing lock, because the simulated service answered too fast for requests to overlap. I added a delay, and the test now fails without the lock.

## Phase 6: live GitHub, Fibery connection and MCP

- Scenario A ran with live GitHub and opened pull request 1. It changes one file and is not merged.
- The Fibery connection is written. The setup stopped, because the API cannot create a Space.
- An MCP server offers the functions of the agents to other clients, first over standard input.

## Phase 7: first independent review

- A separate agent compared the reports with the transcripts and read the code. It found 20 defects. All are fixed and have tests. See the [review record](03-review.md).
- The expected results were corrected where the transcript proves them wrong.
- Report prompt 1.1.0 replaced 1.0.0.

## Phase 8: the retry-gap error

- One check in Scenario A failed on purpose: the proposal must say that the retry times are gaps.
- Report prompt 1.2.0 did not solve it and was rejected. Document prompt 1.2.0 improved it. See [IMP-001](../../evaluation/improvement-roadmap/README.md).

## Phase 9: skills, handoffs and feedback

- 18 skill files with eleven elements each. Every event now stores the skill version.
- Handoffs with eight parts, checks for empty progress updates, findings, feedback records, improvement entries, retention and removal of credentials.

## Phase 10: the running service

- Worker loop, signed webhook, MCP over HTTP and a dashboard with five views.
- Calendar, Drive and the Google sign-in are written and tested against a fake server.
- With `APPROVER_MODE=live`, a person approves in the terminal.

## Phase 11: evaluation and documents

- KPI baseline generated from the runs, evaluation report, six short SOPs, improvement backlog, demonstration script and submission map.
- A second independent review of the new parts. See the [review record](03-review.md).

## Phase 12: repairs after the later reviews

- The second review found 22 defects while all 82 tests passed. The most serious one let the Product Manager decide approvals of other people. All are fixed. See the [review record](03-review.md).
- The third review scored report prompt 1.1.0. It led to a check for copied instructions and to document prompt 1.3.0.
- I replaced saved model answers by accident and restored them from the Docker image. They are now protected.
- A fourth review checked the repairs. Four were incomplete, and some had added new errors. The common cause was that one message changed many records step by step. Each message is now one transaction. See D-26.
- Final state: 114 tests and 29 scenario checks pass, on this computer. The scenario checks also pass in Docker.

## Phase 13: live Fibery (24 December 2026)

- I created the Space by hand. The first setup failed: Fibery refuses a protected database whose fields are not protected. The setup script marks both as protected now.
- Scenarios A, B and E then ran with live tasks. The tasks in Fibery have the right owner, reviewer, date, status and link to the task they wait for.
- One check failed in the first live run, although the tasks were right. It counted tasks in the simulated store. The checks for tasks and for the booked meeting now ask the connected service.
- Result: 29 of 29 scenario checks with live Fibery.

## Phase 14: live Google, Scenarios C and D, cleanup (24 December 2026)

- **Live Calendar and Drive.** After the sign-in, Scenario A ran with live Calendar, Drive, Fibery and GitHub. The meeting was booked at the expected time, 15:00, around the busy times in the test calendar. All 11 checks passed.
- **Expected results.** A separate AI agent checked all eight files against the transcripts. All 120 quotes were right. It found two errors and two missing points, and I corrected them together with four smaller ones. The list is in the [review record](03-review.md). The scores did not change. My own review is still open.
- **Scenario C** is complete. The document owner reviews, a person merges, and GitHub tells the system about it. Then the decisions count as approved, the tasks from these decisions name the changed document, and the meeting gets a change record. With live GitHub, the run stops until a person has merged.
- **Scenario D** is complete. A complaint about a report is checked against the stored report. One case is watched, and two meetings make a pattern. A new prompt version is tested on all transcripts before a person can release it. See D-29 and D-30.
- **Chat and Meet** stay simulated until there is a Workspace. Their content is in the repository in the formats of Google, and the dashboard has a page for it. See D-31.
- **Dashboard:** two more pages, "Chat and Meet" and "KPIs and improvements".
- **Review of the new parts.** It found 16 points. The most important one: an approval did not belong to an exact text. A second look at the repairs found nine more. All are fixed or written down. See the [review record](03-review.md), D-33 and D-34.
- **Second live check** after the repairs: Scenario A passed 11 of 11 checks and Scenario D 10 of 10. Scenario C opened a pull request and stopped at the merge, because no person merged it.
- **Cleanup.** After all tests I deleted everything that they had left in Fibery, Calendar, Drive and GitHub, and the local runs. A second look found nothing. The closed pull requests stay in the list, because GitHub does not delete them. See D-32.

## Phase 15: check against every section of the brief (24 December 2026)

I went through the brief section by section and listed what was only written, only partly built, or missing. The result is in the [review record](03-review.md#check-of-every-section-of-the-brief-24-december-2026). Everything that needs no new account was then built:

- **All 18 skills run.** Four were specified only or built in part before.
- **Live meeting assistant.** It reads a meeting minute by minute, recognises its kind and decides with a table whether to speak. Tested with 14 meetings. See D-37.
- **Task changes.** A new date, a changed scope or another owner is recorded with the old value, the reason and who approved it. A project watch reports work that gets stuck.
- **Document comparison** as a separate step (D-36), and a search over the stored knowledge.
- **Scenario F** with a handoff, a failed review and rework (D-38). All 17 events of the brief now appear in a run.
- **A meeting entirely in Hindi.** The report was refused twice because of one punctuation sign. See D-40.
- **Documents:** the Communication and Project Management SOPs cover their full lists, and there is a change log for the SOPs.

## Phase 16: demonstration page (24 December 2026)

- The page runs all six scenarios step by step. It shows the steps of the brief, the lifecycle stage, the agent at work, open requests, connections and approvals. See D-39.
- Four proofs can be tried after a run: an agent tries to merge, an agent tries a forbidden action, the same transcript arrives again, and an MCP client asks a question.
- I ran all six scenarios in a browser by clicking, with approvals answered on the page. All checks passed.
- Scenario A also ran from the page with live Fibery, GitHub, Calendar and Drive: 11 of 11 checks. A live step takes about three seconds.
- That run showed a weakness. Many clicks did nothing visible, because the system asks GitHub every hour. One click now goes on until something happens.

## Phase 17: last gaps without a new account (24 December 2026)

I built what was still only written in the SOPs and needs neither a Workspace nor an answer:

- **Escalation levels 2 and 3** for late answers, handoffs, blockers, reviews and late work. See D-41.
- **Cancelling and moving a booked meeting**, in the simulated calendar and in the code for Google. I did not try it with the live calendar. See D-42.
- **Milestones** for assignments of more than five working days. The hourly check reports a missed one.
- **Test evidence** is asked for when engineering work is submitted without it. See D-43.
- **Verification, consultation and knowledge transfer** are own message types. Their contracts are in the code, and each has one real use.
- **Specifications and project SOPs** can get a proposed change, not only the PRD. See D-44.
- **Old execution events** are deleted after one year, with the approval of the Product Manager. Events of open tasks and the audit log stay.
- Two older tests changed because the rules changed: a long task now needs a milestone, and a missing answer now reaches the Product Manager as well.
- No prompt changed. All 63 scenario checks still pass. 23 new tests cover the new rules.

## Phase 18: a new interface (24 December 2026)

- The first demonstration page was correct and hard to read. It showed everything at once, mostly as text and tables. I replaced the whole interface. See D-45.
- **Overview** explains the problem and the answer with two pictures. **Scenarios** shows one event at a time in a large card, with the road from the meeting to the result above it. Details are in tabs: task board, who did what, document change, messages, approvals, connections and event log.
- **Assignment check** lists what each module of the brief asks for, its state and where to see it.
- I looked at the pages in a browser in light and dark mode and at the width of a phone. This showed problems that no test finds: names that scrolled out of the picture, a dark icon on a dark ground, and a button that could only fail in some stories.
- Two AI agents reviewed the new rules and the interface. Their 24 findings are repaired and listed in the [review record](03-review.md#review-7-last-gaps-and-the-new-interface). The worst one was invisible in all tests: with a real clock, a task that nobody accepted got no reminder.
- Every scenario now runs the hourly check, as the service does. Scenario A shows a reminder for the late review because of this.
- Scenario A ran once more with live Fibery, GitHub, Calendar and Drive, started from the page in Docker: 11 of 11 checks in 74 seconds.

## Phase 19: a red check on GitHub (24 December 2026)

- GitHub Actions failed for pull request 9, which a live run of Scenario A had opened. The code on `main` was not affected, and its own check was green.
- **Cause:** the pull request corrected the retry rule in the PRD. The tests and the simulated runs read the same file and looked for the old sentence. I repeated it on my computer: with the corrected PRD, 28 of 253 tests failed.
- **Repair:** tests and simulated runs now read a fixed copy of the documents. See D-46. One new test covers this.
- **Check:** all 254 tests pass with the old PRD and with the corrected one.
- This was more than a wrong color. A merge of that pull request into `main` would have broken the simulated Scenarios A, B and C.

## Phase 20: every section once more (24 December 2026)

Four AI agents compared the whole repository with the brief, each with its own sections. They found 58 gaps. This was more than I expected after 254 passing tests.

- **Service:** a lost connection to the database stopped the whole program. It now survives this, and Docker starts it again if it stops for another reason. I tested it by restarting the database. The running service writes its log as JSON lines.
- **Sensitive matters:** a private matter needs an approval before it goes up. One-to-ones are not kept. See D-47 and D-50.
- **Tasks:** the right person decides about scope, and an accepted task stays open while a dependency or a document change is missing. The lead can give an owner to an action that nobody took, or drop it. See D-48 and D-49.
- **Meetings:** only the same subject is joined. A date named in the meeting is used for the search. An incident gets one question about its severity, and the questions of a webinar are grouped. See D-51.
- **Documents:** after a merge, owners of other tasks that name the document are asked whether their task needs a change. The search also covers the working documents of the system in Drive. A checked report is saved as a second document. See D-53.
- **Messages:** each request says until when an answer is needed. The time follows from the priority of the task.
- **Feedback:** the quality check has eight criteria, and a pattern also stores how often it happens.
- **Scenario A** contains a handoff, as Section 9.9 asks. See D-52.
- **Research:** I checked the 16 sources of the brief again and settled the two conflicts between them. See the [technology assessment](../../research/technology-assessment/report.md#the-sources-of-the-brief-checked-again).
- **Second look:** another agent checked these repairs and found 17 more points. They are repaired, see [Review 9](03-review.md#review-9-the-repairs-of-review-8).
- **Check:** all 300 tests and all 64 scenario checks pass, also with the corrected PRD. No prompt was changed.

One full test run had 25 timeouts. The laptop had gone to sleep during it. The next run was clean. For the demonstration this means: keep it awake.

## Phase 21: the last check before the demonstration (24 December 2026)

Four AI agents compared every section of the brief with the repository again. The gaps were smaller than in Phase 20. Most of them had one thing in common: the system asked something, and there was no way to answer.

- **Answers:** a question of an owner reaches the lead. An open question of a meeting gets a person who decides. A missing person or time for a follow-up can be named, and the planning continues. See D-55.
- **Drafts:** the lead can say that a draft is not needed. See D-56.
- **Fibery:** changes made there are compared once an hour, with a rule for each kind of change. See D-54.
- **Meetings:** the same subject with at least two shared people is one meeting. At the deadline, each missing person is reminded once.
- **Confidential meetings** leave no copy of what was said. See D-57.
- **Escalation:** requests without their own timer now also reach the lead and the Product Manager. See D-58.
- **Feedback:** the two missing moments to ask are built: after a corrected report, and after the same correction in two meetings.
- **Demonstration page:** it stayed blank when the cleanup had deleted the run on screen. It now starts fresh. A run from an older version gets a clear message. There is a fifth proof, a transcript without consent.
- **Settings:** in `.env.example`, comments stood behind the values. Docker reads such a comment as part of the value. Each comment has its own line now.
- **Documents:** pull request form, OpenAI in the comparison of models, four open points of the research checked, the mapping from nine agents to six, and corrected claims in several files.
- **Database:** migration 009.
- **Second look:** another agent checked these repairs and found 13 more points. They are repaired, see [Review 11](03-review.md#review-11-the-repairs-of-review-10).
- **Check:** all 339 tests and all 64 scenario checks pass. No prompt was changed.

## Phase 22: figures and leftovers (24 December 2026)

- **Three reviews at the same time:** two agents compared the repository with every section of the brief, and one checked the repairs of Phase 21, which nobody had reviewed.
- **Fibery:** after a follow-up was booked, the page of a task lost its scope and its criteria. The simulated version had hidden it. The page is now always written in full.
- **Figures:** on-time delivery used the moved date instead of the original one, and the number of requests to people left out some kinds of message. Both looked better than they were.
- **Messages:** no more reminders about finished work. The lead can answer a question with a normal message. A repeated proposal names the same time to everybody.
- **Task platform:** a refused message no longer loses what was found in Fibery, and a step that stopped half-way is noticed after an hour. See D-59.
- **Tests:** the four rules without a test have one now.
- **Evaluation:** the four missing parameters of the rubric have scores from an AI reviewer. Redundancy is the weakest, with 28 of 40.
- **Dashboard:** the audit log is on the page with the measures, and the refused merge is in the trace of Scenario A.
- **Demonstration page:** for a moment, it could ask for a decision without showing what was found. Each page is now built from one state of the run.
- **Database:** migration 010.
- **Second look:** one more agent found seven points in these repairs. They are repaired, see [Review 12](03-review.md#review-12-the-third-check-of-every-section).
- **Check:** all 364 tests and all 64 scenario checks pass. The connection test ran live against Fibery, GitHub, Calendar and Drive. No prompt was changed.

## Phase 23: the check on the next morning (25 December 2026)

- **Two reviews at the same time:** one agent read the repository like a strict assessor, from Section 1 to 12. Another one checked the last repairs of Phase 22, which nobody had reviewed.
- **Result against the brief:** no missing function was found, apart from the known open points. Eight statements in the documents were wrong or out of date, for example old question numbers. They are corrected.
- **Questions in chat:** "Let me check" from the lead closed the question of the owner, and the real answer then reached nobody. Now the question stays open.
- **Former owners:** they were still reminded about updates for a task that they had given away. This has stopped.
- **Evidence of live runs:** the submission map now links the pull requests. A live run from the terminal saves its trace under its own name and no longer replaces the simulated one.
- **Live run of Scenario A:** 12 of 12 checks passed with live Fibery, GitHub, Calendar and Drive. Approvals, Chat, Meet and the model answers were simulated. Claude Code then read the task pages directly from Fibery. The main task still has its scope and all five acceptance criteria. The pull request is number 10 and is not merged.
- **Live run of Scenario C:** I merged pull request 11 on GitHub. The system noticed it, marked three decisions as approved knowledge and wrote the change record. 11 of 11 checks passed, see the [trace](../../observability/execution-traces/scenario-c-live.md). The merge went into a copy, so `main` still has the original text. The review by the document owner was simulated.
- **Approvals in the terminal:** Claude Code tested the questions once with live services and "yes" (12 of 12 checks, pull request 12, not merged), and once with "no". After "no", the run stopped and assigned nothing. These answers were a test and not approvals by me, so that trace was not kept.
- **Rehearsal of the demonstration page:** Claude Code ran the connection check, Scenario A with live Fibery, GitHub, Calendar and Drive, all five proofs, and Scenarios B, E and D from the page. All checks passed. The live run took two and a half minutes without explanations, and the script plans eight. Pull request 13 was not merged.
- **Approvals:** I approved the expected results, the eight SOPs, the governance model and the 18 skills. For the SOPs and skills this is the approval of the author. The final approval by the interviewer is open (Q2). I also approved IMP-001 and kept report prompt 1.1.0 (D-30).
- **Check:** all 371 tests and all 64 scenario checks pass. No prompt was changed. Details are in [Review 13](03-review.md#review-13-the-last-repairs-and-the-view-of-an-assessor).

## What did not work

- **Branch protection.** GitHub refused it while the repository was private. I later decided to leave it off, because this is a test repository. See D-27.
- **Pull request 1 has a wrong sentence.** It was opened before the retry-gap error was found. It is closed now and was never merged.
- **Two new prompt versions did not pass my own rule.** Version 1.3.0 solved both reported problems and made one action worse. Version 1.4.0 was meant to repair that action and lost a whole report. I stopped there and did not change the rule.
- **Two runs could share one database schema.** A test failed once out of many runs. I repeated it in parallel until the cause was visible: two runs had started in the same millisecond.
- **The tests on GitHub sometimes failed.** Three of 19 runs on 25 December stopped at Scenario D in the test of the demonstration page. The system was not stuck. Scenario D needs up to 18 seconds on the computers of GitHub, and the test gave up after about 15. With a slowed database the old test failed in the same way. The test now waits up to 60 seconds and checks the same things.
- **Scenario E expected two tasks, and the model found three.** It counted Karan's "Farah can have it today" as a commitment. I did not change the expected result. The scenario now checks what it is meant to prove: the second delivery creates nothing, and each firm action has one task. The difference is listed in the evaluation for review.
- **The model does not answer the same way twice.** Between two live runs on the same stand-up, it reported four actions and then three. This confirms D-08: store the first extraction and reuse it.

## Next

1. A test of prompt 1.3.0 on new transcripts.
2. Chat and Meet, when Q1 is answered.
3. A first practice of the demonstration with a clock.
