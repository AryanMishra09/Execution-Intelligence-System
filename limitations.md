# Limitations

Each entry gives the item affected, the reason, its impact and the next step. I approved the SOPs and skills as their author on 25 December 2026. They stay drafts until the interviewer approves them.

## Access and live connections

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L1 | Live Google Meet transcripts | Need a suitable Workspace edition | Transcripts come from synthetic records in the format of the Meet API, or through the signed webhook. Nothing has been read from Google Meet | Connect Meet when a tenant is available (Q1). The conversion from the Google format is written. The part that reads from Google is not |
| L2 | Live Google Chat | A Chat app needs a Workspace account | Chat is simulated. This does not meet the P0 requirement for a live integration. Scripted people answer through events in the format of Google Chat | Connect Chat when a tenant is available, or agree a scope change (Q1). The sign-in check of Google and the sending still have to be written |
| L3 | Live Calendar and Drive | Used live since 24 December 2026, with one test calendar for the whole team | The people are synthetic and get no invitation. How real calendars of several people behave was not tested | Test with two real test accounts |
| L4 | Live Fibery | Used live with synthetic tasks | A status, owner or date that a person changes in Fibery is noticed within an hour of working time, not at once. This was tested against the simulated platform only. The request limit of Fibery is not in the pages I read, so the service sends at most three requests a second | Change a task by hand in Fibery during a run, then add Fibery webhooks |
| L5 | Branch protection on GitHub | This is a test repository, and I decided to leave `main` unprotected | The code has no merge operation, but the token itself could write to `main` | Protect `main` in any repository that a team uses |
| L6 | Merge in a live run of Scenario C | Only a person may merge | Done once, on 25 December 2026: I merged pull request 11, and the steps after it ran, see the [trace](observability/execution-traces/scenario-c-live.md). The merge goes into a copy of `main`, and the review by the document owner was simulated | Repeat it with a real document owner |
| L7 | Language model | No Claude key is available | An OpenAI model is used. Its scores say nothing about Claude | Record and score again if a key arrives (Q19) |
| L8 | Continuous integration | It runs on every push since 24 December 2026, but nothing enforces it. Three runs on 25 December failed because Scenario D did not finish within 60 seconds on the demonstration page. The cause is not proven | A pull request with a red check could still be merged, and a red check does not always mean a defect | Watch the next runs after the change of 27 December, see the [evaluation report](evaluation/performance/evaluation-report.md#failures-on-the-way). Require the check when `main` is protected (L5) |

## Quality of the evidence

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L9 | Evaluation data | Transcripts and expected results were drafted with AI assistance. AI reviewers corrected them after the first run. I approved them on 25 December 2026, when the scores were already known | Scores may look better than on real meetings. One action in MTG-002, passing on the question about the customer wording, is not in the expected results. Prompt 1.1.0 misses it and 1.3.0 finds it, so it would change their comparison | New transcripts, with expected results approved before the first run. Later, test with authorised real meetings |
| L10 | Evaluation scores | One scored run for each version, and a second run for 1.1.0. A script pairs items by the lines they cite | The scores are an indication. Two runs of the same version differ by about as much as two versions do | More runs, and new transcripts |
| L11 | Human scores | Eight of the ten rubric parameters need a person | Six of them have scores from AI reviewers only: fidelity, ambiguity, completeness, redundancy, context and language. For decisions and actions, an AI reviewer confirmed the pairs that the script counts | Score by a person |
| L12 | Languages | One Hindi-English transcript, and one entirely in Hindi. Each was written with AI assistance | The quotes were checked by code, and nobody has checked the meaning. Results for Hindi are only indicative | Add more examples, checked by a person who speaks both languages |
| L13 | Speech recognition | The data is text, not audio | Recognition errors are not measured | Test with a live transcript |
| L14 | Baselines | Synthetic runs with scripted people | The figures show that measures work, not how a team performs | Measure with real users |

## Functions

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L15 | Dashboard access | It has no user accounts | It opens only on the computer that runs the service. Everyone there sees everything | Add sign-in and roles |
| L16 | Identity of people in messages | Without Chat, there is no real sender | A signed message states who the person is. Whoever has the secret can speak for anyone | Take the identity from Chat |
| L17 | Removing sensitive data | Rules recognise known formats only | Names and unusual secrets stay in transcripts | Add a detection step, if real data is used |
| L18 | Private conversations | A one-to-one is recognised by its type, by its title if two people took part, or by the live assistant | A private meeting with an ordinary title and type is processed like any other. The private flag for chats has no code behind it. A confidential meeting needs the line `Confidential: yes`. The titles of its tasks are normal records. The messages to its participants, the database and the log of the service still contain its words | Build it together with Chat |
| L19 | Retention | Transcripts and events are deleted after approval. Copies of short quotes are not searched | Short quotes stay in reports, decisions and working documents. A deleted event is missing in the figures | Check the periods with whoever is responsible for data protection, before real data is used |
| L20 | Tentative commitments | Asking the speaker needs a new conversation step | The lead can name an owner or drop the action, and is asked once if nothing happens. The person who spoke is not asked | IMP-005 |
| L21 | Changes to specifications and SOPs | The Documentation Agent proposes them for project documents, if no confirmed task already produces that document. Only tested with prepared model answers, because no scenario needs it | The prompt was evaluated on PRDs only. A new SOP or skill still becomes a proposal, and a person writes it | Evaluate the prompt on a specification and an SOP |
| L22 | Live assistant | It was tested with simulated captions, once a minute | It has never listened to a real meeting. In the test it recognised all 14 kinds of meeting and missed two signals: a disagreement in MTG-007 and a knowledge gap in the knowledge-sharing meeting. I wrote these meetings myself | Test in Google Meet when a tenant exists (Q1) |
| L23 | Slower than similar work | This rule needs three closed tasks of the same category | It has a test since Review 12 and never fires in a demonstration | Real history |
| L24 | Quality of progress updates | Fixed word rules decide | An update passes with one fact that can be checked. A good update in unusual words can be questioned | Compare with a model once real updates exist |
| L25 | Fibery free plan | It allows 10 databases, and the model has 22 entities | Only task records go to Fibery | Keep the rest in the local database |
| L26 | Company Context OS V4 | Connections are design only by default (SQ-9) | They appear on the diagram and are not built | Agree on the first connection when V4 exists |
| L27 | Report of retry times and of Dev's commitment | The report prompt still gets two points wrong in the test set | The first is corrected in the document proposal. The second means one task gets no draft | New prompt version, tested on new transcripts |
| L28 | Release of a prompt in the running service | A release is stored in the database of one run | A new run starts with 1.1.0 again. This is right for a demonstration, and the version in the code changes only by a commit | Test 1.3.0 on new transcripts (see the [roadmap](evaluation/improvement-roadmap/README.md)) |
| L29 | A merge is noticed late | The service asks GitHub once an hour in working time | A merge without a review is reported within that hour, and not at once. It cannot be prevented while `main` is unprotected | GitHub webhook, and branch protection in a real team |
| L30 | Closed pull requests | GitHub does not allow anybody to delete them | After the cleanup, the branches are gone and the closed pull requests of test runs stay in the list | None |
| L31 | What counts as a pattern | A missing decision and a missing reason are counted as the same problem | Two different complaints in two meetings can start one proposal. The lead is asked to check first | Separate them when there is more feedback |
| L32 | The score of prompt 1.4.0 on MTG-006 | One rule in 1.4.0 is worded almost like a line in that meeting | Its result there is not independent. It was rejected for other reasons | Test new versions on transcripts that the author has not used |
| L33 | Size of a cleanup | It reads at most 1,000 tasks from Fibery | More tasks need a second run of the command | Read all pages |
| L34 | Escalation levels | Roles and waiting times are my proposal. Limits count working time, also in an incident | An incident at night is escalated at once when it is reported. A missed limit is only noticed in working time | Agree on on-call times with the team, before it handles real incidents |
| L35 | Milestones, cancelled meetings and test evidence | A milestone belongs to one task. Word rules see whether tests are mentioned. Cancelling has not been tried with live Calendar | A milestone across tasks is not followed. A false statement about tests passes until the reviewer looks | Connect the test system of the team |
| L36 | Verification, consultation and knowledge transfer | Each is sent in one situation only. People cannot start one themselves | Other cases appear as normal messages | Add a command with live Chat |
| L37 | Demonstration page | A run lives in the memory of the service | A restart ends it. The stored events stay, and the run cannot be continued | Not needed for a demonstration |
| L38 | Tags for approved versions and for the freeze on Day 4 | A version tag marks a final approval. I approved the SOPs and skills as their author, and the interviewer has not yet. The freeze tag needs no approval. It was set on 27 December | The versions are in the files and in the change log, and Git has no version tag. Changes after 27 December are not in `freeze-day4` until it is moved | Move `freeze-day4` to the last commit at the end of Day 4, and set the version tags after the approval |
| L39 | Same subject of two meetings | Shared words decide | Two descriptions of one subject in different words get two meetings, and a shared technical word can join two subjects | Compare with a model once real cases exist |
| L40 | Changes in Drive by other people | The service sees only files that it created | A change in another Drive document is not noticed. Changes of the project documents on GitHub are | Decide on the access with a tenant (Q1) |
| L41 | Older versions of SOPs and skills | They were replaced before the first commit | Only the reason is in the change log. The text exists from the first commit on. Prompts keep every version | None |
| L42 | Webinar questions and severity | Both follow word rules | Questions in different words stay apart. A severity in unusual words is asked for once more | Test with real meetings |
| L43 | Products that I only read about | No account for Slack, Mattermost, Huly, Zulip, Rocket.Chat, Zoho, Claude Meetings, Duet, Gemini and Grok | The assessment of these products rests on documents and press. Zulip and Rocket.Chat were added on 27 December 2026 | Try the two favourites before a purchase |
| L44 | Time zones | All eight people work in IST | Times are shown in IST only | Store a time zone for each person |
| L45 | Topic added to a booked meeting | The connection to the calendar can create and cancel events, and cannot change them | The people read about the added topic in a message, and the calendar entry stays as it was | Add a change of the event |
| L46 | Cancelling an assigned task | There is no request for it in the chat. If somebody closes an open task in Fibery without submitted work, the service sets it back | A task that is no longer needed has to be submitted and accepted, or stays open | Add a cancellation with the approval of the lead |
| L47 | Questions in chat | A message with a question mark and at least four words counts as a question, if it is not a useful update | "Which date do you want" without the sign is missed. When the lead answers a question, any question mark counts, and phrases such as "let me check" are recognised from a list. A phrase outside the list closes the question too early | Let the model decide, tested on real replies |
| L48 | Pull requests for SOP, skill and prompt versions | The versions so far were committed directly | The rule of the governance model was not followed for them. The change log gives the reasons | Use the pull request form from the first final approval on |
| L49 | Repeating a failed request with another date | A message that was already delivered cannot be changed | If a proposal failed half-way and the person then asks for another date, those who had read the first message keep the old time in their chat | Edit the message, once Chat is live |
| L50 | Email | The brief names it in the communication layer. Chat came first, and no scenario needs email | An agreement made by email is not seen, and nobody gets a reminder by email | Decide after live Chat whether the team needs it |
| L51 | Link from tasks to goals | A task states its intended outcome. The goals in the PRD are plain text, and no task refers to one of them | The dashboard cannot show progress for each goal, or work that serves no goal | Give each goal an ID and ask for it when a task is assigned |
| L52 | Absence and deputies | The rules are in the Communication SOP since 28 December 2026. The code knows holidays, and no absence of a person | A request to somebody who is away runs into its limit. The Technical Lead confirms every task, so work waits if the lead is away. I did not build it this close to the demonstration: it changes who may approve something in about 45 places | Store absences and deputies, and send requests to the deputy. This comes before a pilot with a real team |
| L53 | Consent that is taken back | The rules are in the Meeting Intelligence SOP since 28 December 2026. The code checks consent only when a transcript arrives | A person has to find and delete the records by hand | Build it before any real meeting is processed |

## Simulated steps in the demonstration

| Step | Today |
|---|---|
| Meetings and what people say in them | Scripted |
| Transcript delivery | A prepared file, or the signed webhook |
| Chat messages, and replies from people | Simulated and scripted |
| Approvals | Simulated by name, or by a person on the demonstration page or in the terminal. Smaller approvals, such as the meeting time, stay scripted and are marked so |
| Live meeting assistant | Simulated captions from prepared meetings, with recorded model answers |
| Fibery | Simulated by default. Live has been used |
| Calendar and Drive | Simulated by default. Live has been used |
| GitHub | Simulated by default. Live has been used for Scenarios A and C. In C, a person has to merge |
| Model answers | Recorded from a live model. `AI_MODE=live` asks it again |
| Time | The clock jumps from event to event |

## P1 and P2 items not completed

| Item | Priority | State |
|---|---|---|
| Nine agents | P2 | Combined into six, with reasons in the [agent document](architecture/agent-orchestration/README.md). All 18 skills are built |
| Comparison of Claude, Gemini and Grok on the same transcripts | P1 and P2 | From public information only, because there is no key for any of them |
| Evaluation of the Hindi-English transcript in depth | P1 | One transcript, scored by script and by an AI reviewer |
