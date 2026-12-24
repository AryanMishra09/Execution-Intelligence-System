# Agents and Orchestration

**Status:** version 0.3.0, built. The code is in [agents/](../../agents/orchestration/orchestrator.ts). The reasons for six agents are in [D-04](../../docs/day1/01-decisions.md).

| Agent | Responsibility | Can write to | Cannot do | Hands over to |
|---|---|---|---|---|
| Meeting Intelligence | Check consent, create the report and extract decisions and actions | Reports, decisions and actions in the service, working documents in Drive | Create tasks or approve decisions | Orchestration |
| Communication | Send reminders and requests, coordinate meetings | Chat messages, meeting proposals, approved calendar events, also their cancellation | Book without acceptance, cancel without the organiser, or share private content | Person or Orchestration |
| Project Management | Create and update tasks, check progress, transfer ownership | Task records in Fibery | Change scope or close without approval | Communication |
| Documentation | Find affected sections and propose changes of requirements, specifications and SOPs of the project | Branches and pull requests | Merge or edit the main branch | Document owner |
| Observability | Find delays and failures, prepare the chronology, record feedback | Events, latency results and improvement backlog | Send messages directly | Communication or Orchestration |
| Orchestration | Order the steps, check permissions, start retries and queue approvals | Jobs, approvals and audit log | Change business content | The right agent |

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

- A failed job is retried after 5, 10 and 20 minutes. Then it stops and a person is told.
- A repeated transcript with the same content reuses the stored extraction (D-08).
- If a task was created in Fibery but the reply was lost, the service searches Fibery for the idempotency key before trying again.
- A matter that stays open goes to the next level: Technical Lead, then Product Manager. An incident, a payment risk or a privacy risk goes to the Product Manager and the Architect at once. See the [escalation matrix](../../sops/communication/communication-sop.md#escalation-matrix).
- If one agent fails, the others keep their completed work. Only the failed step is repeated.
