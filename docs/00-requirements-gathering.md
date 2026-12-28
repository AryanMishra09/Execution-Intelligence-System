# Execution Intelligence System: Requirements, Clarifying Questions and Assumptions

**Prepared by:** Aryan
**Date:** 23 December 2026
**Reference:** Interview Assignment Scope and Build Brief, v2.0

Before I start building, I want to check that I have understood the problem, ask what I need to know, and be open about what I am assuming.

- **Section 1** is my understanding of the assignment.
- **Section 2** has my questions. The first three affect how I start, so I would appreciate those answers first.
- **Section 3** lists my assumptions and what would change if one is wrong.
- **Section 4** covers what I will do next.

Each question includes the default I will work with until I hear from you. Where the default is fine, "agree" is enough.

---

## 1. My understanding

**The problem.** Conversations, decisions, documents and tasks sit in separate systems, and people carry information between them. Decisions get lost, handoffs stall, documents go out of date, and delays surface only when someone asks.

**What the system should do.** It should turn a meeting into decisions and accountable tasks, keep documents consistent with those decisions, and notice when work is slowing before anyone reports it. Summaries and reminders alone would make it a meeting assistant, which is not the goal.

**How I plan to approach it.**

- I will build one working path from end to end first: Scenarios A, B and E, started with one command. I will add depth after that path runs.
- I will process transcripts after the meeting. I will not build a bot that joins live calls.
- I will treat the SOPs, governance rules and KPIs as part of the product, because they define what the agents may do and how we know the system helps.
- Agents will propose document changes as pull requests. A person approves and merges them.

**How I plan to demonstrate it.** Each external integration will have two modes behind the same interface: **live**, using the real service, and **simulated**, using prepared synthetic data. The active mode will be visible on screen and recorded in the execution trace. This lets me show the real integrations and also re-run any scenario reliably. A simulated step will never be presented as live.

**How I am treating prioritisation.** I read this assignment as larger than five days on purpose, and I take that as a test of prioritisation as much as of building. The brief already sets the P0, P1 and P2 tiers and names the scenarios to protect, so I am not asking you to prioritise again. I have taken that prioritisation as given and planned around it: a working P0 core first (Scenarios A, B and E, with the SOPs, governance and KPIs that surround them), then P1 and P2 only if the core is secure. Where the brief left the order of cutting unclear, I have made a call and recorded it (Q9), rather than leaving it open. So the questions below are not about *what* to prioritise; that is decided. If you would rather weight something differently — for example, treat depth in one module as more valuable than breadth across several, or protect a P1 item you care about — tell me and I will fold it into the plan. Otherwise I proceed on the tiers as written.

---

## 2. Clarifying questions

### 2.1 Needed before I start

**Q1. Can you provide a Google Workspace test tenant?**
The brief's default (SQ-3) is a sandbox provided by you, so I would like to confirm whether one is ready and who administers it. Google requires a Workspace account to build a Chat app, so I cannot use a personal Gmail account. Live Google Chat is a P0 item, and Meet transcripts also depend on the Workspace edition. I would need:

- Chat, Meet, Calendar and Drive, on an edition that supports Meet transcripts (Business Standard or higher)
- eight test users, or permission to create them
- permission to configure a Chat app and approve its access

*Default:* I build both modes and run Chat and Meet as simulated until a tenant is available. If Chat cannot run live, I will ask you to agree that as a change to P0 scope.

**Q2. Who reviews and approves, and can the repository be public?**
I understand you are the default approver for pull requests and SOP changes. If so, please share your GitHub username so I can give you access. I also need to choose the repository's visibility, because GitHub's free plan offers branch protection only on public repositories.
*Default:* you are the approver. The repository stays private until you confirm, and the system itself will block agents from merging.

**Q3. Is the Hindi-English transcript P0 or P1?**
P0 asks for all seven transcript types, and one of them is Hindi-English. P1 lists a Hindi-English transcript separately.
*Default:* P0 includes one Hindi-English transcript, scored like the other six. Detailed evaluation notes and fully Hindi conversations are P1.

### 2.2 Context and success criteria

**Q4. What exists of Company Context OS V4 today?**
The brief describes this system as an initial implementation of it. Which parts, naming rules or data structures already exist that I should follow, and who would use this system first?
*Default:* I treat this system as its first implementation. I show the connections named in Section 8.1 on the architecture diagram, as design only.

**Q5. Which problem costs the team most today?**
For example: lost decisions, slow acknowledgements and handoffs, manual follow-ups, or outdated documents. This tells me where to go deeper once the core works.
*Default:* slow acknowledgements and lost decisions, because Scenarios A and B test them directly.

**Q6. Does the team use Zoho Projects now?**
The brief calls it part of the existing environment, but also says no real organisation is provided. If the team relies on it, the cost of moving to another tool matters in my recommendation.
*Default:* Fibery is the system of record, compared with Zoho Projects and Huly.

**Q7. How will you judge the result?**
How do you weigh the working system, the documentation and the reasoning behind my decisions? What would make this a clear success for you?
*Default:* a reliable P0 system comes first, followed by clear reasoning and then breadth.

**Q8. Should governance follow a specific regulation or company policy?**
This affects recording consent, retention and access. India's Digital Personal Data Protection Act is one possibility.
*Default:* explicit consent, minimum necessary data, role-based access and fixed retention periods.

### 2.3 Points in the brief I would like to confirm

**Q9. What should I cut first if time runs short?**
Section 4.1 says to cut P1 and then P2, while Section 2.4 describes P2 as the stretch tier.
*Default:* I work in the order P0, P1, P2, so P2 is dropped first. P0 stays protected. *(Changed later: Section 4.1 is explicit, so P1 would be cut first. Nothing had to be cut.)*

**Q10. Who owns the specification task?**
The role list gives technical specifications to the Architect, and the sample trace asks the Architect for one. Scenario B assigns the specification task to the Backend Developer.
*Default:* the Backend Developer drafts the update, and the Architect owns the document and reviews the draft. Scenarios A and B then use the same task.

**Q11. Which skills must be available through MCP?**
P0 says all skills. P1 asks for at least three of the 18 to be implemented.
*Default:* every implemented skill is available through MCP. The others are listed in the registry as not implemented.

### 2.4 Rules I need to set

**Q12. Are these response-time thresholds reasonable?**
The brief asks for thresholds by priority but gives no values. I propose:

| Waiting for | Critical | Normal | Low |
|---|---|---|---|
| Task acknowledgement | 30 minutes | 4 hours | 1 working day |
| Handoff acceptance | 2 hours | 1 working day | 3 working days |
| Response to a question | 1 hour | 4 hours | 1 working day |
| Decision | 4 hours | 1 working day | 3 working days |

*Default:* I use these as configurable starting values, counted in working hours. Communication type and context, such as an incident, can override them.

**Q13. Can I shorten the thresholds during the demonstration?**
A 30-minute threshold cannot pass within a 25-minute live run.
*Default:* I use a demonstration clock, for example 30 minutes shown as 60 seconds. The scale is visible on screen and recorded in the trace.

**Q14. Who can turn a proposal into approved knowledge?**
The brief separates proposed, reviewed and approved knowledge but does not name who moves it between those states.
*Default:* agents can only propose. The document owner reviews: the Architect for specifications and the Product Manager for PRDs. The named approver from Q2 gives final approval.

**Q15. Are these escalation and scheduling rules acceptable?**

- *Escalation:* reminder to the task owner, then the Technical Lead, then the Product Manager. A pending decision goes to its decision-maker.
- *Scheduling:* working hours are 10:00 to 19:00 IST. Required participants have two working hours to accept or suggest another time. The meeting is booked only after all of them accept. No reply means no booking, and the organiser is told. The organiser can cancel, and a required participant can ask to reschedule.

*Default:* I use these rules.

**Q16. Would you like to approve actions live during the demonstration?**
For example, you could approve the pull request or release an action that is waiting for approval.
*Default:* I prepare a live approval step, with a simulated approver as a clearly labelled backup.

**Q17. How long should data be kept?**
*Default:* raw transcripts for 90 days, execution events for one year, and reports and decisions for the life of the project. Deletion needs explicit approval.

### 2.5 Tools

**Q18. Which open-source Slack alternative beginning with "B" did you have in mind?**
*Default:* I do not assume it is Berty, and I record my reasoning.

**Q19. Can you provide a Claude API key, or a budget for one?**
The main workflow uses Claude. The Claude API has no free tier, and the brief rules out buying paid plans, so I would rather not use my own money without checking. If you can provide a key or a small budget, I will use Claude as the brief intends. If not, I will use a free alternative, most likely Gemini, which has a free tier, and record that this was a cost decision rather than a quality one.
*Default:* I use the free tier of an alternative model until a Claude key or budget is provided, and keep the model behind one interface so it can be swapped.

**Q20. Can you provide access to Gemini in Workspace or to Grok?**
*Default:* I evaluate them from public information and mark those findings as not tested. If I get access, I compare them on the same synthetic transcript.

---

## 3. Assumptions

I will work on these unless you tell me otherwise.

### 3.1 Scope and delivery

| # | Assumption | Based on | If this is wrong |
|---|---|---|---|
| A1 | The window is five working days, with a 45-minute demonstration on Day 5. | SQ-1, Section 4.1 | I re-plan the milestones. |
| A2 | Scenarios A, B and E are P0, C is P1 and D is P2. | Section 2.4, SQ-10, SQ-15 | I change the build order. |
| A2a | Prioritisation is mine to own, using the tiers in the brief. I build the P0 core first and move to P1 and P2 only if it is secure, cutting P2 before P1. I am not asking you to re-prioritise, but I will adjust the weighting if you want something valued differently. | Section 2.4, Section 5.2, Q9 | I re-plan around the weighting you give. |
| A3 | This system is an initial implementation of Company Context OS V4. Its connections to the wider system are shown on the architecture diagram as design only. | SQ-9, Section 8.1 | I agree which connection to build and what to drop. |
| A4 | "CLCI/CD" means CI/CD. | SQ-12 | I revise the improvement framework. |
| A5 | The Agent and Skill Engineering SOP needs its own folder, because the suggested repository structure has none. | Sections 9.8 and 10.3 | I move the document. |

### 3.2 Data and simulation

| # | Assumption | Based on | If this is wrong |
|---|---|---|---|
| A6 | All data is synthetic. I use the eight-person team and "Customer Onboarding" project in the brief, with invented names. I have drafted eight scripted transcripts and three project documents. | SQ-5, SQ-14 | I replace the sample data. Real data would need a separate agreement. |
| A7 | Scripted meetings are acceptable if they are clearly labelled. | Section 9.9 | I arrange a live test meeting. |
| A8 | Every integration supports live and simulated modes. Simulated results are not reported as evidence that a live integration works. | Sections 9.9 and 11.3 | I remove the simulated option from the demonstration and keep it for testing. |
| A9 | Synthetic transcripts carry a consent flag, and the system does not process a meeting without one. | Section 7.4 | I connect the check to the real consent process. |
| A10 | Invitations and messages go only to test users. | Section 1.4 | No change without your agreement. |

### 3.3 Technology

| # | Assumption | Based on | If this is wrong |
|---|---|---|---|
| A11 | I use TypeScript on Node.js and PostgreSQL. The service and database run in Docker containers and start with one command. PostgreSQL replaces the development default, SQLite, so that one database is used throughout. | SQ-6, Section 7.5 | I revise the decision record before building. |
| A12 | Fibery holds task records. GitHub holds approved documents, and Drive holds working documents. | SQ-2, Section 8.5 | I change the task integration. This is costly after Day 2. |
| A13 | I use maintained MCP servers where they cover the need, and record why whenever I write a connector. | Sections 7.3 and 7.6 | I replace the affected connector. |
| A14 | The main workflow uses one model behind a single interface. I use a free-tier model until a Claude API key or budget is provided (Q19), because the brief rules out paid plans. | Section 7.5, Q19 | I switch the model behind the interface. |
| A15 | Claude Meetings and Claude Duet are assessed from public information. | SQ-13 | I test them if you provide access. |
| A16 | I use an AI assistant, Claude Code, during the assignment. The execution journal records how. | SQ-11 | I follow the limits you set. |

### 3.4 Agents and governance

| # | Assumption | Based on | If this is wrong |
|---|---|---|---|
| A17 | Six agents are enough: Meeting Intelligence, Communication, Project Management, Documentation, Observability and Orchestration. Scheduling, feedback and research become skills. | Section 8.9 | I split an agent where permissions differ. |
| A18 | Agents never merge pull requests. In Scenario C, a person merges. | Sections 1.4 and 11.2 | No change without your agreement. |
| A19 | The same action item never creates a second task or pull request, even if a transcript is processed twice. | Sections 1.3 and 9.9 | I adjust the rule for identifying duplicates. |
| A20 | Every agent action is logged with the model, skill and prompt versions used. | Sections 1.3, 7.3 and 9.8 | I adjust the event record. |
| A21 | The first two task categories are engineering tasks and documentation tasks. | Section 9.4 | I change the mandatory fields. |
| A22 | Approval latency runs from the request to a recorded approval or rejection. The brief names this measure but does not define it. | Sections 9.2 and 9.6 | I update the metric. |
| A23 | KPI baselines come from synthetic runs, so they show how the system behaves, not business impact. | Section 9.10 | I would need real usage data. |

---

## 4. Next steps

1. While I wait for answers, I will set up the accounts I can create myself and complete the technology assessment. I have already drafted the assessment from public documentation, and will test the main points once access is ready.
2. I will review the expected results for the sample transcripts, because they are the reference for the Day 3 evaluation. I can share the sample set if you would like to see it.
3. I will not start building the integrations before the Day 1 checkpoint. *(Changed later: no checkpoint was scheduled, so I started without it. See D-11 in the [Day 2 decisions](day2/01-decisions.md).)*
4. I will record each answer in the question log, with its date and what changed as a result.
5. I will raise anything still open at the Day 1 checkpoint.

If it is easier to go through this on a call, I am happy to do that.
