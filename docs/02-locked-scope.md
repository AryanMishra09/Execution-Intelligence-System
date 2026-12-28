# Scope

**Goal:** Scenarios A, B and E run from one documented command. Each step emits execution events, tasks and pull requests are never duplicated, a missing acknowledgement is detected, and agents cannot cross their permission boundary.

The detailed checklist is in the [requirements ledger](06-requirements-ledger.md).

## P0: committed

**System**

- One TypeScript service with a webhook endpoint, a worker and an MCP server, started with Docker Compose
- PostgreSQL database with the 22 entities, migrations and an audit log for every agent action
- English transcript report with 12 sections, tested on all seven transcript types
- Decisions and actions traceable to transcript, speaker and timestamp
- Fibery tasks created from meeting decisions, with a dependency link and meeting reference
- GitHub pull request that corrects the outdated PRD assumption, which an agent cannot merge
- No duplicate task or pull request when an event is repeated
- 17 event types with 13 fields, plus the model, skill, prompt version and mode used
- Acknowledgement thresholds by priority, and a contextual reminder
- Task chronology generated from events
- Failure detected and recovered in Scenario E
- Implemented skills available through MCP, with a tool registry
- Live and simulated modes for each integration, as described in [demonstration modes](01-demo-modes.md)

**Product and operating model**

- Technology comparison, recommended stack and decision records
- Architecture diagram and entity chain, including the design-only connections to Company Context OS V4
- Communication and Project Management SOP cores
- Governance model with autonomy levels and enforcement points
- KPI definitions, synthetic baselines and answers to the ten impact questions
- Execution journal, question log and limitations list

## P1: after P0 is secure

- Scenario C, with a pull request merged by a person
- Dashboard with at least three views
- At least 10 of the 18 skills fully specified, with at least three implemented and tested
- Detailed evaluation notes for Hindi-English
- Short SOPs for product management, meeting intelligence and observability

## P2: stretch

- Scenario D, with a before-and-after prompt test
- All five dashboard views
- All 18 skills
- Claude, Gemini and Grok compared on the same test set
- Complete KPI dashboard and iteration plan
- More detailed design of the connections to Company Context OS V4

## Out of scope

- Joining live meetings or using the Meet Media API
- Building a chat platform, meeting product or general chatbot
- Production deployment and scaling
- Mobile or consumer user interfaces
- Buying paid plans
- A complete implementation of Company Context OS V4
- Real employee, customer or meeting data
- Messages or invitations to anyone outside the test users
- Merging to a protected branch without approval
- No-code automation as the main integration layer

## Changes to scope

- A P0 item changes only with the Interviewer's agreement, requested on the same day.
- P1 is dropped first and then P2, as Section 4.1 of the brief says. My first plan was the other way round (D-07). Nothing had to be dropped for lack of time. Every dropped item is recorded in [`limitations.md`](../limitations.md).
- I also ask before using real or production-like data, or changing a canonical document.

## Agents

I use the six-agent consolidation in Section 8.9. Work that needs different write permissions goes to separate agents. The rest becomes skills.

| Agent | Also covers |
|---|---|
| Meeting Intelligence | |
| Communication | Scheduling |
| Project Management | |
| Documentation | |
| Observability | Feedback routing |
| Orchestration | Sequencing and permission checks |

Research becomes part of the continuous-improvement skills.
