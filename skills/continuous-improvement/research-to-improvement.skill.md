---
id: research-to-improvement
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Observability
tool: propose_improvement
---

# Research to improvement

**State:** Built for the report prompt, and used in Scenario D. Research itself is manual work.

## 1. Purpose

Turn evidence from feedback, failures or research into a proposal with a level and a reason.

## 2. Input requirements

The evidence, the affected skill, SOP or prompt, and its version.

## 3. Output schema

One entry in the improvement backlog: ID, level, reason and status.

## 4. Execution instructions

1. Collect the evidence.
2. Check whether it happened once or repeatedly.
3. Choose the level.
4. Propose the change and how to test it.

## 5. Required context

The levels and steps in the Continuous Improvement SOP.

## 6. Tool dependencies

The service database.

## 7. Decision rules

- Use the lowest level that solves the problem.
- Most findings do not need an SOP change.

## 8. Error handling

If the cause is unclear, propose an investigation and no change.

## 9. Validation criteria

The entry has evidence, a level and a test.

## 10. Human approval requirements

A person approves before anything changes.

## 11. Test cases

- Scenario E adds one entry after the recovery.
- The retry-gap finding went through the steps.
