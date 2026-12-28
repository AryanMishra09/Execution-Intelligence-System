# 11. MCP, using the official TypeScript SDK version 2

**Status:** in use, awaiting approval

**Options considered:** MCP SDK version 2, MCP SDK version 1, Custom tool interface

**Chosen because:** Version 2 is the current stable line and supports Node.js 20 or later.

**Rejected because:**

- Version 1: receives fixes only for a limited time
- Custom interface: other clients could not use it

**Cost:** Free. About 6 hours.

**Risk and mitigation:** Tools may expose too much. A registry records the scope and owner of each tool, and permission checks run on the server.

**Verified on:** 23 December 2026 from documentation. 24 December 2026 in use: the service offers 18 tools, and a client test calls them. [Source](https://github.com/modelcontextprotocol/typescript-sdk)

**Open question:** None. Q11 is decided
