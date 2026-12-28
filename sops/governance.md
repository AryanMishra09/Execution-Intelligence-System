# Governance Model

| Field | Value |
|---|---|
| Version | 0.7.0 |
| Status | Draft. The author, Aryan Mishra, approved version 0.6.2 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
| Approver | The interviewer, to be confirmed (Q2) |

## Autonomy levels

1. The agent acts on its own.
2. The agent acts after a user acknowledges.
3. The agent acts after explicit approval.
4. The agent only recommends. A person acts.

| Action | Level | Reason |
|---|---|---|
| Create a draft task | 1 | Easy to reverse, and nobody is committed |
| Create and assign a task to a named person | 2 | The Technical Lead first confirms the extracted items, because a summary is not a decision |
| Send a reminder about an unacknowledged assignment | 1 | Low risk and time-sensitive |
| Notify a dependency owner | 1 | Low risk and time-sensitive |
| Propose a meeting slot | 1 | It is only a proposal |
| Create a calendar event | 3 | It uses people's time. Every required participant must accept |
| Cancel or move a booked meeting (added) | 3 | It changes the plans of several people. The organiser may cancel, and a required participant may ask for another time |
| Open a pull request that changes a document | 1 | The approved document does not change |
| Merge a pull request | 4 | Only a person can change approved knowledge |
| Change a task's scope or deadline | 3 | It changes a commitment. The Product Manager approves scope |
| Close a task | 3 | The reviewer must first accept the work |
| Escalate to a decision-maker | 1 | It follows a fixed matrix. Incidents and payment risks also go out at once, because waiting costs more |
| Escalate a matter with private data to more people | 3 | It spreads something sensitive. The Technical Lead or the Product Manager agrees first |
| Retry a failed transcript-processing job | 1 | Safe to repeat, with a limit of three retries |
| Delete or redact stored data | 3 | It cannot be undone |
| Move knowledge from proposed to approved (added) | 4 | It creates an official decision |
| Store a transcript report (added) | 1 | Its content stays proposed |
| Update a task's recorded status (added) | 1 | It records what a person did |
| Change the owner of a task in a handoff (added) | 2 | The receiver must accept the handoff first. If the Technical Lead names another owner instead, it counts as a change of the commitment, at level 3 |
| Save a report as a working document (added) | 1 | It is marked as proposed, and approved documents do not change |
| Add an entry to the improvement backlog (added) | 1 | A person decides what happens with it |
| Send a work request to a team member (added) | 1 | It asks for a confirmation, an acceptance or a review, and changes nothing itself |
| Speak in a running meeting (added) | 1 | It asks a short question and commits nobody. The organiser first switches the assistant on |
| Save the record of a merged change (added) | 1 | It repeats what GitHub shows |
| Release a new version of a prompt (added) | 3 | It changes the behaviour of an agent. The Product Manager approves |

If an action is not in this table, it is refused and logged.

## Positions and enforcement

| Topic | Position | How it is enforced today | State |
|---|---|---|---|
| Recording consent | A meeting without recorded consent is not processed | Check before a transcript is stored. The rules for consent that is taken back later are in the [Meeting Intelligence SOP](meeting-intelligence/meeting-intelligence-sop.md#if-somebody-withdraws-consent) | Built. Withdrawal is written only (L53) |
| Confidential discussions | Access is limited to participants and the document owner | A meeting with the line `Confidential: yes` leaves no copy of its words: not in Drive, not in a pull request or a calendar entry, and neither the dashboard nor MCP shows them. The titles of its tasks are normal records, and the database and the log keep its words. The dashboard opens only on the computer that runs the service and has no user accounts | Built. Separate access for each reader needs accounts (L15) |
| Private conversations | Content is never posted to a shared space | All messages go to one person. The transcript of a one-to-one is not read, stored or sent to the model. In a live one-to-one, the content is not noted. The private flag for chats in the database is not used yet | Built for meetings |
| Data retention | Transcripts 90 days, events one year, decisions for the life of the project (Q17) | A daily job proposes the deletion of old transcripts and old events, and the Product Manager approves. Short quotes stay in reports and decisions. Events of open tasks and of the meetings they came from stay. The audit log is never changed | Built |
| Role-based access | Each role approves only what it may | Fixed checks: the lead confirms, the owner accepts, the reviewer validates, the Product Manager decides about scope. An approval can be decided only for the action it was asked for | Built for these steps |
| Auditability | Every action in the table above is recorded with its level and result, including refused ones. Reading is not recorded | Audit log that the database does not allow anyone to edit | Built |
| Sensitive information | Credentials are removed before storage, logs and model calls | Known formats of keys, passwords and card numbers are removed from transcripts and all messages. Names and other personal data are not recognised | Partly built |
| Agent access to documents | Each agent can use only the tools it needs | Action table in the code, token permissions and tool registry | Built |

## Knowledge states

```mermaid
flowchart LR
  P[Proposed by an agent] --> R[Reviewed by the document owner]
  R --> A[Approved by the named approver]
  R --> X[Rejected, with a reason]
  A --> M[Merged by a person]
```

Knowledge changes its state by these events, and never by an agent alone:

| From | To | What happens |
|---|---|---|
| Nothing | Proposed | The report is stored |
| Proposed | Reviewed | The Technical Lead confirms the extracted items, or the document owner approves the exact text |
| Reviewed | Approved | A person merges the pull request on GitHub |

## Changing an SOP, skill or prompt

```mermaid
flowchart TD
  I[Problem, feedback or research] --> P[Proposal with reason and level]
  P --> G{Go-ahead: is it worth working on?}
  G -- No --> X[Closed, with the reason]
  G -- Yes --> B[Branch and new version number]
  B --> T{Tests or evaluation pass?}
  T -- No --> P
  T -- Yes --> PR[Pull request]
  PR --> H{Release: a person approves this text?}
  H -- No --> P
  H -- Yes --> M[Merge and tag]
  M --> U[Agents use the new approved version]
  U --> E[Measure the effect]
  E -- Worse --> RB[Return to the previous version]
```

A person decides twice. The **go-ahead** comes before the work and costs little: is the problem worth solving? The **release** comes after the test and looks at the exact text and its results. A go-ahead is never a release.

**Exception to the test:** the Product Manager can release a version that failed a check. This needs a clear "I accept this" and a reason, and both are stored (D-29).

## Version rules

- Versions use `major.minor.patch`. Major changes a rule or output format, minor adds something and patch corrects wording.
- Each file states its version, status and owner. The pull request states the author, reason and test evidence, in the [form](../.github/pull_request_template.md).
- The [change log](changelog.md) gives the reason for each version. Git keeps the author, date and text from the first commit on. Older versions of SOPs and skills were replaced before that and exist only as an entry in the list. Every version of a prompt has its own file.
- Git tags identify approved versions, for example `skill/transcript-report/1.0.0`.
- Each event records the skill and prompt version it used. The rule for later is that agents load only approved versions. No version has the final approval yet, so the demonstration runs versions that only the author has approved, and the files say so.

## SOP set

| SOP | Type | Reason |
|---|---|---|
| Communication | Foundational | Every other SOP depends on how people ask, answer and accept |
| Project Management | Foundational | It defines tasks, ownership and completion |
| Observability | Reusable | It serves every process that emits events |
| Meeting Intelligence | Derived from Communication | It applies the meeting protocols to transcripts |
| Product Management | Derived from Project Management | It adds requirements and prioritisation |
| Agent and Skill Engineering | Reusable | Its rules apply to every agent and skill |
| Feedback | Derived from Communication | It is a structured type of communication |
| Continuous Improvement | Derived from Feedback and Observability | It turns their evidence into changes |

## SOPs, agents and skills

| SOP | Agent | Skills |
|---|---|---|
| Communication | Communication | Latency detection, meeting scheduling, handoff validation, context analysis and moderation |
| Project Management | Project Management | Task creation and delegation, progress evaluation, handoff validation |
| Meeting Intelligence | Meeting Intelligence | Transcript report, normalisation, decision extraction, action extraction, classification |
| Product Management | Documentation | PRD extraction, SOP extraction |
| Observability | Observability | Execution trace analysis, latency detection |
| Feedback | Observability | Feedback analysis |
| Continuous Improvement | Observability | Research to improvement, versioning |
| Agent and Skill Engineering | Orchestration | Versioning |
