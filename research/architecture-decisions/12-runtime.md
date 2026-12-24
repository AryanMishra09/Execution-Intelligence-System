# 12. TypeScript on Node.js, in strict mode

**Status:** in use, awaiting approval

**Options considered:** TypeScript, Python 3.11 or later

**Chosen because:** One language covers the service, MCP server and tests. It is the brief's default and the language I know best.

**Rejected because:**

- Python: also suitable, but gives no advantage here

**Cost:** Free. No extra effort, because the choice only replaces another language.

**Risk and mitigation:** External data is not checked by TypeScript at run time. Every input is validated against a schema.

**Verified on:** 24 December 2026, in use on Node.js 24. Basis: Brief, Section 7.5

**Open question:** None
