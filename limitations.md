# Limitations

Each entry gives the item affected, the reason, its impact and the next step. SOPs, skills and prompts are drafts until a named person approves them.

## Access and live connections

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L1 | Live Google Meet transcripts | Need a suitable Workspace edition | Transcripts come from synthetic records in the format of the Meet API, or through the signed webhook. Nothing has been read from Google Meet | Connect Meet when a tenant is available (Q1). The conversion from the Google format is written |
| L2 | Live Google Chat | A Chat app needs a Workspace account | Chat is simulated. This does not meet the P0 requirement for a live integration. Scripted people answer through events in the format of Google Chat | Connect Chat when a tenant is available, or agree a scope change (Q1). The sign-in check of Google and the sending still have to be written |
| L3 | Live Calendar and Drive | Used live since 24 December 2026, with one test calendar for the whole team | The people are synthetic and get no invitation. How real calendars of several people behave was not tested | Test with two real test accounts |
| L4 | Live Fibery | Used live with synthetic tasks | A status, owner or date that a person changes in Fibery is noticed when the service next works on the task, not at once. This was tested against the simulated platform only | Change a task by hand in Fibery during a run, then add Fibery webhooks |
| L5 | Branch protection on GitHub | This is a test repository, and I decided to leave `main` unprotected | The code has no merge operation, but the token itself could write to `main` | Protect `main` in any repository that a team uses |
| L6 | Merge in a live run of Scenario C | Only a person may merge. The live runs so far stopped at this step, as they should | The steps after the merge were tested with a simulated pull request and against a fake GitHub server. The pull request itself was opened live | Merge once by hand during a live run |
| L7 | Language model | No Claude key is available | An OpenAI model is used. Its scores say nothing about Claude | Record and score again if a key arrives (Q19) |
| L8 | Continuous integration | The workflow is written, and the current code is not pushed yet | The tests have run on one computer and in Docker, not on GitHub | Push, then check the result |

## Quality of the evidence

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L9 | Evaluation data | Transcripts and expected results were drafted with AI assistance. An AI reviewer corrected them after the first run | Scores may look better than on real meetings | Review by a person. Later, test with authorised real meetings |
| L10 | Evaluation scores | One scored run for each version, and a second run for 1.1.0. A script pairs items by the lines they cite | The scores are an indication. Two runs of the same version differ by about as much as two versions do | More runs, and new transcripts |
| L11 | Human scores | Seven of the ten rubric parameters need a person | Fidelity and ambiguity have scores from an AI reviewer only | Score by a person |
| L12 | Languages | One Hindi-English transcript, and one entirely in Hindi. Each was written with AI assistance | The quotes were checked by code, and nobody has checked the meaning. Results for Hindi are only indicative | Add more examples, checked by a person who speaks both languages |
| L13 | Speech recognition | The data is text, not audio | Recognition errors are not measured | Test with a live transcript |
| L14 | Baselines | Synthetic runs with scripted people | The figures show that measures work, not how a team performs | Measure with real users |

## Functions

| # | Item affected | Reason | Impact | Next step |
|---|---|---|---|---|
| L15 | Dashboard access | It has no user accounts | It opens only on the computer that runs the service. Everyone there sees everything | Add sign-in and roles |
| L16 | Identity of people in messages | Without Chat, there is no real sender | A signed message states who the person is. Whoever has the secret can speak for anyone | Take the identity from Chat |
| L17 | Removing sensitive data | Rules recognise known formats only | Names and unusual secrets stay in transcripts | Add a detection step, if real data is used |
| L18 | Private conversations | The service does not read any | The private flag in the database has no code behind it | Build it together with Chat |
| L19 | Retention | Built for the text of transcripts only | Short quotes stay in reports, decisions and working documents. Events older than one year are not deleted | Add after Q17 |
| L20 | Tentative commitments | Confirming them needs a new conversation step | The lead sees them in the summary. The person who spoke is not asked | IMP-005 |
| L21 | Changes to specifications and SOPs | The Documentation Agent edits PRDs only | The lead is told about a specification. A needed SOP or skill becomes a proposal, and a person writes the text | Extend after the PRD path has been used |
| L22 | Live assistant | It was tested with simulated captions, once a minute | It has never listened to a real meeting. In the test it recognised all 14 kinds of meeting and missed two signals: a disagreement in MTG-007 and a knowledge gap in the knowledge-sharing meeting. I wrote these meetings myself | Test in Google Meet when a tenant exists (Q1) |
| L23 | Slower than similar work | This rule needs three closed tasks of the same category | It has a test and never fires in a demonstration | Real history |
| L24 | Quality of progress updates | Fixed word rules decide | A vague update with a date can pass, and an unusual good one can be questioned | Compare with a model once real updates exist |
| L25 | Fibery free plan | It allows 10 databases, and the model has 22 entities | Only task records go to Fibery | Keep the rest in the local database |
| L26 | Company Context OS V4 | Connections are design only by default (SQ-9) | They appear on the diagram and are not built | Confirm in Q4 |
| L27 | Report of retry times and of Dev's commitment | The report prompt still gets two points wrong in the test set | The first is corrected in the document proposal. The second means one task gets no draft | New prompt version, tested on new transcripts |
| L28 | Release of a prompt in the running service | A release is stored in the database of one run | A new run starts with 1.1.0 again. This is right for a demonstration, and the version in the code changes only by a commit | Decide on 1.3.0 (see the [roadmap](evaluation/improvement-roadmap/README.md)) |
| L29 | A merge is noticed late | The service asks GitHub once an hour in working time | A merge without a review is reported within that hour, and not at once. It cannot be prevented while `main` is unprotected | GitHub webhook, and branch protection in a real team |
| L30 | Closed pull requests | GitHub does not allow anybody to delete them | After the cleanup, the branches are gone and the closed pull requests of test runs stay in the list | None |
| L31 | What counts as a pattern | A missing decision and a missing reason are counted as the same problem | Two different complaints in two meetings can start one proposal. The lead is asked to check first | Separate them when there is more feedback |
| L32 | The score of prompt 1.4.0 on MTG-006 | One rule in 1.4.0 is worded almost like a line in that meeting | Its result there is not independent. It was rejected for other reasons | Test new versions on transcripts that the author has not used |
| L33 | Size of a cleanup | It reads at most 1,000 tasks from Fibery | More tasks need a second run of the command | Read all pages |
| L34 | Escalation levels 2 and 3 | The Product Manager and the immediate path for an incident are written in the SOP only | A problem stops at the Technical Lead | Add after the levels are agreed (Q15) |
| L35 | Milestones, cancelling a booked meeting, test evidence of engineering tasks | Written in the SOPs only | A person has to watch them | Add when a team uses the system |
| L36 | Verification, consultation and knowledge transfer | They have a contract in the SOP and no own type in the system | They appear as normal messages | Add with live Chat |
| L37 | Demonstration page | A run lives in the memory of the service | A restart ends it. The stored events stay, and the run cannot be continued | Not needed for a demonstration |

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
