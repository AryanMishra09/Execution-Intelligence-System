# Day 2: Review Record

After each large part, a separate AI agent checked the result against the transcripts, the code and the brief. The reviewers did not write the code. They are not people, so a review by a person is still open.

| Review | Subject | Findings | State |
|---|---|---|---|
| 1 | Reports of prompt 1.0.0, code of phases 1 to 5 | 20 defects, 10 document claims that were too strong | Fixed |
| 2 | Skills, handoffs, feedback, service, dashboard, measures | 22 defects, 6 document claims that were wrong, 3 suspected problems | Fixed after review 4 |
| 3 | Reports of prompt 1.1.0, document proposal of prompt 1.2.0 | 1 text leak, 1 unclear sentence, 1 unneeded edit, 4 corrections to my own review file | Fixed where the code or prompt can fix it. The rest is listed below |
| 4 | The repairs of review 2 | 18 of 22 confirmed. 4 were only partly fixed, and the repairs had added new ways to lose a message | Fixed. This last set was checked with the reviewer's own script and new tests, not by another review |

All tests passed before each review. This is the main lesson: my tests checked what I had thought of, and the reviewers tried what I had not.

## Review 1: 20 defects

| # | What went wrong | What I changed |
|---|---|---|
| 1 | One GitHub failure during the lead's confirmation meant the task could never be assigned | Document change and assignment are separate jobs, each with retries |
| 2 | A second submission reopened a closed task | The status is checked first |
| 3 | A booked meeting got a guessed number and could be linked to the wrong transcript | A meeting is recognised by its start time and people |
| 4 | An answer to one meeting proposal could go to another | An answer can name its proposal |
| 5 | Of three acceptances at the same moment, one was lost | Answers for one proposal wait for each other |
| 6 | A late acceptance booked a time in the past | The deadline closes a proposal, and the time is checked again |
| 7 | A pull request whose reply was lost was never recorded | The retry finds it and records it |
| 8 | Twelve requests at once blocked the service | The lock no longer holds a second connection |
| 9 | A resubmission inherited the review timer of the first one | Each submission has its own timer |
| 10 | The owner was not told that the review had failed | A message is sent |
| 11 | A rejected proposal ended without a word | The organiser is told |
| 12 | A follow-up without named people stopped the job | The lead is asked who should join |
| 13 | A repeated blocker created a second dependency, and a closed task could be blocked | Both are checked |
| 14 | "Ananya Iyer (Architect)" was not recognised, so Rohan got the dependency | Names are matched without the role |
| 15 | One approval could be used for several tasks | An approval counts for one action, one target and one use |
| 16 | A job that crashed its worker was tried without end | Crashes count as attempts |
| 17 | A late transcript that was pushed did not count as a recovery | Both ways are recorded |
| 18 | Missing task details left a draft, and nobody knew | The lead is told which fields are missing |
| 19 | Overlapping edits were partly lost | They are refused |
| 20 | An empty quote counted as found | It is refused |

The review also showed that the overdue check was missing, although it is P0. It exists now.

## Review 2: 22 defects

| # | What went wrong | What I changed |
|---|---|---|
| 1 | **The answer to a deletion request could decide any approval.** The Product Manager could confirm tasks for the lead | Every decision states which action it is for. Any other approval is refused |
| 2 | A transcript was lost if the service stopped between storing it and planning its work | A second delivery plans the missing work |
| 3 | A chat reply was lost if the model was unavailable | The reply is stored as a job and read later |
| 4 | A refused message still counted as an answer, so response times were wrong | A request is closed only after the answer was accepted |
| 5 | Two people could both accept the same task in two handoffs | One open handoff for each task |
| 6 | A closed or draft task could be handed over | Only accepted, running or blocked work |
| 7 | Credentials were removed from transcripts, but not from replies and other messages | All messages are cleaned, and more formats are known |
| 8 | An open blocker counted as resolved, and a rejected handoff as accepted | Measured from the records of each case |
| 9 | The time to detect a failure could be negative | Counted in normal minutes from the due time |
| 10 | Approval time looked short, because automatic steps counted as zero | These steps are left out |
| 11 | The baseline hid the longest case and the notes | Both are shown |
| 12 | Only one of four kinds of reminders was counted | Counted from the audit log |
| 13 | Findings missed late reviews, stayed after closure and blamed the wrong person | Rules added for reviews and planned dependencies. Closed tasks have no findings |
| 14 | After rework, the chronology showed the first draft | It shows the newest one |
| 15 | An invalid priority changed the task platform before the database refused it | Values are checked before anything is written |
| 16 | Each day created a new deletion request, and nobody was told | One open request, with a message. A rejection is final |
| 17 | Work submitted without an acknowledgement was dropped | The submission also accepts the task |
| 18 | An action from another meeting disappeared without a message | It is refused with a reason |
| 19 | A database failure looked like a mistake of the sender | It returns 503, so the sender tries again. Refusals return 422 |
| 20 | "The table is finished" counted as a repeat of "not finished yet" | Compared in both directions |
| 21 | Google: leave did not block a day, a cancelled event was reported as booked, and an upload could happen twice | All three are handled, against a fake server |
| 22 | A second improvement with the same ID was reported as saved | It is refused |

The three suspected problems are also fixed: a due date must state its time zone, two transcripts for one meeting wait for each other, and rework has its own due check.

[Tests for this review](../../tests/integration/second-review.test.ts) cover the defects that could come back. While I wrote them, I found one more: the overdue message after rework used the key of the first one, so it was never sent.

## Review 3: prompts

Scores and details are in the [review of 1.1.0](../../prompts/evaluation/review-1.1.0.md).

| Finding | What I did |
|---|---|
| A sentence from the instructions appeared in the MTG-003 report as if it were a name | The code now refuses text that is copied from the instructions. The model corrected it on the second attempt |
| "With gaps of 1 minute, 5 minutes, and 15 minutes after the first failure" can still be read in two ways | document-change 1.3.0: "1 minute, 5 minutes and 15 minutes after the failed attempt that they follow" |
| The edit of ONB-08 was not needed, because the requirement was still true | Rule added in 1.3.0. The edit is gone |
| The scenario check accepted the unclear sentence | The check is stricter |
| Four statements in my review of 1.0.0 were wrong | [Corrected](../../prompts/evaluation/review-1.0.0.md) |

**A mistake of my own.** While I recorded the correction for MTG-003, my command asked the model again for all eight transcripts and replaced the saved answers that the reviewer had scored. I restored them from the Docker image that I had built earlier. The new answers are kept as a [second run](../../prompts/evaluation/second-run-1.1.0/scores.md), because they show how much the model varies. A saved answer can no longer be replaced. See D-23.

## Review 4: were the repairs right?

I asked another agent to check only the repairs. This was the most useful review, because several repairs were wrong themselves.

| What it found | What I changed |
|---|---|
| If a step failed in the middle, part of a message was saved. Sending it again then did nothing | **Every message is now one transaction.** Everything it changes is saved together, or nothing is |
| A repeated message was confirmed while the first one was still running, and the first one then failed | The second one waits for the result of the first |
| After a stop half-way, the task platform was ahead. The service took this for a change by a person | Each write to the platform has a number, so the service recognises its own unfinished step |
| A blocker was lost if the task platform failed once | The reply and its effects are one step, which is tried again completely |
| Two replies could be read in the wrong order | Replies about one task wait for the earlier one |
| Removal of credentials missed names such as `DB_PASSWORD`, removed normal words, and changed a text again on the second pass | New rules, each with a test |
| Task details of a wrong type were accepted | Types are checked too |
| A submitted or closed task still had an open handoff or review | Both end together with the task |
| Rework caused two overdue messages | Only the newest check counts |
| An owner could not choose another receiver for a handoff | A new handoff replaces the open one, and the first receiver is told |
| "OK?" counted as an answer | A reply counts after it was read and says something |
| Mistakes of the sender were answered with "try again later" | They return 400 or 422 |

**What I learned:** I had repaired 22 symptoms one by one. Several had the same cause: one message changed many records, one after the other. Repairing the cause removed whole groups of errors.

## Review 5: Scenarios C and D

A separate AI agent tried to break the two new scenarios. It found no way for an agent to merge or to release a version. It found 16 other points.

| Finding | What I changed |
|---|---|
| A merge before the review was noticed late or never | The system asks GitHub from the moment the pull request is opened. A merge without approval is reported to the document owner, and the decisions do not count as approved |
| The text could change between approval and merge | An approval belongs to one commit. See D-33 |
| After a correction, the owner was not asked again | The owner gets one new request when the text changes |
| A merge by a program counted as a merge by a person | Only a person counts |
| An older prompt version could be handed in | Refused |
| A rejected version could not be handed in again | Each test has its own number |
| A failed connection to the model counted as a bad version | The test is tried again later |
| Two tests, or a test and a decision, could overlap | One at a time, and the state is checked again at the end |
| A repeated job could write its events twice | It stops if the work is done |
| Errors on different days added up until the watch stopped | The count starts again after each success |
| After a version was taken back, the old problem got no new proposal | It gets a new, numbered one |
| Two KPIs counted only successes, and the KPI page failed if a version had no scores | Failures are counted, and the page shows "no value" |
| The rule for a release did not compare the reasons fairly | Shares are compared, not counts |
| The system said that a line was "missing", but it can only see that it is not cited | The wording is exact, and the lead is asked to check |
| The lead was not told about a rejected version | A message is sent |
| The scenario tested the versions in another order than I did | It now follows the real order: 1.3.0, 1.4.0, then 1.3.0 again |

### Were these repairs right?

I asked another agent to check only the repairs, as after review 2. Again, some were incomplete.

| What it found | What I changed |
|---|---|
| An answer counted for the text of that moment, not for the text that the owner was asked about | The system stores which text it asked about. An answer to an earlier text does not count, and the owner is asked again |
| If the merge came first and the approval a few minutes later, it looked like an approved merge | The merge without approval is recorded first. The later approval counts for the decisions, but not for the KPI |
| A GitHub outage of about an hour ended the watch for good | It goes on every hour, and the lead is told once a day |
| A proposal from an outside MCP client was not reviewed or watched | Every proposal takes the same path |
| An older version could replace a newer one, or come back when another one was taken back | A proposal can only replace the version in use. Proposals about a version that was taken back are withdrawn |
| An example that arrived after the test was ignored | The version is tested again before anybody can release it |
| Two KPIs still missed failures | A merge without approval and a version that was taken back count at once |
| Parallel checks recorded a merge twice | The state is checked again under the lock |
| Five of my tests passed with broken code | New tests. I then removed 12 protections, one at a time, in a copy of the project. The tests noticed each one |

No further review followed this last set. It was checked with these tests and a live run.

Three points stay as they are and are in the [limitations](../../limitations.md) as L31 to L33.

## Still open after the reviews

- The task platform is outside the transaction. After a failure it can be ahead of the service until the message is sent again or the job is repeated.
- The report prompt still writes the retry times in an unclear way. Only the document proposal is corrected.
- Dev's firm commitment in MTG-005 is reported as tentative, in both runs, so it gets no draft task.
- A deleted transcript leaves short quotes in reports, decisions and working documents. The request for approval says so.
- A late review gets one reminder and no escalation.
- Approval by a person of prompts, skills, SOPs and expected results.

## Check of the expected results (24 December 2026)

A separate AI agent read each transcript first and compared its own list with the expected results. It confirmed all 120 quotes, speakers and times, and found no decision or action that should not be there.

| File | Correction | Kind |
|---|---|---|
| 01 | Dependency added: Farah's rerun waits for Priya's fix | Missing |
| 02 | Rohan added to the people who decided what is retried. He confirms it at 00:05:11 | Error |
| 03 | Reason of the first decision corrected. Sales had told customers the month, not the date | Error |
| 03 | "The full release waits for a few days of real numbers" must be preserved | Judgement |
| 06 | Two points that must be preserved: the alerts and the guide are needed before the release, and Karan refused to give a date | Missing |
| 06 | The open question about the load check is who and when, not whether | Judgement |
| 07 | Nobody was named for the next meeting, so the list of people is empty | Judgement |
| 08 | Dependency added: Farah's tests need Karan's finished check | Judgement |

Two proposals are left for my own review: an action to pass on the wording question in 02, and one more dependency in 04. The first one would change the scores, so I do not want an AI agent alone to decide it. The scores of all versions were calculated again, and they are the same.

## Review 6: demonstration page and the last parts

Another AI agent checked the page, the live assistant and the documents. All 197 tests passed before it started. It found ten defects, five claims that were wrong or too strong, and four gaps against the brief.

| Defect | Repair |
|---|---|
| Scripted approvals were stored as answers of a real person when somebody used the page | Each approval stores who answered. The page says "scripted" or "answered by you" |
| The proof for the merge could show the audit line of another action | It reads its own line, and a repeated attempt is stored too |
| One lost connection ended the whole run, without an event | The answer is tried three times, and each failure is stored |
| Retries came too fast for a real service, and a missing result crashed the check | Real waiting time with live services. A missing result is a failed check |
| The topic of a one-to-one meeting was stored | Only the kind of meeting is stored, and the messages are neutral |
| Anybody could switch the assistant on for a meeting of other people | Only a participant can |
| A proof could continue a stopped run | Proofs need a finished run |
| A "no" left no trace | It is stored with the name of the person |
| A tunnel that changes the host name could publish the pages | Forwarded requests are refused |
| Smaller problems: a warning that stayed, views during a change of runs, measures from stopped runs | Fixed |

Eight new tests cover these repairs. No further review followed. One point stays open: a run on the page lives in memory, so a restart of the service ends it.

## Review 7: last gaps and the new interface

Two AI agents only reviewed. One tried to break the rules from Phase 17, the other compared the pages and claims with the brief. All 24 numbered findings are repaired. The most important ones:

| Finding | Repair |
|---|---|
| With a real clock, no reminder was ever sent for a task that nobody accepted. The check compared two times that were a few milliseconds apart. All tests used a clock that stands still, so they could not see it | The stored time of the assignment is used everywhere. One test now uses a clock that moves |
| A meeting could stay in the calendar after it was cancelled, if the reply of the booking had been lost | The system looks for the event before it cancels |
| The Architect could be left out if the message to them failed once | Each person is checked, not only the first |
| Late work after a failed review did not reach the Product Manager again | Each submission counts as a new case |
| A second confirmation could start a document proposal that competes with a task | All known tasks are checked, not only those in the message |
| "Not tested yet" was accepted as test evidence in its own field, and "no tests failed" was refused | Rules for each part of a sentence, with nine examples as tests |
| An answer to a request could be lost during a change of the same task | Both now use the same lock |
| The report of the AI could not be read in the browser, and a person confirmed items without seeing them | New tab "Meeting report", and the items are part of the question |
| Scenarios A and D ended with late requests and no reminder, because only F ran the hourly check | All scenarios run it. The late review in A now gets a reminder |
| The page stood still while the list of speeds was open, and the keyboard lost its place after each step | Both repaired. Scenario A was run with the keyboard only |
| The assignment check named the wrong scenario for the permission boundary and left out Git tags and branch protection | Corrected |

I repaired these points and tested them again. No further review followed. The tests cover the repaired rules. The keyboard and the layout were checked in a browser and have no automatic test.

## Review 8: every section of the brief

Four AI agents only reviewed. Each got a part of the brief and the whole repository.

| Part of the brief | Findings |
|---|---:|
| Sections 1 to 8, Module 1 | 14 |
| Modules 2 and 3 | 15 |
| Modules 4 to 6 | 14 |
| Modules 7 to 10, Sections 10 to 12 | 15 |
| **Total** | **58** |

The most important ones:

| Finding | Repair |
|---|---|
| The service stopped when the database closed an idle connection | The error is handled. The service was tested with a restart of the database |
| Headings in the Drive report could read "[object Object]" | Each item has a named heading, with a test |
| Private matters were escalated like all others | An approval is needed first |
| The transcript of a one-to-one was processed like any other | It is not stored, and the model does not see it |
| The Technical Lead decided about scope | The Product Manager does |
| A task could close while one of its dependencies was open | It waits, and closes when the dependency is settled |
| An action without an owner could only be read, not assigned or dropped | The lead can do both |
| Two meetings of the same people were joined although the subject was different | The subject has to match |
| Scenario A had no handoff, and the check of the chain made an exception for it | The handoff is in the story, and the exception is gone |
| A merge informed only the tasks from the same decision | Other open tasks that name the document are included |
| The sources of the brief had not been checked again | All 16 opened. Three could not be read |
| Several documents claimed more or less than the code does | Corrected |

What needs an account, a person or real use was not repaired. It is in the [limitations](../../limitations.md), with six new entries (L39 to L44).

## Review 9: the repairs of review 8

One more AI agent checked the repairs, because review 4 had shown that repairs bring new errors. It was the same again: 17 points, while all 283 tests passed. All are repaired. The most important ones:

| Finding | Repair |
|---|---|
| The hourly check told the Product Manager about a private matter when the lead did not answer. The approval was meant to prevent exactly this | Only the person who was asked is reminded, and only that person can answer |
| "1-on-1", "one_to_one" and four other spellings were not recognised as a one-to-one | All of them are. In a title it counts only for two people, because "one-to-one mapping" is also a technical term |
| An accepted task could stay open for ever when a document step failed | It closes, and the lead knows about the failure |
| Nobody watched the open dependency of an accepted task | It gets a new time limit, a reminder and the usual escalation |
| A decision could be rejected although a pull request with it was open | The rejection is refused until the pull request is closed. Tasks no longer name a rejected decision |
| A direct change on GitHub was not noticed while a pull request was open | The owners are asked. Only our own merge is left out |
| A longer topic could end a proposal that two people had already accepted | The proposal stays, and the people are told |

I added a test for each repair in the code. No further review followed.

## Review 10: every section, a second time

Four AI agents only reviewed, each with its own sections of the brief. The most important points:

| Finding | Repair |
|---|---|
| The question of an owner counted as silence, so the owner was reminded to accept | It goes to the lead, and the timer waits |
| A draft that nobody needs stayed open for ever | The lead can dismiss it with a reason. After one day, the lead is asked |
| Some requests got one reminder and nothing after it | The lead is told, then the Product Manager |
| Somebody could accept work by changing the status in Fibery | Such a change is set back, and people are told why |
| A new owner in Fibery was not asked to accept | The new owner is asked, with the usual time limit |
| A second request for the same meeting was joined only if all people were the same | Two shared people and the same subject are enough |
| If a request for a follow-up needed names, nobody could give them | A written answer continues the planning |
| Confidential meetings were only a plan in the governance model | Built for a marked meeting |
| Only one of three moments to ask for feedback was built | All three are built |
| The demonstration page was blank after the cleanup | It starts fresh |
| One failed message stopped all findings of that hour | Each finding is saved for itself |
| The start with Docker read comments in `.env.example` as values | Each comment has its own line |
| Two SOPs were called "short version", although all parts are there. One KPI promised more than it measures | Text corrected |

## Review 11: the repairs of review 10

One more AI agent checked the repairs of review 10. It found 13 points and reproduced 12 of them, while all tests passed. All are repaired, each with a test except the one about labels on GitHub, which has only the older test of the connection.

| Finding | Repair |
|---|---|
| After one failed chat message, a handoff could never be accepted. The service took its own half-finished write for a change by a person | Its own writes have a number, so it recognises them |
| A refused message repeated the news about a new owner | Changes from the platform are saved first, for themselves |
| If both people answered "we need a meeting", there was no meeting | The second answer points to the meeting that is already planned |
| Words of a confidential meeting still reached the calendar title, some pages, MCP and the backlog | One filter for everything that is shown, and a neutral title |
| A failed message could lose the first of two joined topics | Each follow-up is planned completely or not at all |
| A meeting with only open questions asked for an answer and then refused it | It has an open confirmation |
| A date for a blocker closed the question of the owner | Only a written answer closes a question |
| The Product Manager was told about an owner who was waiting for the lead | The next level waits too |
| A dismissed task could still be announced to its owner | It is not |
| A question in the same reply as the acceptance was lost | It is passed on |
| One follow-up was counted twice and hid a forgotten one | The count is corrected |
| A new owner during a review heard nothing | Everybody is told, and the new owner accepts the rework |
| Three small ones: a dismissed draft that was opened again, an answer to a feedback question in the wrong form, missing labels on GitHub | Repaired |

This is the third time that repairs brought new errors. No further review followed, so I expect that some small ones are left. The most likely place is a failure in the middle of a rare order of events.

## Review 12: the third check of every section

Three AI agents worked at the same time. Two compared the repository with the brief, and one checked the repairs of Review 11. No module was missing. All points below are repaired.

| Finding | Repair |
|---|---|
| Booking a follow-up replaced the task page in Fibery with the meeting links only | The page is always written in full |
| On-time delivery counted a moved date as the original one: 100% in Scenario F instead of 0% | The first date counts |
| "10 of 14 messages needed an answer" left out handoffs, escalations and reports | Every message that needs an answer is counted |
| Four of the twelve rules for anomalies had no test, and the limitations said that one of them had | Four tests |
| Four of the ten evaluation parameters had no score | Scored by a separate AI reviewer |
| People were reminded about work that was finished or not needed | Only open work is followed up |
| The lead's answer was lost if it was a normal chat message | It counts as the answer if exactly one question is open |
| A refused message over HTTP undid what was found in Fibery | The comparison is saved first |
| A write that nobody repeated switched off the comparison for that task | After an hour the platform counts again |
| A repeated proposal told people different times | The chosen time is saved at once |
| A meeting that a person asked for could take the number of a follow-up | It has its own letter |
| A person who got the same task twice was reminded only once | The key names the assignment |
| A dismissed task told its owner to continue. The receiver of a withdrawn handoff heard nothing | Both are corrected |
| The question log did not name the missing version tags as a change to P0 | Added |

One more agent then checked these repairs and found seven points. The two important ones: every message of the lead counted as an answer, also a question back, and an acceptance that stopped half-way could close a task without its review. All seven are repaired. Each has a test, except the lock that keeps an older task page from replacing a newer one.

This was the fourth time that repairs brought new errors. The last seven repairs were not reviewed again. They are small, but a rare order of events can still be wrong.

## Review 13: the last repairs and the view of an assessor

Date: 25 December 2026. Two agents worked at the same time and changed nothing.

| Finding | Repair |
|---|---|
| "Let me check", "Can we talk about it tomorrow?" or a thumbs-up from the lead closed the question of the owner. The real answer was lost | These messages leave the question open. Everything except polite words and symbols is passed on to the owner |
| A former owner was still reminded about an update, up to the Product Manager | These requests end when the owner changes |
| Nothing in the repository showed that live runs had taken place | Links to the pull requests. A live run from the terminal saves a trace of its own. The [first live trace](../../observability/execution-traces/scenario-a-live.md) was saved afterwards on the same day |
| `.env.example` has defaults, and the brief asks for names only | Kept, with the reason in the question log |
| The description of the live test said that it writes to GitHub | It only reads there. Corrected in two files |
| Wrong question numbers in three files, "all scenarios" for live Fibery, an old sentence about changes in Fibery, an open comparison that sounded finished, a missing entry in the change log, and the wrong moment for the freeze tag | Corrected |

Each of the two code repairs has tests, and so has the name of the trace file. One point was checked only by reading: that two steps never block each other while the meeting links of a task are written.

## Approval of the expected results

Date: 25 December 2026. I approved the expected results of all eight meetings and six scenarios.

| Open point | Result |
|---|---|
| 04: one more dependency | Added. The decision about PDF files waits for the number from Dev |
| 08: "Farah can have it today" as an action of Karan | Not added. It is already a dependency of the tests |
| 02: an action to pass on the question about the customer wording | Not added, by my decision. Claude Code first told me that it would raise the score, and then measured it. The action score of prompt 1.1.0 would fall from 91% to 90%, and the score of 1.3.0 would rise from 89% to 91%. Version 1.3.0 would then pass the check that it failed. Changing the expected results after seeing the scores is what D-29 should prevent |

The scores did not change, because dependencies are not scored.

## Check of every section of the brief (24 December 2026)

| Section | Asked for | State | What is missing |
|---|---|---|---|
| 1, 2 | Purpose, scope, priorities | Followed. P0 first, then P1 and P2 | |
| 3.4 | Synthetic organisation and documents | Done | Confirmation (SQ-14) |
| 4.3 | Checkpoints with the interviewer | Open | No checkpoint has taken place |
| 5 | Questions, assumptions, journal, limitations | Done | The answers have not arrived |
| 6 | Accounts and secrets | Done, without a Workspace | Workspace account |
| 7 | Stack, defaults, decision records | Done | An OpenAI model runs instead of Claude, because I have no Claude key |
| 8.3 to 8.6 | Definitions, lifecycle, authority, entity chain | Done | |
| 8.7, 8.8 | Autonomy levels, governance | Done. 25 actions with a level | Protection of `main` is off by my decision (D-27) |
| 8.9 | Nine agents | Combined into six, with a reason for each | |
| 9.1 | Technology research | Done from documentation, with the sources of the brief checked again | Hands-on checks of Chat, Meet, Gemini and Grok. Zulip and Rocket.Chat were scored on 27 December, from documentation |
| 9.2 | Communication SOP and behaviour | Done | Escalation levels 2 and 3 were built afterwards, in Phase 17 |
| 9.3 | Transcripts, reports, extraction, languages | Done | Live Meet. Scores by a person. The meaning in Hindi was not checked |
| 9.4 | Project Management SOP and tasks | Done, live in Fibery | Milestones and test evidence were built afterwards, in Phase 17 |
| 9.5 | Agents, 18 skills, MCP | Done | **Live Google Chat (P0)** |
| 9.6 | Events, latency, interventions, dashboard | Done, with all five views | "Slower than similar work" needs history (L23). All twelve rules have a test |
| 9.7 | Feedback and improvement | Done up to the approval | Approval, release and measurement with real users |
| 9.8 | SOP versions and governance | Partly. Approved by the author on 25 December | Final approval by the interviewer, so there is no version 1.0 and no tag yet |
| 9.9 | Scenarios A to E | A, B, D and E done. C done, on 25 December also with a real merge by me | |
| 9.10 | KPIs, baselines, ten answers | Done from synthetic runs | Real users |
| 10.2, 10.3 | 18 items, folder structure | Done, see the [submission map](../submission-map.md) | |
| 10.4 | Tests | Done against fake servers. `npm run test:live` tests the connected services and is started by hand | A test against a Workspace tenant |
| 11 | Demonstration | Prepared, with a page | Practice with a clock |
| 12 | 15 clarifications | In the question log with defaults | Answers |

Three kinds of work are left: what needs an account, what needs another person, and what I have to do myself, such as the practice with a clock.
