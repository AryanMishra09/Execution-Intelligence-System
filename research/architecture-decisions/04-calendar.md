# 04. Google Calendar API for availability and events

**Status:** in use

**Options considered:** Calendar API, Workspace MCP server for Calendar

**Chosen because:** The service needs free and busy times for several people, and must create an event only after approval.

**Rejected because:**

- Calendar MCP server: not tried. The booking must run without a person at the keyboard, must not create the same event twice, and must follow a recorded approval. The API lets the service choose the event ID, which solves the second point

**Cost:** Free with a Google account. About 4 hours.

**Risk and mitigation:** A personal account sees only calendars shared with it. Test calendars are shared, or a tenant is used.

**Verified on:** 23 December 2026, documentation. 24 December 2026, tested with a personal account and one calendar. [Source](https://developers.google.com/workspace/guides/configure-mcp-servers)

**Open question:** Q1, Q15
