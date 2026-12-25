---
id: progress-evaluation
version: 1.1.1
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Project Management
tool: check_progress_update
---

# Task progress evaluation

**State:** Runs when a task owner replies in Chat. The check uses words and patterns, so it can miss a vague update that contains a number.

## 1. Purpose

Tell a useful progress update from an empty one, and notice when an update repeats.

## 2. Input requirements

The new update and the earlier updates on the same task.

## 3. Output schema

`{ useful: boolean, repeated: boolean, ask: string[] }`

## 4. Execution instructions

1. Look for facts that somebody can check: a work product, what is left, or a date. A number alone is not enough. A blocker takes its own path.
2. Compare the words with the earlier updates.
3. If the update is empty or repeated, ask for what is missing.
4. Store a useful update as an event, so that silence can be noticed.

## 5. Required context

The reporting standard in the Project Management SOP.

## 6. Tool dependencies

None. The check is plain code, so it gives the same answer every time.

## 7. Decision rules

- "Almost complete" with nothing else is not useful.
- An update that repeats at least 80% of the words of an earlier one, in both directions, with no new number, is repeated.

## 8. Error handling

One fact that somebody can check is enough: a work product, what is left or a date. An update without any of them gets a question, whatever words it uses.

## 9. Validation criteria

The example updates in the SOP get the result the SOP states.

## 10. Human approval requirements

None. The check only asks a question.

## 11. Test cases

- `tests/unit/skills.test.ts`: the examples from the brief and the SOP.
