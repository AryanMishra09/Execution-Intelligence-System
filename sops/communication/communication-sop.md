# Communication SOP

| Field | Value |
|---|---|
| ID and version | SOP-COM-001, 0.1.0 |
| Status | Draft, awaiting approval |
| Owner | Product Manager |

## Specification

| # | Item | Content |
|---|---|---|
| 1 | Purpose | Give every work conversation a clear reason, an expected outcome and a next owner |
| 2 | Scope | Chat, meetings and requests about project work. Personal conversations are excluded |
| 3 | Inputs | Messages, transcripts, calendars, task events |
| 4 | Outputs | Answered requests, accepted handoffs, meetings, reminders and escalations |
| 5 | Triggers | A new request, a missed threshold or a follow-up found in a meeting |
| 6 | Dependencies | Project Management and Observability SOPs, governance model |
| 7 | Stakeholders | All eight team members |
| 8 | Decision rights | The Product Manager approves this SOP. Meeting participants accept or reject proposed times |
| 9 | Human responsibilities | Acknowledge, answer, accept or reject, and state blockers |
| 10 | Agent responsibilities | Identify the type of interaction, track the response, remind and escalate |
| 11 | Tools | Google Chat, Google Calendar, Fibery, service database |
| 12 | Validation | Each tracked interaction has an owner, a due time and a recorded outcome |
| 13 | Metrics | Acknowledgement, response, handoff and scheduling latency, and unresolved requests |
| 14 | Failure conditions | No reply, wrong recipient, duplicate message or private content in a shared space |
| 15 | Escalation | See the escalation matrix below |
| 16 | Improvement | Repeated delays and corrections go to the improvement backlog |

## Interaction types and contracts

These rules apply to every type:

- The initiator states why the interaction is happening and gives the needed information.
- The work is asynchronous unless a meeting is needed for a decision or an unresolved disagreement.
- Response times come from the [threshold table](../../observability/metrics/latency-and-interventions.md).
- If no response arrives, the system sends one reminder and then follows the escalation matrix.

| Type | Initiator → responder | Information needed | Successful when | Creates | Next action |
|---|---|---|---|---|---|
| Delegation | Lead → task owner | Outcome, scope, due date, criteria | The owner accepts | Task | Task owner |
| Handoff | Current → new owner | The eight handoff items below | The receiver accepts or lists what is missing | Handoff record | Receiver |
| Clarification | Anyone → person who knows | The question and what it blocks | The answer is explicit | Dependency, if work is blocked | Responder |
| Escalation | System or person → next level | Problem, impact, delay and steps taken | The problem has an owner and a date | Escalation record | Person at that level |
| Reporting | Task owner → lead | The eight-point update | Evidence supports the progress | Task update | Task owner |
| Approval | Agent or person → named approver | Change, reason, evidence and risk | Approved or rejected in writing. This is a formal decision | Approval record | Approver |
| Decision-making | Decision owner → participants | Options, effects and deadline | One option is chosen, with a reason. This is a formal decision | Decision record | Decision owner |
| Commitment confirmation (added) | System → person who spoke | The quoted words, and the missing owner or date | The commitment becomes firm or is dropped | Task, if firm | Person who spoke |

**Why I added commitment confirmation:** people say "I might look at it" in meetings. This is neither a delegation nor a clarification. If the system creates a task from it, it invents a promise. If it ignores it, the work is lost.

### Worked contract: assigning the payment specification

| Element | Value |
|---|---|
| Initiated by | Project Management Agent, for Rohan Desai |
| Expected to respond | Karan Malhotra |
| Reason | The payment specification has no retry rules |
| Intended outcome | Karan accepts the task |
| Information provided | Decisions from MTG-002, five acceptance criteria and the due date |
| Response time | 30 minutes, because the task is critical |
| Form | Asynchronous |
| Needs a meeting | No |
| Needs a formal decision | No |
| Creates a task or dependency | Task |
| Next action | Karan |
| Complete when | Karan acknowledges ownership |
| If there is no response | Reminder at 30 minutes, then Rohan |

## Handoffs

A handoff contains:

1. What has been done
2. Which requirements are met
3. What is not complete
4. Links to pull requests and documents
5. Known issues and dependencies
6. Test evidence
7. What the receiver should do
8. Acceptance criteria

The receiver accepts or says what is missing. Until then, the sender remains the owner. A handoff that is not accepted in time is a latency event.

## Meeting protocols

| | Daily stand-up | Technical discussion |
|---|---|---|
| Purpose | Find blockers and dependencies | Reach a technical decision |
| Length | 10 to 15 minutes | 30 to 60 minutes |
| Needed before | Current task list | Question, options and relevant documents |
| The assistant looks for | Blockers, repeated updates, missing dates and topics that need another meeting | Unclear terms, competing options, open questions and decisions |
| Move to another meeting when | A topic needs someone who is absent, or takes over three minutes | A new topic needs different people |
| Ends with | An owner for each blocker | A decision with a reason, or an open question with an owner |

**Intervention rules.** The assistant works from the transcript after the meeting. If live support is added later, it may speak only when an action has no owner, a needed decision is about to be skipped, or a safety issue is raised. Other points wait for a pause or go to a private message.

## Escalation matrix

| Level | When | Who | Expected action |
|---|---|---|---|
| 0 | Threshold reached | Task owner or responder | Reply, accept or name a blocker |
| 1 | Half the threshold later, at least 15 minutes | Technical Lead | Remove the blocker or change the owner |
| 2 | One full threshold after level 1 | Product Manager | Decide on scope, priority or date |
| 3 | Incident, payment or privacy risk | Product Manager and Architect at once | Decide whether to stop the work |

A pending decision goes to its decision-maker first. Reminders are paused outside working hours, except at level 3.

## Scheduling a follow-up meeting

1. Identify the topic.
2. Identify the people needed.
3. Check whether a message could settle it. If yes, no meeting is proposed.
4. Set the objective and expected outcome.
5. Check calendars.
6. Propose the first time that suits everyone and falls after the response window.
7. Give participants two working hours to accept or suggest another time.
8. Create the event only when every required participant accepts.
9. Add the task, context and documents to the invitation.
10. Add the meeting reference to the project record.

**Rules**

- No reply means no booking. At the deadline, the organiser is told who has not answered.
- If the only common slot falls inside the response window, it can be booked as soon as everyone accepts.
- Times are stored with an offset and shown in each person's time zone. The default is IST.
- If two people ask for the same discussion, the system proposes one meeting.
- The organiser can cancel. A required participant can ask to reschedule, which starts a new proposal.
