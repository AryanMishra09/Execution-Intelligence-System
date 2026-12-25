---
id: versioning
version: 1.0.0
status: draft
author_approval: Aryan Mishra, 2026-12-25
built: yes
owner: Orchestration
tool: list_skills
---

# SOP and skill versioning

**State:** Runs in every scenario. No version is tagged yet, because approval by a person is open.

## 1. Purpose

Make sure that everyone can see which version of a skill or prompt produced a result.

## 2. Input requirements

Skill files, prompt files and the version of each run.

## 3. Output schema

The list of skills with version, owner, tool and state. Each event of a skill stores the version it used.

## 4. Execution instructions

1. Read the version from the file itself.
2. Record it in each event.
3. Keep old prompt versions and their scores.

## 5. Required context

The version rules in the governance model.

## 6. Tool dependencies

Git and the service database.

## 7. Decision rules

- Major changes a rule or an output, minor adds something, and patch corrects wording.
- A material change needs test evidence.

## 8. Error handling

A skill file without a version stops the service at the start.

## 9. Validation criteria

The trace of a run names each skill and prompt version.

## 10. Human approval requirements

A person approves and tags a version.

## 11. Test cases

- `tests/unit/skills.test.ts`: every skill has all eleven elements and a version.
