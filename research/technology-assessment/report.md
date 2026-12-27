# Technology Assessment

**Status:** version 0.5.0. **Facts checked:** 23 December 2026, from documentation. Zulip, Rocket.Chat and Fibery as a chat tool were added on 27 December 2026. The sources of the brief were checked again on 24 December 2026. **Tested by me on 24 December 2026:** Fibery, GitHub, Google Calendar and Google Drive.

## Recommendation

| Need | Choice | Main reason | Main condition |
|---|---|---|---|
| Team conversation | Google Chat | Shares accounts, calendar and meetings with Workspace | Needs a Workspace account (Q1) |
| Task platform | Fibery | Custom fields and a remote MCP server on the free plan | The API works on the free plan (tested). Webhooks were not tested. The team may already use Zoho Projects (Q6) |
| AI model | Claude | Structured output and tool use fit the pipeline | Prepaid credit. No free tier |

The choice for each of the 18 layers in Section 7.2 of the brief has its own [decision record](../architecture-decisions/README.md).

## How to read the scores

Scores run from 0 to 5. They are my judgement from public documentation, not from testing. The connection tests of Fibery, GitHub, Calendar and Drive gave no reason to change them. The weights favour what Scenarios A, B and E need.

## Communication platforms

| Criterion | Weight | Google Chat | Slack | Mattermost | Huly | Zulip | Rocket.Chat | Fibery as chat |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Conversations and threads | 10 | 4 | 5 | 4 | 3 | 5 | 4 | 1 |
| Bots and interactive agents | 15 | 4 | 5 | 4 | 2 | 3 | 4 | 1 |
| API and webhooks | 15 | 5 | 5 | 4 | 2 | 4 | 4 | 4 |
| MCP | 10 | 4 | 4 | 2 | 1 | 3 | 2 | 5 |
| Meetings and calendar | 15 | 5 | 3 | 2 | 3 | 2 | 3 | 2 |
| Task tracking | 5 | 2 | 2 | 3 | 4 | 2 | 1 | 5 |
| Identity, roles and permissions | 10 | 5 | 4 | 4 | 3 | 4 | 4 | 3 |
| Search of past conversations | 5 | 4 | 2 | 3 | 3 | 3 | 3 | 2 |
| Event-based automation | 10 | 5 | 5 | 4 | 2 | 4 | 4 | 4 |
| Self-hosting or free use | 5 | 1 | 3 | 5 | 5 | 5 | 4 | 3 |
| **Weighted total (out of 5)** | **100** | **4.25** | **4.10** | **3.45** | **2.55** | **3.45** | **3.45** | **2.85** |

Google Chat and Slack are close. Without the meetings and calendar criterion, Slack leads with 4.29 against 4.12. So the choice depends on the team using Google Workspace, as the brief sets out.

| Platform | Checked facts |
|---|---|
| Google Chat | Building an app needs a Workspace account. A synchronous reply is due within 30 seconds; longer work replies later through the API. [Account rule](https://developers.google.com/workspace/chat/troubleshoot-chat-apps), [events](https://developers.google.com/workspace/chat/receive-respond-interactions) |
| Slack | The free plan has 90 days of history and up to 10 apps. An official MCP server exists; the pages read do not state its plan requirement. [Limits](https://slack.com/help/articles/27204752526611), [MCP](https://docs.slack.dev/ai/slack-mcp-server) |
| Mattermost | Free self-hosted editions exist. MCP tools that change data need an Enterprise licence. [Editions](https://docs.mattermost.com/product-overview/editions-and-offerings), [MCP](https://docs.mattermost.com/agents/docs/mcp_integrations) |
| Huly | Free plan with unlimited users, and self-hosting from 2 vCPU and 8 GB of memory. The pages read mention no MCP server. [Pricing](https://huly.io/pricing), [self-hosting](https://github.com/hcengineering/huly-selfhost) |
| Zulip | Channels with topics. Bots can answer in the topic or write to one person; buttons for bots were not found. The free cloud plan searches the last 10,000 messages. The self-hosted version is open source. An MCP server is in Zulip's GitHub organisation and can post as a bot. Google Meet can be the call provider, and a script posts calendar reminders. [Plans](https://zulip.com/plans/), [bots](https://zulip.com/help/interactive-bots-api), [events](https://zulip.com/api/real-time-events), [MCP](https://github.com/zulip/zulipmcp), [calendar](https://zulip.com/integrations/google-calendar) |
| Rocket.Chat | The free Starter plan is self-managed, for up to 50 users. Messages can contain buttons. Incoming and outgoing webhooks exist. The MCP server is an alpha version, off by default, and needs a licence with the AI add-on. The Google Calendar app is marked as premium. [Plans](https://docs.rocket.chat/v1/docs/our-plans), [buttons](https://docs.rocket.chat/docs/block-elements), [webhooks](https://docs.rocket.chat/docs/integrations), [MCP](https://docs.rocket.chat/docs/mcp-server), [calendar](https://docs.rocket.chat/docs/rocketchat-public-apps-guides-google-calendar) |
| Fibery as chat | People comment on records. Channels and direct messages were not found. It can copy Slack threads and calendar events into its databases. The free plan has 10 users. [Pricing](https://fibery.com/pricing), [MCP](https://fibery.com/features/mcp-server) |

**Zulip, Rocket.Chat and Fibery as a chat tool** were added later, with the same criteria and weights. They do not change the choice. Mattermost, Zulip and Rocket.Chat have the same total, so the scores do not rank them. Zulip is best for threads by topic, and Rocket.Chat has buttons in messages. Fibery gets points for its API, MCP and tasks, but I found no channels or direct messages in it, so it cannot be the chat tool alone.

**The "B" Slack alternative:** I do not assume it is Berty, because the brief describes Berty as mainly a decentralised messaging project (Q18).

### Can each workflow be built?

| Workflow | Google Chat | Slack | Mattermost | Huly | Zulip | Rocket.Chat | Fibery as chat |
|---|---|---|---|---|---|---|---|
| Bot replies in a thread | Yes | Yes | Yes | To be tested | Yes, in the topic | To be tested | No chat found |
| Reminder to one person | Yes | Yes | Yes | To be tested | Yes | To be tested | No chat found |
| Accept or reject with a button | Yes, with cards | Yes | Yes | Not found in the pages read | Not found, a text reply works | Yes | Not in a message |
| Check calendars and book | Yes, with Calendar | Needs Calendar as well | Needs Calendar as well | To be tested | Needs Calendar as well | Needs Calendar as well | Needs Calendar as well |
| Agent writes through MCP | Yes, with a configured Chat app | Yes, for approved apps | Enterprise licence | Would need a custom server | Yes, as a bot | Alpha version, with a paid add-on | Yes, records only |

What limits each platform, and what I would have to build. The hours are estimates and not measured.

| Platform | Limiting plan | Missing piece | Effort to build it |
|---|---|---|---|
| Google Chat | A Workspace account is needed to build an app | The connection of the bot. The messages and formats exist in simulated form | About 8 hours |
| Slack | Free plan: 90 days of history, 10 apps | The bot, and Google Calendar as a second service | About 10 hours |
| Mattermost | MCP tools that change data need an Enterprise licence | The bot, a calendar connection, and a server to run | About 14 hours |
| Huly | None found for the free plan | Events and MCP. Both would need a custom server | More than 20 hours, with a high risk |
| Zulip | Free cloud plan: search in the last 10,000 messages | The bot, answers by text instead of buttons, and a calendar connection | About 12 hours |
| Rocket.Chat | The MCP server and the calendar app are not free | The bot, a calendar connection, and a server to run | About 14 hours |
| Fibery as chat | It has no chat that I could find | A second product for the conversation | Not estimated, because it cannot do this job alone |

## Project management platforms

| Criterion | Weight | Fibery | Zoho Projects | Huly |
|---|---:|---:|---:|---:|
| Tasks | 10 | 5 | 5 | 4 |
| Dependencies | 12 | 4 | 3 | 3 |
| Custom fields | 10 | 5 | 1 | 2 |
| Assignment | 8 | 4 | 5 | 4 |
| Dates and estimates | 6 | 4 | 5 | 4 |
| Workflow automation | 8 | 4 | 3 | 2 |
| Comments and history | 8 | 4 | 4 | 3 |
| API and MCP | 14 | 5 | 4 | 2 |
| Webhooks and events | 10 | 4 | 3 | 1 |
| Reporting | 4 | 4 | 4 | 2 |
| GitHub and Drive | 4 | 2 | 2 | 3 |
| Free plan and cost | 6 | 3 | 3 | 4 |
| **Weighted total (out of 5)** | **100** | **4.20** | **3.50** | **2.74** |

Zoho Projects loses mainly on custom fields, which its free and Premium plans do not include for tasks. If the team already runs on Zoho, the cost of moving could outweigh this.

| Platform | Checked facts |
|---|---|
| Fibery | The free plan has 10 users, 10 databases, 250 automation runs and 14 days of version history. The MCP server is on every plan and uses browser sign-in, not API tokens. Its documentation lists about 100 tools, by my count. Webhooks report old and new values for one database. [Pricing](https://fibery.com/pricing), [MCP tools](https://developers.fibery.com/guides/mcp/server-tools.md), [webhooks](https://developers.fibery.com/guides/http-api/webhooks.md) |
| Zoho Projects | The free plan has 5 users, finish-to-start dependencies and 20 automation webhooks a day. Custom task fields need Enterprise. MCP is listed on all plans. [Comparison](https://www.zoho.com/projects/pricing-comparison.html) |
| Huly | Free cloud plan and an example API client that creates issues. Webhooks and MCP were not found in the pages read. [API examples](https://github.com/hcengineering/huly-examples) |

Because Fibery's MCP server needs browser sign-in, the service will use the Fibery HTTP API with a token. The MCP server remains useful for interactive work.

## AI platforms

This table scores the developer platform, not the intelligence of the model. Model quality needs the same test set for all of them, which is a P2 item. OpenAI is not in the brief. I added it because the system runs on it today.

| Criterion | Weight | Claude | Gemini | Grok | OpenAI (added) |
|---|---:|---:|---:|---:|---:|
| Structured output | 25 | 5 | 4 | 3 | 5 |
| Tools and MCP | 25 | 5 | 3 | 3 | 4 |
| Workspace and meeting fit | 15 | 2 | 5 | 1 | 1 |
| Cost of use | 15 | 4 | 4 | 4 | 4 |
| Free testing | 10 | 1 | 5 | 1 | 1 |
| Coding support | 10 | 5 | 4 | 4 | 4 |
| **Weighted total (out of 5)** | **100** | **4.00** | **4.00** | **2.75** | **3.50** |

Claude and Gemini tie. I recommend Claude because structured output and tool use matter most to the main workflow, and the brief sets it as the default. Gemini has two clear advantages: a free tier and closer Workspace links.

| Platform | Checked facts |
|---|---|
| Claude | `claude-opus-5-6` costs $4 for input and $20 for output per million tokens. `claude-sonnet-5-6` costs $2 and $10. Structured output is stable. There is no free tier. Request and token limits depend on the usage tier (Start, Build, Scale, Custom) and the class of the model. [Limits](https://platform.claude.com/docs/en/api/rate-limits), [models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Gemini | Several models have a free tier. `gemini-3.8-flash` costs $0.75 and $3.75 until 31 December 2026, then $1.50 and $7.50. [Pricing](https://aistudio.google.com/docs/pricing) |
| Grok | `grok-4.7` costs $2 and $6 per million tokens for prompts below 200,000 tokens. The API supports function calling and remote MCP servers. [Models](https://docs.grok.com/docs/models), [functions](https://docs.grok.com/docs/guides/function-calling), [MCP](https://docs.grok.com/docs/guides/tools/remote-mcp-tools) |
| OpenAI | `gpt-5.4` costs $2.50 and $15 per million tokens for prompts below 272,000 tokens. Output can be forced into a strict JSON schema. The pages read name no free tier. In use since 24 December 2026. [Structured output](https://developers.openai.com/api/docs/guides/structured-outputs), [pricing](https://developers.openai.com/api/docs/pricing) |

**Possible bias:** I used Claude Code to prepare this assessment. The brief already sets Claude as the default, and the test in P2 would be a fairer comparison.

### Assistant compared with execution system

| Product | What it does | What it does not replace |
|---|---|---|
| Claude Meetings | Joins a Google Meet call, takes notes and answers questions | Task records, approval rules and latency events. The help article does not mention an API for its output |
| Claude Duet | Prepares work and asks before acting | Latency detection. It is reported to check accounts every few hours, and our shortest threshold is 30 minutes |
| Gemini meeting notes | Summarises a Meet call | Links from a decision to a task and document change |
| Grok Build | Coding agent in the terminal | Execution records and governance |

**Test of the three models.** The brief asks for Claude, Gemini and Grok on the same transcripts. I have no key for any of them, so this comparison is open. The test set, the scoring script and the interface for the model exist. Another provider needs a key and one new file next to [openai.ts](../../integrations/ai/openai.ts).

I have not tested these products. The entries use the sources in the next section.

### Points that were open and are checked now

Read in the official documentation on 24 December 2026, not tested.

| Point | Result |
|---|---|
| Can a program learn that a Meet call has ended? | Yes. The Workspace Events API sends events for the end of a call and for a finished recording, transcript or note, through Pub/Sub. Asking regularly is also possible. [Events](https://developers.google.com/workspace/events/guides/events-meet) |
| Can a program read the notes of Gemini? | Yes, with a suitable Workspace edition. The notes are a Google Doc in the Drive of the organiser, and the Meet API lists them. An administrator can switch the function off or ask for consent. [Notes](https://support.google.com/meet/answer/14754931), [artifacts](https://developers.google.com/workspace/meet/api/guides/artifacts) |
| How many requests does Zoho Projects allow? | 200 in two minutes for each address of the API, according to a summary of the page. [API](https://projects.zoho.com/api-docs) |
| How many requests does Fibery allow? | Not found. The service sends at most three a second, which caused no refusal in my live runs |

## The sources of the brief, checked again

Appendix A of the brief asks for a second check of its 16 sources. I opened each one on 24 December 2026.

| # | Source | Result |
|---|---|---|
| 1 | Google Meet release notes | **Confirmed.** The entry of 28 October 2026 announces the turn-down of the Media API for 15 January 2027. The REST API and the Add-ons SDK are not affected |
| 2 | The same notes as Markdown | **Confirmed.** The entry of 30 November 2026 is about details in API error messages |
| 3 | recall.ai on recordings | **Not verified.** The page was not found |
| 4 | Axios on Claude Meetings | **Not verified.** The site refused the request |
| 5 | IT Brief on Claude Meetings | **Confirmed.** Google Meet only, for Team and Enterprise |
| 6 | BetaNews on Claude Meetings | **Not verified.** The site refused the request |
| 7 | Computerworld on Claude Meetings | **Partly.** The open points of the analysts are there. It also names Microsoft Teams, which the help article of Anthropic does not |
| 8 | TechCrunch on Claude Meetings | **Confirmed.** The results appear in claude.ai |
| 9 | Digital Trends on Claude Duet | **Out of date.** It describes the research preview |
| 10 | 9to5Mac on Claude Duet | **Out of date.** Confirmed for the start in October: Pro and Max in the US, with a waitlist |
| 11 | ForkLog on Claude Duet | **Confirmed as a report.** It checks accounts every few hours |
| 12 | Kingy on Claude Duet | **Partly.** The end of the preview, Team from 17 December and the excluded regions are there. The date 10 December is not on this page |
| 13, 14 | Composio on Grok Build | **Confirmed as claims of a vendor.** An MCP server can be added |
| 15 | xAI on connectors | **Confirmed.** GitHub is included. In Business and Enterprise, an administrator sets it up first |
| 16 | Tactiq on Claude Meetings | **Confirmed as claims of a competitor.** A visible participant that posts a notice in the chat |

### The two conflicts between these sources

| Conflict | What the official pages say | Result |
|---|---|---|
| Is Claude Duet still a research preview? | [Anthropic announced on 10 December 2026](https://claude.com/resources/articles/claude-duet-waitlist-lifted) that it is out of the preview, without a waitlist. Pro, Max, Ultra and Team include it, except in the EEA, the UK and Switzerland. Enterprise can ask for a private beta | **Settled.** Sources 9 and 10 describe October |
| Which plans include Claude Meetings? | The [help article](https://support.claude.com/en/articles/18325154-use-claude-meetings) names a beta for Team and Enterprise, and only Google Meet | **Settled.** Pro and Max are not named |

### What is established about the reference products

| Product | Established | Not established |
|---|---|---|
| Claude Meetings | Visible in the call and announced in the chat. It keeps a transcript and a summary, and no audio. Team allows calls with guests by default, Enterprise only after an owner allows it | How long transcripts are kept, and whether a program can read them. The article states neither |
| Claude Duet | Asks before important actions. Plans and regions as above | A programming interface. I found none, so nothing in this system depends on it |
| Grok Build | A coding agent that can use MCP servers | How well it does. I did not test it |

The rule for guests differs from the brief, which says that calls with guests need the approval of an administrator. The article says this only for Enterprise.

## Costs

| Item | Cost for this assignment | Limit to watch |
|---|---|---|
| Google Workspace | $0 with a provided tenant or a trial | The trial lasts 14 days, allows 10 users and becomes a paid plan unless cancelled |
| Google Cloud | Expected $0 for Calendar, Drive and Meet APIs. To be confirmed in the console | API quotas |
| GitHub | $0 | Protected branches on private repositories are listed only for paid plans |
| Fibery | $0 | 10 databases, 250 automation runs |
| Zoho Projects | $0 | 5 users |
| Claude API | Prepaid credit, not bought | Credits are non-refundable and expire after one year |
| OpenAI API | An existing key is used, so nothing new was bought ([D-12](../../docs/day2/01-decisions.md)) | The answers are recorded, so tests and demonstrations cost nothing |

As an estimate, one transcript report with 6,000 input and 4,000 output tokens on `claude-opus-5-6` costs about $0.10. One run of the seven transcripts then costs about $0.73. This was not measured, because no Claude key is available.

## Architecture rationale

- One service with one database is enough for eight users and can be started with one command.
- Each integration sits behind an interface with live and simulated versions, so missing access does not stop the work.
- Transcripts are processed after the meeting. The Meet Media API is not an option: Google announced its turn-down on 28 October 2026, effective 15 January 2027. [Release notes](https://developers.google.com/workspace/meet/release-notes)
- Meet saves recordings and transcripts to the organiser's Drive, and transcript entries expire from the API after 30 days. The service therefore stores the transcript text it processes. [Artifacts](https://developers.google.com/workspace/meet/api/guides/artifacts)

## Dependencies

1. A Workspace account is needed before live Chat and Meet.
2. A Claude key is needed to use the model that the brief prefers.
3. The approver needs GitHub access before the pull request step.

## Limits of this assessment

- Google Chat, Google Meet, Slack, Mattermost, Huly, Zulip, Rocket.Chat, Zoho Projects, Claude, Gemini and Grok were not tested hands-on. Fibery was tested for tasks, not as a chat tool.
- "Not found" means the pages I read do not mention it. It does not prove that the feature is missing.
- Fibery request limits, and webhook access on its free plan, are not stated in the pages read.
