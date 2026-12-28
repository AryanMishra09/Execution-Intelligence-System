# System Evaluation Report

**Status:** version 0.7.0, 28 December 2026. All results come from synthetic runs with scripted people. They show how the system behaves, not how it affects a real team.

## Summary

- All six scenarios run from start to end, and all 64 checks pass. Scenarios A to E are from the brief. I added F for functions that they do not show.
- The report prompt finds 12 of 13 decisions and 26 of 27 actions in eight prepared transcripts.
- The system noticed a missing acknowledgement in the minute it became late, and recovered a missing transcript after one retry without creating a duplicate.
- The largest weakness is evidence. No real person has used the system yet, and Chat and Meet have not run live.

## Test results

| Suite | Tests | Passed | Failed | What it covers |
|---|---:|---:|---:|---|
| Unit | 40 | 40 | 0 | Working time and holidays, times named in reminders, permissions, citations, mandatory fields, progress updates, feedback, redaction, rules of the live assistant, skill files |
| Integration | 330 | 330 | 0 | Real PostgreSQL, duplicates, approvals, recovery, handoffs, scheduling, task changes, escalation levels, milestones, cancelled meetings, MCP client, HTTP service, dashboard, demonstration page, a meeting in Hindi, and the live connections against fake servers |
| End to end | 6 | 6 | 0 | All six scenarios from recorded model answers |
| Scenario checks | 64 | 64 | 0 | Expected outcomes written in the scenario files |

These are the results on my computer. On GitHub, five of the first 27 runs failed. Two on 24 December had a cause that is repaired. The three on 25 December are the first entry in the next table. Other runs of the same commits passed.

**What the passing tests do not show.** Fake servers prove that the code handles limits, lost replies and wrong tokens. They do not prove that a real service accepts the calls. The language model, GitHub, Fibery, Calendar and Drive have run live. `npm run test:live` writes one test record to Fibery, Calendar and Drive, reads it back and deletes it. From GitHub it only reads a document, because a pull request can never be deleted. I start it by hand. I repeated it on 24 December after the repairs of Review 12, and all four services answered as expected. The steps after a real merge on GitHub ran live once, on 25 December, see the [trace](../../observability/execution-traces/scenario-c-live.md). The first live Fibery setup failed on a wrong field setting, which no test had covered.

### Failures on the way

| Failure | Cause | Result |
|---|---|---|
| Three runs on GitHub failed on 25 December: Scenario D did not finish within 60 seconds on the demonstration page, and the tests after it failed too | Not proven. I could not repeat it on my computer, where the scenario takes two seconds. With slower writes to the disk it takes more than three times as long, so a slow disk at GitHub is likely | The test database at GitHub no longer waits for the disk. A slow run no longer makes the next test fail, and the message now shows where it stopped. Open until more runs have passed |
| The duplicate test passed without its lock | The simulated service answered too fast for requests to overlap | A delay was added. The test now fails without the lock |
| The proposal gave retry times from the start | The documentation step did not see the question in the meeting | Fixed on the third attempt. See [IMP-001](../improvement-roadmap/README.md) |
| Prompt 1.2.0: two of eight reports not accepted | MTG-003 cited a time that was two seconds off, twice. The run then stopped before MTG-004 had an accepted report | Version rejected. One failed report no longer stops the evaluation |
| Two runs shared one database schema | They started in the same millisecond, and the name was only a time | A random part was added to the name |
| A request after an oversized message could fail | The connection was closed while the message was still arriving | The rest of the message is now read and dropped |
| 20 defects found by the first independent review | Several, listed in the [review record](../../docs/day2/03-review.md) | Fixed, with regression tests |
| 22 more found by the second one, while all 82 tests passed | Mostly unusual orders of events, and one missing permission check | Fixed, with regression tests |
| Four of these repairs were incomplete, and some added new errors | One message changed many records, one after the other | Found by a further review. Each message is now saved completely or not at all |
| A sentence from the prompt appeared in a report | The model copied a rule instead of a name | The code refuses copied instructions |
| 16 points in the new Scenarios C and D, and nine more in their repairs | An approval did not belong to an exact text, and unusual orders of events were not tested | Fixed, with regression tests. For 12 protections I checked that a test fails without them |
| Report prompts 1.3.0 and 1.4.0 did not pass the rule for a release | One item more or less changes a score by two points, and each version solved one problem and showed another | 1.3.0 is a candidate, 1.4.0 is rejected, 1.1.0 stays in use. The failed check of 1.3.0 depends on one action that is missing in the expected results, see the [rubric](../../prompts/evaluation/rubric.md#results). See [D-30](../../docs/day2/01-decisions.md) |
| The report of the Hindi meeting was refused twice | The model wrote the full stop of another script (。) instead of the Hindi one (।), so the quotes did not match | The check treats both as the same sign. The words must still match exactly |
| The live assistant missed two signals | A quiet disagreement in MTG-007, and a knowledge gap in the knowledge-sharing meeting | Not repaired. The prompt has only one version, and I did not want to fit it to these meetings |
| The first demonstration page needed a click for each silent check | The system asks GitHub every hour, and most answers are "not yet" | One click now goes on until something happens |
| Approvals from the script were stored as answers of a real person | With a person at the page, the setting counted for the whole run, also for steps that nobody was asked about | Each approval now stores who really answered. Found by the review of the demonstration page |
| A lost connection to the database stopped the whole service | Nobody handled the error of an idle connection | The service now survives it and starts again by itself. Tested by restarting the database |
| 58 gaps in the last check against the brief, while all 254 tests passed | Mostly rules that were written in an SOP and only partly built | Repaired, with new tests. The next review found 17 points in these repairs, which are repaired too. Together that made 46 new tests. What stays open is in the [limitations](../../limitations.md) |
| More gaps in one more check of every section, while all 300 tests passed | Mostly answers that had no way back into the system: a question of an owner, a draft that nobody needs, a change made in Fibery | Repaired. The next review found 13 points in these repairs, which are repaired too. Together that made 39 new tests. See [Reviews 10 and 11](../../docs/day2/03-review.md) |
| More points in a third check, while all 339 tests passed | Two of my own figures were too friendly, four rules had no test, and the last repairs had never been reviewed | Repaired, and a last review found seven points in these repairs. Together that made 25 new tests. See [Review 12](../../docs/day2/03-review.md#review-12-the-third-check-of-every-section) |
| A reminder promised more time than the person had, while all tests passed | In Scenario B, the reminder of 16:13 asked for an answer by 17:13, and the lead would have been told at 16:28. The two times came from two different limits. The scripted answer at 16:24 hid it | Repaired for acceptance, handoff, blocker and review. The next check found the same conflict in reminders about unanswered questions, which is repaired too. A test compares both times for every priority |
| Saved model answers were replaced by accident | A live evaluation wrote over them | Restored. A saved answer can no longer be replaced |

## Prompt results

The comparison of five prompt versions is in the [rubric](../../prompts/evaluation/rubric.md#results). The AI reviewer scored [1.0.0](../../prompts/evaluation/review-1.0.0.md) and [1.1.0](../../prompts/evaluation/review-1.1.0.md): fidelity rose from 29 to 32 of 40, and ambiguity stayed at 34 of 40. Another AI reviewer scored [the four remaining parameters](../../prompts/evaluation/review-four-parameters-1.1.0.md) of 1.1.0: completeness 32, redundancy removal 28 and context 32 of 40, and language 4 of 5 for the one mixed transcript. The reports still repeat too much. Scores by a person are open.

### Live meeting assistant

It reads 14 meetings minute by minute. It recognised the kind of all 14 and missed two of the expected signals. The [full table](../../prompts/evaluation/live-assistant-1.0.0.md) shows when it spoke, wrote to one person, waited or stayed silent. I wrote the meetings myself, and nobody has judged whether an interruption would have helped.

### A meeting entirely in Hindi

One meeting, outside the eight scored ones. The English report was accepted at the first attempt after the repair above. All 35 quotes are in the transcript. It found the one decision and kept firm, tentative and unassigned actions apart. One meeting does not prove quality in Hindi.

## Baselines

The [baseline](../baseline/baseline.md) is generated from the runs. Three values matter most:

| KPI | Value | How to read it |
|---|---|---|
| Acknowledgement latency | 11 min in A, 41 min in B | The script sets these times. The value shows that the measure is correct |
| Extraction accuracy | F1 of 92% for decisions and 91% for actions | Eight short transcripts. A second run gave 96% and 90%, so a difference of a few points means little |
| Time to detect a missing transcript | 0 min after it was due, 15 min after the meeting | The waiting time is a setting |

"Tasks accepted by their original due date" is 0% in Scenarios A and F. In A, Nikhil submitted on time, and Ananya accepted the work the next morning. In F, the work met the new date and missed the first one. The definition counts the review as part of delivery, and a later date does not repair a missed one. This may be too strict, and the owner of the KPI should decide.

## Impact questions

| # | Question | Answer | Evidence |
|---|---|---|---|
| 1 | Fewer manual follow-ups? | Likely for reminders. In B, one reminder and the messages about the blocker needed no person to send them | 11 messages sent by the system in B. No comparison with a real team |
| 2 | Fewer lost decisions? | Yes, in the test set. 12 of 13 decisions were found, each with a quote | Evaluation. The missing one was reported as a dependency |
| 3 | Faster handoffs? | Not known. The handoffs were accepted after 15 minutes in A and 8 minutes in F, and the script sets these times. The system refuses a handoff without its eight parts, so the receiver has to ask less | Scenarios A and F, handoff tests |
| 4 | Less time on reports? | Likely. The report exists before anyone asks for it. A person still has to check it | Two reports in A. The checking time was not measured |
| 5 | Clearer tasks? | Yes, by rule. A task cannot be assigned without an owner, a reviewer, a date and criteria | A database rule. But KPI 8 is low: in A, the only open task at the end is a draft without all details |
| 6 | Fewer recurring mistakes? | Not known. The path from a complaint to a tested version works in Scenario D. One report after the release proves nothing | IMP-001, Scenario D |
| 7 | More accurate documentation? | Likely. The outdated statement was found in both places. In Scenario C, the merge also updates the task and the decision | Scenarios A and C |
| 8 | Better collaboration? | Not known. This needs real people. What exists is the condition for it: each request has one person, a reason and a time limit | "Who has to answer" on the demonstration page. No evidence of an effect |
| 9 | Earlier detection of bottlenecks? | Yes. The missing acknowledgement was found in the minute the limit was reached | Scenario B: 16:13 for a task assigned at 15:43 |
| 10 | More work instead of less? | See below | Counts in the baseline |

### Do the agents create more work?

In Scenario A, the system took 43 actions without a person. It sent 13 messages, and 12 of them needed an answer. So a person was asked about once for every three or four actions. Two things worry me:

- **Drafts need a decision.** The lead has to assign each draft or say that it is not needed. In Scenarios A, B, C and F one draft stays open, in E three and in D eleven, because nobody in that story decides about them. After one working day, the lead is asked about them. If most drafts are not useful, the system moves work to the lead instead of removing it.
- **Checking takes time.** The model gave wrong retry times in good English. A reader who trusts the text would miss it.

My answer: the system saves work where the rule is clear, such as reminders, duplicates and links between records. It has not yet shown that it saves work where judgement is needed. The first number I would measure with a real team is the share of drafts that the lead confirms without a change. It is my [main measure](../baseline/kpi-definitions.md#the-one-measure-that-decides).

## Where automation is not appropriate

- Merging a document. The owner is responsible for its meaning.
- Choosing an owner for work that nobody accepted.
- Deciding why someone is late. The system reports a delay and its recorded cause, and never a reason about the person.
- Deleting data.

## Shortcomings and next steps

All known gaps are in [limitations](../../limitations.md). The planned work is in the [roadmap](../improvement-roadmap/README.md).
