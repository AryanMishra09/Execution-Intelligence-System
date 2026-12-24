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

## Preparation: 23 December 2026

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

## Day 2 work: 23 December 2026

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

## Day 2 work, continued: 24 December 2026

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

## Day 2 work, second part of 24 December 2026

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

## Day 2 work, third part of 24 December 2026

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
