-- Execution Intelligence System: first migration (PostgreSQL).
-- Each scenario run gets its own PostgreSQL schema, so runs never share data.

-- The 22 entities ---------------------------------------------------------
CREATE TABLE organisation (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE team (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisation(id), name TEXT NOT NULL);
CREATE TABLE app_user (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES team(id), name TEXT NOT NULL, role TEXT NOT NULL, email TEXT NOT NULL UNIQUE);
CREATE TABLE execution_instance (id TEXT PRIMARY KEY, scenario TEXT, started_at TIMESTAMPTZ NOT NULL, ended_at TIMESTAMPTZ, status TEXT NOT NULL CHECK (status IN ('running','completed','failed')));
CREATE TABLE meeting (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES team(id), execution_id TEXT REFERENCES execution_instance(id), title TEXT NOT NULL, meeting_type TEXT NOT NULL, starts_at TIMESTAMPTZ NOT NULL, calendar_ref TEXT, consent_recorded BOOLEAN NOT NULL DEFAULT false, requested_by_meeting_id TEXT REFERENCES meeting(id));
CREATE TABLE conversation (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES team(id), channel TEXT NOT NULL, external_ref TEXT, is_private BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE transcript (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meeting(id), content TEXT NOT NULL, content_hash TEXT NOT NULL, source_ref TEXT, received_at TIMESTAMPTZ NOT NULL, UNIQUE (meeting_id, content_hash));
CREATE TABLE transcript_report (id TEXT PRIMARY KEY, transcript_id TEXT NOT NULL REFERENCES transcript(id), body JSONB NOT NULL, model TEXT NOT NULL, prompt_version TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, UNIQUE (transcript_id, prompt_version));
CREATE TABLE decision (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES transcript_report(id), statement TEXT NOT NULL, rationale TEXT, citations JSONB NOT NULL, knowledge_state TEXT NOT NULL DEFAULT 'proposed' CHECK (knowledge_state IN ('proposed','reviewed','approved','rejected')), approved_by TEXT REFERENCES app_user(id), CHECK (knowledge_state <> 'approved' OR approved_by IS NOT NULL));
CREATE TABLE requirement (id TEXT PRIMARY KEY, decision_id TEXT REFERENCES decision(id), document_id TEXT NOT NULL, section TEXT, statement TEXT NOT NULL);
CREATE TABLE action_item (id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES transcript_report(id), action TEXT NOT NULL, owner_id TEXT REFERENCES app_user(id), due TEXT, commitment TEXT NOT NULL CHECK (commitment IN ('firm','tentative','unassigned')), citations JSONB NOT NULL); -- supporting table
CREATE TABLE task (id TEXT PRIMARY KEY, action_item_id TEXT REFERENCES action_item(id), decision_id TEXT REFERENCES decision(id), meeting_id TEXT REFERENCES meeting(id), execution_id TEXT NOT NULL REFERENCES execution_instance(id), external_ref TEXT, title TEXT NOT NULL, category TEXT CHECK (category IN ('engineering','documentation')), priority TEXT CHECK (priority IN ('critical','normal','low')), owner_id TEXT REFERENCES app_user(id), reviewer_id TEXT REFERENCES app_user(id), due_at TIMESTAMPTZ, status TEXT NOT NULL CHECK (status IN ('draft','assigned','acknowledged','in_progress','blocked','submitted','in_validation','accepted','closed')), details JSONB NOT NULL DEFAULT '{}', CHECK (status = 'draft' OR (category IS NOT NULL AND priority IS NOT NULL AND owner_id IS NOT NULL AND reviewer_id IS NOT NULL AND due_at IS NOT NULL)), CHECK (owner_id IS NULL OR reviewer_id IS NULL OR owner_id <> reviewer_id));
CREATE TABLE dependency (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), needs_task_id TEXT REFERENCES task(id), description TEXT NOT NULL, owner_id TEXT REFERENCES app_user(id), raised_at TIMESTAMPTZ NOT NULL, resolved_at TIMESTAMPTZ);
CREATE TABLE handoff (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), from_user_id TEXT NOT NULL REFERENCES app_user(id), to_user_id TEXT NOT NULL REFERENCES app_user(id), package JSONB NOT NULL, initiated_at TIMESTAMPTZ NOT NULL, accepted_at TIMESTAMPTZ, rejected_reason TEXT);
CREATE TABLE deliverable (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), url TEXT NOT NULL, submitted_by TEXT NOT NULL REFERENCES app_user(id), submitted_at TIMESTAMPTZ NOT NULL);
CREATE TABLE validation (id TEXT PRIMARY KEY, deliverable_id TEXT NOT NULL REFERENCES deliverable(id), reviewer_id TEXT NOT NULL REFERENCES app_user(id), result TEXT CHECK (result IN ('accepted','failed')), evidence TEXT, started_at TIMESTAMPTZ NOT NULL, completed_at TIMESTAMPTZ);
CREATE TABLE sop (id TEXT NOT NULL, version TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('draft','approved','retired')), path TEXT NOT NULL, PRIMARY KEY (id, version));
CREATE TABLE skill (id TEXT NOT NULL, version TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('draft','approved','retired')), path TEXT NOT NULL, PRIMARY KEY (id, version));
CREATE TABLE agent (id TEXT PRIMARY KEY, name TEXT NOT NULL, write_scope TEXT NOT NULL);
CREATE TABLE communication_event (id TEXT PRIMARY KEY, conversation_id TEXT REFERENCES conversation(id), task_id TEXT REFERENCES task(id), meeting_id TEXT REFERENCES meeting(id), external_id TEXT UNIQUE, type TEXT NOT NULL, initiator TEXT NOT NULL, responder_id TEXT REFERENCES app_user(id), expected_outcome TEXT, body TEXT, sent_at TIMESTAMPTZ NOT NULL, response_due_at TIMESTAMPTZ, responded_at TIMESTAMPTZ);
CREATE TABLE feedback (id TEXT PRIMARY KEY, provided_by TEXT REFERENCES app_user(id), capability TEXT NOT NULL, details JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE improvement_proposal (id TEXT PRIMARY KEY, feedback_id TEXT REFERENCES feedback(id), level TEXT NOT NULL CHECK (level IN ('execution','skill','sop','architecture')), reason TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('proposed','approved','rejected','implemented','measured')));
CREATE TABLE execution_event (id TEXT PRIMARY KEY, seq BIGINT GENERATED ALWAYS AS IDENTITY, execution_id TEXT NOT NULL REFERENCES execution_instance(id), type TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL, actor TEXT NOT NULL, stakeholder TEXT, source_system TEXT NOT NULL, task_id TEXT REFERENCES task(id), meeting_id TEXT REFERENCES meeting(id), previous_state TEXT, new_state TEXT, evidence TEXT, correlation_id TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('ok','error')), error TEXT, mode TEXT NOT NULL CHECK (mode IN ('live','simulated')), clock_scale NUMERIC NOT NULL DEFAULT 1 CHECK (clock_scale >= 1), model TEXT, skill_version TEXT, prompt_version TEXT, CHECK (status = 'ok' OR error IS NOT NULL));

-- Supporting tables ---------------------------------------------------------
CREATE TABLE document_change (id TEXT PRIMARY KEY, decision_id TEXT NOT NULL REFERENCES decision(id), document_id TEXT NOT NULL, section TEXT NOT NULL, pull_request_url TEXT, state TEXT NOT NULL CHECK (state IN ('proposed','reviewed','approved','rejected','merged')), merged_by TEXT REFERENCES app_user(id), CHECK (state <> 'merged' OR merged_by IS NOT NULL));
CREATE TABLE idempotency_key (key TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meeting(id), extracted_item_id TEXT NOT NULL, target_system TEXT NOT NULL, result_ref TEXT, created_at TIMESTAMPTZ NOT NULL, UNIQUE (meeting_id, extracted_item_id, target_system));
CREATE TABLE approval (id TEXT PRIMARY KEY, action TEXT NOT NULL, autonomy_level INTEGER NOT NULL CHECK (autonomy_level BETWEEN 2 AND 4), payload JSONB NOT NULL, requested_at TIMESTAMPTZ NOT NULL, decided_at TIMESTAMPTZ, decided_by TEXT REFERENCES app_user(id), decision TEXT CHECK (decision IN ('approved','rejected')), simulated BOOLEAN NOT NULL DEFAULT false, CHECK (decision IS NULL OR decided_by IS NOT NULL));
CREATE TABLE audit_log (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at TIMESTAMPTZ NOT NULL, agent_id TEXT NOT NULL REFERENCES agent(id), action TEXT NOT NULL, autonomy_level INTEGER NOT NULL CHECK (autonomy_level BETWEEN 1 AND 4), outcome TEXT NOT NULL CHECK (outcome IN ('done','queued','refused','failed')), target_ref TEXT, approval_id TEXT REFERENCES approval(id), correlation_id TEXT NOT NULL);
CREATE TABLE job (id TEXT PRIMARY KEY, type TEXT NOT NULL, payload JSONB NOT NULL, status TEXT NOT NULL CHECK (status IN ('ready','leased','done','dead_letter')), attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 4, run_after TIMESTAMPTZ NOT NULL, leased_until TIMESTAMPTZ, last_error TEXT);
CREATE TABLE simulated_record (system TEXT NOT NULL, key TEXT NOT NULL, ref TEXT NOT NULL, body JSONB NOT NULL, PRIMARY KEY (system, key)); -- what the simulated integrations hold

-- The audit log cannot be changed after it is written.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit_log is append-only'; END; $$;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

CREATE INDEX event_by_execution ON execution_event (execution_id, occurred_at);
CREATE INDEX event_by_task ON execution_event (task_id, occurred_at);
CREATE INDEX job_ready ON job (status, run_after);

-- One task traced back to its meeting and forward to its validation.
CREATE VIEW task_chain AS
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
LEFT JOIN document_change dc ON dc.decision_id = d.id
LEFT JOIN handoff h ON h.task_id = t.id
LEFT JOIN deliverable dv ON dv.task_id = t.id
LEFT JOIN validation v ON v.deliverable_id = dv.id;
