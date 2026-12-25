---
id: sop-extraction
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Documentation
tool: propose_improvement
---

# SOP intelligence extraction

**State:** Runs after the lead confirms a report. A change to an existing SOP is a pull request. A missing SOP or rule becomes an improvement proposal, and a person writes the text.

## 1. Purpose

Find where a meeting shows that a working rule is missing or wrong.

## 2. Input requirements

Confirmed decisions and repeated execution problems.

## 3. Output schema

`documentation_impact` in [report.schema.json](../../prompts/transcript-report/report.schema.json), with the destination `sop_change`, `new_sop` or `communication_policy`.

## 4. Execution instructions

1. Choose the destination for each impact.
2. Name the SOP by its scope.
3. Tell the Technical Lead.
4. After the confirmation, open a pull request if the SOP is in the library. Otherwise record a proposal with its source meeting.

## 5. Required context

The SOP list with scopes.

## 6. Tool dependencies

The transcript report, GitHub and the improvement table.

## 7. Decision rules

- One bad day is not a reason to change an SOP. A pattern or a decision is.
- Name no document if there is no decision.

## 8. Error handling

If no SOP fits, set the document to null and say what kind of rule is missing.

## 9. Validation criteria

A reviewer agrees with the destination.

## 10. Human approval requirements

The SOP owner approves every change.

## 11. Test cases

- A change to who approves a release names SOP-REL-001.
