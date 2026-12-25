---
id: trace-analysis
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Observability
tool: find_anomalies
---

# Execution trace analysis

**State:** All twelve rules of the brief are built. The hourly check reports each new problem once.

## 1. Purpose

Read the stored events of a run and list what needs attention.

## 2. Input requirements

Tasks, dependencies, approvals, handoffs, document changes and events.

## 3. Output schema

`{ kind, target, taskId, meetingId, detail, expected, since }[]`. `expected` marks an expected delay.

## 4. Execution instructions

1. Check each rule against the stored records.
2. Separate an expected delay from a problem.
3. Link each result to its task or meeting.

## 5. Required context

The anomaly rules in [latency and interventions](../../observability/metrics/latency-and-interventions.md).

## 6. Tool dependencies

The service database.

## 7. Decision rules

- A task that waits for a dependency that is not yet due is an expected delay.
- A result names the record behind it.

## 8. Error handling

If a record is missing, report that and not a guess.

## 9. Validation criteria

Each result can be opened in the event list.

## 10. Human approval requirements

None. It only reads.

## 11. Test cases

- `tests/integration/handoff.test.ts`: a dependency is an expected delay first and a problem later.
