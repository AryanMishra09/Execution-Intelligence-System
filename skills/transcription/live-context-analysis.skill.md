---
id: live-context-analysis
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Communication
tool: follow_meeting
---

# Live communication context analysis

**State:** Runs in Scenario F with a simulated caption source. A live Google Meet source needs a Workspace account and has not been tested.

## 1. Purpose

Follow a conversation while it happens and keep a short, current picture of the topic, the open points and the signals that may need help.

## 2. Input requirements

The kind of meeting, the people who are present and absent, the earlier picture and the new lines.

## 3. Output schema

[context.schema.json](../../prompts/live-context/context.schema.json): the topic, the open points, and signals with time, kind, summary, the person concerned and whether the people already dealt with it. There are 16 kinds of signal, for example an open question, a repeated question, an action without an owner and an urgent risk.

## 4. Execution instructions

1. Read the new lines once a minute.
2. Update the topic and the open points.
3. Report each new signal once, with the time of the line.
4. Remove a point when someone answers it.

## 5. Required context

The team list, to notice that a needed person is absent.

## 6. Tool dependencies

A caption source, and the language model with the prompt [live-context](../../prompts/live-context/v1.0.0.md).

## 7. Decision rules

- Listen only after the organiser switched the assistant on and everyone agreed to the recording.
- Do not store the content of a private matter or of a one-to-one meeting.
- Report what was said. Do not judge a person.

## 8. Error handling

A time that is not in the new lines, or a name that is not in the team, is refused and asked for once more. If the captions fail, the step is tried again from the last line.

## 9. Validation criteria

The expected signals of the 14 prepared meetings are found. The [evaluation](../../prompts/evaluation/live-assistant-1.0.0.md) lists two that were missed: a disagreement in MTG-007 and a knowledge gap in the knowledge-sharing meeting.

## 10. Human approval requirements

The organiser starts it for each meeting. Every participant agrees to the recording.

## 11. Test cases

- A question that is answered later is no longer open.
- A topic that needs an absent person names that person.
- `tests/integration/whole-brief.test.ts`: a private word is not written down.
