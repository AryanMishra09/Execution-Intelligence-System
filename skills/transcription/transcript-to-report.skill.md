---
id: transcript-to-report
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Meeting Intelligence
tool: get_transcript_report
---

# Transcript to report

**State:** Runs in all six scenarios.

## 1. Purpose

Turn a raw transcript into a structured English report that people can check.

## 2. Input requirements

One transcript with a meeting ID, date, participants, recorded consent and spoken lines.

## 3. Output schema

The twelve sections in [report.schema.json](../../prompts/transcript-report/report.schema.json).

## 4. Execution instructions

1. Check consent and remove credentials and card numbers.
2. Fill the prompt with the transcript, the team and the document list.
3. Ask the model and check the answer.
4. Store the report once for each transcript.

## 5. Required context

Team names and roles, and the scope of each project document.

## 6. Tool dependencies

The language model and the service database.

## 7. Decision rules

- Remove fillers and repetition. Keep disagreement, conditions and changes of position.
- The same transcript never creates a second report.

## 8. Error handling

If the check fails, the model gets one more attempt with the problems listed. After that the step stops and the Technical Lead is told.

## 9. Validation criteria

Every item quotes the transcript with a timestamp and speaker. The code rejects a quote it cannot find.

## 10. Human approval requirements

None to store it. Every item stays proposed until a person confirms it.

## 11. Test cases

- The eight prepared transcripts, scored in [the evaluation](../../prompts/evaluation/transcript-report-1.1.0.md).
- `tests/integration/safety.test.ts`: a repeated transcript is ignored.
