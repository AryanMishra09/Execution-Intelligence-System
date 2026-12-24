# 14. A job table in the database

**Status:** in use, awaiting approval

**Options considered:** Job table, Message queue

**Chosen because:** Jobs and data change in the same transaction, and jobs survive a restart. PostgreSQL row locks stop two workers from taking the same job.

**Rejected because:**

- Message queue: another service to run, with no need at this volume

**Cost:** Free. About 4 hours.

**Risk and mitigation:** A job can run twice if its lease expires. Handlers are safe to repeat, and a job stops after three retries.

**Verified on:** 24 December 2026, in use. Tests cover a lost lease, retries and a stopped worker. Basis: Brief, Section 7.2

**Open question:** None
