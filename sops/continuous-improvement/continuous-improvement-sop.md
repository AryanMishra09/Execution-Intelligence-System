# Continuous Improvement SOP

| Field | Value |
|---|---|
| ID and version | SOP-IMP-001, 0.3.0 |
| Status | Draft. The author, Aryan Mishra, approved version 0.2.0 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
| Owner | Product Manager |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Improve prompts, skills, SOPs and architecture with evidence |
| 2 | Scope | Every versioned file in this repository |
| 3 | Inputs | Feedback, failures, evaluation scores, delays and research |
| 4 | Outputs | Improvement entries, new versions and measured results |
| 5 | Triggers | An actionable feedback record, a repeated failure or a useful finding |
| 6 | Dependencies | Feedback and Observability SOPs, governance model |
| 7 | Stakeholders | Owners of skills and SOPs, Product Manager |
| 8 | Decision rights | The owner proposes. A named approver decides |
| 9 | Human responsibilities | Judge the evidence, approve, and stop a change that does not help |
| 10 | Agent responsibilities | Collect evidence, propose the level and run the tests |
| 11 | Tools | GitHub, GitHub Actions, evaluation script |
| 12 | Validation | The new version is at least as good on the full test set. The Product Manager can accept a failed check, openly and with a reason (D-29) |
| 13 | Metrics | Improvement effectiveness after release |
| 14 | Failure conditions | A change without evidence, or a version that fixes one case and breaks another |
| 15 | Escalation | An improvement that makes results worse is reversed at once |
| 16 | Improvement | This SOP is reviewed after every five improvements |

## Steps

```mermaid
flowchart LR
  A[1. Observe] --> B[2. Collect evidence] --> C[3. Find the pattern] --> D[4. Judge effect and priority] --> E[5. Propose] --> F{6. Go-ahead by a person?}
  F -- Yes --> G[7. Change] --> H[8. Test] --> I[9. A person approves the release] --> J[10. Measure] --> K{11. Better?}
  K -- Yes --> A
  K -- No --> D
  F -- No --> D
```

Step 6 allows the work. Step 9 allows the tested version, see [governance](../governance.md#changing-an-sop-skill-or-prompt).

## Levels

| Level | Use it when | Example |
|---|---|---|
| Execution | It happened once, or concerns one case | A transcript arrived late and was recovered |
| Skill | One skill or prompt gives wrong results again | Retry gaps were read as times from the start |
| SOP | People or agents follow the rule, and the rule is wrong | A threshold leads to unnecessary reminders |
| Architecture | Several skills fail for the same structural reason | A step does not receive the information it needs |

Use the lowest level that solves the problem. The [backlog](../../evaluation/improvement-roadmap/README.md) gives the level and the reason for each entry.

## From research to an improvement

| Question | Rule |
|---|---|
| Who looks? | The owner of the skill or SOP, or an AI agent that this person asked |
| How often? | Before a change of a tool or model, and once a month for the tools in use |
| What is recorded? | The source, the date, what it says and what it means for one file in this repository |
| What happens then? | A finding without an effect on a file ends there. The others become an entry in the backlog with a level |

**One real example:** on 23 December I read that the Meet Media API is turned down on 15 January 2027. The effect was on the architecture level: no live media, and transcripts after the meeting instead ([decision record 3](../../research/architecture-decisions/03-real-time-media.md)).

After a release is measured as better, the Technical Lead is asked to make the version the default in the repository with a pull request. The release alone only changes the running service.

## Continuous integration and delivery

The brief writes "CLCI/CD". I read it as CI/CD (SQ-12).

| Stage | What happens | Built |
|---|---|---|
| Change | A branch with a new version of the file | Yes |
| Integrate | GitHub Actions checks types and runs all tests | Yes, on every push and pull request |
| Evaluate | The prompt runs on all prepared transcripts, and the scores of both versions are compared | Yes, with one command |
| Approve | A person reviews the pull request and the test results (step 9) | Yes, by hand |
| Release | A Git tag marks the approved version | Convention only. No version has the final approval yet |
| Watch | Each event names the versions it used, so results can be compared by version | Yes |
| Reverse | The earlier version is still in the repository | Yes. This was done with transcript-report 1.2.0 |
