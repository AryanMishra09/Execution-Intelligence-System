-- After every section of the brief was checked against the code (docs/day2/03-review.md).
ALTER TABLE meeting ADD COLUMN project TEXT, ADD COLUMN classified_type TEXT;

-- What the assistant noticed while a meeting was running, and why it spoke or stayed silent.
CREATE TABLE moderation_note (
  id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meeting(id), said_at TEXT NOT NULL, signal TEXT NOT NULL, summary TEXT NOT NULL,
  place TEXT NOT NULL CHECK (place IN ('meeting','private','later','none')), person_id TEXT REFERENCES app_user(id), text TEXT, reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL);
CREATE TABLE live_meeting (meeting_id TEXT PRIMARY KEY REFERENCES meeting(id), organiser_id TEXT NOT NULL REFERENCES app_user(id), state JSONB NOT NULL DEFAULT '{}', heard INTEGER NOT NULL DEFAULT 0, ended_at TIMESTAMPTZ);

-- A problem that the regular check found. It is reported once, until it is gone and comes back.
CREATE TABLE finding (kind TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL, first_seen TIMESTAMPTZ NOT NULL, cleared_at TIMESTAMPTZ, PRIMARY KEY (kind, target));
