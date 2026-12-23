# 04. Google Calendar API for availability and events

**Status:** proposed

**Options considered:** Calendar API, Workspace MCP server for Calendar

**Chosen because:** The service needs free and busy times for several people, and must create an event only after approval.

**Rejected because:**

- Calendar MCP server: to be checked first on Day 2. The API is used if it cannot support the approval step or run without a person

**Cost:** Free with a Google account. About 4 hours.

**Risk and mitigation:** A personal account sees only calendars shared with it. Test calendars are shared, or a tenant is used.

**Verified on:** 23 December 2026, documentation only. [Source](https://developers.google.com/workspace/guides/configure-mcp-servers)

**Open question:** Q1, Q15
