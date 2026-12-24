# 08. Claude through the Claude API

**Status:** proposed

**Options considered:** Claude, Gemini, Grok

**Chosen because:** It supports output that follows a JSON schema, and is the default in the brief.

**Rejected because:**

- Gemini: has a free tier and close Workspace links. Compared on the same transcripts in P2
- Grok: less documentation confirmed for the tools needed here

**Cost:** Prepaid credit, about $0.73 per seven-transcript run by estimate. About 6 hours.

**Risk and mitigation:** Output can be well formed and still wrong. A schema check, source quotes and the evaluation set reduce this.

**Verified on:** 23 December 2026, documentation only. [Source](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

**Current state:** no Claude key is available, so an OpenAI model runs behind the same interface. See [D-12](../../docs/day2/01-decisions.md). The recommendation has not changed.

**Open question:** Q19
