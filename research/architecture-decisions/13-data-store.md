# 13. PostgreSQL for the data and event store

**Status:** in use, awaiting approval. Replaces the brief's development default, SQLite.

**Options considered:** PostgreSQL, PostgreSQL with pgvector, SQLite in WAL mode

**Chosen because:** One database is used from development to demonstration, so nothing changes late. It supports several writers at once, real date and JSON types, and row locks for the job table. The brief accepts PostgreSQL for the demonstration.

**Rejected because:**

- SQLite: simpler to start, but it has one writer at a time and would need a second set of checks before the demonstration
- pgvector: not needed now. The sample project has three documents, and PostgreSQL's own text search covers them

**Cost:** Free, running in a container. About 5 hours, including migrations.

**Risk and mitigation:** It needs Docker and a running database. The start command waits until the database is ready, and a volume keeps the data between restarts.

**When to add pgvector:** if text search misses the right document section in tests, or the document set grows. It can be added as a PostgreSQL extension without changing the other tables.

**Verified on:** 24 December 2026, in use with PostgreSQL 18 in Docker. Brief, Sections 7.2 and 7.5

**Open question:** None. Q17 is decided
