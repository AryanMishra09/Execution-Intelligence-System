# Evaluation Rubric

**Status:** draft, version 0.1.0. No results exist yet.

The seven transcripts in [`tests/fixtures/`](../../tests/fixtures/README.md) are run with the same model and prompt version. A script calculates the scores marked "Script". A person scores the others from 1 to 5, with a short reason.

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

- The expected results are reviewed by a person before the first run, and are not changed to improve a score. If one is wrong, the correction and reason are recorded.
- The full table is reported, including failures. Averages do not hide a failed transcript.
- When the prompt changes, all seven transcripts are run again and both versions are compared.
- One test set can lead to a prompt that fits only these meetings. New transcripts are needed to check this.

## Results table

| Prompt | Model | Transcript | Fidelity | Actions P / R | Attribution | Ambiguity | Traceability | Notes |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |
