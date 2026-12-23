# 02. Google Meet REST API for meeting metadata and transcripts

**Status:** proposed

**Options considered:** Meet REST API, Gemini notes, Claude Meetings, Meet Add-ons SDK, Third-party transcription

**Chosen because:** It returns transcripts with speakers and times, and is not affected by the Media API turn-down.

**Rejected because:**

- Gemini notes: a summary, not a traceable source
- Claude Meetings: programmatic access not confirmed
- Add-ons SDK: adds an interface inside the call, which is not needed
- Third-party tools: extra data sharing

**Cost:** Needs Business Standard or higher for transcripts. About 5 hours.

**Risk and mitigation:** API entries expire after 30 days, so the processed text is stored. Without a tenant, prepared transcripts are used.

**Verified on:** 23 December 2026, documentation only. [Source](https://developers.google.com/workspace/meet/api/guides/artifacts)

**Open question:** Q1
