# 12. TypeScript on Node.js, in strict mode

**Status:** proposed

**Options considered:** TypeScript, Python 3.11 or later

**Chosen because:** One language covers the service, MCP server and tests. It is the brief's default and the language I know best.

**Rejected because:**

- Python: also suitable, but gives no advantage here

**Cost:** Free.

**Risk and mitigation:** External data is not checked by TypeScript at run time. Every input is validated against a schema.

**Verified on:** Not a tool check. Based on: Brief, Section 7.5

**Open question:** None
