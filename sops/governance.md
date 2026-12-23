# Governance Model

| Field | Value |
|---|---|
| Version | 0.1.0 |
| Status | Draft, awaiting approval |
| Approver | To be confirmed (Q2) |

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
| Open a pull request that changes a document | 1 | The approved document does not change |
| Merge a pull request | 4 | Only a person can change approved knowledge |
| Change a task's scope or deadline | 3 | It changes a commitment. The Product Manager approves scope |
| Close a task | 3 | The reviewer must first accept the work |
| Escalate to a decision-maker | 1 | It follows a fixed matrix. Sensitive cases use level 3 |
| Retry a failed transcript-processing job | 1 | Safe to repeat, with a limit of three retries |
| Delete or redact stored data | 3 | It cannot be undone |
| Move knowledge from proposed to approved (added) | 4 | It creates an official decision |

If an action is not in this table, it is refused and logged.

## Positions and enforcement

| Topic | Position | Where it is enforced |
|---|---|---|
| Recording consent | A meeting without recorded consent is not processed | Check before a transcript is stored |
| Confidential discussions | Access is limited to participants and the document owner | Check on each read |
| Private conversations | Content is never posted to a shared space. Only the person's own follow-ups are created | Private flag on the conversation, checked before sending |
| Data retention | Transcripts 90 days, events one year, decisions for the life of the project (Q17) | Daily job proposes deletion. A person approves |
| Role-based access | Each role sees and approves only what it needs | Permission check in the Orchestration Agent |
| Auditability | Every agent action is recorded, including refused ones | Audit log that cannot be edited |
| Sensitive information | Credentials and personal data are removed from logs and prompts where they are not needed | Filter before logging and before the model call |
| Agent access to documents | Each agent can use only the repositories, folders and tools it needs | Token permissions and the tool registry |

## Knowledge states

```mermaid
flowchart LR
  P[Proposed by an agent] --> R[Reviewed by the document owner]
  R --> A[Approved by the named approver]
  R --> X[Rejected, with a reason]
  A --> M[Merged by a person]
```

## Changing an SOP, skill or prompt

```mermaid
flowchart TD
  I[Problem, feedback or research] --> P[Proposal with reason and level]
  P --> B[Branch and new version number]
  B --> T{Tests or evaluation pass?}
  T -- No --> P
  T -- Yes --> PR[Pull request]
  PR --> H{Person approves?}
  H -- No --> P
  H -- Yes --> M[Merge and tag]
  M --> U[Agents use the new approved version]
  U --> E[Measure the effect]
  E -- Worse --> RB[Return to the previous version]
```

## Version rules

- Versions use `major.minor.patch`. Major changes a rule or output format, minor adds something and patch corrects wording.
- Each file states its version, status and owner. The pull request states the author, reason and test evidence.
- Git tags identify approved versions, for example `skill/transcript-report/1.0.0`.
- Agents load only approved versions in demonstration runs, and each event records the version used.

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
| Communication | Communication | Latency detection, meeting scheduling, handoff validation |
| Project Management | Project Management | Task creation and delegation, progress evaluation |
| Meeting Intelligence | Meeting Intelligence | Transcript report, decision extraction, action extraction |
| Product Management | Documentation | PRD extraction |
| Observability | Observability | Execution trace analysis |
| Feedback | Observability | Feedback analysis |
| Continuous Improvement | Documentation | Research to improvement, versioning |
| Agent and Skill Engineering | Orchestration | Versioning |
