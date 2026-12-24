# 19. Docker Compose for running the system

**Status:** in use, awaiting approval. Added to the 18 layers in the brief.

**Options considered:** Docker Compose, running directly on the computer

**Chosen because:** One command, `docker compose up`, starts the service and database with the same versions on any computer. This meets the rule in Section 11.3 of the brief.

**Rejected because:**

- Running directly: each computer needs the right Node.js and PostgreSQL versions

**Cost:** Docker is free for this use, subject to Docker's licence terms. About 3 hours.

**Risk and mitigation:** A first build on the day could be slow or fail offline. The images are built before the freeze and tested from a clean copy. Secrets are passed when the container starts and are never part of the image.

**Verified on:** 24 December 2026, in use. The service comes back by itself after the database restarts. Basis: Brief, Sections 7.5 and 11.3

**Open question:** None
