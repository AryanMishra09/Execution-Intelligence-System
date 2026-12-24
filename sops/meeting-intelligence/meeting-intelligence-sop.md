# Meeting Intelligence SOP

| Field | Value |
|---|---|
| ID and version | SOP-MTG-001, 0.2.0 |
| Status | Draft, awaiting approval |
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
  C -- Yes --> D{Received before?}
  D -- Same content --> S[Use the stored report]
  D -- Other content --> H[Ask the Technical Lead]
  D -- No --> E[Remove credentials, create the report and check the quotes]
  E --> F[Save a working document in Drive]
  E --> G[Draft tasks for firm actions]
  E --> M[Propose follow-up meetings]
  G --> K[Technical Lead confirms]
```

## Where knowledge goes

| Found in the meeting | Destination |
|---|---|
| Product requirement | PRD proposal |
| Technical decision | Specification. The lead is told, and no change is drafted yet |
| Recurring execution problem, new process or communication problem | Improvement proposal for an SOP, after the lead confirmed the report |
| New technical ability | Improvement proposal for a skill |
| Dependency | Link between tasks |
| Tentative commitment | Stays in the report. No task is created |

## Languages

The report is in English. Quotes stay in the language that was spoken, so that a reader can check the meaning. An unclear word is reported as unclear.
