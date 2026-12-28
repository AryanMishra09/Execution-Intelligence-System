# Meeting Intelligence SOP

| Field | Value |
|---|---|
| ID and version | SOP-MTG-001, 0.5.0 |
| Status | Draft. The author, Aryan Mishra, approved version 0.4.0 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
| Owner | Technical Lead |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Turn a meeting into checked English knowledge that people can act on |
| 2 | Scope | Team meetings with recorded consent, after the meeting and, if the organiser wants it, during the meeting |
| 3 | Inputs | Transcript, date, participants, consent, project documents and team list |
| 4 | Outputs | Report, proposed decisions, proposed actions and a working document |
| 5 | Triggers | A transcript arrives, or a transcript is late |
| 6 | Dependencies | Communication SOP and governance model |
| 7 | Stakeholders | Participants, Technical Lead, document owners |
| 8 | Decision rights | The Technical Lead confirms the extracted items. Document owners approve knowledge |
| 9 | Human responsibilities | Give consent, speak names and dates clearly, and confirm or correct the result |
| 10 | Agent responsibilities | Check consent, remove credentials, create the report, check each quote and propose follow-ups |
| 11 | Tools | Meet or the signed webhook, the language model, Drive and the service database |
| 12 | Validation | Each item has a quote that exists at the given time, by the given speaker |
| 13 | Metrics | Processing success, decision and action accuracy, and time to detect a missing transcript |
| 14 | Failure conditions | No consent, no transcript, a quote that does not exist, or the same transcript twice |
| 15 | Escalation | Three retries, then the Technical Lead is told |
| 16 | Improvement | Errors found by readers become feedback records. A changed prompt is scored on the full test set |

## Four ways to process a meeting

| Approach | What it can do | Problem | Position |
|---|---|---|---|
| Assistant that joins the live meeting | Help while people talk | Needs live media or captions. Google turns its Media API off on 15 January 2027, and the brief excludes a bot that listens to audio | Not chosen as a source of data. The rules for it are built and tested with simulated captions |
| Meeting add-on | Show a panel inside Meet, started by a person | Every user has to open it, and it does not get the full transcript by itself | Possible later as the place where the assistant speaks |
| **Processor after the meeting** | Read the complete transcript, check each quote and repeat the work after a failure | It helps only after the meeting | **Chosen.** It is reliable, testable and works with any source of text |
| Transcription inside the meeting product | Create the transcript | It ends with text or a summary, without tasks, approvals or document changes | Used as the source for the processor |

## Workflow

```mermaid
flowchart TD
  A[Meeting ends] --> B{Transcript within 15 minutes?}
  B -- No --> R[Record the failure and retry] --> B
  B -- Yes --> C{Consent recorded?}
  C -- No --> X[Do not store it, and record why]
  C -- Yes --> P{One-to-one?}
  P -- Yes --> Y[Do not read or keep it. Tell the two people]
  P -- No --> D{Received before?}
  D -- Same content --> S[Use the stored report]
  D -- Other content --> H[Ask the Technical Lead]
  D -- No --> E[Remove credentials, create the report and check the quotes]
  E --> F[Save a working document in Drive]
  E --> G[Draft tasks for firm actions]
  E --> M[Propose follow-up meetings]
  G --> K[Technical Lead confirms] --> V[Save a second version with what was confirmed]
```

## Where knowledge goes

| Found in the meeting | Destination |
|---|---|
| Product requirement | PRD proposal |
| Technical decision | Proposed change of the specification, unless a task already has the job to write it |
| Recurring execution problem, new process or communication problem | Improvement proposal for an SOP, after the lead confirmed the report |
| New technical ability | Improvement proposal for a skill |
| Dependency | Link between tasks |
| Tentative commitment | Stays in the report. The lead can name an owner, or say that it is not needed |

## Confidential meetings

The line `Confidential: yes` at the top of a transcript marks the whole meeting. The report is made and checked as usual, and the lead confirms the tasks. The words of the meeting are not copied to Drive, a pull request or a calendar entry. The dashboard and the MCP server do not show them. Its topics are not joined to a meeting of other people. The titles of tasks are normal records, so they need neutral wording. The people of the meeting still get messages with its content. Somebody has to set the line, because the system does not recognise a confidential subject by itself.

## If somebody withdraws consent

Consent can be taken back at any time, without a reason.

| Moment | What happens |
|---|---|
| During the meeting | The assistant stops for everybody. The transcript is not processed |
| Before the report is made | The transcript is not processed, and it is deleted |
| After the report | Nothing new is made from it. The Product Manager is asked to approve the deletion of the transcript, the report and the quotes |
| After tasks were confirmed | The tasks stay, because people accepted them. Quotes of this person are removed, and the title is made neutral if it repeats their words |
| After a document was merged | The document stays, because its owner approved the text. The link to the quote is removed |

The other participants are told that the record was withdrawn, and not by whom.

State today: a transcript without recorded consent is refused. Taking consent back later is written only, and a person has to do it by hand (L53).

## What the lead is asked after a meeting

One message lists the decisions, the drafts, the questions that stayed open and the dependencies that could not be linked to a task. The lead can assign a draft, say that it is not needed, reject a decision, or name the person who decides an open question.

## Languages

The report is in English. Quotes stay in the language that was spoken, so that a reader can check the meaning. An unclear word is reported as unclear.
