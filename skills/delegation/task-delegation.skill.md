---
id: task-delegation
version: 1.2.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Project Management
tool: check_task_details
---

# Task creation and delegation

**State:** Runs in Scenarios A, B, C, E and F.

## 1. Purpose

Turn a confirmed action into a task that one named person can accept and finish.

## 2. Input requirements

A firm action, the confirmation of the Technical Lead and the task fields.

## 3. Output schema

A task with the fields in the Project Management SOP, a link to its meeting and an idempotency key.

## 4. Execution instructions

1. Draft a task for each firm action.
2. Wait for the confirmation.
3. Check the mandatory fields for the category.
4. Assign the task and ask the owner to accept it.

## 5. Required context

The field table in the Project Management SOP.

## 6. Tool dependencies

The task platform and Chat.

## 7. Decision rules

- The owner is never the reviewer.
- A task with a missing field stays a draft.
- One source item creates one task.
- A due date in the past is refused.
- A later change of the date or owner needs the agreement of the Technical Lead. A change of the scope needs the Product Manager. A new owner has to accept again, also if the owner was changed in the task platform.
- A draft ends with a decision: it is assigned, or closed as not needed with the reason.

## 8. Error handling

Name the missing fields to the lead. A failed call is tried again with the same key.

## 9. Validation criteria

The field check returns an empty list, and the platform has one task for each key.

## 10. Human approval requirements

Assigning needs the confirmation of the Technical Lead (level 2). A change of date, scope or owner is level 3.

## 11. Test cases

- `tests/unit/rules.test.ts`: mandatory fields depend on the category.
- `tests/integration/safety.test.ts`: simultaneous requests create one task.
