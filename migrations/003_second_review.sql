-- Changes after the second independent review (docs/day2/03-review.md).

-- A signed message counts once. Sending the same one again does nothing.
CREATE TABLE received_message (signature TEXT PRIMARY KEY, received_at TIMESTAMPTZ NOT NULL);

-- After rework a task has several deliverables. The chain shows the newest one, and the newest handoff.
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
LEFT JOIN LATERAL (SELECT * FROM handoff WHERE task_id = t.id ORDER BY initiated_at DESC, id DESC LIMIT 1) h ON true
LEFT JOIN LATERAL (SELECT * FROM deliverable WHERE task_id = t.id ORDER BY submitted_at DESC, id DESC LIMIT 1) dv ON true
LEFT JOIN validation v ON v.deliverable_id = dv.id;
