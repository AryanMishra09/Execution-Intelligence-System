# System Architecture

**Status:** design draft, version 0.1.0. Nothing in this document is built yet.

## Overview

```mermaid
flowchart TB
  subgraph L1["1. Communication and interaction"]
    Meet[Google Meet]
    Chat[Google Chat]
  end
  subgraph SVC["Docker Compose: one TypeScript service and one database"]
    Hook[Webhook endpoint]
    Worker[Worker and job table]
    Orch[Orchestration and permission checks]
    subgraph L2["2 and 4. Intelligence, agents and skills"]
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
    SOP[Rules, thresholds and autonomy levels]
  end
  subgraph L5["5. Sources of truth"]
    Fib[Fibery: tasks]
    GH[GitHub: approved documents]
    Drive[Drive: working documents]
    Cal[Calendar: commitments]
  end
  Claude[Claude API]
  Human[Named approver]
  subgraph L6["6. Governance and learning"]
    Dash[Chronology, KPIs and dashboard]
  end
  Meet --> Hook
  Chat <--> Hook
  Hook --> Worker --> Orch
  SOP --> Orch
  Orch --> MI & COM & PM & DOC & OBS
  MI --> Claude
  MI & COM & PM & DOC & OBS --> MCP
  MCP --> Fib & GH & Drive & Cal & Chat
  Orch -- approval needed --> Human
  Human -- approve or reject --> Orch
  Orch --> DB
  DB --> OBS
  DB --> Dash
```

Every external connection has a live and a simulated version. See [demonstration modes](../../docs/01-demo-modes.md).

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
| Contextualise | Meeting Intelligence Agent | It links the meeting to the project and people |
| Evaluate | Meeting Intelligence Agent | It finds the retry dependency |
| Decide or approve | Orchestration and a person | Participants accept the meeting. The Technical Lead confirms the extracted items |
| Orchestrate | Orchestration Agent | It orders the steps and checks permissions |
| Act | Communication, Project Management and Documentation Agents | They book the meeting, create the task and open the pull request |
| Verify | Observability Agent and the reviewer | The specification is checked against its criteria |
| Learn | Observability Agent | Latency and problems go to the improvement backlog |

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

This system is an initial implementation of Company Context OS V4. The connections below are design only in this window (Q5).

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

| Connection | What would pass through it |
|---|---|
| Session Intelligence | Meeting reports and decisions |
| Observability | Execution events |
| Feedback | Feedback records |
| Dependency Mapping | Task dependencies and their owners |
| Version and Change Management | Versions of SOPs, skills and prompts |
| CI/CD | Test results before a version is approved |
| SOP-to-Agent workflows | The agents and skills that carry out each SOP |

## Known gaps

- Live meeting moderation has rules but no component, because live audio is out of scope.
- The Learn stage covers recording and proposing in P0. Testing a changed prompt is Scenario D, which is P2.
