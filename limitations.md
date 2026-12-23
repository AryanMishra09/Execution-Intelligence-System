# Limitations

Each entry gives the item affected, the reason, its impact and the next step. Nothing has been built yet, so these limitations come from planning. Design documents and SOPs are drafts, and tool facts come from documentation.

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L1 | Live Google Meet transcripts | Need a suitable Workspace edition, not yet available | Transcripts come from prepared files | Connect Meet when a tenant is available (Q1) |
| L2 | Live Google Chat | A Chat app needs a Workspace account | Chat runs in simulated mode, which does not meet the P0 requirement for a live integration | Connect Chat when a tenant is available, or agree a scope change (Q1) |
| L3 | Human approval | The approver's availability is not confirmed | A named simulated approver may be used, and the trace says so | Confirm live approval (Q19) |
| L4 | Company Context OS V4 | This system is an initial implementation. Connections to the wider system are design only by default (SQ-9) | Connections appear on the diagram and are not built | Confirm in Q5 |
| L5 | Calendar invitations | The brief forbids invitations outside the test tenant | Events include test users only | Block other addresses in the calendar integration |
| L6 | Recording consent | The meetings are scripted | The consent check uses a field in the transcript, not a real consent record | Connect it to the real process if one exists (Q10) |
| L7 | Evaluation data | Transcripts and expected results were both drafted with AI assistance | Scores may look better than on real meetings | Review the expected results before Day 3. Test with authorised real meetings later |
| L8 | Languages | The set has one Hindi-English transcript and no fully Hindi one | Results for Hindi are only indicative | Add more examples as P1 |
| L9 | Speech recognition | The prepared data is text, not audio | Speech recognition errors are not measured | Test with a live Meet transcript |
| L10 | Fibery free plan | It allows 10 databases, and the model has 22 entities | Only task-related records are in Fibery | Keep the rest in the local database |

## Simulated steps in the demonstration

To be listed with the demonstration script on Day 4. The planned modes are in [demonstration modes](docs/01-demo-modes.md).

## P1 and P2 items not completed

None recorded yet.
