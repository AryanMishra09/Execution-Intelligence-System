---
id: action-item-extraction
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Meeting Intelligence
tool: get_transcript_report
---

# Action-item extraction

**State:** Runs in all six scenarios.

## 1. Purpose

Find the work that people took on, and how firmly they took it on.

## 2. Input requirements

The transcript, as for the transcript report.

## 3. Output schema

`action_items` in [report.schema.json](../../prompts/transcript-report/report.schema.json): action, owner, due date, commitment, what is missing and quotes.

## 4. Execution instructions

1. Find each piece of work.
2. Mark it firm, tentative or unassigned.
3. Work out the due date from the meeting date.

## 5. Required context

Team names and roles, and the meeting date.

## 6. Tool dependencies

The language model, through the transcript report prompt.

## 7. Decision rules

- "I might look at it" is tentative.
- Never choose an owner. Work that nobody accepted has none.
- Only firm actions become draft tasks.

## 8. Error handling

If the check fails, the model gets one more attempt with the problems listed. After that the step stops and the Technical Lead is told.

## 9. Validation criteria

Every item quotes the transcript with a timestamp and speaker. The code rejects a quote it cannot find. A firm action needs an owner, and an unassigned one cannot have one.

## 10. Human approval requirements

The Technical Lead confirms before any task is assigned.

## 11. Test cases

- MTG-006 has ambiguous commitments.
- `tests/unit/rules.test.ts`: an invented owner is rejected.
