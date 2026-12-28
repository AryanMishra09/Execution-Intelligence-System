# Change Log of SOPs, Skills and Prompts

This page gives the reason for each version. Git keeps the text from the first commit on, 24 December 2026. The SOP and skill versions before it were replaced in the files and exist only in this list. Every version of a prompt has its own file. I am the author of all versions and wrote them with AI assistance. On 25 December 2026 I approved the eight SOPs, the governance model and the 18 skills in their current versions. This is the approval of an author and not an independent review, so they stay drafts until the interviewer approves them.

**Evidence.** For SOPs and skills, the evidence is the test suite and the scenario checks. For prompts, it is the [results table](../prompts/evaluation/rubric.md#results). These versions were committed directly, without a pull request for each one. From the first final approval on, every change uses the [pull request form](../.github/pull_request_template.md), which asks for version, reason, author, evidence and approver.

| Date | Item | Version | What changed and why |
|---|---|---|---|
| 23 December 2026 | Communication and Project Management SOP | 0.1.0, 0.2.0 | First version, then the state of each rule was added |
| 23 December 2026 | Meeting Intelligence, Observability, Product Management, Feedback, Continuous Improvement, Agent and Skill Engineering SOP | 0.1.0 | First version |
| 23 December 2026 | 14 skills | 1.0.0 | Built. Three needed a running meeting, and one was built in part |
| 23 December 2026 | Prompt transcript-report | 1.0.0 to 1.2.0 | 1.1.0 is in use. 1.2.0 was rejected after its evaluation |
| 23 December 2026 | Prompt document-change | 1.0.0 to 1.3.0 | Clearer retry times, and no edit without need |
| 24 December 2026 | Prompt transcript-report | 1.3.0, 1.4.0 | 1.3.0 is a candidate. 1.4.0 was rejected |
| 24 December 2026 | Communication SOP | 0.3.0 | All 14 interaction types, eight meeting protocols and the moderation rules, after a check against the whole brief |
| 24 December 2026 | Project Management SOP | 0.3.0 | Changes after assignment, responsibilities and the reporting rhythm |
| 24 December 2026 | Governance | 0.3.0 | Three actions that were in the code and missing in the table |
| 24 December 2026 | Observability and Meeting Intelligence SOP | 0.2.0 | Hourly check. Four ways to process a meeting |
| 24 December 2026 | Meeting classification, live context analysis, moderation, SOP extraction | 1.0.0 | Built |
| 24 December 2026 | PRD extraction | 1.4.0 | Compares the document with the decisions before it writes an edit |
| 24 December 2026 | Delegation, progress, handoff, scheduling, latency and trace skills | 1.1.0 | New rules from the same check |
| 24 December 2026 | Prompts meeting-classification, live-context, document-comparison | 1.0.0 | First version |
| 24 December 2026 | Prompt reply-triage | 1.0.0 | First version. People answer in free text, so the system has to tell an update from a blocker or a question |
| 24 December 2026 | Communication SOP | 0.4.0 | Escalation levels 2 and 3, cancelling a meeting, and three message types are built, so their rules are exact now |
| 24 December 2026 | Project Management SOP | 0.4.0 | Milestones belong to one assignment. Test evidence is asked for |
| 24 December 2026 | Governance | 0.4.0 | Cancelling a meeting is an action of level 3. Retention covers events |
| 24 December 2026 | Prompt document-change | 1.4.0 | Tested and not used. It wrote the retry times less clearly |
| 24 December 2026 | Transcript normalisation, transcript to report, decision and action extraction | 1.1.0 | They follow transcript-report 1.1.0: reasons and document changes only if the meeting supports them (IMP-002) |
| 24 December 2026 | PRD extraction | 1.1.0 to 1.3.0 | They followed the prompt document-change: the lines around a decision, then clearer retry times (IMP-001) |
| 24 December 2026 | Communication SOP | 0.5.0 | Time to answer follows the priority. Private transcripts are not kept. Severity is asked for. One meeting only for the same subject. Private data is escalated after an approval |
| 24 December 2026 | Project Management SOP | 0.5.0 | The Product Manager decides about scope. Owner for open actions, dates for blockers, and closure only without open points |
| 24 December 2026 | Governance | 0.5.0 | Escalating private data is level 3. The exception for a failed check is written down |
| 24 December 2026 | Meeting Intelligence, Observability SOP | 0.3.0 | One-to-ones and the checked report. Promised dates and JSON logs |
| 24 December 2026 | Feedback, Continuous Improvement SOP | 0.2.0 | Which triggers are built, the eight criteria, and the way from research to an improvement |
| 24 December 2026 | Communication SOP | 0.6.0 | Written answers to questions, one reminder at the deadline of a proposal, and the next level for unanswered requests |
| 24 December 2026 | Project Management SOP | 0.6.0 | Changes in the task platform, drafts that need no task, and the Product Manager as the one accountable for scope |
| 24 December 2026 | Governance | 0.6.0 | Confidential meetings leave no copies |
| 24 December 2026 | Feedback SOP | 0.3.0 | All three triggers are built |
| 24 December 2026 | Meeting scheduling, task delegation, progress evaluation | 1.2.0, 1.2.0, 1.1.1 | They follow the two SOPs above |
| 24 December 2026 | Meeting Intelligence, Observability SOP | 0.4.0 | Confidential meetings, what the lead is asked, and the levels for unanswered requests |
| 24 December 2026 | Communication SOP | 0.6.1 | Answers as normal messages, no reminders about finished work, and a message to the receiver of a withdrawn handoff |
| 24 December 2026 | Project Management SOP | 0.6.1 | What happens after a step that stopped half-way, and project and workstream in one field |
| 24 December 2026 | Governance | 0.6.1 | Two skills were missing in the table of SOPs, agents and skills |
| 25 December 2026 | Prompt document-change | 1.3.0 | Approved by the author (IMP-001). No change of the text |
| 25 December 2026 | Governance | 0.6.2 | The two ways to change the owner of a task have different levels, as in the code |
| 25 December 2026 | Communication SOP | 0.6.2 | A promise to answer later is no answer. A former owner is not asked for updates |
| 28 December 2026 | Communication SOP | 0.7.0 | Rules for absence, deputies and holidays, because the lead was a single point of failure. A reminder names the time of the next level, because it had promised a later one. Not approved yet |
| 28 December 2026 | Project Management SOP | 0.7.0 | Work during an absence. Nobody agrees to their own new date. Not approved yet |
| 28 December 2026 | Meeting Intelligence SOP | 0.5.0 | What happens if somebody takes consent back. Not approved yet |
| 28 December 2026 | Governance, Continuous Improvement SOP | 0.7.0, 0.3.0 | Go-ahead and release are two decisions. The two documents had placed one approval at different points. Not approved yet |
| 28 December 2026 | Observability SOP | 0.4.1 | Public holidays do not count. Not approved yet |
| 28 December 2026 | Communication latency detection | 1.2.0 | It follows the Communication SOP 0.7.0: the time in a reminder, and holidays. Not approved yet |
