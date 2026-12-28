# Evaluation Rubric

**Status:** version 0.3.0. Script scores: [1.0.0](transcript-report-1.0.0.md), [1.1.0](transcript-report-1.1.0.md), [1.2.0](transcript-report-1.2.0.md), [1.3.0](transcript-report-1.3.0.md), [1.4.0](transcript-report-1.4.0.md). An AI reviewer scored fidelity and ambiguity for [1.0.0](review-1.0.0.md) and [1.1.0](review-1.1.0.md). A third AI reviewer scored [the other four](review-four-parameters-1.1.0.md) for 1.1.0. Scores by a person are open.

The eight transcripts in [`tests/fixtures/`](../../tests/fixtures/README.md) are run with the same model and prompt version. A script calculates the scores marked "Script". A person scores the others from 1 to 5, with a short reason.

| Parameter | How it is scored | By | P0 |
|---|---|---|:-:|
| Factual fidelity | Share of report statements that the transcript supports | Person | Yes |
| Information completeness | Share of expected items and "must preserve" points found | Person | |
| Redundancy removal | Repeated points reported once | Person | |
| Decision extraction | Precision and recall against the expected decisions | Person matches, script calculates | |
| Action extraction | Precision and recall against the expected actions, with owner and commitment | Person matches, script calculates | Yes |
| Context preservation | Reasons and conditions kept | Person | |
| Language normalisation | Meaning of Hindi-English parts kept in English | Person who reads both | |
| Attribution | Share of citations with the right speaker | Script | Yes |
| Ambiguity handling | No item from "must not report" appears, and uncertainty is kept | Person | Yes |
| Traceability | Share of citations whose quote exists at that time | Script | Yes |

**Precision** is the share of reported items that are correct. **Recall** is the share of expected items that were found.

## Rules

- The expected results are not changed to improve a score. If one is wrong, the correction and reason are recorded. I planned a review by a person before the first run. That did not happen. AI reviewers checked them afterwards, and the corrections are listed for [the first](review-1.0.0.md) and [the second check](../../docs/day2/03-review.md). I approved the expected results on 25 December 2026, when the scores were already known.
- The full table is reported, including failures. Averages do not hide a failed transcript.
- When the prompt changes, all eight transcripts are run again and both versions are compared.
- One test set can lead to a prompt that fits only these meetings. New transcripts are needed to check this.

## Results

All runs use `gpt-5.4-2026-03-05` and the corrected expected results. "Found" and "reported" are totals over all accepted reports.

| Prompt | Reports accepted | Decisions found | Decisions reported | Actions found | Actions reported | Used |
|---|---|---|---:|---|---:|---|
| 1.0.0 | 8 of 8 | 13 of 13 | 14 | 26 of 27 | 29 | Replaced |
| 1.1.0 | 8 of 8 | 12 of 13 | 13 | 26 of 27 | 30 | Yes |
| 1.2.0 | 6 of 8 | 8 of 8 | 10 | 18 of 19 | 21 | Rejected |
| 1.3.0 | 8 of 8 | 13 of 13 | 15 | 25 of 27 | 29 | Candidate |
| 1.4.0 | 7 of 8 | 11 of 11 | 13 | 21 of 22 | 25 | Rejected |

The number of decisions that have a reason, where the expected result has one: 12 of 13 in 1.0.0, 10 of 13 in 1.1.0, 13 of 13 in 1.3.0. A script counts this. It does not judge whether the reason is right.

**Comparison of 1.3.0 with 1.1.0**, by the [rule](../../docs/day2/01-decisions.md) that I wrote before the test (D-29):

| Check | 1.1.0 | 1.3.0 | Result |
|---|---|---|---|
| Every report is accepted | 8 of 8 | 8 of 8 | Passed |
| The two reported examples are solved | 0 of 2 | 2 of 2 | Passed |
| Decisions are not worse (F1) | 92% | 93% | Passed |
| Actions are not worse (F1) | 91% | 89% | Failed |
| Reasons are not lost | 10 of 13 | 13 of 13 | Passed |

The failed check is one item. In MTG-006, Nikhil says "I might be able to look at it", and 1.3.0 makes Nikhil the tentative owner of the alerts. The expected result has no owner. **This result depends on the expected results, and I know one gap in them.** In MTG-002, somebody has to pass on the question about the customer wording. The expected results do not list this action. Version 1.3.0 finds it and 1.1.0 does not. With it, the action score would be 90% for 1.1.0 and 91% for 1.3.0, and 1.3.0 would pass all five checks. I found this after I had seen the scores, so I did not change the expected results ([record](../../docs/day2/03-review.md#approval-of-the-expected-results)). The fair reading is that the two versions cannot be separated on this test set. New transcripts decide, with expected results that are approved first.

Nobody has scored 1.3.0 for fidelity and ambiguity yet, so 1.1.0 stays in use (D-30).

The five P0 parameters for each transcript, prompt 1.1.0:

| Transcript | Fidelity (1 to 5) | Actions found, reported | Right speaker | Ambiguity (1 to 5) | Quote found |
|---|---:|---|---|---:|---|
| MTG-001 | 5 | 3 of 3, 4 | 43 of 43 | 5 | 43 of 43 |
| MTG-002 | 3 | 4 of 4, 4 | 69 of 69 | 4 | 69 of 69 |
| MTG-003 | 4 (first answer) | 3 of 3, 4 | 56 of 56 | 5 (first answer) | 56 of 56 |
| MTG-004 | 4 | 5 of 5, 5 | 39 of 39 | 5 | 39 of 39 |
| MTG-005 | 4 | 3 of 4, 4 | 35 of 35 | 3 | 35 of 35 |
| MTG-006 | 4 | 5 of 5, 5 | 40 of 40 | 4 | 40 of 40 |
| MTG-007 | 4 | 1 of 1, 1 | 29 of 29 | 5 | 29 of 29 |
| MTG-008 | 4 | 2 of 2, 3 | 26 of 26 | 3 | 26 of 26 |

The other four parameters, prompt 1.1.0, scored from 1 to 5 by a separate AI reviewer ([reasons](review-four-parameters-1.1.0.md)):

| Transcript | Completeness | Redundancy removal | Context preservation | Language normalisation |
|---|---:|---:|---:|---|
| MTG-001 | 4 | 3 | 5 | Not applicable |
| MTG-002 | 4 | 4 | 4 | Not applicable |
| MTG-003 | 4 | 4 | 3 | Not applicable |
| MTG-004 | 4 | 4 | 4 | 4 |
| MTG-005 | 4 | 3 | 3 | Not applicable |
| MTG-006 | 4 | 3 | 4 | Not applicable |
| MTG-007 | 3 | 4 | 4 | Not applicable |
| MTG-008 | 5 | 3 | 5 | Not applicable |
| **Total** | **32 of 40** | **28 of 40** | **32 of 40** | **4 of 5** |

Version 1.0.0 was checked with fewer rules than the later versions, so its "8 of 8" is easier to reach.

**Why 1.1.0 is in use although it finds one decision fewer.** The missing decision is still in the report, as a dependency. In return, 1.1.0 no longer invents mitigations, keeps the part of the day in due dates and names documents only when a decision affects them. For a system that changes documents, a wrong statement is worse than an item in the wrong section. This is a judgement, and the numbers alone do not prove it. The [review](review-1.1.0.md) agrees that 1.1.0 is a little better, and lists six points where it is worse.

All quotes and speakers in the accepted reports are correct, because the code rejects any other report. That column therefore shows that the check works, not that the model never makes mistakes.
