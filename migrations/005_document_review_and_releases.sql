-- Scenario C: a person reviews and merges a proposed document change, and the records follow.
ALTER TABLE document_change
  ADD COLUMN meeting_id TEXT REFERENCES meeting(id),
  ADD COLUMN reviewed_by TEXT REFERENCES app_user(id), ADD COLUMN reviewed_at TIMESTAMPTZ, ADD COLUMN review_text TEXT, ADD COLUMN review_result TEXT CHECK (review_result IN ('approved','changes_requested')),
  -- The version of the text that the owner was asked about. An answer or a merge counts only for exactly this text.
  ADD COLUMN asked_head TEXT, ADD COLUMN merged_as_reviewed BOOLEAN,
  ADD COLUMN merged_by_login TEXT, ADD COLUMN merged_at TIMESTAMPTZ;
-- The person who merges in GitHub may have only a GitHub name. One of the two names is always needed.
ALTER TABLE document_change DROP CONSTRAINT document_change_check;
ALTER TABLE document_change ADD CONSTRAINT merged_by_a_person CHECK (state <> 'merged' OR merged_by IS NOT NULL OR merged_by_login IS NOT NULL);

-- Scenario D: feedback names the report it is about, and a new prompt version needs a tested proposal and a person.
ALTER TABLE feedback ADD COLUMN meeting_id TEXT REFERENCES meeting(id), ADD COLUMN prompt_version TEXT, ADD COLUMN skill_version TEXT, ADD COLUMN example JSONB, ADD COLUMN confirmed BOOLEAN;
ALTER TABLE improvement_proposal ADD COLUMN from_version TEXT, ADD COLUMN to_version TEXT, ADD COLUMN examples JSONB, ADD COLUMN test JSONB, ADD COLUMN decision_text TEXT, ADD COLUMN effect TEXT CHECK (effect IN ('better','not_better'));
CREATE TABLE prompt_release (number BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, prompt_id TEXT NOT NULL, version TEXT NOT NULL, proposal_id TEXT NOT NULL REFERENCES improvement_proposal(id), released_by TEXT NOT NULL REFERENCES app_user(id), released_at TIMESTAMPTZ NOT NULL);
