# 01. Google Chat for team conversation and the bot

**Status:** proposed

**Options considered:** Google Chat, Slack, Mattermost, Zulip, Rocket.Chat, Huly

**Chosen because:** It shares identity, calendar and meetings with Google Workspace and scores highest for this use. Source: technology assessment.

**Rejected because:**

- Slack: very close, but needs a separate link to calendar and meetings
- Mattermost: MCP tools that change data need an Enterprise licence
- Huly: no MCP server or event support found in the pages read
- Zulip and Rocket.Chat: kept as references, not shortlisted

**Cost:** Included in Workspace. About 8 hours.

**Risk and mitigation:** A tenant may not be available. Chat then runs in simulated mode, and the P0 change is agreed first.

**Verified on:** 23 December 2026, documentation only. [Source](https://developers.google.com/workspace/chat/receive-respond-interactions)

**Open question:** Q1
