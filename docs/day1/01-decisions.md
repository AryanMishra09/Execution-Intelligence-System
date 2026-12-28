# Decisions

Each decision has the choice, the alternatives, the reason, and its technical and product trade-offs.

## D-01: One working path before depth

- **Choice:** build Scenarios A, B and E end to end first, with the SOPs, governance and KPIs they use.
- **Alternatives:** broad coverage of all modules, or code with little documentation.
- **Reason:** the scope is larger than five days, and the brief protects these scenarios.
- **Technical trade-off:** less depth in each module.
- **Product trade-off:** some useful features wait, but the main outcome can be shown and measured.
- **Cost to change:** high after Day 2.
- **In one line:** I protected the smallest version that proves the whole idea.

## D-02: Fibery as the system of record

- **Choice:** Fibery, compared with Zoho Projects and Huly.
- **Reason:** it is the default in the brief (SQ-2), has flexible relations and offers a remote MCP server on every plan.
- **Technical trade-off:** the free plan allows 10 databases, so it holds task records only. API and webhook access on that plan is still to be tested.
- **Product trade-off:** if the team already uses Zoho Projects, moving has an adoption cost (Q6).
- **Cost to change:** high after Day 2. I will confirm this at the Day 1 checkpoint.
- **In one line:** Fibery fits the data model, but the choice depends on a Day 2 test and on what the team uses today.

## D-03: Live and simulated modes for each integration

- **Choice:** both modes use the same interface, and the mode is a visible setting. See [demonstration modes](../01-demo-modes.md).
- **Alternatives:** live only, or simulated only.
- **Reason:** live runs show that the integrations work. Simulated runs are repeatable and do not depend on access I am waiting for.
- **Technical trade-off:** each integration needs two versions and a shared test.
- **Product trade-off:** more work, but lower demonstration risk. Labels are needed so nobody mistakes one mode for the other.
- **Cost to change:** low.
- **In one line:** the logic is the same in both modes, and the trace always shows which one ran.

## D-04: Six agents

- **Choice:** the consolidation in Section 8.9.
- **Alternatives:** all nine reference agents, or one general agent.
- **Reason:** separate agents make sense where write permissions differ.
- **Technical trade-off:** some agents have more skills to manage.
- **Product trade-off:** permissions are easier to explain and review.
- **Cost to change:** medium.
- **In one line:** permissions decide the agent boundaries.

## D-05: Ask early, with a default for every question

- **Choice:** one document with 20 questions and the assumptions I am working on, each with a default or a consequence.
- **Alternatives:** a few access questions only, or repeating every clarification in the brief.
- **Reason:** some points change the build, such as Workspace access and task ownership. The defaults let work continue.
- **Technical trade-off:** a late answer can still cause rework.
- **Product trade-off:** the document takes longer to read, so the three urgent questions come first.
- **In one line:** I asked what I needed and was never blocked by waiting.

## D-06: Backend Developer drafts the specification, Architect owns it

- **Choice:** Karan drafts the retry section, and Ananya owns the document and reviews the draft (Q10).
- **Alternatives:** the Architect writes it, or the two scenarios use different tasks.
- **Reason:** the brief names both roles. This reading fits both and gives the task a separate reviewer.
- **Technical trade-off:** the task needs separate owner and reviewer fields.
- **Product trade-off:** two people are involved, but responsibility is clear.
- **Cost to change:** low until Day 3.
- **In one line:** one task links both scenarios without the author approving their own work.

## D-07: Drop P2 before P1

- **Choice:** if time runs short, P2 goes first, then P1. P0 stays (Q9).
- **Alternative:** the order in Section 4.1, which cuts P1 first.
- **Reason:** Section 2.4 describes P2 as the stretch tier.
- **Technical trade-off:** none of note.
- **Product trade-off:** later-stage ideas such as prompt improvement may not be shown.
- **Cost to change:** low.
- **Changed on 27 December 2026:** Section 4.1 of the brief is explicit and cuts P1 first, so it replaces this choice. Nothing had to be cut, so the work did not change.
- **In one line:** I keep the higher-priority work and record every cut.

## D-08: Store the first extraction and reuse it

- **Choice:** the first accepted extraction is stored with a hash of the transcript. A repeated delivery reuses it.
- **Alternative:** run the model again and compare the new items with existing tasks.
- **Reason:** a model can word or order items differently on a second run, which would change the duplicate-protection key.
- **Technical trade-off:** a corrected transcript has a different hash, so it needs a review step before it changes existing tasks.
- **Product trade-off:** people never see duplicate tasks, but corrections are not automatic.
- **Cost to change:** medium.
- **In one line:** duplicate protection does not depend on the model giving the same answer twice.

## D-09: The Technical Lead confirms extracted items before assignment

- **Choice:** the agent drafts tasks on its own, but assigns them only after the Technical Lead confirms.
- **Alternatives:** assign automatically, or ask for approval at every step.
- **Reason:** the brief says an agent must not treat its own summary as an authoritative decision.
- **Technical trade-off:** the flow waits for a person, so the wait is measured as approval latency.
- **Product trade-off:** one extra click for the lead, in exchange for fewer wrong assignments.
- **Cost to change:** low. It is one level in the governance table.
- **In one line:** one confirmation prevents an extraction error from becoming someone's work.

## D-10: PostgreSQL and Docker from the start

- **Choice:** PostgreSQL in a container, with the service in a second container. pgvector is added only if text search is not enough.
- **Alternatives:** SQLite for development, or running everything directly on the computer.
- **Reason:** one database is used throughout, and one command starts the same setup on any computer.
- **Technical trade-off:** Docker must be running, and the setup takes a few more hours than SQLite.
- **Product trade-off:** the demonstration is easier to repeat, but less time remains for features.
- **Cost to change:** medium after Day 2.
- **In one line:** I test on the same database and setup that I demonstrate.
