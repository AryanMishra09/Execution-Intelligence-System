# Review of transcript-report 1.1.0

**Reviewer:** the same separate AI agent that reviewed 1.0.0. **Date:** 23 December 2026. This is not a human review.

## Scores from 1 to 5

| Transcript | Fidelity 1.0.0 | Fidelity 1.1.0 | Ambiguity 1.0.0 | Ambiguity 1.1.0 |
|---|---:|---:|---:|---:|
| MTG-001 | 4 | 5 | 4 | 5 |
| MTG-002 | 3 | 3 | 5 | 4 |
| MTG-003 | 4 | 4 | 5 | 5 |
| MTG-004 | 3 | 4 | 5 | 5 |
| MTG-005 | 4 | 4 | 3 | 3 |
| MTG-006 | 3 | 4 | 4 | 4 |
| MTG-007 | 4 | 4 | 5 | 5 |
| MTG-008 | 4 | 4 | 3 | 3 |
| **Total of 40** | **29** | **32** | **34** | **34** |

**Result:** 1.1.0 is a little better on fidelity and equal on ambiguity. Three points can also come from chance, because the model does not answer the same way twice. The document list and the code checks changed together with the prompt, so the gain does not belong to the prompt alone.

The score of MTG-003 belongs to its first answer. The code now refuses that answer, and the corrected one has no score yet.

## Better than 1.0.0

- Parts of the day stay in due dates.
- No mitigation is invented.
- No document is named without a decision.
- The change from MTG-004 goes to the right document.

## Worse than 1.0.0

| Transcript | Difference | State |
|---|---|---|
| MTG-003 | A rule from the prompt appeared in place of a name | The code refuses this now |
| MTG-004 | "Compression waits for the vendor" is a dependency and no longer a decision | Open, IMP-004. The second run found it as a decision |
| MTG-005 | The reason for the disabled button is missing | Open |
| MTG-007 | The privacy check is no longer listed as a dependency. It is still an open question | Open |
| MTG-001 | The PRD statement that may be wrong is no longer listed as a risk | Open |
| MTG-002 | One dependency says that Meera waits for Meera | Open |

## Not solved by either version

- The retry times in MTG-002 can be read as times after the first failure. The document proposal is corrected in [document-change 1.3.0](../document-change/v1.3.0.md).
- Dev's firm commitment in MTG-005 is reported as tentative.
- "Karan can give it today" in MTG-008 is reported as a firm task.

## Differences between the model and the expected results

The reviewer confirmed all 12 decision pairs and all 26 action pairs.

| Case | Judgement |
|---|---|
| MTG-001: hold the follow-up discussion | Extra. It repeats the follow-up meeting, but it is not invented |
| MTG-004: compression waits for the vendor | A real miss |
| MTG-005: offer another payment method | Not an error. One expected decision was split in two |
| MTG-005: Dev's emails | The model is wrong. This counts as one missing and one extra action |
| MTG-008: Karan provides the check | Extra. "Firm" is too strong |

The corrected answer for MTG-003 adds one more extra action, Priya's work on the upload screen. The reviewer has not judged it.

## Two runs of the same version

| Run | Decisions found | Decisions reported | Actions found | Actions reported |
|---|---|---:|---|---:|
| 1, reviewed and in use | 12 of 13 | 13 | 26 of 27 | 30 |
| [2](second-run-1.1.0/scores.md) | 13 of 13 | 14 | 26 of 27 | 31 |

I keep run 1, because it is the one that was reviewed. Choosing the better run afterwards would make the score meaningless.

In run 1, the answers for MTG-001 and MTG-002 are not the first ones. A live run of the scenarios about ten minutes later had replaced them.
