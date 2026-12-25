---
id: prd-extraction
version: 1.4.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Documentation
tool: propose_document_change
---

# PRD intelligence extraction

**State:** Runs in Scenarios A, B and C.

## 1. Purpose

Find where a confirmed decision makes a requirements document wrong, and propose the exact correction.

## 2. Input requirements

Confirmed decisions with quotes, the change the report suggests, and the current document.

## 3. Output schema

[change.schema.json](../../prompts/document-change/change.schema.json): a summary, and edits with the old text, the new text and the decision behind each.

## 4. Execution instructions

1. Read the current document from GitHub.
2. Compare it with the decisions and list what is outdated, contradicted, missing or new, with a quote.
3. Replace only the text that is no longer true.
4. Open one pull request for each meeting and document.

## 5. Required context

The document list with scopes, and the owner of each document.

## 6. Tool dependencies

The language model with the prompts [document-comparison](../../prompts/document-comparison/v1.0.0.md) and [document-change](../../prompts/document-change/v1.3.0.md), and GitHub.

## 7. Decision rules

- Change nothing that no decision affects.
- Each edit names its decision.
- If a requirement names no document, search the library for the closest PRD.
- The approved document stays as it is until a person merges.

## 8. Error handling

If the old text does not appear exactly once, the edit is refused and the model gets one more attempt. A failed GitHub call is tried again and does not open a second pull request.

## 9. Validation criteria

Each edit matches one place, edits do not overlap and every decision ID is known.

## 10. Human approval requirements

Merging is level 4. The agent has no merge function.

## 11. Test cases

- Scenario A corrects PRD-ONB-001, sections 5.2 and 6.
- `tests/integration/recovery.test.ts`: a lost reply does not create a second pull request.
