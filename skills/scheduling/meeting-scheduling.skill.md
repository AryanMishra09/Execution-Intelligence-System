---
id: meeting-scheduling
version: 1.2.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Communication
tool: find_meeting_slot
---

# Meeting scheduling

**State:** Runs in Scenarios A, B and F.

## 1. Purpose

Arrange a follow-up that a meeting asked for, with the agreement of everyone who must attend.

## 2. Input requirements

The topic, the required people, the length and their calendars.

## 3. Output schema

A proposed time, the answers and, after full agreement, one calendar event.

## 4. Execution instructions

1. If two people need at most ten minutes, ask them to settle it by message.
2. If a proposed or booked meeting has the same subject and at least two of the same people, add the topic to it. If it is not agreed yet, propose a new time for everyone. If it is booked, ask the organiser to include the missing people.
3. Find the first time that is free for everyone after the response window.
4. Ask each person.
5. Book only when everyone accepts.
6. After a refusal, propose the time that the person suggested, or the next free one.
7. At the deadline, remind each missing person once, and tell somebody who has answered.
8. If people or a time are missing, ask for them. The answer continues the planning.

## 5. Required context

Working hours and the scheduling rules in the Communication SOP.

## 6. Tool dependencies

Calendar and Chat.

## 7. Decision rules

- No answer is not a yes.
- Stop after three rounds and let the organiser decide.
- Check the calendars again before booking.

## 8. Error handling

If no common time exists in ten working days, or nobody is named, ask a person.

## 9. Validation criteria

The calendar has one event, at a time that everyone accepted.

## 10. Human approval requirements

Every required participant accepts (level 3).

## 11. Test cases

- Scenario A books the expected slot.
- `tests/integration/meetings.test.ts`: refusal, silence and a changed calendar.
- `tests/integration/third-check.test.ts`: shared subject, missing people, reminder at the deadline.
