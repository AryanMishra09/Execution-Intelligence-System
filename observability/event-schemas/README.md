# Execution Events

**Status:** design draft, version 0.1.0. Schema: [execution-event.schema.json](execution-event.schema.json).

Each event has the 13 fields in Section 6.1 of the brief. Five more record the mode, clock scale, model, skill version and prompt version.

## The 17 events in the brief

1. `meeting_completed`
2. `transcript_received`
3. `transcript_processing_started`
4. `report_generated`
5. `intelligence_extracted`
6. `task_created`
7. `task_assigned`
8. `task_acknowledged`
9. `work_started`
10. `dependency_raised`
11. `handoff_initiated`
12. `handoff_accepted`
13. `deliverable_submitted`
14. `validation_initiated`
15. `validation_failed`
16. `task_accepted`
17. `task_closed`

## Additional events

Scenarios A, B and E have steps that the 17 events do not cover, such as a reminder or a retry. These events record them:

`follow_up_identified`, `meeting_proposed`, `proposal_answered`, `meeting_scheduled`, `extraction_confirmed`, `document_change_proposed`, `document_change_reviewed`, `threshold_exceeded`, `reminder_sent`, `escalation_sent`, `dependency_owner_notified`, `dependency_resolved`, `work_resumed`, `expected_event_missing`, `retry_started`, `recovery_verified`, `duplicate_ignored`, `action_queued_for_approval`, `approval_recorded`, `improvement_logged`.
