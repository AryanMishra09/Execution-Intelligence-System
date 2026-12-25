---
id: meeting-classification
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Meeting Intelligence
tool: follow_meeting
---

# Meeting classification

**State:** Runs in Scenario F with a simulated caption source. A live Google Meet source needs a Workspace account and has not been tested.

## 1. Purpose

Decide which kind of meeting is running, so that the right protocol and moderation rules apply.

## 2. Input requirements

The participants with their roles, and the lines that were said until now.

## 3. Output schema

[classification.schema.json](../../prompts/meeting-classification/classification.schema.json): the type, the confidence (high or low), the purpose in one sentence and the reason. The nine types are stand-up, technical discussion, product planning, retrospective, knowledge sharing, webinar, one-to-one, incident and other.

## 4. Execution instructions

1. Read the roles, the subject and the way people speak.
2. Choose one type and give the reason in one sentence.
3. With low confidence, try again with the lines of the next minute.
4. Store the type with the meeting.

## 5. Required context

The meeting protocols in the [Communication SOP](../../sops/communication/communication-sop.md).

## 6. Tool dependencies

The language model with the prompt [meeting-classification](../../prompts/meeting-classification/v1.0.0.md).

## 7. Decision rules

- Use "other" when no protocol fits.
- A stand-up that turns into a long design debate stays a stand-up. The debate becomes a follow-up.

## 8. Error handling

An answer that does not match the schema is asked for once more. After that the step is tried again later, and the meeting continues without the assistant.

## 9. Validation criteria

The type matches the expected type of the 14 prepared meetings. The [evaluation](../../prompts/evaluation/live-assistant-1.0.0.md) has 14 of 14.

## 10. Human approval requirements

None. A wrong type changes no commitment.

## 11. Test cases

- MTG-001 is a stand-up and MTG-002 is a technical discussion.
- Six short meetings in `tests/fixtures/meeting-types/` cover the other types.
- `tests/unit/moderation.test.ts` repeats the evaluation with the recorded answers.
