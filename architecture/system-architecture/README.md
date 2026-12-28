# System Architecture

**Status:** version 0.4.1, built. Meet and Chat are simulated. The language model, GitHub, Fibery, Calendar and Drive have run live. OpenAI is the model today, and Claude is the target ([D-12](../../docs/day2/01-decisions.md)). The numbers in the diagram are the six layers of Section 8.1 of the brief.

## Overview

```mermaid
flowchart TB
  subgraph L1["1. Communication and interaction"]
    Meet[Google Meet]
    Chat[Google Chat]
    Mail[Email: not built, L50]
  end
  subgraph SVC["Docker Compose: one TypeScript service and one database"]
    Hook[Webhook endpoint]
    Worker[Worker and job table]
    subgraph L2["2. Intelligence and context"]
      CTX[Transcript report, decision extraction, reply sorting, document search]
    end
    subgraph L4["4. Agents, with 18 skills"]
      Orch[Orchestration and permission checks]
      MI[Meeting Intelligence]
      COM[Communication]
      PM[Project Management]
      DOC[Documentation]
      OBS[Observability]
    end
    MCP[MCP server and tool registry]
    DB[(PostgreSQL: entities, events, audit log)]
  end
  subgraph L3["3. SOPs"]
    S1[Communication SOP]
    S2[Project Management SOP]
    S3[Product Management SOP]
    S4[Continuous Improvement SOP]
  end
  subgraph L5["5. Sources of truth"]
    Fib[Fibery: tasks]
    GH[GitHub: approved documents]
    Drive[Drive: working documents]
    Cal[Calendar: commitments]
  end
  Model[AI model: OpenAI today, Claude is the target]
  Human[Named approver]
  subgraph L6["6. Observability, governance and learning"]
    Dash[Chronology, delays, KPIs, feedback and dashboard]
  end
  Meet --> Hook
  Chat <--> Hook
  Hook --> Worker --> Orch
  L3 -- rules, limits and autonomy levels --> Orch
  Orch --> MI & COM & PM & DOC & OBS
  MI & COM & DOC --> CTX --> Model
  MI & COM & PM & DOC & OBS --> Conn[Connections with one permission check]
  Conn --> Fib & GH & Drive & Cal & Chat
  Client[MCP client] --> MCP --> Orch
  Orch -- approval needed --> Human
  Human -- approve or reject --> Orch
  Orch --> DB
  DB --> OBS
  DB --> Dash
```

The four SOPs in the diagram are the four areas of the brief. The rules for [meetings](../../sops/meeting-intelligence/meeting-intelligence-sop.md), [observability](../../sops/observability/observability-sop.md), [feedback](../../sops/feedback/feedback-sop.md), [agents and skills](../../sops/agent-skill-engineering/agent-skill-engineering-sop.md) and [governance](../../sops/governance.md) have documents of their own.

The agents call the connections directly in code. The MCP server offers the same functions to outside clients, behind the same permission check. See [D-20](../../docs/day2/01-decisions.md).

The demonstration page runs inside the service and starts the same scenarios as the command line. It cannot do anything that the agents cannot do. See D-39.

Every external connection has a simulated version, and all except Meet and Chat also have a live one. See [demonstration modes](../../docs/01-demo-modes.md).

## Core terms

| Term | Meaning | Example |
|---|---|---|
| SOP | How a capability should work | The Communication SOP sets 30 minutes to acknowledge a critical task |
| Agent | Carries out a capability | The Communication Agent sends the reminder |
| Skill | Reusable, versioned instructions used by an agent | Communication latency detection |
| Execution instance | One occurrence of work, with its own trace | The run that starts from stand-up MTG-001 |
| Ticket | A record that tracks work | The Fibery task for the payment specification |

## Lifecycle

| Stage | Component | In Scenario A |
|---|---|---|
| Observe | Webhook endpoint, Observability Agent | The transcript of MTG-001 arrives |
| Contextualise | Meeting Intelligence and Communication Agents | The model reads the transcript with the team and document lists. The calendars are checked |
| Evaluate | Meeting Intelligence and Observability Agents | The code checks every quote of the report. A late review is noticed |
| Decide or approve | Orchestration and a person | Participants accept the meeting. The Technical Lead confirms the extracted items |
| Orchestrate | Orchestration and Communication Agents | A meeting time is proposed, and the jobs run in order |
| Act | Communication, Project Management and Documentation Agents | They book the meeting, create the task and open the pull request |
| Verify | The reviewer | The specification is checked against its criteria |
| Learn | Observability Agent | Not part of this scenario. Scenario D shows it: a complaint becomes a tested version |

## Authority

| Information | Owned by | What the service stores |
|---|---|---|
| Task ownership and status | Fibery | A reference and the last known status |
| Approved PRDs, SOPs and skills | GitHub | Path, version and commit |
| Working documents | Google Drive | Link and title |
| Calendar commitments | Google Calendar | Event reference |
| Original meeting files | Meeting storage | Link, transcript text and hash |
| Events and agent traces | The service database | Full record |
| Approved decisions | Decision records linked to GitHub | Decision, state and link |

If a stored status differs from its owner system, the owner system is correct.

## Company Context OS V4

This system is an initial implementation of Company Context OS V4. The connections below are design only in this window (SQ-9).

```mermaid
flowchart LR
  C[Communication SOP] -.-> S[Session Intelligence]
  C -.-> O[Observability]
  C -.-> F[Feedback]
  P[Project Management SOP] -.-> D[Dependency Mapping]
  P -.-> O
  P -.-> V[Version and Change Management]
  V -.-> CI[CI/CD]
  C -.-> A[SOP-to-Agent workflows]
  P -.-> A
```

| Connection | What would pass through it | Exists here today | Direction and form | Key that both sides share |
|---|---|---|---|---|
| Session Intelligence | Meeting reports and decisions | `transcript_report`, `decision` | Out, when a lead has confirmed a report | Meeting ID and report ID |
| Observability | Execution events | `execution_event`, with a published schema | Out, one event at a time, in order | Event ID and correlation ID |
| Feedback | Feedback records and what became of them | `feedback`, `improvement_proposal` | Both ways | Feedback ID, and prompt or skill version |
| Dependency Mapping | Task dependencies and their owners | `dependency` | Out, when a dependency starts or ends | Task ID |
| Version and Change Management | Versions of documents, SOPs, skills and prompts | `document_change`, `prompt_release`, Git history | Both ways. An approved version comes in, a proposal goes out | Document ID and version |
| CI/CD | Test results before a version is approved | Five checks for a prompt version, GitHub Actions for code | Out, before the approval | Proposal ID and version |
| SOP-to-Agent workflows | The agents and skills that carry out each SOP | Skill files and the MCP registry | In. A new SOP version names the skills it affects | Skill ID and version |

Rules for all connections, so that they can be built one after the other:

1. **One owner for each fact.** V4 reads a copy of what this system owns, and the other way round. The authority table above decides.
2. **Only confirmed knowledge leaves.** A proposed decision stays here until a person has confirmed it.
3. **Every record can arrive twice.** The shared key makes the second one harmless.
4. **MCP for questions, events for changes.** Another system can already ask through the MCP server. Sending events needs an outbox table, which does not exist yet.

I would connect Observability first. It only sends, it has a schema, and nothing breaks here if the other side is not ready. What V4 expects is not known yet, so the names on its side may differ.

## Known gaps

- The live meeting assistant is built and was tested with simulated captions only. It has not listened to a real meeting.
- Email is part of layer 1 in the brief. It is not built, see L50 in the [limitations](../../limitations.md).
- The Learn stage works for the report prompt only. Changes to other prompts, skills and SOPs are tested by hand.
