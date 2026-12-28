# Communication SOP

| Field | Value |
|---|---|
| ID and version | SOP-COM-001, 0.7.0 |
| Status | Draft. The author, Aryan Mishra, approved version 0.6.2 on 25 December 2026. The changes since then are not approved yet. Final approval by the interviewer is open (Q2) |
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
- The time to answer follows the priority and the context of the task. Without a task, the normal limit applies. The message names the time.
- The person behind a request is stored with it, also when the system writes the message.
- If no response arrives, the system sends one reminder and then follows the escalation matrix.

| Type | Purpose | Initiator → responder | Information needed | Successful when | Creates | Next action |
|---|---|---|---|---|---|---|
| Delegation | Give somebody responsibility for work | Lead → task owner | Outcome, scope, due date, criteria | The owner accepts | Task | Task owner |
| Handoff | Move work to another person | Current → new owner | The eight handoff items below | The receiver accepts or lists what is missing | Handoff record | Receiver |
| Clarification | Remove an ambiguity | Anyone → person who knows | The question and what it blocks | The answer is explicit | Dependency, if work is blocked | Responder |
| Validation | Check work against its requirements | Task owner → reviewer | Work product, criteria and evidence | Each criterion has a result | Validation record | Reviewer |
| Verification | Check that the result is correct in use | Reviewer → QA or the person who asked | Expected behaviour and how to test it | The behaviour was observed and recorded | Test evidence, or a defect | Person who verifies |
| Consultation | Get advice from an expert | Task owner → expert | The question, options and deadline | A recommendation with a reason. The task owner still decides | Note on the task | Task owner |
| Collaboration | Reach a result together | Any participant → the others | The shared outcome and who does which part | The next steps have owners | Tasks or a follow-up meeting | Each named owner |
| Decision-making | Choose one course of action | Decision owner → participants | Options, effects and deadline | One option is chosen, with a reason. This is a formal decision | Decision record | Decision owner |
| Escalation | Remove a blocker or a risk | System or person → next level | Problem, impact, delay and steps taken | The problem has an owner and a date | Escalation record | Person at that level |
| Reporting | Show the progress of work | Task owner → lead | The eight-point update | Evidence supports the progress | Task update | Task owner |
| Feedback | Improve the system or a process | Any user → owner of the thing | What happened, what was expected, an example | The report has a category and an owner | Feedback record, maybe a proposal | Product Manager |
| Knowledge transfer | Give somebody else what they need to know | Person who knows → person who needs it | Topic, documents and known problems | The receiver can explain it or do it alone, and it is written down | Document change | Receiver |
| Approval | Get formal permission | Agent or person → named approver | Change, reason, evidence and risk | Approved or rejected in writing. This is a formal decision | Approval record | Approver |
| Review | Look critically at work or a document | Author → reviewer | The change, its reason and what to look at | Findings are written, or the reviewer states that there are none | Findings and corrections | Author |
| Meeting proposal (added) | Find a time that suits everyone | System → each participant | Subject, time, length and until when to answer | Everyone accepts, or names another time | Calendar event | Each participant |
| Commitment confirmation (added) | Make an unclear promise clear | System → person who spoke | The quoted words, and the missing owner or date | The commitment becomes firm or is dropped | Task, if firm | Person who spoke |

No type needs a formal decision unless its row says so. In the database, requests for a validation and for a review of a document are stored with the type `approval`, because both end with an accepted or refused answer from one named person. The text of the message says which of them it is.

Validation asks "does it meet the criteria?". Verification asks "does it work?". Review looks for problems that nobody put into a criterion.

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
| If there is no response | Reminder at 30 minutes, which names the time of the next step. Rohan is told at 45 minutes |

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

The receiver accepts or says what is missing. Until then, the sender remains the owner and can choose another receiver. The first receiver is then told. A handoff that is not accepted in time is a latency event.

## Meeting protocols

| Meeting | Purpose and length | Needed before | The assistant looks for | Ends with |
|---|---|---|---|---|
| Daily stand-up | Find blockers and dependencies. 10 to 15 minutes | Current task list | Blockers, repeated updates, dependencies, missing dates and topics that need another meeting | An owner for each blocker |
| Technical discussion | Reach a technical decision. 30 to 60 minutes | Question, options and documents | Unclear terms, open questions, competing options and needed decisions | A decision with a reason, or a question with an owner |
| Product planning | Agree on what comes next. 60 minutes | Requirements and priorities | User requirements, dependencies between features, priority conflicts and changes of scope | An ordered list, and an owner for each open requirement |
| Retrospective | Improve how the team works. 45 minutes | Findings and delays of the period | Problems that come back, their causes and ideas. Disagreement is welcome here | One to three improvements with owners |
| Knowledge sharing | Make knowledge available to more people. 30 to 60 minutes | Topic and material | Questions, gaps in understanding and knowledge that is not written down | Answered questions, and a list of documents to change |
| Webinar | Inform a larger audience. 45 to 60 minutes | Slides and a moderator | Audience questions, grouped by subject and kept apart from what presenters discuss | Grouped questions, each answered or with an owner |
| One-to-one | Support one person. 30 minutes | Nothing shared with others | Whether a point needs a next step. The content is not written down | The two people write down their own actions. A transcript that arrives is not read and not kept, and only they are told |
| Incident | Stop the damage. As long as needed | Severity and known facts | Severity, owner, immediate actions, dependencies and who has to be told. If nobody named the severity by the second minute, the assistant asks for it once. It never judges the severity itself | An owner for each action, and the time of the next update |

A topic moves to another meeting when it needs somebody who is absent or different people, or when it takes over three minutes in a stand-up.

## Live moderation

The organiser switches the assistant on for each meeting. It listens only if everyone agreed to the recording. The model reads the new lines once a minute and reports signals. The rules below decide what to do with each one. They are code, in [moderation.ts](../../agents/communication/moderation.ts), so the same signal always gets the same treatment.

| Ability in the brief | How it works |
|---|---|
| Identify the meeting type and purpose | One of nine types with a reason. With low confidence, it is checked again in the next minute |
| Recognise the participants and their roles | Names from the meeting, roles from the team list |
| Understand what is discussed | The current topic and the open points are updated each minute |
| Notice that a participant wants to ask something | Signal "open question". It is recognised from words, not from a raised hand |
| Judge if the question fits the topic | A question outside the purpose is reported as "off topic" |
| Notice a question that was already answered | Signal "repeated question", answered privately |
| Raise a question now or later | The table below |
| Recognise what is better asked privately | Private matters, vague updates and missing dates go to one person |
| Recognise who should get a question | The signal names the person |
| Notice that the talk left its subject | Signal "off topic" |
| Notice that a decision is needed | Signal "decision needed" |
| Recognise an open disagreement | Signal "disagreement" |
| Notice that a topic needs its own meeting | Signal "needs its own meeting" |

**Rule for each signal**

| Signal | In every meeting | Different in |
|---|---|---|
| Urgent risk | Say it at once | Nowhere |
| Private matter | Private, without its content | Nowhere |
| Repeated question, knowledge gap | Private | Webinar: for the end. Knowledge sharing: gaps for the end. One-to-one: gaps are ignored |
| Vague update, missing date | Private | Incident: a vague update is questioned aloud, and a missing date waits. One-to-one: vague updates are ignored |
| Open question | For the end | One-to-one: ignored |
| Action without an owner, blocker | For the end | Incident: aloud. One-to-one: private |
| Decision needed | For the end | Technical discussion, planning, incident: aloud. Webinar, one-to-one: ignored |
| Off topic | For the end | Stand-up, technical discussion, incident: aloud. Webinar, one-to-one: ignored |
| Needs its own meeting | For the end | Stand-up: aloud. One-to-one: ignored |
| Absent person needed | For the end | Stand-up, incident: aloud. One-to-one: ignored |
| Disagreement | For the end | Retrospective, webinar, one-to-one: ignored |
| Change of scope | For the end | Planning: aloud. One-to-one: ignored |
| Problem that comes back | Only noted | Retrospective: for the end |

Three rules come before the table:

1. If the people already dealt with it, the assistant stays silent.
2. At least two minutes pass between two interruptions. An urgent risk and an incident are the exceptions.
3. If a private note has no named person, it waits for the end. A private matter then goes to the organiser.

After the meeting, the organiser gets one message with the points that are still open. Problems that came back, disagreements and gaps in knowledge that were kept for the end are listed separately, because the people may have settled them. After a webinar, the questions are grouped by subject, the most asked first.

**The four reference behaviours of the brief**

| Situation | What the assistant does |
|---|---|
| Unrelated technical discussion in a stand-up | It offers a separate session |
| Relevant architecture question in a design meeting | It is kept, and raised at the end if nobody answered it. If a decision depends on it, the assistant asks at once |
| Question in a webinar | It joins the list for the end. The speaker is not interrupted |
| Safety or operational risk in an incident | It is said at once, before everything else |

## Escalation matrix

| Level | When | Who | Expected action |
|---|---|---|---|
| 0 | Threshold reached | Task owner or responder | Reply, accept or name a blocker |
| 1 | Half the threshold later, at least 15 minutes | Technical Lead | Remove the blocker or change the owner |
| 2 | One full threshold after level 1 | Product Manager | Decide on scope, priority or date |
| 3 | Incident or payment risk. For a privacy risk only after an approval | Product Manager and Architect at once | Decide whether to stop the work |

A pending decision goes to its decision-maker first. Limits count working time only, also in an incident. The message at level 3 is sent in the moment the problem is known.

- The levels, their roles and their waiting times are in [thresholds.json](../../observability/metrics/thresholds.json).
- A reminder never names a later time than the next level. If the lead is told at 16:28, the reminder says 16:28.
- Before each level, the system looks again. If the matter is settled, nobody else is told.
- Level 3 applies to tasks with the context incident, payment risk or privacy risk. It is used when somebody reports a blocker, and when the limit for an acceptance, a handoff, a blocker, a review or the due date passes. Level 1 still follows, and level 2 is left out.
- **Private data:** more people hear about a privacy risk only after somebody agreed. The Technical Lead is asked at once, or the Product Manager if the lead is the person concerned. The question does not name the content. Only the person who was asked can decide, only that person is reminded, and a no is respected. Incidents and payment risks do not wait, because a delay costs more than one message too many.
- For late work, the lead is told together with the owner. The Product Manager follows one response limit later.
- Nobody is told about their own delay as if it were somebody else's. If the Technical Lead is late, the next message goes to the Product Manager.
- A question, a request for advice, a verification, a knowledge transfer and the review of a document change have no job of their own. The hourly check sends one reminder when the answer is late. Then it tells the Technical Lead, and later the Product Manager. A question about private data stops at the Technical Lead.

## When somebody is away

A limit is fair only if the person can answer. So an absence is handled before the clock starts, and not after a reminder.

| Situation | Rule |
|---|---|
| Public holiday | It is no working day. No limit runs, and no meeting is proposed |
| Planned absence | The person names a deputy and the dates before leaving. New requests go to the deputy, and the reminder does too |
| Unplanned absence | The first missed limit reaches the lead, as always. The lead marks the person as away and names who takes over |
| The Technical Lead is away | The deputy confirms tasks, answers questions and receives level 1. My proposal is the Architect |
| The Product Manager is away | The Technical Lead may decide about dates and priority. A change of scope or of an approved document waits, unless the Product Manager named a deputy for it in writing |
| A reviewer is away | The lead names another reviewer, who is never the owner of the work |
| A required participant is away | The meeting waits, or the organiser says that this person is not needed. The system never decides this |
| The deputy is also the owner or the late person | The request goes one level higher. Nobody decides about their own work or their own delay |
| The person comes back | They get one list of what the deputy decided, and what is still open. A decision of the deputy stays valid |

An absence is recorded with its dates only. The reason is private and is not asked for.

An incident does not wait for a deputy: level 3 goes to the Product Manager and the Architect together, so one absence does not stop it. If both are away, the Technical Lead decides.

## Answers to questions

- An owner who asks something about a task gets an answer from the lead, with the button or as a normal message about the task. The answer is a note on the task. If the lead asks back or only promises to look at it, the owner sees that message and the question stays open.
- When a task is closed or not needed, nobody is reminded about questions that belonged to it. A question of the owner also needs no reminder once the work is submitted. After a change of owner, the former owner is no longer asked for updates.
- If a handoff is withdrawn, the receiver is told and does not have to answer.
- The lead sees the questions that a meeting left open, and can name who decides each one.
- If a follow-up has no people or no time, the person who was asked can name them, and the planning continues. "Not needed" ends it.
- Anybody in the team can ask for a meeting after a meeting that has a report.

## Scheduling a follow-up meeting

1. Identify the topic.
2. Identify the people needed.
3. Check whether a message could settle it. If yes, no meeting is proposed.
4. Set the objective and expected outcome.
5. Check calendars.
6. Propose the first time that suits everyone and falls after the response window. If the meeting named a date, the search starts on that day.
7. Give participants two working hours to accept or suggest another time.
8. Create the event only when every required participant accepts.
9. Add the task, context and documents to the invitation.
10. Add the meeting reference to the project record. The task page shows the booked meeting and loses it when the meeting is cancelled.

**Rules**

- No reply means no booking. At the deadline, each missing person gets one reminder. The organiser is told who has not answered, or somebody else if the organiser is one of them.
- If the only common slot falls inside the response window, it can be booked as soon as everyone accepts.
- Times are stored with an offset and shown in IST. All eight people work in IST, so other time zones are not built.
- If two or more of the same people are asked twice about the same subject, it stays one meeting. People who were not in the first request are added: with a new time if nothing is agreed yet, or through the organiser if the meeting is booked. The subject counts as the same when the two descriptions share a third of their telling words. Another subject gets its own meeting. If the added topic needs more time and nobody has agreed yet, a new time is proposed. If the meeting is already booked, the people get a message with the added topic. The calendar entry does not change.
- The organiser can cancel. A required participant can ask to reschedule, which starts a new proposal. The organiser is the first person named for the meeting.
- The request of the entitled person is the approval. Everybody is told who cancelled and why, and the time in the calendars is free again.
- A meeting that has started cannot be cancelled.

## What the system does today

| Rule | State |
|---|---|
| Delegation, handoff, clarification, escalation, reporting, approval, validation and feedback | Built. Chat itself is simulated |
| Decision-making, review, collaboration | Partly built. Decisions and follow-ups are taken from meetings, and document reviews are requested and watched |
| Verification, consultation, knowledge transfer | Built. The contract is checked in [code](../../agents/communication/contracts.ts), and a request with a missing part is not sent. See the table below |
| Handoff with eight parts, acceptance, rejection, reminder and escalation | Built. Part of Scenario F |
| Live moderation in all eight kinds of meeting | Built with simulated captions, and tested on 14 prepared meetings. Scenario F shows a stand-up. Not tested in Google Meet |
| Follow-up meetings: steps 1 to 10 | Built. For step 3, two people who need ten minutes or less are asked to use a message |
| One meeting for the same discussion, and a time suggested by a participant | Built |
| Written answers to questions, and meetings that a person asks for | Built and tested. No scenario shows them |
| Escalation levels 0 to 3 | Built for late answers, handoffs, blockers, reviews and late work |
| A reminder names the time of the next level | Built, for acceptance, handoff, blocker, review and unanswered questions |
| Public holidays | Built. The dates are in the team file |
| Planned and unplanned absence, deputies | Written only. Today, the lead changes the owner by hand (L52) |
| Commitment confirmation | Written only. The lead sees tentative actions in the summary |
| Cancelling and moving a booked meeting | Built. Tested with the simulated calendar. The live call has only been tested against prepared answers |

**When the system uses the three types**

| Type | Sent when | Asked | What happens with the answer |
|---|---|---|---|
| Verification | An engineering task was accepted and closed | QA, or the lead if QA had a part in the task | A note on the task. A defect goes to the lead, who decides about a new task |
| Consultation | A review failed for the second time | The Architect, or the lead if the Architect had a part in the task | A note on the task. The owner gets the advice and still decides |
| Knowledge transfer | A handoff was accepted | The new owner | A note on the task. If something is unclear, the earlier owner is asked to explain it |

An unanswered request is found by the hourly check, which reminds once and then tells the next level. If the new owner submits the work, the knowledge transfer counts as answered.
