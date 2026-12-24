# Data Model

**Status:** version 0.3.0, in use. The tables are in the [migrations](../../migrations/).

## Required chain

```mermaid
erDiagram
  MEETING ||--o{ TRANSCRIPT : generates
  TRANSCRIPT ||--o{ TRANSCRIPT_REPORT : generates
  TRANSCRIPT_REPORT ||--o{ DECISION : produces
  TRANSCRIPT_REPORT ||--o{ ACTION_ITEM : produces
  DECISION ||--o{ DOCUMENT_CHANGE : "may modify a PRD"
  ACTION_ITEM ||--o| TASK : generates
  DECISION ||--o{ TASK : explains
  TASK ||--o{ DEPENDENCY : has
  TASK ||--o{ HANDOFF : involves
  TASK ||--o{ DELIVERABLE : generates
  DELIVERABLE ||--o{ VALIDATION : requires
  EXECUTION_INSTANCE ||--o{ EXECUTION_EVENT : records
```

The view `task_chain` returns this chain for one task, back to the meeting and forward to the validation.

## The 22 entities

| Group | Entities |
|---|---|
| People | Organisation, Team, User |
| Conversation | Meeting, Conversation, Communication event, Transcript, Transcript report |
| Knowledge | Decision, Requirement |
| Work | Task, Dependency, Handoff, Deliverable, Validation |
| System | SOP, Skill, Agent, Execution instance, Execution event |
| Learning | Feedback, Improvement proposal |

Eight supporting tables hold action items, document changes, idempotency keys, approvals, the audit log, jobs, the signatures of received messages and the number of the last write to the task platform.

## Rules enforced by the database

- One transcript per meeting and content hash
- One idempotency key per meeting, extracted item and target system
- A task owner cannot be its reviewer
- An approved decision or a merged document needs a named person
- An event with an error status needs an error message
- The audit log cannot be edited or deleted

The user table is named `app_user`, because `user` is a reserved word in PostgreSQL.

## Where records live

| In Fibery | In the service only |
|---|---|
| Project, task, person, dependency, handoff, deliverable, validation | Transcripts, reports, events, audit log, jobs, keys, approvals and versions |

Seven Fibery databases fit within the free limit of 10. The service keeps a reference to each Fibery record.

## Tables that are not used yet

`conversation`, `requirement`, `sop` and `skill` exist because the brief lists these entities. The service writes nothing to them today. Skill versions come from the skill files, and each event stores the version it used. Conversations will be used with live Chat.

In Fibery, the setup script creates one database for tasks. The other databases in the table above are the design for later.
