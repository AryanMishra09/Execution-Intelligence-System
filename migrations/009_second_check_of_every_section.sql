-- Changes after the second check of every section of the brief (docs/day2/03-review.md, Review 10).

-- What a request is about, so that the answer can continue the work: a follow-up without people, a meeting without a time, an open question.
ALTER TABLE communication_event ADD COLUMN about JSONB;
-- How far an unanswered request was escalated: 0 = reminded, 1 = the Technical Lead knows, 2 = the Product Manager knows.
ALTER TABLE finding ADD COLUMN stage INTEGER NOT NULL DEFAULT 0;
-- A confidential meeting gets no copy in Drive, and its words are not shown on the dashboard or over MCP.
ALTER TABLE meeting ADD COLUMN confidential BOOLEAN NOT NULL DEFAULT false;
-- The lead can say that a draft needs no task. It closes without a reviewer and a date, and says why.
ALTER TABLE task DROP CONSTRAINT task_check;
ALTER TABLE task ADD CONSTRAINT task_check CHECK (status = 'draft' OR (status = 'closed' AND details ? 'dismissed')
  OR (category IS NOT NULL AND priority IS NOT NULL AND owner_id IS NOT NULL AND reviewer_id IS NOT NULL AND due_at IS NOT NULL));
