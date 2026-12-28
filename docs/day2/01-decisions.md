# Day 2: Decisions

The format follows the [Day 1 decisions](../day1/01-decisions.md).

## D-11: Start building before the answers arrive

- **Choice:** build the parts that do not depend on an open question, using the default for the rest.
- **Alternative:** wait for the answers.
- **Reason:** every question already has a default, and the window is short.
- **Technical trade-off:** a different answer can cause rework, mostly in settings and connections.
- **Product trade-off:** faster progress, with a small risk of building a default that changes.
- **Cost to change:** low.
- **In one line:** the defaults were written so that waiting would never block the work.

## D-12: Use the OpenAI key I already have

- **Choice:** OpenAI `gpt-5.4-2026-03-05` runs the prompts until a Claude key is provided (Q19).
- **Alternatives:** pay for Claude, or use the free Gemini plan.
- **Reason:** no new purchase or account. The model supports output that must follow a schema. A dated version keeps results comparable.
- **Technical trade-off:** changing the model means recording and scoring all answers again. Only the OpenAI connection is written.
- **Product trade-off:** the brief prefers Claude. The recommendation in the assessment stays the same, because this choice is about access and not quality.
- **Cost to change:** low. One file implements the connection.
- **In one line:** model access did not block the build, and the model can still be replaced.

## D-13: The model reads, the code decides

- **Choice:** the model returns structured data. The code checks quotes, names and permissions before anything happens.
- **Alternative:** let the model call the tools itself.
- **Reason:** a wrong sentence in a report can be corrected. A wrong assignment or message affects people.
- **Technical trade-off:** more code, and new behaviour needs a code change.
- **Product trade-off:** less flexible, but each action can be explained and tested.
- **Cost to change:** medium.
- **In one line:** language goes to the model, and authority stays in the code.

## D-14: The merge boundary is in the code, and GitHub protection is the second lock

- **Choice:** the GitHub interface has no merge operation, and a merge request only waits for a person.
- **Problem:** the token itself could still write to `main`. Until the branch is protected, only this code prevents it.
- **What changed:** GitHub does not protect branches of a private repository on the free plan. I made the repository public, which allows it for free. Later I decided to leave it off in this test repository, see D-27.
- **Alternative:** pay for a plan.
- **Product trade-off:** a public repository shows the assignment to anyone. It contains only synthetic data.
- **Cost to change:** low.
- **In one line:** two locks are better than one.

## D-15: Move the clock from event to event

- **Choice:** a scenario jumps to the next input or due job.
- **Alternative:** wait in real time, or shorten the thresholds for the demonstration.
- **Reason:** the real thresholds are tested, and a three-day scenario takes about a second.
- **Technical trade-off:** real waiting is not tested until the live service runs.
- **Product trade-off:** the audience sees scenario time. Pauses can be added with a setting.
- **Cost to change:** low.
- **In one line:** the rules use the real numbers, and only the waiting is removed.

## D-16: A separate database schema for each run

- **Choice:** every scenario run gets its own PostgreSQL schema.
- **Alternative:** clear the tables before each run.
- **Reason:** runs never mix, tests can run in parallel, and no audit record has to be deleted.
- **Technical trade-off:** old schemas stay until someone removes them.
- **Product trade-off:** an earlier run can still be inspected.
- **Cost to change:** low.
- **In one line:** each run keeps its own evidence.

## D-17: Few dependencies

- **Choice:** Node.js 24 runs TypeScript directly. The service uses `pg`, `ajv`, `ajv-formats` and the official MCP libraries.
- **Alternatives:** a web framework, an ORM, an agent framework and a build step.
- **Reason:** the flow must be easy to read and explain.
- **Technical trade-off:** SQL is written by hand.
- **Product trade-off:** none for users.
- **Cost to change:** low.
- **In one line:** less to install, less to explain.

## D-18: Reject prompt 1.2.0 after testing it

- **Choice:** keep report prompt 1.1.0 and solve the retry-gap error in the documentation step.
- **Alternative:** continue to add rules to the report prompt.
- **Reason:** 1.2.0 did not fix the wording, and two of eight reports were not accepted. The information was lost between two steps, not in the first one.
- **Technical trade-off:** the documentation request is longer, because it contains part of the conversation.
- **Product trade-off:** the owner of the document gets the right meaning, and the short decision text in the report can still be read in two ways.
- **Cost to change:** low. Both versions are kept.
- **In one line:** fix the place where the information is lost, not the place where the error is seen.

## D-19: Fixed rules for progress updates

- **Choice:** plain code decides whether an update is empty or repeated.
- **Alternative:** ask the language model.
- **Reason:** the same update always gets the same answer, and the rule can be explained to the person who is questioned.
- **Technical trade-off:** word rules miss some cases.
- **Product trade-off:** when unsure, the system accepts the update. An unnecessary question costs more trust than a missed one.
- **Cost to change:** low.
- **In one line:** people accept a rule that they can read.

## D-20: MCP for outside clients, direct calls inside

- **Choice:** the agents call the connections in code. The MCP server offers the same functions to other clients.
- **Alternative:** the agents also use MCP for every call.
- **Reason:** inside one program, MCP adds a second transport and new failures, and gives nothing back.
- **Technical trade-off:** two ways to reach a function. Both go through the same permission check.
- **Product trade-off:** another assistant can use the system without new code.
- **Cost to change:** medium.
- **In one line:** a standard is useful at the border, not between two functions.

## D-21: A dashboard without a framework

- **Choice:** the service writes plain HTML pages.
- **Alternatives:** a web framework, Grafana or Metabase.
- **Reason:** five pages that only read need no second program. Each number links to its events.
- **Technical trade-off:** no live updates. The page must be loaded again.
- **Product trade-off:** it opens only on the computer that runs it, because it has no user accounts.
- **Cost to change:** low. The data comes from the same functions.
- **In one line:** the value is in the evidence behind a number, not in the chart.

## D-22: Nobody is invited in live Calendar mode

- **Choice:** one test calendar holds the times of all synthetic people. No address is sent to Google.
- **Alternative:** real test accounts for eight people.
- **Reason:** the people do not exist, and the brief forbids invitations outside the test tenant.
- **Technical trade-off:** the availability check reads events of one calendar and not the calendars of several users.
- **Product trade-off:** the demonstration shows a real event, but no real invitation.
- **Cost to change:** medium, when a tenant is available.
- **In one line:** a live test must not reach a real person.

## D-23: A saved model answer is never replaced

- **Choice:** the first answer to a request is kept. A live run uses its own answer and does not write over the saved one.
- **Alternative:** always keep the newest answer.
- **Reason:** published scores and reviews belong to specific answers. I replaced eight of them by accident and could restore them only because a Docker image still had them.
- **Technical trade-off:** a new answer to the same request must be saved by hand.
- **Product trade-off:** the simulated demonstration always shows the reviewed answers, not the latest ones.
- **Cost to change:** low.
- **In one line:** evidence must not change after somebody has judged it.

## D-24: Keep the reviewed run and not the better one

- **Choice:** the published scores of 1.1.0 come from the first run, with 12 of 13 decisions. The second run found all 13.
- **Alternative:** publish the second run.
- **Reason:** choosing the best of several runs would hide how much the model varies.
- **Technical trade-off:** none.
- **Product trade-off:** the headline number is lower.
- **Cost to change:** none.
- **In one line:** report the run you planned, and show the other one next to it.

## D-25: Every request has a due time

- **Choice:** a request without its own limit is due after one working day.
- **Alternative:** no due time for requests that the brief does not mention.
- **Reason:** a request without a due time can never be late, so it disappears from every measure.
- **Technical trade-off:** one default for very different requests.
- **Product trade-off:** the share of late requests in the baseline rose, because it now shows what was hidden.
- **Cost to change:** low. It is one value.
- **In one line:** what has no deadline is not tracked.

## D-26: One message is one transaction

- **Choice:** everything that a message or a reply changes in the database is saved together or not at all. Work on one task happens one step at a time.
- **Alternative:** keep separate steps and repair each half-finished case.
- **Reason:** I tried the alternative first. A review showed that each repair left a new gap.
- **Technical trade-off:** the task platform is outside the transaction, so it can be ahead for a short time. A number for each write tells the service that this was its own step.
- **Product trade-off:** two messages about the same task wait for each other. At this size, nobody will notice.
- **Cost to change:** medium. All messages depend on it.
- **In one line:** if it is safe to send a message again, a failure is only a delay.

## D-27: Leave `main` unprotected in this repository

- **Choice:** no branch protection on GitHub.
- **Alternative:** protect `main`, as planned in D-14.
- **Reason:** it is a test repository with one person in it.
- **Technical trade-off:** the token could write to `main`. The code has no operation that merges or writes there, and a test checks this.
- **Product trade-off:** none for the demonstration. A real team should protect the branch.
- **Cost to change:** one setting.
- **In one line:** the limit is in the code here, and should also be in GitHub for a real team.

## D-28: A live demonstration merges into a copy of `main`

- **Choice:** Scenario C with live GitHub creates a branch `demo/<run>` from `main`. The proposal goes there, and a person merges it there.
- **Alternative:** merge into `main`.
- **Reason:** after one merge into `main`, the outdated statement is gone and the scenario cannot be shown again.
- **Technical trade-off:** the approved document in `main` does not change in the demonstration.
- **Product trade-off:** it has to be said aloud, because it looks like the real branch.
- **Cost to change:** one line.
- **In one line:** the merge is real, and the scenario can still be repeated.

## D-29: The rule for a new prompt version is written before the test

- **Choice:** five checks. Every report is accepted, every reported example is solved, decisions are not worse, actions are not worse, and no reasons are lost. The system recommends a version only if all five pass. A person can release it anyway, and must say that they accept the failed check.
- **Alternative:** look at the numbers and decide afterwards.
- **Reason:** after seeing the result, it is easy to find a reason why it is good enough.
- **Technical trade-off:** with eight transcripts, one item moves a score by two points. So the rule sometimes stops a good version.
- **Product trade-off:** slower releases, and a written reason for each exception.
- **Cost to change:** low. The rule is one function.
- **In one line:** the rule protects against wishful thinking, and a person can still overrule it in public.

## D-30: 1.3.0 is a candidate, and 1.1.0 stays in use

- **Choice:** I tested two new versions of the report prompt and stopped. 1.3.0 passes four of five checks. 1.4.0 passes two and is rejected.
- **Alternative:** continue until a version passes all five.
- **Reason:** many attempts on the same eight meetings would fit the prompt to these meetings.
- **Technical trade-off:** a known weakness stays in the version in use.
- **Product trade-off:** 1.3.0 gives a reason for all 13 decisions instead of 10, and finds all 13 decisions instead of 12. It also names a possible owner too early in one case. No task is created from such an item, so the harm is small. I would release it after a test on new transcripts.
- **Cost to change:** one version number.
- **Confirmed on 25 December 2026:** I keep 1.1.0. Version 1.3.0 is tested on new transcripts first.
- **In one line:** two honest attempts are worth more than ten lucky ones.

## D-31: Simulated Chat and Meet use the formats of Google

- **Choice:** the synthetic meetings are stored as Meet API records, and scripted answers arrive as Google Chat events.
- **Alternative:** keep plain text files and direct calls.
- **Reason:** when a Workspace exists, the reading and the sending have to be written, and the rest stays.
- **Technical trade-off:** the formats come from the documentation. Real events may contain more or differ in details.
- **Product trade-off:** the demonstration shows a conversation that looks real, so the page says clearly that it is simulated.
- **Cost to change:** low.
- **In one line:** simulate at the edge, not in the middle.

## D-32: The cleanup deletes only what carries the name of a run

- **Choice:** `npm run clean:demo` lists everything that scenario runs left behind, and deletes it only with `-- --yes`.
- **Alternative:** empty the task database and the calendar.
- **Reason:** people may add their own tasks and events. Each record of a run has the name of the run in a hidden field.
- **Technical trade-off:** records made by the running service, outside of a scenario, are not included.
- **Product trade-off:** two commands instead of one, so nothing is deleted by surprise.
- **Cost to change:** low.
- **In one line:** look first, then delete, and only your own things.

## D-33: An approval belongs to the exact text

- **Choice:** the system stores which commit it asked the document owner about. An answer counts only for this text. If the text changes before or after the answer, the owner is asked again. A merge by a program does not count either.
- **Alternative:** an approval belongs to the pull request, whatever is added later.
- **Reason:** otherwise somebody could change a sentence between the approval and the merge, and the system would call it approved knowledge.
- **Technical trade-off:** the system asks GitHub from the moment the pull request is opened, once an hour in working time.
- **Product trade-off:** a corrected typing error also needs a second approval.
- **Cost to change:** low.
- **In one line:** people approve a text, not a link.

## D-34: A prompt proposal can only replace the version in use

- **Choice:** a new version is compared with the version in use, and can only replace that one. If a version is taken back, open proposals about it are withdrawn.
- **Alternative:** allow any tested version to be released at any time.
- **Reason:** a test against an old version says nothing about the current one. An old version could also return by accident.
- **Technical trade-off:** a good idea from a withdrawn proposal has to be handed in again.
- **Product trade-off:** only one improvement at a time.
- **Cost to change:** low.
- **In one line:** compare with what people use today.

## D-35: Time limits are data

- **Choice:** all limits, such as 30 minutes to accept a critical task, are in one file, [thresholds.json](../../observability/metrics/thresholds.json).
- **Alternative:** numbers in the code.
- **Reason:** a team will change them first, and nobody should have to search the code for them.
- **Technical trade-off:** a wrong value in the file changes the behaviour, so tests read the same file.
- **Product trade-off:** easy to change can also mean changed without thought. A change needs a pull request like any other.
- **Cost to change:** one number.
- **In one line:** settings that people argue about belong where they can read them.

## D-36: Compare a document first, then write the change

- **Choice:** one step lists where the approved document and the decision disagree. A second step writes the new text only for these places.
- **Alternative:** one request that finds and writes at the same time.
- **Reason:** the reviewer can see why a sentence changes, and a mistake is easier to place.
- **Technical trade-off:** one more model call for each document.
- **Product trade-off:** the reviewer has more to read. The page hides the list until somebody opens it.
- **Cost to change:** low.
- **In one line:** first say what is wrong, then repair it.

## D-37: The model names a signal, and a table decides whether to interrupt

- **Choice:** in a live meeting, the model reports what it noticed, for example "a decision is needed". A fixed table then decides: say it aloud, write to one person, keep it for the end, or stay silent.
- **Alternative:** let the model decide when to speak.
- **Reason:** an interruption costs the attention of everybody. The rule must be the same every time, and different for a stand-up and an incident.
- **Technical trade-off:** a table cannot cover every situation.
- **Product trade-off:** the assistant is silent more often than it could be. I prefer this to one interruption too many.
- **Cost to change:** one row for each rule.
- **In one line:** noticing is for the model, interrupting is a policy.

## D-38: An own Scenario F for what the brief does not script

- **Choice:** a sixth scenario shows the live assistant, a handoff, a moved date, a failed review and rework.
- **Alternative:** add these steps to Scenario A, or show them only in tests.
- **Reason:** Scenario A should stay the story of the brief. Four of the 17 events of the brief had never appeared in a run.
- **Technical trade-off:** one more scenario to maintain.
- **Product trade-off:** the demonstration has no time for all six, so F is optional.
- **Cost to change:** low.
- **In one line:** keep the main story short, and show the rest separately.

## D-39: One demonstration page inside the service

- **Choice:** the first page runs a scenario step by step and explains it. It uses the same function as the command line and reads the stored events. It is plain HTML with one small script and no framework.
- **Alternative:** a separate web application, or only the terminal.
- **Reason:** a viewer should see what happens and why. A page with its own logic could show something that the system did not do.
- **Technical trade-off:** the page asks for a new view every 0.7 seconds instead of receiving a push. For one viewer on one computer this is enough.
- **Product trade-off:** only one run at a time.
- **Security:** it opens only on this computer. A button works only with a special header and from the same address, so another website cannot start a run. It loads nothing from outside.
- **Cost to change:** the page can be removed without touching the agents.
- **In one line:** the page shows the system and is not a second system.

## D-40: Tolerate a sign, never a word

- **Choice:** in the check of quotes, two forms of the full stop in Hindi count as the same.
- **Alternative:** compare quotes loosely, for example by similarity.
- **Reason:** the model used a similar sign from another script. The words were right. A loose comparison would also accept changed words.
- **Technical trade-off:** other languages may need their own signs.
- **Product trade-off:** none that I can see.
- **Cost to change:** one line.
- **In one line:** a quote is a quote only if every word matches.

## D-41: Each escalation level looks again before it speaks

- **Choice:** the levels, roles and waiting times are data in one file. Before each level, the system reads the records again and stops if the matter is settled. An incident, a payment risk or a privacy risk goes to the Product Manager and the Architect at once.
- **Alternative:** plan all messages when the first limit passes, or send every delay to everybody.
- **Reason:** a message to the Product Manager about something that is already done costs trust.
- **Technical trade-off:** one more job for each open matter.
- **Product trade-off:** the Product Manager gets more messages than before. The waiting times decide how many.
- **Cost to change:** one line in the file.
- **In one line:** the next level hears only about what is still open.

## D-42: Whoever may cancel gives the approval by asking

- **Choice:** cancelling a meeting is an action of level 3. The organiser may cancel. A required participant may ask for another time, and this ends the old meeting and starts a new proposal.
- **Alternative:** ask all participants again before a meeting is cancelled.
- **Reason:** a meeting works only if everybody accepted. If one required person cannot come, that is no longer true.
- **Technical trade-off:** the calendar is changed by a job, so a short moment passes before the event is gone.
- **Product trade-off:** one participant can move a meeting of many. Everybody sees who did it and why.
- **Cost to change:** low.
- **In one line:** a yes from everybody is needed to meet, and one no is enough to move it.

## D-43: Ask for test evidence, and do not judge it

- **Choice:** engineering work without a word about tests is not accepted for review. Fixed word rules decide. "Not tested yet" does not count.
- **Alternative:** let the model judge the evidence, or accept the work and leave it to the reviewer.
- **Reason:** the reviewer should not lose a round only to ask for tests. Whether the tests are good is a question for a person.
- **Technical trade-off:** an unusual wording can be asked for once more. A separate field avoids this.
- **Product trade-off:** a false statement passes this step.
- **Cost to change:** low.
- **In one line:** the system checks that evidence is there, and the reviewer checks that it is true.

## D-44: No second author for the same document

- **Choice:** the Documentation Agent now also proposes changes of specifications and SOPs of the project. It stays silent if a confirmed task already produces that document.
- **Alternative:** always propose, or never touch these documents.
- **Reason:** in Scenario A, Karan has the task to write the retry section of the specification. A proposal from an agent for the same section would compete with this work.
- **Technical trade-off:** the task has to name the document in its scope or its work product.
- **Product trade-off:** the lead decides by creating a task or not. The summary to the lead says so.
- **Cost to change:** one function.
- **In one line:** the agent writes only what nobody else was asked to write.

## D-45: Show one thing at a time

- **Choice:** the scenario page has one large card for the last event. Everything else is a picture or a tab. Every page is about one question of the viewer.
- **Alternative:** keep all information on one screen, or use a dashboard tool.
- **Reason:** a person who sees the system for the first time needs the story first and the records second. A Product Manager asks what is open and who it waits for, so the task board and the open requests are the easiest to reach.
- **Technical trade-off:** the graphics are written by hand as SVG. There is still no framework and nothing is loaded from outside.
- **Product trade-off:** some details need one more click.
- **Honesty:** the assignment check is a list that I keep by hand. A test only checks that each named file and page exists.
- **Cost to change:** low. The pages only read.
- **In one line:** the story first, the proof one click away.

## D-46: Tests and simulated runs read a fixed copy of the project documents

- **Choice:** the three project documents exist twice. `sample-project/` is the living version that a live run reads and changes through GitHub. `tests/fixtures/documents/` is the text as it was at the start, for tests and simulated runs.
- **Alternative:** one version for both, as before.
- **Reason:** the first live pull request had a red check on GitHub. It corrected the PRD, and the tests expected the uncorrected PRD. A correct proposal must not look like broken code.
- **Technical trade-off:** two copies can differ. This is intended, and the README of the test data says so.
- **Product trade-off:** after a real merge, a simulated run still shows the old text.
- **Cost to change:** one line.
- **In one line:** the test data stands still, the project moves on.

## D-47: A private matter goes up only after a person agrees

- **Choice:** a task with the context "privacy risk" does not reach the Product Manager and the Architect automatically. The Technical Lead is asked first. If the lead is the late person, the Product Manager is asked. Only the person who was asked can answer.
- **Alternative:** escalate like every other task.
- **Reason:** the brief asks for human oversight of sensitive escalations. An escalation spreads information, and this cannot be taken back.
- **Technical trade-off:** one more action with a level, and one more kind of answer.
- **Product trade-off:** the matter waits until somebody decides. The question itself names no details.
- **Cost to change:** low.
- **In one line:** the system may ask whether to spread it, and a person decides.

## D-48: The Product Manager decides about scope, the lead about date and owner

- **Choice:** a change of scope needs the approval of the Product Manager. A new date or owner still needs the Technical Lead.
- **Alternative:** one person for all changes, as before.
- **Reason:** scope says what the product does. Date and owner say how the team works.
- **Technical trade-off:** the request must know which field changes before it asks.
- **Product trade-off:** a change of both needs two answers.
- **Cost to change:** one rule.
- **In one line:** who owns the question gives the answer.

## D-49: Accepted is not closed while something is open

- **Choice:** a task that the reviewer accepted closes only when no dependency is open and every document change of its meeting has been proposed.
- **Alternative:** close it with the acceptance.
- **Reason:** a closed task is no longer watched. An open dependency in it would be lost. At the acceptance, the dependency gets a new time limit.
- **Technical trade-off:** the closing is checked again after each later answer.
- **Product trade-off:** a task can stay "accepted" for some time, and somebody may ask why.
- **Cost to change:** low.
- **In one line:** done means that nothing still waits for it.

## D-50: A one-to-one leaves only a note

- **Choice:** the transcript of a one-to-one is not stored and the model never sees it. The two people are told. The event says only that a meeting was left out.
- **Alternative:** store it with limited access.
- **Reason:** what is not stored cannot leak. People speak openly only if they can rely on this.
- **Technical trade-off:** it is recognised by its type, its title or the live assistant. An unusual title is not recognised (L18).
- **Product trade-off:** agreements from such a meeting must be entered by hand.
- **Cost to change:** one function.
- **In one line:** the safest record of a private talk is none.

## D-51: One meeting for one subject, not for the same people

- **Choice:** a second request joins a planned meeting only if the subject is also the same. Since Phase 21, two shared people are enough, and the missing ones are added. If it needs more time and nobody has agreed yet, a longer time is proposed.
- **Alternative:** join whenever the people are the same, as before.
- **Reason:** two different subjects in one short meeting mean that one of them is not discussed.
- **Technical trade-off:** shared words decide, which is not exact (L39).
- **Product trade-off:** the same people can get two invitations.
- **Cost to change:** one function.
- **In one line:** same people is not the same question.

## D-52: Scenario A contains a handoff

- **Choice:** Karan hands the task to Nikhil on the second day. Nikhil accepts, asks what is missing, and submits.
- **Alternative:** show the handoff only in Scenario F, as before.
- **Reason:** Section 9.9 lists the handoff as a step of Scenario A. My scenario had an exception for it, and an exception in a test is a gap.
- **Technical trade-off:** the story has more steps and one more person.
- **Product trade-off:** the live run gets a little longer.
- **Cost to change:** only the scenario file.
- **In one line:** the main story shows the whole chain.

## D-53: A checked report is a second document

- **Choice:** after the lead has confirmed the items, a second document "meeting report, checked" is saved with the state of each decision. The first one stays.
- **Alternative:** change the first document.
- **Reason:** the first document shows what the system understood. The second shows what people agreed to. The difference is evidence for the quality of the model.
- **Technical trade-off:** a changed text needs a new key, so that a repeated job does not create a third copy.
- **Product trade-off:** two documents for one meeting in the Drive folder.
- **Cost to change:** low.
- **In one line:** keep what the machine said and what people confirmed.

## D-54: Fibery owns the task, but nobody accepts work there

- **Choice:** a change of owner, date or an early status in Fibery is taken over. A submission, a review or a closing without submitted work is set back, and the owner and the lead are told.
- **Alternative:** take over every change, or none.
- **Reason:** the brief makes the task platform the owner of the status. It also asks for a check of each result. A status that was only clicked has no work and no reviewer behind it.
- **Technical trade-off:** all open tasks are compared once an hour, which costs one request for each task.
- **Product trade-off:** somebody who is used to clicking "done" in Fibery has to answer in the chat instead.
- **Cost to change:** one function.
- **In one line:** the platform keeps the record, and the reviewer gives the answer.

## D-55: A question stops the reminder

- **Choice:** a question of the owner goes to the lead. Until it is answered, the owner is not reminded to accept the task. The lead gets the reminder.
- **Alternative:** treat the question as no answer, as before.
- **Reason:** somebody who asks is not late. The person who owes the answer is.
- **Technical trade-off:** a question is recognised by the question mark and at least four words (L47).
- **Product trade-off:** an owner can win time with a question. The lead sees it at once.
- **Cost to change:** low.
- **In one line:** the clock runs for the person who has to answer.

## D-56: A draft ends with a decision

- **Choice:** the lead can say that a draft is not needed. It is closed with the reason, and tasks that waited for it can continue.
- **Alternative:** leave it open, or delete it.
- **Reason:** open drafts were the largest cause of extra work in my own evaluation. A deleted draft would lose the reason.
- **Technical trade-off:** a closed task may have no reviewer and no date if it was dismissed. The database rule makes this one exception.
- **Product trade-off:** the lead has one more thing to answer, and is asked once after a day.
- **Cost to change:** low.
- **In one line:** no is also an answer, and it is stored.

## D-57: A confidential meeting leaves tasks and no copies

- **Choice:** the line `Confidential: yes` keeps the words of a meeting out of Drive, GitHub, the calendar, the dashboard and MCP. The tasks are created as usual.
- **Alternative:** do not process it at all, as with a one-to-one, or limit who can read it.
- **Reason:** the brief asks for confidential discussions to be handled. Here people still want the tasks. Limited access needs user accounts, which do not exist (Q17).
- **Technical trade-off:** each new output has to ask whether the meeting is confidential.
- **Product trade-off:** the line has to be set by a person, and the title of a task can still say too much.
- **Cost to change:** low. It would be replaced by roles.
- **In one line:** share the work and not the words.

## D-58: An unanswered request climbs two levels

- **Choice:** after one reminder, the lead is told, and then the Product Manager. The person who is late is never the one who gets the escalation. A question about private data stops at the lead.
- **Alternative:** only one reminder, as before, for requests without a timer.
- **Reason:** the escalation matrix of my own SOP promised it, and the code did it only for some kinds of request.
- **Technical trade-off:** the hourly check stores which level was told.
- **Product trade-off:** more messages when nobody answers.
- **Cost to change:** the limits are data.
- **In one line:** a reminder without a next step is only a hope.

## D-59: A half-finished step loses its protection after an hour

- **Choice:** if one of the system's own writes to Fibery is not completed, the difference is ignored for one hour. After that, the state in Fibery counts, and people hear about it like about any other change. An acceptance is the exception: without the saved answer of the reviewer, the task goes back to the review.
- **Alternative:** ignore the difference until the step is repeated, as before. Then a step that nobody repeats hides every later change.
- **Reason:** all automatic attempts end within 35 minutes. After an hour, nobody is still working on the step.
- **Technical trade-off:** one more time stamp in the database.
- **Product trade-off:** in a rare case, people hear about a change that the lead started themselves.
- **Cost to change:** one number.
- **In one line:** protection needs an end date.

## D-60: Continue with simulated Chat and Meet, and with OpenAI

- **Choice:** on 27 December 2026 I decided to finish the work with Google Chat and Meet simulated, and with the OpenAI model.
- **Alternative:** wait for a Workspace account and a Claude key.
- **Reason:** waiting would not improve the parts that already work. Both sit behind an interface, so they can be connected later.
- **Technical trade-off:** the real sign-in, limits and errors of Chat and Meet stay untested. The scores say nothing about Claude.
- **Product trade-off:** two points of the brief are not met, live Chat and Claude as the main model. The interviewer has not agreed to this change yet.
- **Cost to change:** one new connection for each. The test set has to run again with Claude.
- **In one line:** show clearly what is simulated, and do not wait.

## D-61: A reminder names the time of the next step

- **Choice:** a reminder asks for an answer by the moment when the next level is told, if this is earlier than the normal response limit.
- **Alternative:** move the escalation to the time in the reminder. For a critical task, the lead would then hear of it 90 minutes after the assignment instead of 45.
- **Reason:** in Scenario B, the reminder gave Karan until 17:13, and the lead would have been told at 16:28. Somebody who trusts the message would be reported 45 minutes too early.
- **Technical trade-off:** two limits have to be compared for each kind of reminder.
- **Product trade-off:** the time in a reminder is short, 15 minutes for a critical task. It is honest.
- **Cost to change:** one function.
- **In one line:** do not promise time that the person does not have.

## D-62: An absence is handled before the clock starts

- **Status:** proposed on 28 December 2026. The rules are written. Only public holidays are built.
- **Choice:** a deputy is named before a planned absence. A deputy can confirm tasks and answer for the lead. A change of scope waits for the Product Manager, unless that person named a deputy in writing.
- **Alternatives:** let the escalation find it, as today, or let any other person in the team decide.
- **Reason:** the Technical Lead confirms every task. One day of absence stops all new work, and the escalation would report a person for being on leave.
- **Technical trade-off:** each request has to look up who answers today.
- **Product trade-off:** the Architect gets more work as the deputy, and reviews specifications too. If both roles meet in one task, it goes one level higher.
- **Cost to change:** low while it is a rule, medium once it is built.
- **In one line:** a person on leave is not late.

## D-63: One measure decides whether the system is worth keeping

- **Status:** proposed on 28 December 2026.
- **Choice:** the share of drafts that the lead confirms without a change. The 17 KPIs of the brief explain why it moves.
- **Alternatives:** acknowledgement latency, or the accuracy of the extraction.
- **Reason:** latency can improve because people are reminded more often. Accuracy is measured on my own test set. This measure shows whether a person was really spared work.
- **Technical trade-off:** each change that the lead makes before the assignment has to be stored.
- **Product trade-off:** a lead who confirms without reading makes it look good. It is read together with the first-pass acceptance rate.
- **Cost to change:** low.
- **In one line:** if the lead has to rewrite the draft, the system saved nothing.
