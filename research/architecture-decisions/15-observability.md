# 15. Structured logs and an execution events table

**Status:** proposed

**Options considered:** Logs and events table, OpenTelemetry

**Chosen because:** Latency and chronology can be calculated with queries on the same data.

**Rejected because:**

- OpenTelemetry: useful across many services, but this is one service

**Cost:** Free. About 5 hours.

**Risk and mitigation:** Missing events hide problems. Tests check that each scenario step emits its event.

**Verified on:** Not a tool check. Based on: Brief, Section 7.2

**Open question:** Q12, Q13
