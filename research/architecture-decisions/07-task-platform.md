# 07. Fibery as the system of record for tasks

**Status:** in use

**Options considered:** Fibery, Zoho Projects, Huly

**Chosen because:** It scores highest, mainly for custom fields, API and MCP.

**Rejected because:**

- Zoho Projects: custom task fields need the Enterprise plan
- Huly: no webhooks or MCP found in the pages read

**Cost:** Free plan with 10 databases and 10 users. About 8 hours.

**Risk and mitigation:** The free plan allows 10 databases, so only tasks go to Fibery. API access on the free plan works. Webhooks were not tested, so the service compares every open task with Fibery once an hour, and also before it works on a task.

**Verified on:** 23 December 2026, documentation. 24 December 2026, tested with Scenarios A to E. [Source](https://fibery.com/pricing)

**Open question:** None. The brief answers Q6
