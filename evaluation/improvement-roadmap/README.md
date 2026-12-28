# Improvement Backlog and Roadmap

Each entry has one of the four levels in the [Continuous Improvement SOP](../../sops/continuous-improvement/continuous-improvement-sop.md). I approved IMP-001 as the author on 25 December 2026. The final approval by the interviewer is open for all entries (Q2).

## Backlog

| ID | Level | Improvement | Evidence | Why this level | Status |
|---|---|---|---|---|---|
| IMP-001 | Skill | Show the documentation step the conversation around each decision | [FB-001](feedback.json) | One skill lacked information | Built, tested and approved by the author on 25 December 2026 |
| IMP-002 | Skill | Allow only mitigations, reasons and document changes that the meeting supports | [FB-002](feedback.json) | The rule belongs in one prompt | Built and tested, awaiting approval |
| IMP-003 | Execution | Watch late transcripts before changing the 15-minute waiting time | Scenario E | It happened once | Proposed. The system adds this entry itself |
| IMP-004 | Skill | Report the conditions and the reasons of decisions | MTG-004: a condition was reported only as a dependency. MTG-005: the reason for the disabled button was missing | One prompt | Tested. 1.3.0 passes four of five checks, and the fifth depends on a known gap in the expected results ([rubric](../../prompts/evaluation/rubric.md#results)). I decided on 25 December to keep 1.1.0 until 1.3.0 is tested on new transcripts. Scenario D shows this case |
| IMP-005 | Architecture | Ask the person who spoke to confirm a tentative commitment | MTG-006. Tentative actions stay in the report today | It needs a new message, a new answer and a new state | Proposed |
| IMP-006 | SOP | Add a due time to every request that waits for a person | Two requests in Scenario B had no due time, so they could never be late | The rule was missing in the Communication SOP | Built, awaiting approval. The default is one working day |
| IMP-007 | Architecture | Update tasks when an approved document changes | Module 4.6 of the brief | It needs to know about the merge | Built. Tasks from the same decisions are updated (Scenario C). Owners of other open tasks that name the document are asked whether their task needs a change. Awaiting approval |
| IMP-008 | Skill | Refuse text that the model copies from its instructions | MTG-003 in the [review of 1.1.0](../../prompts/evaluation/review-1.1.0.md). It happened in both runs | One check in one skill | Built and tested, awaiting approval |
| IMP-009 | Skill | Say each point once: leave out key observations that repeat a topic | 28 of 40 for redundancy in the [review of four parameters](../../prompts/evaluation/review-four-parameters-1.1.0.md) | One prompt and one report format | Proposed. It needs a new version and a full test |

## IMP-001 through the eleven steps

| Step | What happened |
|---|---|
| 1. Observe | The reviewer saw that the proposed PRD text gives retry times from the start |
| 2. Collect evidence | At 00:02:44, Rohan asks "What gap between them?". The proposal in pull request 1 has the wrong meaning |
| 3. Find the pattern | The same error appeared in every recorded run for this meeting |
| 4. Judge the effect | High. A developer would build the wrong times |
| 5. Propose | First idea: tell the report prompt to cite the question. This became transcript-report 1.2.0 |
| 7 and 8. Change and test | Version 1.2.0 did not fix the wording, and two of eight reports were not accepted. I rejected it |
| 4 again | New idea: the report was not the problem. The documentation step could not see the question |
| 7 and 8 again | document-change 1.2.0 receives the lines around each decision. The proposal then said "with gaps of 1 minute, 5 minutes, and 15 minutes after the first failure" |
| 7 and 8, third time | The reviewer showed that this can still be read in two ways. document-change 1.3.0 must name the step before each wait. The proposal now says "1 minute, 5 minutes and 15 minutes after the failed attempt that they follow" |
| 6. Approve | Aryan Mishra approved document-change 1.3.0 as the author on 25 December 2026, after the test. The final approval by the interviewer is open |
| 9 to 11 | The version is already used in this system. Measuring its effect needs real meetings |

Step 6 is the go-ahead, and step 9 is the approval of the release. For this change, no separate go-ahead was recorded before the work. The approval of 25 December came after the test, so it is the release. Scenario D shows the steps with a scripted approval.

What I learned: a second pair of eyes was needed twice. The first fix treated the place where the error was visible, not the place where the information was lost.

## Iteration plan

Each iteration has one question. The next one starts only when the measure says something, not when the date is reached.

| # | When | Question | Work | Measure | Continue if |
|---|---|---|---|---|---|
| 1 | Before the demonstration | Is the test set right? | I approved the expected results on 25 December and kept prompt 1.1.0 | Changed items in the expected results | The scores are calculated on reviewed data |
| 2 | Weeks 1 and 2 | Does it work with real tools? | Live Chat and Meet with a test team. Confirmation of tentative commitments (IMP-005) | KPI 1, 5 and 6 with real people | 95 of 100 transcripts are processed, and no message goes to a wrong person |
| 3 | Weeks 3 and 4 | Do the drafts save work? | One team, real and authorised meetings, 10 new transcripts for the test set | Share of drafts that the lead confirms without a change. KPI 2, 3 and 16 | At least 7 of 10 drafts are confirmed unchanged |
| 4 | Month 2 | Are the limits right? | Change the reminder limits from the data. Compare the model with Claude on the same set | KPI 7 and 12, and reminders that were not needed | Fewer than 1 of 10 reminders were not needed |
| 5 | Month 3 | Does it help the whole team? | Sign-in and roles for the dashboard, weekly report, GitHub webhook | KPI 4, 9, 13 and 17, compared with iteration 3 | The owner of the KPIs wants to keep it |

The limits in the last column are my proposals. They have to be agreed with the owner of each KPI after the first real data. If iteration 3 fails, I would stop adding functions and work only on the quality of the drafts.
