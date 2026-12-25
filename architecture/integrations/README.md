# Integration Design

**Status:** version 0.4.0. The shared interfaces are in [ports.ts](../../integrations/ports.ts).

| Integration | Simulated | Live code | Used live |
|---|---|---|---|
| Language model | Recorded answers | [openai.ts](../../integrations/ai/openai.ts) | Yes |
| GitHub | Yes | [github.ts](../../integrations/github/github.ts) | Yes, several pull requests. A merge has not happened in a live run |
| Fibery | Yes | [fibery.ts](../../integrations/project-management/fibery.ts) | Yes, Scenarios A to E |
| Google Calendar | Yes | [calendar.ts](../../integrations/google-workspace/calendar.ts) | Yes, with one test calendar |
| Google Drive | Yes | [drive.ts](../../integrations/google-workspace/drive.ts) | Yes |
| Google Meet | Yes. A [signed webhook](../../src/server.ts) also accepts transcripts | No | No |
| Google Chat | Yes | No | No |
| MCP | Not needed | [server.ts](../../integrations/mcp/server.ts), over standard input and HTTP | Yes, with a real client |

## Design

| Integration | Operations needed | Sign-in | Main safeguard |
|---|---|---|---|
| Google Meet | List conference records, read transcripts | OAuth | Consent check before storage |
| Google Chat | Receive messages and button clicks, send messages | Chat app, signed requests | Each incoming event is processed once |
| Google Calendar | Read events of one test calendar, create an event | OAuth | Nobody is invited. The people are synthetic, so their names are stored in the event and no address is sent |
| Google Drive | Save a report as a working document, find it again | OAuth. The service sees only files it created | Approved documents are never written here |
| GitHub | Read files, create a branch, commit and pull request | Token for one repository | No merge operation exists in the code |
| Fibery | Create, read and update tasks, receive changes | API token | Idempotency key stored on the task |
| Language model | Create a report that follows the schema | API key | Schema and citation checks on every result |
| MCP | Offer the skills as tools and resources | Token over HTTP, none for a local process | Permission check for each tool call |
| Webhook | Receive transcripts and answers | HMAC signature with a time limit of five minutes | Fixed message forms, size limit |

## Rules for all integrations

- Agents use the same interface for the live and the simulated version. Live code is tested against fake servers, which can also produce failures.
- When a service limits requests, the client waits for the time it asks, or doubles the wait each time.
- Calls have a time limit. A timeout is recorded as an error, not as success.
- Credentials come from `.env` and are never logged.
- GitHub and Google are called through their APIs, because the service needs exact control over retries, duplicates and the missing merge operation.
- Fibery's MCP server needs browser sign-in, so the service uses the Fibery HTTP API.
