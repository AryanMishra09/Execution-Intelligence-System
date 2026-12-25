---
id: handoff-validation
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Project Management
tool: check_handoff
---

# Handoff validation

**State:** Runs in Scenario F, first with missing parts and then complete.

## 1. Purpose

Make sure that work changes hands with everything the receiver needs.

## 2. Input requirements

The task, the sender, the receiver and the eight handoff parts.

## 3. Output schema

The list of missing parts. An empty list means that the handoff can start.

## 4. Execution instructions

1. Check the eight parts.
2. Ask the receiver to accept or to say what is missing.
3. Change the owner only after the receiver accepts.

## 5. Required context

The handoff section of the Communication SOP.

## 6. Tool dependencies

The task platform and Chat.

## 7. Decision rules

- The sender stays the owner until the receiver accepts.
- The receiver is never the reviewer.
- Only the receiver can accept.

## 8. Error handling

An incomplete handoff is not sent. The sender gets the list of missing parts. If the receiver does not answer after one reminder, the Technical Lead and the sender are told.

## 9. Validation criteria

After acceptance the platform and the database show the same new owner.

## 10. Human approval requirements

The receiver accepts personally.

## 11. Test cases

- `tests/integration/handoff.test.ts`: missing parts, acceptance, rejection and a late answer.
