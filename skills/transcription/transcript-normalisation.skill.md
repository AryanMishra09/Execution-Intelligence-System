---
id: transcript-normalisation
version: 1.1.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Meeting Intelligence
tool: get_transcript_report
---

# Multilingual transcript normalisation

**State:** Runs as part of the transcript report. One Hindi-English and one fully Hindi transcript were tested (limitation L12).

## 1. Purpose

Turn Hindi, English and mixed speech into clear English without losing meaning.

## 2. Input requirements

A transcript with timestamps and speakers, in Hindi, English or both.

## 3. Output schema

The English text in every field of [report.schema.json](../../prompts/transcript-report/report.schema.json). Quotes stay in the original language and script.

## 4. Execution instructions

1. Translate the meaning, not each word.
2. Keep product names, codes, numbers and technical terms as spoken.
3. Keep the original quote next to each English statement.

## 5. Required context

Team names and roles, and the project documents.

## 6. Tool dependencies

The language model, through the prompt [transcript-report](../../prompts/transcript-report/v1.1.0.md).

## 7. Decision rules

- Where the transcript says [unclear], report that it is unclear.
- A limit such as "at most" does not become "about".

## 8. Error handling

If the check fails, the model gets one more attempt with the problems listed. After that the step stops and the Technical Lead is told.

## 9. Validation criteria

Every item quotes the transcript with a timestamp and speaker. The code rejects a quote it cannot find.

## 10. Human approval requirements

The report is only a proposal until the Technical Lead confirms it.

## 11. Test cases

- MTG-004: mixed Hindi and English with technical terms.
- `tests/fixtures/languages/`: one meeting entirely in Hindi.
