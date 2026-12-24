-- What an engineering task was tested with, and the answers to a verification, a consultation or a knowledge transfer.
ALTER TABLE deliverable ADD COLUMN test_evidence TEXT;
ALTER TABLE communication_event
  ADD COLUMN asked_by TEXT REFERENCES app_user(id),
  ADD COLUMN answer TEXT, ADD COLUMN answer_result TEXT CHECK (answer_result IN ('done','problem'));
