# Risk Register

Each risk has a prepared response.

| # | Risk | Likelihood | Impact | Fallback (pre-decided) |
|---|---|---|---|---|
| R1 | **Meet transcript retrieval** needs a real Workspace tenant with admin + consent settings. | High | High | Use **uploaded synthetic transcripts** from day one (SQ-5 default). Architecture = post-meeting processor, so the transcript *source* is abstracted behind an interface. Log in `limitations.md`. |
| R2 | **Google Chat bot** needs a tenant to publish/invite. | High | Medium | Run Chat in simulated mode behind the same interface and switch to live when a tenant is available. Simulated Chat does not meet the P0 requirement for a live integration, so I would agree the change first (Q1). |
| R3 | **Fibery API/MCP** doesn't cover dependencies / custom fields / activity as expected. | Medium | High | **Spike it Day 2, not Day 4.** If a gap appears: model the missing relationship in our own database and sync a reference to Fibery (authority table allows reference-sync). Worst case, decision-record a switch to Zoho. |
| R4 | **Time** — 5 days is less than the scope. | High | High | Drop P1 first, then P2 (Section 4.1 of the brief). Keep every P0 item at its stated minimum. Keep the main path runnable from Day 3. |
| R5 | **MCP wiring** (server/client, auth model, which connectors to build) eats more time than expected. | Medium | High | Start with the simplest possible MCP server exposing 2–3 skills Day 4 morning; expand only after A runs. Use official SDK. |
| R6 | **OAuth / token scopes** (Google, GitHub) block an integration. | Medium | Medium | Fine-grained GitHub token scoped to the one repo (Day 1). Google: minimal scopes, personal GCP project, test users added early. Verify scopes Day 2 spike. |
| R7 | **Prompt quality** — extraction misses decisions/actions on the harder transcripts. | Medium | Medium | Keep transcripts short + structured. Version the prompt; record scores and improvements between versions, including failures. |
| R8 | **Over-documentation** — spending Day 3/4 on SOPs instead of the running spine. | Medium | High | Hard rule: no SOP past its P0 core until A/B/E run. The brief excludes documents that no run uses (§7.6). |
| R9 | **Secrets leak** into repo/logs/demo. | Low | High | `.env` git-ignored from commit 1; `.env.example` has names and defaults that are not secret; scrub logs; rotate keys after window. Checklist item before every push. |
| R10 | **Demo fails live.** | Medium | Medium | Everything re-runnable from recorded fixtures (end-to-end tests). If a live step fails, show the failure trace + explain. The affected scenario can then be restarted in simulated mode, clearly labelled. |
| R11 | **Scope creep from Company Context OS V4.** | Low | Medium | Design-level only (SQ-9 default). Show as connection points on the diagram. Build nothing. |
| R12 | **Evaluation bias.** Transcripts and expected results were both drafted with AI help. | Medium | Medium | A person reviews every expected result before the Day 3 evaluation. |
| R13 | **A Workspace trial becomes a paid plan** after 14 days. | Medium | Low | Start it only with the Interviewer's agreement and set a cancellation reminder. |
| R14 | **Docker** does not start or build on the demonstration computer. | Low | High | Build the images before the freeze and test from a clean copy on the same computer. |

## Highest priorities
1. **Idempotency** — a repeated event never double-creates. (Scenario E)
2. **Permission boundary** — the agent cannot merge the PR / change approved scope.
3. **Events for A/B/E** — the chronology + latency detection come from real events.
