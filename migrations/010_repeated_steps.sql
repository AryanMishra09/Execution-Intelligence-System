-- Changes after the last check of the repairs (docs/day2/03-review.md, Review 12).

-- When a write to the task platform started. If the step behind it was not repeated within an hour, nobody will repeat it, and the platform counts again.
ALTER TABLE platform_write ADD COLUMN started_at TIMESTAMPTZ;
-- The time that was chosen for a proposal. It is saved at once, so an attempt that is repeated names the same time to everybody.
CREATE TABLE proposed_slot (target TEXT NOT NULL, plan TEXT NOT NULL, starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, answer_by TIMESTAMPTZ NOT NULL, PRIMARY KEY (target, plan));
