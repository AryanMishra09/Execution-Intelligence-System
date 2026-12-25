---
id: feedback-analysis
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Observability
tool: check_feedback
---

# User feedback analysis

**State:** Built and tested. Used on two real review findings and in Scenario D.

## 1. Purpose

Turn an opinion about the system into a record that somebody can act on.

## 2. Input requirements

The fourteen fields in [feedback.schema.json](../../observability/event-schemas/feedback.schema.json). Unknown fields are null.

## 3. Output schema

`{ actionable: boolean, questions: string[] }`

## 4. Execution instructions

1. Record what the person said.
2. Ask only for what is missing: the problem, the evidence or the effect.
3. Name the record in the improvement entry if it is actionable.

## 5. Required context

The capability and version the person used.

## 6. Tool dependencies

The service database.

## 7. Decision rules

- "It works very well" is stored and is not actionable.
- Ask at most three questions.

## 8. Error handling

If the person does not answer, keep the record as it is.

## 9. Validation criteria

An actionable record names a problem, evidence and an effect.

## 10. Human approval requirements

None to store it. A person decides about the improvement.

## 11. Test cases

- The two examples in Section 7.2 of the brief.
