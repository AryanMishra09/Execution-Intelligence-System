# Data Model

**Status:** version 0.6.0, in use. The tables are in the [migrations](../../migrations/).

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

The view `task_chain` returns this chain for one task, back to the meeting and forward to the validation. It lists every handoff and every submission, the oldest first.

## The 22 entities

| Group | Entities |
|---|---|
| People | Organisation, Team, User |
| Conversation | Meeting, Conversation, Communication event, Transcript, Transcript report |
| Knowledge | Decision, Requirement |
| Work | Task, Dependency, Handoff, Deliverable, Validation |
| System | SOP, Skill, Agent, Execution instance, Execution event |
| Learning | Feedback, Improvement proposal |

Supporting tables hold what the entities do not cover:

| Purpose | Tables |
|---|---|
| Extracted work and documents | `action_item`, `document_change`, `document_seen` |
| Safe repetition | `idempotency_key`, `job`, `received_message`, `platform_write`, `proposed_slot` |
| Authority | `approval`, `audit_log`, `prompt_release` |
| Live meetings | `live_meeting`, `moderation_note` |
| Monitoring | `finding` |
| Links between SOPs, skills and agents | `sop_skill` |
| Simulated services | `simulated_record` |

## Rules enforced by the database

- One transcript per meeting and content hash
- One idempotency key per meeting, extracted item and target system
- A task owner cannot be its reviewer
- An approved decision or a merged document needs a named person
- An event with an error status needs an error message
- The audit log cannot be edited or deleted

The user table is named `app_user`, because `user` is a reserved word in PostgreSQL.

## Where records live

| In Fibery | In GitHub | In Drive | In the service |
|---|---|---|---|
| Tasks, with owner, status, dates, links, submissions and reviews | Approved documents, SOPs, skills and prompts | Working documents, such as meeting reports | Everything else: transcripts, reports, events, approvals, jobs, keys and the audit log |

Fibery owns the status of a task. The service keeps a copy and a reference. One Fibery database is used, for tasks. Projects, people, handoffs and validations could get their own databases later and would still fit in the free limit of 10.

## Tables with a special role

- `sop` and `skill` are filled at the start of each run from the files in this repository. Each skill is linked to its agent and to the SOPs that use it.
- `requirement` gets an entry when a person merges a change of the PRD.
- `communication_event.about` keeps what a request is about, so that an answer can continue the work. `finding.stage` keeps which level was told. `meeting.confidential` marks a meeting whose words are not copied.
- A draft that needs no task is closed without a reviewer and a date. The reason is in its details.
- A stored run is never converted. If a later version added columns, the dashboard says that the run is from an older version.
- `conversation` groups the messages about one task or meeting. It has a flag for private conversations. This flag gets a use only with live Chat.
