# Execution Events

**Status:** version 0.4.0, in use. Each event is checked against the schema before it is stored. Schema: [execution-event.schema.json](execution-event.schema.json).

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

The 17 events do not cover steps such as a reminder, an approval or a retry. 48 more record them:

| Subject | Events |
|---|---|
| Running meeting | `meeting_started`, `meeting_classified`, `moderation_decided` |
| Follow-up meeting | `follow_up_identified`, `availability_checked`, `meeting_proposed`, `proposal_answered`, `meeting_scheduled`, `meeting_cancelled` |
| Report and approval | `transcript_not_kept`, `extraction_confirmed`, `working_document_saved`, `action_queued_for_approval`, `approval_recorded` |
| Task | `progress_reported`, `update_requested`, `work_resumed`, `task_change_requested`, `task_changed`, `task_record_updated`, `status_synchronised`, `handoff_rejected`, `dependency_scheduled`, `dependency_resolved`, `question_asked`, `question_answered` |
| Delay and help | `threshold_exceeded`, `reminder_sent`, `escalation_sent`, `dependency_owner_notified`, `anomaly_found` |
| Failure and recovery | `expected_event_missing`, `retry_started`, `recovery_verified`, `duplicate_ignored`, `step_failed` |
| Document | `document_change_proposed`, `document_change_reviewed`, `document_change_merged`, `document_change_rejected`, `knowledge_approved` |
| Improvement | `improvement_logged`, `feedback_received`, `feedback_checked`, `revision_received`, `improvement_tested`, `improvement_decided`, `release_measured` |
