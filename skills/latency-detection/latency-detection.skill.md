---
id: latency-detection
version: 1.2.0
status: draft
author_approval: open, 1.1.0 was approved by Aryan Mishra on 2026-12-25
built: yes
owner: Observability
tool: measure_latency
---

# Communication latency detection

**State:** Runs in every scenario with a task.

## 1. Purpose

Notice a missing answer while there is still time to act.

## 2. Input requirements

Execution events with times, the task priority and the thresholds.

## 3. Output schema

`{ metric, minutes, threshold, exceeded }[]` in working minutes.

## 4. Execution instructions

1. Set a timer when a request goes out.
2. When it ends, check whether the answer arrived.
3. If not, record it and send one reminder with context.
4. Escalate if the reminder brings no answer.
5. Check all open work every hour for problems that have no timer of their own.

## 5. Required context

The limits in [thresholds.json](../../observability/metrics/thresholds.json), explained in [latency and interventions](../../observability/metrics/latency-and-interventions.md).

## 6. Tool dependencies

The service database and Chat.

## 7. Decision rules

- Count working hours only, without weekends and public holidays.
- The priority, the kind of message and an incident change the limit.
- One reminder for each condition. The next step is an escalation, not another reminder.
- A reminder never names a later time than the moment when the next level is told.
- A dependency delay belongs to the dependency owner.

## 8. Error handling

A timer survives a restart because it is stored as a job.

## 9. Validation criteria

Scenario B finds the missing answer at exactly the expected minute.

## 10. Human approval requirements

None for a reminder. Changing a due date needs approval (level 3).

## 11. Test cases

- Scenario B.
- `tests/unit/time.test.ts`: weekends, evenings and holidays do not count, and a reminder names the right time.
