# 07. Fibery as the system of record for tasks

**Status:** in use

**Options considered:** Fibery, Zoho Projects, Huly

**Chosen because:** It scores highest, mainly for custom fields, API and MCP.

**Rejected because:**

- Zoho Projects: custom task fields need the Enterprise plan
- Huly: no webhooks or MCP found in the pages read

**Cost:** Free plan with 10 databases and 10 users. About 8 hours.

**Risk and mitigation:** The free plan allows 10 databases, so only tasks go to Fibery. API access on the free plan works. Webhooks were not tested, so a change by a person is read when the service next works on the task.

**Verified on:** 23 December 2026, documentation. 24 December 2026, tested with all scenarios. [Source](https://fibery.com/pricing)

**Open question:** Q6
