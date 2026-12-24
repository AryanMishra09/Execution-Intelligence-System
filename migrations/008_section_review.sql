-- Changes after the check of every section of the brief (docs/day2/03-review.md).

-- SOPs, skills and agents are linked. A skill belongs to one agent and can serve several SOPs.
ALTER TABLE skill ADD COLUMN agent_id TEXT REFERENCES agent(id);
CREATE TABLE sop_skill (
  sop_id TEXT NOT NULL, sop_version TEXT NOT NULL, skill_id TEXT NOT NULL, skill_version TEXT NOT NULL,
  PRIMARY KEY (sop_id, sop_version, skill_id, skill_version),
  FOREIGN KEY (sop_id, sop_version) REFERENCES sop (id, version),
  FOREIGN KEY (skill_id, skill_version) REFERENCES skill (id, version)
);

-- A task can have several handoffs and several submissions. The chain now lists all of them, the oldest first.
CREATE OR REPLACE VIEW task_chain AS
SELECT t.id AS task_id, t.title AS task_title, t.status AS task_status,
       origin.id AS origin_meeting_id, m.id AS meeting_id, tr.id AS transcript_id, r.id AS report_id,
       a.id AS action_item_id, d.id AS decision_id, d.statement AS decision,
       dc.document_id, dc.section, dc.pull_request_url, dc.state AS document_state,
       h.id AS handoff_id, h.accepted_at AS handoff_accepted_at,
       dv.url AS deliverable_url, v.result AS validation_result,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'from', f.name, 'to', u.name, 'initiated_at', x.initiated_at, 'accepted_at', x.accepted_at, 'rejected_reason', x.rejected_reason) ORDER BY x.initiated_at, x.id), '[]')
          FROM handoff x JOIN app_user f ON f.id = x.from_user_id JOIN app_user u ON u.id = x.to_user_id WHERE x.task_id = t.id) AS handoffs,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'url', x.url, 'by', u.name, 'submitted_at', x.submitted_at, 'validation', y.result, 'reviewed_at', y.completed_at) ORDER BY x.submitted_at, x.id), '[]')
          FROM deliverable x JOIN app_user u ON u.id = x.submitted_by LEFT JOIN validation y ON y.deliverable_id = x.id WHERE x.task_id = t.id) AS deliverables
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

-- The person who has to resolve a dependency can say when. Until then, waiting is expected.
ALTER TABLE dependency ADD COLUMN expected_at TIMESTAMPTZ;
-- The lead can say that an action is not needed. Otherwise the system asks again who takes it.
ALTER TABLE action_item ADD COLUMN dismissed_at TIMESTAMPTZ;
-- The text of each project document when the service last looked at it.
CREATE TABLE document_seen (document_id TEXT PRIMARY KEY, content_hash TEXT NOT NULL, seen_at TIMESTAMPTZ NOT NULL);
