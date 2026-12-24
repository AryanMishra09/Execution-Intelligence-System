-- Changes after the check of the second review (docs/day2/03-review.md).

-- Replies are read in the order in which they arrived.
CREATE SEQUENCE reply_number;

-- A number for every write to the task platform. It is saved at once, and the task keeps the number of its last
-- complete step. If they differ, the service stopped half-way, and the platform status is not a person's change.
CREATE SEQUENCE platform_write_number;
CREATE TABLE platform_write (task_id TEXT PRIMARY KEY, number BIGINT NOT NULL);
ALTER TABLE task ADD COLUMN platform_write BIGINT NOT NULL DEFAULT 0;
