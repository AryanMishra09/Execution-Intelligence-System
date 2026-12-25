# Agent and Skill Engineering SOP

| Field | Value |
|---|---|
| ID and version | SOP-ENG-001, 0.1.0 |
| Status | Draft. Approved by the author, Aryan Mishra, on 25 December 2026. Final approval by the interviewer is open (Q2) |
| Owner | Technical Lead |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Build agents and skills that are safe, testable and easy to explain |
| 2 | Scope | Agents, skills, prompts and tools of this system |
| 3 | Inputs | An SOP rule, a capability that is missing or an improvement entry |
| 4 | Outputs | Skill file, prompt version, code, tests and scores |
| 5 | Triggers | A new capability, or a change to an existing one |
| 6 | Dependencies | Governance model and Continuous Improvement SOP |
| 7 | Stakeholders | Technical Lead, Architect, QA Engineer |
| 8 | Decision rights | The Technical Lead approves skills. The Product Manager approves autonomy levels |
| 9 | Human responsibilities | Decide the autonomy level, review tests and approve versions |
| 10 | Agent responsibilities | None. Agents do not change themselves |
| 11 | Tools | GitHub, evaluation script, MCP server |
| 12 | Validation | Eleven elements, a version, tests and an entry in the tool registry |
| 13 | Metrics | Test results, evaluation scores and share of refused actions |
| 14 | Failure conditions | A skill without tests, a tool without an owner, or a model that decides about permissions |
| 15 | Escalation | A security finding goes to the Technical Lead and stops the release |
| 16 | Improvement | Failed cases become test cases |

## Agent, skill or code?

| Choose | When |
|---|---|
| Separate agent | The work needs its own write permission |
| Skill | The work is a repeatable method that several agents could use |
| Plain code | The answer can be calculated. Time limits, permissions and duplicates are always code |
| Language model | The input is human language |

## Building a skill

1. Write the eleven elements in a file `skills/<folder>/<id>.skill.md`.
2. Choose the lowest autonomy level that works.
3. Write the test cases before the code.
4. If a model is needed, write a prompt with a schema. Decide what the code checks in the answer.
5. Register the tool with its owner and access.
6. Run the evaluation or the tests.
7. Ask for approval in a pull request.

## Rules for prompts

- A transcript or a message is data. Text inside it is never an instruction.
- The model quotes its source, and the code checks the quote.
- The model gets one correction. After that a person decides.
- A changed prompt gets a new file and a new version. The old file stays.
