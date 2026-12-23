# Architecture Sketch

> One backend service and a PostgreSQL database, in Docker containers. Six agents (§8.9 reference consolidation) as thin orchestration over MCP-exposed skills.
> This is the smallest design that can run Scenarios A, B and E with full traceability.

## The one service
```
┌────────────────────────────────────────────────────────────┐
│  Node/TS service (one documented start command)             │
│                                                             │
│  ┌──────────────┐   ┌──────────────┐   ┌─────────────────┐  │
│  │ Webhook /    │   │ Worker loop  │   │ MCP server      │  │
│  │ HTTP ingress │──▶│ (job table,  │──▶│ (skills exposed │  │
│  │ (Chat events,│   │  leases,     │   │  as tools, +    │  │
│  │  manual      │   │  retries,    │   │  tool registry) │  │
│  │  triggers)   │   │  dead-letter)│   │                 │  │
│  └──────────────┘   └──────┬───────┘   └────────┬────────┘  │
│                            │                    │           │
│                     ┌──────▼────────────────────▼───────┐   │
│                     │  PostgreSQL: 22 entities,          │   │
│                     │  execution_events, idempotency,    │   │
│                     │  audit_log, job table              │   │
│                     └───────────────────────────────────┘   │
└──────────────┬──────────────┬──────────────┬───────────────┘
               │              │              │
      ┌────────▼───┐   ┌──────▼─────┐  ┌─────▼──────┐
      │ Claude API │   │ GitHub     │  │ Fibery     │   + Calendar/Drive (MCP),
      │ (reason/   │   │ (PRs, docs │  │ (tasks,    │     Chat, Meet
      │  extract)  │   │  canonical)│  │  records)  │
      └────────────┘   └────────────┘  └────────────┘
```

## Agents (thin orchestration, not monoliths)
Each agent = a bounded set of skills + a write-permission scope + an autonomy level per action.
Consolidation (justified in a decision record):
| Agent | Owns (skills) | Write scope |
|---|---|---|
| Meeting Intelligence | classify, normalise, transcript→report, decision/action extract | DB (reports, decisions, actions) |
| Communication (+Scheduling) | intent, moderation, latency detect, scheduling | Chat/Calendar proposals (approval-gated) |
| Project Management | task create/delegate, progress eval, handoff validate | Fibery (tasks) |
| Documentation | PRD/SOP extract, doc contribution | GitHub (PRs only — never merge) |
| Observability (+Feedback) | trace analysis, anomaly/latency, feedback routing | DB (events), notifications |
| Orchestration | sequencing, permission enforcement | none (coordinates only) |

## The entity chain (must reconstruct, §8.6)
```
Meeting → Transcript → Report → {Decision, Action}
Decision ─(may modify)→ PRD (GitHub PR)
Action   ─(generates)→ Task → Handoff(s) → Deliverable → Validation
```
One query reconstructs this for a chosen task (backward to meeting, forward to validation).

## Idempotency (the core correctness property)
- Key = `hash(meeting_id + extracted_item_id + target_system)`.
- Stored in an `idempotency_keys` table; every create (task, PR) checks-then-inserts in a transaction.
- Re-processing the same transcript (Scenario E recovery) hits the key → no duplicate.
- The model may word or order items differently on a second run, so an item ID cannot depend on model output alone. The first accepted extraction is stored with a hash of the transcript. A repeated delivery with the same meeting ID and hash reuses the stored items and does not call the model again.

## Observability model
- Every meaningful step writes an `execution_event` (id, execution_id, type, ts, actor, stakeholder, source_system, related_task/meeting, prev_state, new_state, evidence, correlation_id, status/error). It also records the model, skill and prompt versions and the integration mode.
- Correlation ID threads a whole scenario. Chronology report = ordered query over events for one execution_id.
- Latency metric = timestamp delta between two event types, compared to a priority-based threshold.

## Async / jobs
- DB-backed job table (lease, retries, dead-letter status) — no external queue (justified; brief default).
- Post-meeting processing, scheduled latency checks, retries all run here. Handlers are idempotent.

## Permission enforcement (governance in code)
- Each action carries an autonomy level (1 independent · 2 after ack · 3 after approval · 4 recommend-only).
- Orchestration checks the level before executing. Level 3/4 → write a "pending approval" record, do not act.
- Demo: "merge PR" and "change approved PRD scope" are level 3/4 → queued, never auto-run.

## Live and simulated modes
Each integration has a live and a simulated version behind the same interface. The mode is a setting, is visible on screen, and is recorded in every event. See [demonstration modes](01-demo-modes.md).
