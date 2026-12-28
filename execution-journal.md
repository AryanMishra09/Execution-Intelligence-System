# Execution Journal

> Updated at the end of each day with the nine points in Section 5.4 of the brief.
>
> **AI assistance (SQ-11):** I use Claude Code during this assignment to help produce documents, sample data and code. Each entry says what it was used for.

---

## Template (copy for each day)

### Day N — <date>
1. **What I understood from the assignment:**
2. **What I researched:**
3. **What assumptions I made:**
4. **What decisions I took:**
5. **Why I took those decisions:**
6. **What I implemented:**
7. **What did not work:**
8. **What I changed:**
9. **What I would improve next:**

---

## Day 1: 23 December 2026, preparation

1. **What I understood from the assignment:** the system must carry a conversation through to a decision, a task, a document change and a validated result, and notice when that path slows down. The scope is larger than five days, so Scenarios A, B and E come first.
2. **What I researched:** the access and cost conditions of Google Workspace, Meet, Fibery, GitHub, Zoho Projects and the Claude API.
3. **What assumptions I made:** A1 to A23 in the [requirements document](docs/00-requirements-gathering.md#3-assumptions).
4. **What decisions I took:** D-01 to D-10 in the [decision log](docs/day1/01-decisions.md). The main ones are one working path first, live and simulated modes, and six agents.
5. **Why I took those decisions:** they protect the P0 scope and let work continue while access is pending.
6. **What I implemented:** no system code. I prepared the repository structure, planning documents, sample data, technology assessment, decision records, architecture and data model, two SOP drafts, governance, and the first report prompt.
7. **What did not work:** a personal Google account cannot be used to build a Chat app, so live Chat depends on a Workspace account.
8. **What I changed:** I corrected a fallback plan that cut P0 items, clarified who owns the specification task, and fixed an error in the Scenario A calendar.
9. **What I would improve next:** review the expected results, then complete the access setup and Module 1.

**AI assistance:** Claude Code was used for planning, checking facts, drafting documents and generating the synthetic data.

---

## Day 1: 23 December 2026, implementation

All records of 23 and 24 December are in the folder `docs/day2`, because I moved work of Days 3 and 4 forward.

1. **What I understood from the assignment:** the value is in the path from a conversation to an accepted result, so one complete path matters more than many connections.
2. **What I researched:** which of my accounts work, with one read-only call to each. The Fibery API works, but it cannot create a Space. GitHub does not protect branches of a private repository on the free plan. I also read the rules for MCP over HTTP, Google sign-in and event IDs in Calendar.
3. **What assumptions I made:** the defaults in the requirements document, because the answers have not arrived, and A24 to A27 in the [question log](question-log.md).
4. **What decisions I took:** D-11 to D-26 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** they keep the work moving and keep authority with people and code, not with the model.
6. **What I implemented:** Scenarios A, B and E, six agents, 18 skill files, 15 MCP tools, a signed webhook, a dashboard, handoffs, feedback records, connections for GitHub, Fibery, Calendar and Drive, and the evaluation with a baseline. The first pull request was opened live.
7. **What did not work:** prompt 1.2.0 did not solve the error it was written for. Pull request 1 contains that error. Two runs could share one database schema. Creating the Fibery Space through the API is not possible, and the first live setup was refused because of a wrong field setting. A second review found 22 defects that my 82 tests had missed, and four of my repairs were incomplete. I also replaced saved model answers by accident and had to restore them.
8. **What I changed:** the documentation step now sees the conversation around each decision. All review findings are fixed and have tests. Saved answers cannot be replaced. Runs have unique names. The governance document says what is built and what is only planned.
9. **What I would improve next:** live Calendar and Drive, then a review of the expected results by a person.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. Separate AI agents reviewed the results. An OpenAI model produced the reports and proposals in the runs.

---

## Day 2: 24 December 2026, first part

1. **What I understood from the assignment:** P1 and P2 are about closing the loop. A proposal is worth something only when a person has approved it and the records follow, and feedback only when it leads to a tested change.
2. **What I researched:** the formats of Google Meet records and Google Chat events, how GitHub names the person who merged, and which fields each service offers to mark a record as mine.
3. **What assumptions I made:** two meetings with the same problem are a pattern. Five reports are the least that say something about a new version. No clarifying answers have arrived, so the defaults still apply.
4. **What decisions I took:** D-27 to D-34 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** the demonstration must be real where it can be, repeatable, and clean at the start.
6. **What I implemented:** Scenarios C and D, live Calendar and Drive, synthetic Chat and Meet, two dashboard pages, an iteration plan and the cleanup command.
7. **What did not work:** two new prompt versions did not pass the rule that I had written before the test.
8. **What I changed:** the expected results after a second check, and the plan to protect `main`.
9. **What I would improve next:** a merge by hand in a live run, my own review of the expected results, and new transcripts for the prompt.

**AI assistance:** as on the day before. Two more AI agents checked the expected results and the new code.

---

## Day 2: 24 December 2026, second part

1. **What I understood from the assignment:** having every module is not the same as having every point in it. A check of each section showed gaps that my list of modules had hidden, mostly in Modules 2 and 4.
2. **What I researched:** the brief again, line by line, and what a page on this computer needs so that another website cannot use it.
3. **What assumptions I made:** an assistant in a meeting should interrupt too seldom rather than too often. A viewer wants to know what happened and why, and not see every technical step.
4. **What decisions I took:** D-35 to D-40 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** rules that people may want to change should be easy to read, and the page must not show anything that the system did not do.
6. **What I implemented:** the last four skills, the live meeting assistant with 14 test meetings, task changes with history, Scenario F, a meeting in Hindi, the full SOP lists and the demonstration page.
7. **What did not work:** the assistant missed two signals. The Hindi report was refused twice because of one sign. The first version of the page needed clicks that showed nothing.
8. **What I changed:** the check of quotes accepts both signs, and one click goes on until something happens. The two missed signals stay as they are and are in the [limitations](limitations.md).
9. **What I would improve next:** live Google Chat, a merge by hand, and the first scores by a person.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. An OpenAI model produced the model answers.

## Day 2: 24 December 2026, third part

1. **What I understood from the assignment:** the demonstration is also a test of how clearly I can explain. My first page showed everything and explained little.
2. **What I researched:** which parts of the brief were still only written in an SOP and need neither an account nor an answer.
3. **What assumptions I made:** a viewer first wants the story and then the records. The levels of the escalation and their waiting times are my proposal until Q15 is answered.
4. **What decisions I took:** D-41 to D-45 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** each level of an escalation costs trust if it comes for nothing, so the system looks again before it speaks. In the interface, one thing at a time is easier to follow.
6. **What I implemented:** escalation to the Product Manager and Architect, milestones, cancelling a meeting, test evidence, three more message types, changes of specifications and SOPs, deletion of old events, and a new interface with a check of the assignment.
7. **What did not work:** with a real clock, the reminder for an unaccepted task was never sent. All tests used a clock that stands still, so they passed.
8. **What I changed:** the stored time is used everywhere, and one test uses a clock that moves. All scenarios now run the hourly check.
9. **What I would improve next:** the same as before: live Google Chat, a merge by hand and scores by a person.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. An OpenAI model produced the model answers.

## Day 2: 24 December 2026, fourth part

1. **What I understood from the assignment:** a rule in an SOP is a promise. If the code does not keep it, the SOP is wrong. Most of the 58 gaps were of this kind.
2. **What I researched:** the 16 sources in Appendix A of the brief, and two official pages for the conflicts between them.
3. **What assumptions I made:** scope belongs to the Product Manager. A one-to-one should leave no record. Both can change with the answers to my questions.
4. **What decisions I took:** D-47 to D-53 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** where information about people is involved, asking first costs little and a mistake cannot be taken back.
6. **What I implemented:** the repairs in [Phase 20](docs/day2/00-phase-log.md), a handoff in Scenario A, and the source check.
7. **What did not work:** the service stopped when it lost its database connection, and I noticed it only in the Docker log. Three of the 16 sources could not be opened. A review of my repairs found 17 new points, one of them serious: a reminder went around the approval for private matters.
8. **What I changed:** the exception for the missing handoff is gone from the scenario check. An exception in a test had hidden a gap.
9. **What I would improve next:** live Google Chat, a merge by hand and scores by a person. These need an account or a person, not more code.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. Five AI agents did the reviews. An OpenAI model produced the model answers.

## Day 2: 24 December 2026, fifth part

1. **What I understood from the assignment:** communication has two directions. My system was good at asking. Several of its questions had no place for the answer.
2. **What I researched:** the brief once more, section by section, and official pages about events of Google Meet, notes of Gemini, limits of Claude and Zoho, and the MCP servers of Drive and GitHub.
3. **What assumptions I made:** the lead decides whether a draft is needed. A task that somebody closes in Fibery without any work is a mistake and not a decision.
4. **What decisions I took:** D-54 to D-58 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** a person should be able to answer in the way that is natural at that moment, and the record should still be true afterwards.
6. **What I implemented:** the repairs in [Phase 21](docs/day2/00-phase-log.md).
7. **What did not work:** the demonstration page was blank after a cleanup, which is exactly the order I had planned for the demonstration. No test had tried these two steps together. The review of my repairs found 13 new points. The worst one: after a single failed message, a handoff could never be accepted.
8. **What I changed:** the page forgets a deleted run. The scenarios now also show how the lead dismisses drafts.
9. **What I would improve next:** live Google Chat and Meet, a merge by hand and scores by a person.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. Five AI agents did the reviews. An OpenAI model produced the model answers.

## Day 2: 24 December 2026, sixth part

1. **What I understood from the assignment:** a figure that looks good needs the same check as a figure that looks bad.
2. **What I researched:** the brief once more, section by section, and the way in which Fibery replaces the text of a page.
3. **What assumptions I made:** a normal message of the lead answers a question if exactly one question is open.
4. **What decisions I took:** D-59 in the [Day 2 decisions](docs/day2/01-decisions.md).
5. **Why I took those decisions:** every protection against a rare error can hide another one, so it needs an end.
6. **What I implemented:** the repairs in [Phase 22](docs/day2/00-phase-log.md), the missing scores and 25 tests.
7. **What did not work:** the simulated task platform kept the old text of a page, and the real one replaces it. So all tests passed while the live page lost its scope. Two of my figures were also better than their own definition.
8. **What I changed:** the figures are corrected in the evaluation report, although they look worse now.
9. **What I would improve next:** live Google Chat and Meet, a merge by hand, scores by a person, and reports that say each point only once.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. Five AI agents did the reviews and the scores. An OpenAI model produced the model answers.

## Day 3: 25 December 2026

1. **What I understood from the assignment:** a claim needs evidence that somebody else can open. "It ran live" is not enough without a link.
2. **What I researched:** the brief once more from the view of an assessor, and the last repairs of the day before.
3. **What assumptions I made:** if it is unclear whether a message is an answer, the question should stay open. One reminder too many is better than a lost answer.
4. **What decisions I took:** `.env.example` keeps its defaults, although the brief asks for names only. The reason is in the [question log](question-log.md).
5. **Why I took those decisions:** somebody who copies the file gets a safe start in simulated mode.
6. **What I implemented:** the repairs in [Phase 23](docs/day2/00-phase-log.md), with seven new tests.
7. **What did not work:** my repair of the evening before accepted "Let me check" as an answer.
8. **What I changed:** live runs from the terminal save their own trace. Scenarios A and C have one now. In Scenario C, I merged the pull request myself.
9. **What I would improve next:** live Google Chat and Meet, and scores by a person.

**AI assistance:** Claude Code wrote the code, tests and documents under my direction. Two AI agents did the reviews.

## After Day 3: 27 December 2026

1. **What I understood from the assignment:** the six layers of Section 8.1 must be visible in the diagram, not only present in the code.
2. **What I researched:** the brief once more against the deliverables, the technology table and the layers, the failed runs on GitHub, and Zulip, Rocket.Chat and Fibery as chat tools.
3. **What assumptions I made:** a slow disk is the likely reason for the failed runs. This is not proven.
4. **What decisions I took:** I continue with simulated Chat and Meet and with OpenAI (D-60). I closed the questions that the brief answers or that are mine to decide. Email and the link from tasks to goals are recorded as limitations (L50, L51) and not built.
5. **Why I took those decisions:** no scenario needs them, and live Chat and Meet are more important.
6. **What I implemented:** three more platforms in the communication comparison, a diagram with the six layers, a test database at GitHub that does not wait for the disk, tests that no longer fail because of an earlier one, a target method for each KPI, and links from each message figure to its events.
7. **What did not work:** I could not repeat the failure of Scenario D on my computer.
8. **What I changed:** the evaluation report now names the failed runs, an outdated line about Scenario C is corrected, and the demonstration starts with a result.
9. **What I would improve next:** live Google Chat and Meet, and protection of `main`.

**AI assistance:** Claude Code checked the work against the brief and wrote these changes under my direction.

## Day 4: 28 December 2026

1. **What I understood from the assignment:** a rule can be right in each document and wrong between two of them. The interviewer reads them side by side.
2. **What I researched:** the SOPs, the traces and the decisions once more, from the view of an interviewer who judges the thinking and not the code.
3. **What assumptions I made:** the Architect can stand in for the Technical Lead. A public holiday is no working day.
4. **What decisions I took:** D-61 to D-63 in the [Day 2 decisions](docs/day2/01-decisions.md). D-62 and D-63 are proposals.
5. **Why I took those decisions:** a reminder must not promise time that the person does not have, and one person on leave must not stop the team.
6. **What I implemented:** the time in reminders, public holidays, the median next to each mean, rules for absence and for consent that is taken back, one main measure, and a [summary on one page](docs/summary.md).
7. **What did not work:** the reminder in Scenario B gave Karan until 17:13, and the lead would have been told at 16:28. No test had compared the two times, and the scripted answer came four minutes before it would have shown.
8. **What I changed:** the order of cutting, old question numbers and the place of the approval now say the same everywhere. The rubric says that the result of prompt 1.3.0 depends on a gap in the expected results.
9. **What I would improve next:** deputies in the code (L52), consent that is taken back (L53), and new transcripts for the prompt.

**AI assistance:** Claude Code reviewed the work in the role of the interviewer, found these points and made the changes at my request.
