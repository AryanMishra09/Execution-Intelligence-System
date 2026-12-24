# 05. Google Drive and Docs for working documents

**Status:** in use

**Options considered:** Drive API, Workspace MCP server for Drive

**Chosen because:** The brief makes Drive the home of working documents.

**Rejected because:**

- Drive MCP server: a choice, not a missing function. It can create, update and search files, and I did not try it. The service already signs in to Google for the calendar. The API also lets it store a key with each file, which it needs to find a file again. I did not find this in the documentation of the MCP server

**Cost:** Free with a Google account. About 3 hours.

**Risk and mitigation:** Working copies could be mistaken for approved ones. Approved documents stay in GitHub, and Drive holds links to them.

**Verified on:** 23 December 2026, documentation. 24 December 2026, tested with a personal account. [Setup](https://developers.google.com/workspace/guides/configure-mcp-servers), [tools](https://developers.google.com/workspace/drive/api/reference/mcp.md.txt)

**Open question:** None
