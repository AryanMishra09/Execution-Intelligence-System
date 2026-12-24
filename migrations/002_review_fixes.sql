-- Changes after the first independent review (docs/day2/03-review.md).

-- The proposed edits are saved before the pull request is opened, so a retry sends the same text.
ALTER TABLE document_change ADD COLUMN proposal JSONB;

-- Numbers for simulated records come from a sequence, so creating one needs no lock.
CREATE SEQUENCE simulated_ref;

-- A task can rest on several decisions. The document change may come from any of them.
CREATE OR REPLACE VIEW task_chain AS
SELECT t.id AS task_id, t.title AS task_title, t.status AS task_status,
       origin.id AS origin_meeting_id, m.id AS meeting_id, tr.id AS transcript_id, r.id AS report_id,
       a.id AS action_item_id, d.id AS decision_id, d.statement AS decision,
       dc.document_id, dc.section, dc.pull_request_url, dc.state AS document_state,
       h.id AS handoff_id, h.accepted_at AS handoff_accepted_at,
       dv.url AS deliverable_url, v.result AS validation_result
FROM task t
LEFT JOIN meeting m ON m.id = t.meeting_id
LEFT JOIN meeting origin ON origin.id = m.requested_by_meeting_id
LEFT JOIN action_item a ON a.id = t.action_item_id
LEFT JOIN decision d ON d.id = t.decision_id
LEFT JOIN transcript_report r ON r.id = COALESCE(a.report_id, d.report_id)
LEFT JOIN transcript tr ON tr.id = r.transcript_id
LEFT JOIN document_change dc ON t.details->'decision_ids' ? dc.decision_id
LEFT JOIN handoff h ON h.task_id = t.id
LEFT JOIN deliverable dv ON dv.task_id = t.id
LEFT JOIN validation v ON v.deliverable_id = dv.id;
