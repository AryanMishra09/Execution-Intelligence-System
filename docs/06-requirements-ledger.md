# Requirements Ledger

**How to use this list:** it is the full wording of the brief as a checklist. The boxes are not ticked here. What is built, partly built or open is in the [cross-check](day2/02-module-crosscheck.md), the [submission map](submission-map.md) and [limitations](../limitations.md).

> A checklist of the brief's requirements, with exact lists and counts and section references.
> I use it to cross-check each module. Tier tag: **[P0]** protected · **[P1]** / **[P2]** per §2.4 · **[ALL]**
> a cross-cutting rule that always applies. An item is ticked only when it is built and checked.

---

## Cross-cutting rules

- [ ] **[ALL]** Audit trail for **every** agent action (§1.3, §8.8 Auditability) — `audit_log` is P0, not optional.
- [ ] **[ALL]** Idempotency covers a repeated event never creating a duplicate **task OR document proposal (PR)** (§1.3). Key tasks *and* PRs.
- [ ] **[ALL]** Never send real calendar invites / messages to anyone **outside the test tenant** (§1.4). Governance + limitations.
- [ ] **[ALL]** Canonical files are **never overwritten** — changes only as PRs/Drive revisions (§1.3, §3.6, §7.4).
- [ ] **[ALL]** No secrets in repo / logs / screenshots / demo; `.env` git-ignored; rotate after window (§6, §7.5).
- [ ] **[ALL]** Synthetic data only; invented names (§1.4, §6).
- [ ] **[ALL]** Record **model name + version in every execution event** (§7.3 Claude, §7.4 AI model).
- [ ] **[ALL]** AI structured outputs **validated against a schema** (§7.4).
- [ ] **[ALL]** Correlation IDs across every component (§7.2 row 15, §6.1).
- [ ] **[ALL]** **Always ASK first (never just assume):** scope cuts · anything touching real/production-like data · any change to a canonical document (§5.2).
- [ ] **[ALL]** Every assumption is **written in the question log** (§5.2, §5.3); every Module-1 inventory assumption raised there too (§9.1).
- [ ] **[ALL]** Every incomplete item **and every simulated demo step** → `limitations.md` (§5.5, §10.2).

---

## §3.4 — Synthetic org & planted seed content (scenarios depend on this)

- [ ] **[P0]** Team of 8: PM (approves scope; Interviewer may play) · Technical Lead · Architect · Backend Dev (payments) · Frontend Dev (onboarding) · QA · 2 more devs.
- [ ] **[P0]** Seed GitHub repo (drafts in `sample-project/`) — **onboarding PRD containing an OUTDATED assumption about payment retry behaviour** (Scenario A updates exactly this).
- [ ] **[P0]** Seed — **payment integration technical specification**.
- [ ] **[P0]** Seed — **release approval SOP**.
- [ ] **[P0]** Scenario A transcript: stand-up of **exactly 4** (Tech Lead, Backend, Frontend, QA — not the architect); Backend reports a dependency on a **retry-behaviour decision**; **two people** identify the architect needs a separate discussion.
- [ ] **[P0]** Scenario B transcript: Backend is assigned the spec task, doesn't ack, then reports a dependency on **the architect's sandbox credentials**.

---

## §4 — Timeline deliverables

- [ ] **[P0]** `freeze-day4` **git tag** on the frozen repo at end of Day 4 (§4.1).
- [ ] **[P0]** Checkpoint evidence packaged at end of Days 1–4 (§4.2 exit-evidence rows).
- [ ] **[ALL]** Each checkpoint bring-list (§4.3): outputs due that day · question log w/ outstanding answers · any blocker + **what you're doing instead** · next-day plan.
- [ ] Note: interviewer answers within **2 working hours** — ask early enough that this still unblocks same-day.

---

## §6 — Access checklist: things the brief says to *record*

- [ ] **[P0]** Enable the **Meet REST API**, Calendar API and Drive API, and **create a Chat app**
  in the GCP project. This needs a Workspace account (Q1).
- [ ] **[P0]** "A Meet test meeting with transcript enabled, **or a documented plan** to use
  uploaded synthetic transcripts." The plan must be written down.
- [ ] **[P0]** Task platform: Fibery, **and Zoho Projects if available**. **Record which you can
  use.** Huly is optional.
- [ ] **[P0]** AI access: **record your plan and spend limit**, and Gemini/Grok access "as
  available".
- [ ] **[P1]** Claude Meetings / Duet: only if your plan includes them. **Record which plan you
  tested on**.
- [ ] **[P0]** GitHub repo seeded with the PRD, the SOP and the spec; default branch protected;
  fine-grained token limited to the repo.

## §7.5 / §7.2 — Technical defaults easy to forget

- [ ] **[P0]** Public webhook URL in development via a **tunnel tool, recorded in configuration**.
- [ ] **[P0]** **GitHub Actions runs the test suite** (§7.2 row 18). CI uses its own secret store.
- [ ] **[P0]** Migrations in version control; DB-backed job table with **leases, retries and
  dead-letter status**.
- [ ] **[P0]** At least one E2E test runs **Scenario A from recorded fixtures**.
- [ ] **[ALL]** **One primary Claude model** on production paths; other models only in the P2
  comparison.
- [ ] **[P0]** Language choice recorded in a decision record (§7.2 row 12).

## Points raised as questions

- [ ] Q13 — "All skills exposed through MCP" (P0) vs "≥3 implemented and tested" (P1).
- [ ] Q12 — Spec task owner: Architect (§6.2, §3.4) vs Backend Dev (Scenario B storyline).
- [ ] A22 — Approval latency is named in §2.5 but has no definition in §6.3.
- [ ] Q4 — Hindi-English transcript appears in both P0 and P1.
- [ ] Q11 — §4.1 cuts P1 before P2, while §2.4 calls P2 the stretch tier.
- [ ] Q14 — Documents freeze on Day 4, but baselines come from Day 5 runs.
- [ ] §10.3 has no folder for the **Agent and Skill Engineering SOP** (§8.1). Add
  `sops/agent-skill-engineering/` and record it.

---

## §7 — "Verify before relying on it" (Module 1, record source + date)

- [ ] **[P0]** Meet Media API turn-down **15 Jan 2027**; confirm the **28 Oct 2026** announcement date (brief says it "could not be confirmed").
- [ ] **[P0]** Meet recordings stored in **Drive**, downloaded via Drive API (third-party claim) — verify.
- [ ] **[P0]** Fibery MCP **">50 tools"** (reported) — verify; plus free-tier limits, dependency modelling, webhooks/event triggers, activity history, GitHub+Drive integration.
- [ ] **[P1]** Claude Meetings / Duet **plan eligibility** — sources **conflict** (App. A 5 vs 7; 9–11 vs 12); record what you verified, no paid plan.
- [ ] **[P0]** Chat app event types, space/bot permissions, threading, Workspace plan reqs.
- [ ] **[P0]** GitHub repo structure, branch protection, PR permissions, token scope.
- [ ] Each "Verify" cell in the §7.2 table → one line with **source link + date** in research output.

---

## §7.4 — Integration-specific requirements

- [ ] **[P0]** Google Chat: HTTPS event endpoint + **idempotent event handling** (dedup on event ID — Chat redelivers).
- [ ] **[P0]** Calendar: free/busy for all participants · **proposal message** · event **only after approval** · **silence ≠ consent** · define **timeouts, time zones, cancellation rules** (§2.6).
- [ ] **[P0]** GitHub: proposal = branch + commit + PR **labelled with the meeting reference**; **no merge without human approval**.
- [ ] **[P0]** Task platform: **idempotency key per source decision/action item**.
- [ ] **[ALL]** Don't write a custom connector for a service with a maintained MCP server until you've checked that server, and record why if you do (§7.3, §7.6).

---

## §8.4 — Lifecycle (map each stage to a component in the demo)

The 8 stages — a stage with **no component is a limitation** (§8.4, demo §11.1):
- [ ] **[P0]** Observe
- [ ] **[P0]** Contextualise
- [ ] **[P0]** Evaluate
- [ ] **[P0]** Decide/Approve
- [ ] **[P0]** Orchestrate
- [ ] **[P0]** Act
- [ ] **[P0]** Verify
- [ ] **[P0]** Learn

---

## §8.5 — Authority table (implement in code)

- [ ] **[P0]** Task ownership/status → PM platform (Fibery)
- [ ] **[P0]** Canonical PRDs/SOPs → GitHub
- [ ] **[P0]** Working docs → Google Drive
- [ ] **[P0]** Calendar commitments → Google Calendar
- [ ] **[P0]** Original meeting artefacts → authorised meeting storage
- [ ] **[P0]** Execution events / agent traces → observability DB
- [ ] **[P0]** Approved decisions → decision records linked to canonical docs
- [ ] **[ALL]** Sync **references/metadata**, do **not** copy everything between systems.

---

## §8.6 — The 22 entities (data model, each with ID + relationships)

- [ ] **[P0]** Organisation · [ ] User · [ ] Team · [ ] Meeting · [ ] Conversation · [ ] Communication event · [ ] Transcript · [ ] Transcript report · [ ] Decision · [ ] Requirement · [ ] Task · [ ] Dependency · [ ] Handoff · [ ] Deliverable · [ ] Validation · [ ] Feedback · [ ] SOP · [ ] Skill · [ ] Agent · [ ] Execution instance · [ ] Execution event · [ ] Improvement proposal
- [ ] **[P0]** Query reconstructs the full chain for one task — **backward** (meeting→transcript→report→decision→doc change) and **forward** (handoffs→deliverable→validation).

---

## §8.7 — Autonomy level per action (classify + justify all 13; may add)

Levels: 1 independent · 2 after ack · 3 after approval · 4 recommend-only.
- [ ] **[P0]** Create a draft task
- [ ] **[P0]** Create and assign a task to a named person
- [ ] **[P0]** Send a reminder about an unacknowledged assignment
- [ ] **[P0]** Notify a dependency owner
- [ ] **[P0]** Propose a meeting slot
- [ ] **[P0]** Create a calendar event
- [ ] **[P0]** Open a PR that changes a document
- [ ] **[P0]** Merge a PR  *(→ L3/L4; the demo's permission boundary)*
- [ ] **[P0]** Change a task's scope or deadline
- [ ] **[P0]** Close a task
- [ ] **[P0]** Escalate to a decision-maker
- [ ] **[P0]** Retry a failed transcript-processing job  *(Scenario E)*
- [ ] **[P0]** Delete or redact stored data  *(ties to §8.8 retention)*
- [ ] **[P1]** Added actions of my own (e.g. post a Chat message; promote knowledge proposed→approved).
- [ ] **[ALL]** Demo human approval may be **simulated by a named approver — record it as simulated**.

---

## §8.8 — Governance topics (state a position AND show where enforced)

- [ ] **[P0]** Meeting recording consent  *(process a meeting only where consent recorded — §7.4)*
- [ ] **[P0]** Access to confidential discussions
- [ ] **[P0]** Private conversations  *(§2.3 one-to-one confidentiality — don't broadcast)*
- [ ] **[P0]** Data retention
- [ ] **[P0]** Role-based access
- [ ] **[P0]** Auditability  *(the audit_log)*
- [ ] **[P0]** Sensitive information handling
- [ ] **[P0]** Agent access to organisational documents

---

## §9.1 — Module 1 grids & inventory

- [ ] **[P0]** Communication matrix scored on the **10 criteria**: team convos/threads · AI bots · API/webhook · MCP · meeting/calendar · task mgmt · identity/roles/perms · search/retrieval of history · event automation · self-host/free-tier. (≥ Google Chat, Slack, Mattermost, Huly.)
- [ ] **[P0]** PM matrix scored on the **12 criteria** (tasks · dependencies · custom fields · assignment · dates/estimates · status/automation · comments/activity · API+MCP · webhooks/events · reporting/dashboards · GitHub+Drive integration · free-tier/cost). Start Fibery, compare ≥2. (≥ Fibery, Zoho, Huly.)
- [ ] **[P0]** AI matrix: Claude, Gemini, Grok — **separate model intelligence from platform capability** (§1.2, the assistant-vs-execution-intelligence thesis §3.3).
- [ ] **[P0]** **Integration inventory (§1.4)** with every line tagged **verified** or **assumed**; assumptions → question log. Covers: Meet/recording workflows · Drive doc structures · GitHub structure/conventions · existing PRDs/SOPs/specs · **Zoho task/sprint structure** · comms channels · delegation/reporting practices · ownership/approval mechanisms.
- [ ] **[P0]** Decision record **per §7.2 layer** (18 layers) using the §7.7 template.
- [ ] **[P0]** Cost table with free-tier limits.

---

## §9.2 — Communication SOP

- [ ] **[P0]** ≥6 taxonomy types w/ contracts (delegation, handoff, clarification, escalation, reporting, approval). Full set = 14.
- [ ] **[P0]** **Document ≥1 additional communication type** beyond the 14, with why (§2.1).
- [ ] **[P0]** Communication contract template = **13 elements** (§2.2).
- [ ] **[P0]** Handoff worked example = **8 fields** + **receiver must explicitly accept or state what's missing; unaccepted handoff = latency event**.
- [ ] **[P0]** 2 meeting protocols (stand-up, technical discussion); full set = **8** (§2.3).
- [ ] **[P1]** 13 moderation capabilities + 4 reference behaviours (stand-up/design/webinar/incident); **explicit intervention rules; must not interrupt indiscriminately** (§2.4).
- [ ] **[P0]** Ack + handoff latency thresholds **by priority**; escalation matrix **≥3 levels**.
- [ ] **[P0]** Scheduling workflow as a written **10-step flow** (§2.6) incl. approval + timeout + time-zone + cancellation rules.
- [ ] **[ALL]** 7 latency kinds named (response, decision, handoff, execution, validation, approval, scheduling). Definitions are in §6.3, **except approval latency, which §6.3 doesn't define (A22)**.

---

## §9.3 — Meeting Intelligence

- [ ] **[P0]** State chosen ingestion architecture among the **4** (live-join · add-on · **post-meeting processor (chosen)** · native) and why (§3.1).
- [ ] **[P0]** Transcript-report skill removes fillers/repetition but **keeps disagreements, qualifications, dependencies, position changes** (§3.3).
- [ ] **[P0]** Report output has **all 12 sections** (metadata · objective · exec summary · discussion topics · key observations · decisions · action items · dependencies · unresolved questions · risks · follow-up meetings · documentation impact).
- [ ] **[P0]** Every decision + action **traceable to transcript + speaker + timestamp**.
- [ ] **[P0]** Run **all 7 transcript types**; score ≥ (factual fidelity, action extraction, attribution, ambiguity handling, traceability). Full set = **10 parameters**.
- [ ] **[P0]** Versioned prompt + test dataset + eval results + **record of improvements between versions**, committed to `prompts/evaluation/`.
- [ ] **[P0]** §3.5 extraction **routes each item to the right destination** (PRD / architecture doc / SOP change / new SOP / task / comms policy / new skill) — not all into one doc.
- [ ] **[P0]** Three knowledge states: **proposed → reviewed → approved** (§3.6).
- [ ] **[P1]** Multilingual (Hindi-English code-switching) transcript + eval notes (§3.2).

---

## §9.4 — Project Management SOP

- [ ] **[P0]** **13-step task lifecycle** incl. the 2 decision diamonds (blocker? / accepted?).
- [ ] **[P0]** **22-field task schema** (full list) + **mandatory-field subset per category (≥2 categories); not every field mandatory**.
- [ ] **[P0]** Reporting standard: the **8-point meaningful update** + reject inadequate updates ("in progress", "almost complete"…) + **detect repeated no-new-info updates**.
- [ ] **[P0]** Delegation/handoff **11 rules** (§4.4); **"assignee marking complete ≠ complete"** (needs work product + validation).
- [ ] **[P0]** **Three causes of delay reported as three conditions**: execution (assignee) · dependency (other) · scope-change.
- [ ] **[P0]** Task links to PRD/SOP/spec/GitHub issue+PR/meeting report/research/deliverable/validation; reverse: a GitHub/Drive change can flag a ticket needing update (§4.6).
- [ ] **[P0]** Idempotency key + dependency link + meeting reference on the created task; overdue + missing-ack checks running.

---

## §9.5 — Agents, skills, integrations

- [ ] **[P0]** ≥4 agent roles (Meeting Intelligence, Communication, Project Management,
  Observability; may be combined) **plus an Orchestration function** that owns sequencing and
  permissions.
- [ ] **[P0]** **Skills used in the demo** specified to all **11 elements**: purpose · inputs ·
  output schema · execution instructions · required context · tool dependencies · decision rules
  · error handling · validation criteria · human-approval requirements · test cases.
- [ ] **[P1]** ≥10 of the 18 skills to the 11-element standard; ≥3 implemented and tested.
  **[P2]** All 18.
- [ ] **[P0]** Skills exposed through **MCP**, with a **tool registry** recording scope and owner
  (see Q13).
- [ ] **[ALL]** Skills are version-controlled and reusable across agents.
- [ ] **[P0]** Integrations **run against the test tenant**, not just configured in an AI
  interface (§5.4).
- [ ] **[P0]** The code demonstrates all **14 coding capabilities** (§5.5):
  - API authentication and authorisation
  - OAuth and token management
  - webhook and event processing
  - MCP server/client
  - structured extraction
  - database design
  - persistent execution state
  - asynchronous processing
  - error handling and retry
  - idempotency
  - logging and audit
  - unit and integration tests
  - permission enforcement
  - **rate-limit handling**
- [ ] **[P0]** Entity model implemented with identifiers, plus a query that reconstructs one
  task's chain.
- [ ] **[P0]** **Authority table implemented in code**: read and write the authoritative system;
  sync references, not copies.
- The 18 skills, each with its folder, are tracked in [`../skills/README.md`](../skills/README.md).

---

## §9.6 — Observability

- [ ] **[P0]** **17 named execution events** implemented (meeting completed → task closed, full list in §6.1).
- [ ] **[P0]** **13 fields per event** (event ID · execution ID · type · timestamp · actor · stakeholder · source system · related task/meeting · prev state · new state · evidence · correlation ID · status/error).
- [ ] **[P0]** Chronology report for one task, **generated from events** (like the §6.2 reference trace).
- [ ] **[P0]** 9 latency metrics defined (§6.3); **thresholds differ by priority/type/context — never one threshold for all**.
- [ ] **[P0]** Anomaly detection **separates genuine anomaly from expected delay** (3-days-awaiting-dependency = normal; 3-days-no-work-product = investigate).
- [ ] **[P1]** "Execution cycles longer than comparable historical tasks" — needs a (synthetic) historical baseline.
- [ ] **[P0]** Intervention matrix **written in full (8 rows)**; **acknowledgement row implemented**.
- [ ] **[P1]** Dashboard ≥3 of 5 views; full = 5, each drills down to source events.

---

## §9.7 — Feedback

- [ ] **[P0]** **14-field feedback record** (verbatim) used ≥1 on a real observation.
- [ ] **[P0]** Demonstrate **specific (high-info) feedback capture**, not generic (§7.2 contrast).
- [ ] **[P0]** Improvement lifecycle steps **1–6 at least on paper**; full = **11 steps**.
- [ ] **[P0]** Improvement backlog tagged with the **4 levels** (execution · skill · SOP · architecture) + reason each.

---

## §9.8 — Governance & versioning

- [ ] **[P0]** Classify each of the **8 SOPs** as foundational / derived / reusable + reason.
- [ ] **[P0]** **16-item SOP spec** for Communication + PM SOPs.
- [ ] **[P0]** Versioning: every SOP/skill/prompt versioned; **agent run records which skill+prompt version it used** (→ in the event payload; demo req #7).
- [ ] **[P0]** Change-management workflow drawn as a flow; GitHub conventions (tags, PR approval, version fields).

---

## §9.9 — Scenarios (follow the numbered steps exactly)

- [ ] **[P0]** Scenario A — all **20 steps** (stand-up → … → execution trace retained).
- [ ] **[P0]** Scenario B — all **10 steps** (assign → no-ack → detect → remind → dependency → notify → resolve → resume → latency recorded).
- [ ] **[P0]** Scenario E — all **10 steps**; **step 7 = no duplicate tasks on reprocess** (the idempotency proof).
- [ ] **[P1]** Scenario C — 9 steps, with a **real merged PR**.
- [ ] **[P2]** Scenario D — 10 steps, before/after prompt test.
- [ ] **[ALL]** Simulation rule: state what's simulated; **never present simulated as live; never hide a failure**.

---

## §10 — Submission & tests

- [ ] **[P0]** Test suite (§10.4): unit covers **idempotency keys, latency calcs, intervention rules, permission checks, event-schema validation**; integration per integration w/ auth + rate-limit + retry; **E2E for A/B/E runnable from recorded fixtures**.
- [ ] **[P0]** **Report pass/fail counts; explain every failure.** "No failures + no evidence of what it tests" = insufficient.
- [ ] **[P0]** KPI definitions for **every row** (§10.1) w/ formula/source/frequency/owner/target-method; baselines for ≥ (ack latency, extraction accuracy, failure-detect time), **stated as synthetic**.
- [ ] **[P0]** **Written answers to all 10 impact questions** w/ evidence; **#10 ("agents creating more work?") answered directly**.
- [ ] **[P0]** Map the **18 submission items** (§10.2) → done / partial(→limitations) / deferred.

---

## §11 — Demo live-run checklist (the 8 required shows)

- [ ] **[P0]** 1. Every integration connected + working (Chat, Calendar, Drive, GitHub, task platform, AI, MCP) — a simulated integration is labelled as simulated and does not satisfy this item (Q1).
- [ ] **[P0]** 2. One task traced backward + forward through the entity chain.
- [ ] **[P0]** 3. Latency event detected + acted on (Scenario B).
- [ ] **[P0]** 4. Failure injected, detected, recovered (Scenario E) — **no duplicate task**.
- [ ] **[P0]** 5. A doc change as a PR the agent **cannot merge**.
- [ ] **[P0]** 6. A "recommend-only" action **queued for approval, not executed**.
- [ ] **[P0]** 7. Skill + prompt **versions shown in an agent-run trace**.
- [ ] **[P0]** 8. What didn't work · where automation is inappropriate · where humans are needed.
- [ ] **[ALL]** Runs from the repo with **one documented command**; slides alone ≠ a demo; any non-live step marked as recorded.
