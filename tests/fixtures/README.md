# Test and demonstration data

All people, companies and conversations here are invented. The meetings are scripted and did not take place. The files were drafted with AI assistance.

## Transcripts

| File | Meeting | Tests |
|---|---|---|
| `01-straightforward-standup` | MTG-001, 4 Jan 2027 | Start of Scenario A. No decision should be reported. |
| `02-complex-technical-discussion` | MTG-002, 4 Jan 2027 | Four decisions, two changes of position, two open questions. Used in Scenarios A and B. |
| `03-conflicting-opinions` | MTG-003, 5 Jan 2027 | A decision with a recorded disagreement. |
| `04-hindi-english-code-switching` | MTG-004, 6 Jan 2027 | Roman and Devanagari script, technical terms, an unclear word and a withdrawn idea. |
| `05-repeated-discussion` | MTG-005, 6 Jan 2027 | The same points several times, reported once. |
| `06-ambiguous-commitments` | MTG-006, 7 Jan 2027 | One firm commitment, two tentative ones and one task without an owner. |
| `07-decision-not-finalised` | MTG-007, 8 Jan 2027 | A long discussion without a decision. |
| `08-scenario-e-standup` | MTG-008, 11 Jan 2027 | Arrives late and then twice, in Scenario E. Not one of the seven evaluation types. |

Timestamps count from the start of the meeting.

## Expected results

Each file in `expected/` lists the decisions, actions, dependencies, open questions, risks, follow-up meetings and document changes that a correct report should contain. Every item cites a timestamp, a speaker and an exact quote. Two more lists cover what the report must preserve and what it must not claim.

The citations have been checked against the transcripts by script. The judgements are drafts until a person has reviewed them, and each file says so in `label_status`.

## Other files

- `organisation.json`: the eight team members, roles, working hours and document owners.
- `scenarios/`: calendars, replies, timings and expected outcomes for Scenarios A, B and E.

`onboarding-demo.example` is a reserved example domain, so no message can reach a real person.
