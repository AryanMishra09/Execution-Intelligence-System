# 05. Google Drive and Docs for working documents

**Status:** in use

**Options considered:** Drive API, Workspace MCP server for Drive

**Chosen because:** The brief makes Drive the home of working documents.

**Rejected because:**

- Drive MCP server: not tried. The service already signs in to Google for the calendar, and the API lets it see only the files it created

**Cost:** Free with a Google account. About 3 hours.

**Risk and mitigation:** Working copies could be mistaken for approved ones. Approved documents stay in GitHub, and Drive holds links to them.

**Verified on:** 23 December 2026, documentation. 24 December 2026, tested with a personal account. [Source](https://developers.google.com/workspace/guides/configure-mcp-servers)

**Open question:** None
