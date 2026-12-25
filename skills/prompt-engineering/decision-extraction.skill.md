---
id: decision-extraction
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Meeting Intelligence
tool: get_transcript_report
---

# Decision extraction

**State:** Runs in all six scenarios.

## 1. Purpose

Find what a meeting decided, and keep it apart from what it only discussed.

## 2. Input requirements

The transcript, as for the transcript report.

## 3. Output schema

`decisions` in [report.schema.json](../../prompts/transcript-report/report.schema.json): statement, reason, decision-makers, dissent and quotes.

## 4. Execution instructions

1. Find each point where the group agrees or the person with authority decides.
2. State the decision in the terms of the question it answers.
3. Add the reason and any objection.

## 5. Required context

Who has authority for which subject.

## 6. Tool dependencies

The language model, through the transcript report prompt.

## 7. Decision rules

- A preference or a proposal is not a decision.
- A postponed choice goes to unresolved questions.
- Cite the question as well as the answer.

## 8. Error handling

If the check fails, the model gets one more attempt with the problems listed. After that the step stops and the Technical Lead is told.

## 9. Validation criteria

Every item quotes the transcript with a timestamp and speaker. The code rejects a quote it cannot find. Decision-makers must be team members.

## 10. Human approval requirements

The Technical Lead reviews decisions. Only a document owner can approve them as knowledge.

## 11. Test cases

- MTG-007 discusses a choice and never makes it, so the report has no decision.
- MTG-003 keeps the objection next to the decision.
