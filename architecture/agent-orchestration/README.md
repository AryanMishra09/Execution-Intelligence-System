# Agents and Orchestration

**Status:** version 0.4.0, built. The code is in [agents/](../../agents/orchestration/orchestrator.ts). The reasons for six agents are in [D-04](../../docs/day1/01-decisions.md).

| Agent | Responsibility | Can write to | Cannot do | Hands over to |
|---|---|---|---|---|
| Meeting Intelligence | Check consent, create the report and extract decisions and actions | Reports, decisions and actions in the service, working documents in Drive | Create tasks or approve decisions | Orchestration |
| Communication | Send reminders and requests, coordinate meetings | Chat messages, meeting proposals, approved calendar events, also their cancellation | Book without acceptance, cancel without the organiser, or share private content | Person or Orchestration |
| Project Management | Create and update tasks, check progress, transfer ownership | Task records in Fibery | Change scope or close without approval | Communication |
| Documentation | Find affected sections and propose changes of requirements, specifications and SOPs of the project | Branches and pull requests | Merge or edit the main branch | Document owner |
| Observability | Find delays and failures, prepare the chronology, record feedback | Events, latency results and improvement backlog | Send messages directly | Communication or Orchestration |
| Orchestration | Order the steps, check permissions, start retries and queue approvals | Jobs, approvals and audit log | Change business content | The right agent |

The brief names nine agents. Six of them exist here under the same name. The other three are combined:

| Agent of the brief | Here | Reason |
|---|---|---|
| Scheduling | Communication | Finding a time means asking people, and one agent decides when to write to them |
| Feedback | Observability | A complaint is checked against the same events and reports |
| Research | Observability, with the skills for improvement | It writes only proposals to the backlog, so it needs no permissions of its own |

## How an action is approved

```mermaid
flowchart TD
  A[Agent requests an action] --> B{Is it in the governance table?}
  B -- No --> X[Refuse and log]
  B -- Yes --> C{Level}
  C -- 1 --> K{Already done for this key?}
  C -- 2 or 3 --> Q[Queue for a person]
  C -- 4 --> R[Record a recommendation only]
  Q -- Approved --> K
  Q -- Rejected --> X
  K -- Yes --> D[Return the first result and log]
  K -- No --> E[Act, then write the event and audit record]
```

## Failure handling

- Fibery owns the status, owner and date of a task. The service compares all open tasks with it once an hour and before each step. It does not accept a submission or a review that was only set by hand there. See the [rules](../../sops/project-management/project-management-sop.md#changes-in-the-task-platform).
- A failed job is retried after 5, 10 and 20 minutes. Then it stops and a person is told.
- A repeated transcript with the same content reuses the stored extraction (D-08).
- If a task was created in Fibery but the reply was lost, the service searches Fibery for the idempotency key before trying again.
- A matter that stays open goes to the next level: Technical Lead, then Product Manager. An incident or a payment risk goes to the Product Manager and the Architect at once. A privacy risk does so only after a person agreed. See the [escalation matrix](../../sops/communication/communication-sop.md#escalation-matrix).
- If one agent fails, the others keep their completed work. Only the failed step is repeated.
