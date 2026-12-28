# Five-Day Plan

## What we are building

One backend program in TypeScript, running in a Docker container next to a PostgreSQL database. It has no desktop screen. It reacts to events, such as a transcript arriving, and does its work in the real tools: a task appears in Fibery, a pull request appears on GitHub, a message appears in Google Chat. It is run with one command, `docker compose up`, and shown through the terminal trace and those tools. The same program also serves a small dashboard, which is a P1 item.

The brief is deliberately larger than five days. The required core is Scenarios A, B and E, plus the product documents around them. If time runs short, the order of cutting is in [the scope](02-locked-scope.md), and every cut is recorded. Choosing and defending that order is part of the work.

The repository freezes at the end of Day 4 with the tag `freeze-day4`. The demonstration is on Day 5. I aim to have the full path running before adding depth to any part.

## Day 1: access, research and decisions

- **First two hours:** complete the [access setup](day1/artifacts/account-setup-guide.md). Send the requirements document and start with Q1 to Q3.
- Compare communication, project management and AI platforms. Prepare the cost table.
- Write a decision record for each layer of the stack.
- Draft the architecture diagram, entity chain and integration inventory.
- Check the tool facts I rely on, with source and date.

The first simulated version was built early. See the [Day 2 log](day2/00-phase-log.md).

**Evidence:** draft technology assessment, decision records, first architecture diagram, integration inventory and question log.

## Day 2: architecture, SOP cores and first connections

- Test one simple call to Claude, Fibery, GitHub, Calendar and Drive. Fibery comes first because it is the least certain.
- Make the Chat bot reply, live if a tenant is available and simulated otherwise.
- Define the interface shared by the live and simulated modes.
- Create the Docker setup with the service and PostgreSQL.
- Finalise the architecture diagram, entity model and database schema.
- Draft the Communication and Project Management SOP cores.

**Evidence:** diagram, entity model, both SOP cores and the result of each connection test.

## Day 3: transcript to task and pull request

- Build version 1 of the transcript report and run it on all seven prepared transcripts.
- Compare the output with the reviewed expected results and record the scores.
- Extract decisions and actions with their sources.
- Create a task in Fibery and a pull request for the PRD, with duplicate protection.

**Evidence:** transcript report and evaluation, one task and one pull request created from a meeting decision.

## Day 4: agents, observability, scenarios and freeze

- Connect the six agents and make the implemented skills available through MCP.
- Emit events for each step, detect the missing acknowledgement and generate the chronology.
- Run Scenario A, then B and E, first simulated and then live where connected.
- Record one feedback item from a flaw seen in Scenario A.
- Complete the governance model, KPI definitions and demonstration script.
- Freeze and tag the repository.

**Evidence:** three scenario runs, final documents and the demonstration script.

## Day 5: final runs and demonstration

- Run Scenarios A, B and E for the final results.
- Fill in KPI baselines, the evaluation report and the final log entries.
- Present the 45-minute demonstration: 10 minutes walkthrough, 25 minutes live run and 10 minutes questions.

## Checkpoints

I bring the outputs due that day, the question log, any blocker with the work I am doing instead, and the next day's plan.

## If time runs short

1. Drop P1 items, starting with the dashboard, as Section 4.1 of the brief says.
2. Drop P2 items.
3. Keep P0 work to its stated minimum. All seven transcripts, Modules 7 and 8, duplicate protection and the permission boundary stay.
4. If a P0 item is still at risk, raise it the same day and agree the change with the Interviewer.
