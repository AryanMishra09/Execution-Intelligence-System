# Integration Design

**Status:** design draft, version 0.1.0. No integration code is written before the Day 1 checkpoint.

| Integration | Operations needed | Sign-in | Main safeguard |
|---|---|---|---|
| Google Meet | List conference records, read transcripts | OAuth | Consent check before storage |
| Google Chat | Receive messages and button clicks, send messages | Chat app, signed requests | Each incoming event is processed once |
| Google Calendar | Read free and busy times, create an event | OAuth | Only test users can be invited |
| Google Drive | Search and read files, propose a revision | OAuth, smallest scope | Approved documents are never written here |
| GitHub | Read files, create a branch, commit and pull request | Token for one repository | No merge operation exists in the code |
| Fibery | Create, read and update tasks, receive changes | API token | Idempotency key stored on the task |
| Claude | Create a report that follows the schema | API key | Schema and citation checks on every result |
| MCP | Offer the implemented skills as tools | Local connection for the demonstration | Permission check for each tool call |

## Rules for all integrations

- Live and simulated versions pass the same tests.
- When a service limits requests, the client waits for the time it asks, or doubles the wait each time.
- Calls have a time limit. A timeout is recorded as an error, not as success.
- Credentials come from `.env` and are never logged.
- For Google and GitHub, I check the maintained MCP server first and record why if I use the API instead.
- Fibery's MCP server needs browser sign-in, so the service uses the Fibery HTTP API.
