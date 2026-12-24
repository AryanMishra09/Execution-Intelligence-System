# Architecture Decisions

One record for each of the 18 layers in Section 7.2 of the brief, one for containers and one for the model that runs for now. No checkpoint has taken place, so none is approved yet. Effort figures are estimates.

| # | Decision | Open question |
|---|---|---|
| 1 | [Google Chat for team conversation and the bot](01-team-conversation.md) | Q1 |
| 2 | [Google Meet REST API for meeting metadata and transcripts](02-meeting-data.md) | Q1 |
| 3 | [No real-time meeting media](03-real-time-media.md) | None |
| 4 | [Google Calendar API for availability and events](04-calendar.md) | Q1, Q15 |
| 5 | [Google Drive and Docs for working documents](05-working-documents.md) | None |
| 6 | [GitHub for approved documents, skills and prompts](06-canonical-documents.md) | Q2 |
| 7 | [Fibery as the system of record for tasks](07-task-platform.md) | Q6 |
| 8 | [Claude through the Claude API](08-reasoning-model.md) | Q19 |
| 9 | [Gemini meeting notes as the benchmark](09-meeting-intelligence-benchmark.md) | Q20 |
| 10 | [Grok as a comparison only](10-research-comparison.md) | Q20 |
| 11 | [MCP, using the official TypeScript SDK version 2](11-tool-protocol.md) | Q11 |
| 12 | [TypeScript on Node.js, in strict mode](12-runtime.md) | None |
| 13 | [PostgreSQL for the data and event store](13-data-store.md) | Q17 |
| 14 | [A job table in the database](14-background-jobs.md) | None |
| 15 | [Structured logs and an execution events table](15-observability.md) | Q12, Q13 |
| 16 | [A small web page served by the service (P1)](16-dashboard.md) | None |
| 17 | [Vitest with simulated services](17-testing.md) | None |
| 18 | [GitHub repository with GitHub Actions](18-source-control-ci.md) | Q2 |
| 19 | [Docker Compose for running the system](19-containers.md) | None |
| 20 | [An OpenAI model until a Claude key is available](20-interim-model.md) | Q19 |
