---
id: meeting-moderation
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Communication
tool: follow_meeting
---

# Meeting moderation

**State:** Runs in Scenario F with a simulated caption source. A live Google Meet source needs a Workspace account and has not been tested.

## 1. Purpose

Help a meeting reach its outcome with as few interruptions as possible.

## 2. Input requirements

One signal from the live context analysis, the kind of meeting and the time of the last interruption.

## 3. Output schema

`{ place: "meeting" | "private" | "later" | "none", text: string | null, reason: string }`

## 4. Execution instructions

1. If the people dealt with it themselves, stay silent.
2. Look up the signal in the table for this kind of meeting.
3. Speak, write to one person, keep it for the end or stay silent.
4. Store the decision with its reason.
5. After the meeting, send the points that are still open to the organiser.

## 5. Required context

The intervention rules and meeting protocols in the [Communication SOP](../../sops/communication/communication-sop.md).

## 6. Tool dependencies

Live context analysis, a way to post in the meeting, and Chat for private messages. The decision itself is plain code in [moderation.ts](../../agents/communication/moderation.ts), so the same signal always gets the same answer.

## 7. Decision rules

- An urgent risk is said at once in every meeting.
- At least two minutes pass between two other interruptions, except in an incident.
- A private matter goes to the person concerned, or to the organiser if nobody was named, and without its content.
- In a webinar, questions are collected and the speaker is not interrupted.
- Never take a side in a decision.

## 8. Error handling

If a private note has no named person, it waits for the end. A message is not posted twice after a failed call.

## 9. Validation criteria

The behaviours that the brief describes for a stand-up, a technical discussion, a webinar and an incident are tested.

## 10. Human approval requirements

The organiser switches the assistant on for each meeting. Speaking in a meeting is level 1, because it commits nobody.

## 11. Test cases

- `tests/unit/moderation.test.ts`: the four behaviours, private matters, and the two minutes of silence.
- Scenario F: a running stand-up.
