# Access Setup: First Two Hours

This checklist follows Section 6 of the brief. Its purpose is to create accounts and confirm access. No integration code is written here.

Facts below were checked on 23 December 2026. Menu names may differ slightly.

## Order of work

| Step | Time | Depends on the Interviewer? |
|---|---|---|
| 1. Send the requirements document | 5 min | No |
| 2. GitHub repository | 20 min | Visibility and approver (Q2) |
| 3. Fibery workspace | 15 min | No |
| 4. AI model access | 5 min | Yes (Q19) |
| 5. Google Cloud project | 25 min | No |
| 6. Google Workspace, Chat app and Meet | 30 min | Yes (Q1) |
| 7. Zoho Projects | 10 min | No |
| 8. Docker, local environment file and record | 5 min | No |

## 1. Send the requirements document

- [ ] Send [Requirements, Clarifying Questions and Assumptions](../../00-requirements-gathering.md). Q1 and Q2 affect this setup.

## 2. GitHub repository

- [ ] Create the repository and push this folder. It already contains the sample PRD, specification and SOP.
- [ ] Protect `main`: require a pull request, require one approval, and do not allow bypassing.
- [ ] Add the approver. A pull request author cannot approve their own pull request.
- [ ] Create a fine-grained token for this repository only: Contents and Pull requests (read and write), Metadata (read).

GitHub's plan page lists protected branches for private repositories only under paid plans. A public repository can use them for free.

## 3. Fibery workspace

- [ ] Create a free workspace and an API token.
- [ ] Confirm that a test database with a relation can be created.
- [ ] Check whether the API and webhooks work on the free plan. The pricing page does not say.

The free plan has 10 databases and 10 users. The data model has 22 entities, so Fibery holds only task-related records. The others stay in the local database.

## 4. AI model access

The main workflow uses Claude, but the Claude API has no free tier and the brief rules out paid plans. So I asked for a key or budget in Q19 rather than spending my own money. The model sits behind one interface, so any provider can be swapped in without changing the design.

Pick the first option that applies:

- [ ] If the Interviewer provides a Claude key or budget, create the key, set a spend limit, and record the exact model ID.
- [ ] Otherwise, if I already hold an OpenAI key, use that. It needs no new account and no free-tier request caps, and it supports JSON-schema structured outputs, which the pipeline relies on. Record the exact model ID.
- [ ] Otherwise, create a free Google AI Studio key for Gemini, which has a free tier, and record that this is a cost decision.

Do not add any new paid credit. If no key arrives today, the work still proceeds on a key I already hold or on the free-tier model, and Claude can replace it later.

## 5. Google Cloud project

- [ ] Create a project and enable the Calendar, Drive, Meet and Chat APIs.
- [ ] Configure the consent screen, add test users and create an OAuth client.

A personal Google account is enough for Calendar and Drive. It cannot be used to build a Chat app.

## 6. Google Workspace, Chat app and Meet

Requires a Workspace account, from either route:

| Route | What is needed |
|---|---|
| Tenant from the Interviewer | Account with permission to configure a Chat app, eight test users, and Business Standard or higher |
| 14-day trial | Agreement in Q1, payment details, usually a domain, and a cancellation reminder. Limited to 10 users. It becomes a paid plan if not cancelled. |

- [ ] Configure the Chat app in the Cloud project, with its name, event address and visibility.
- [ ] Add the test users and invite the app to a test space.
- [ ] Hold one short test meeting with transcription on, and confirm that the transcript appears in Drive.

Until then, Chat and Meet run in simulated mode with the [prepared transcripts](../../../tests/fixtures/README.md). This is the documented plan that Section 6 allows for Meet.

## 7. Zoho Projects

- [ ] Create a free account for the comparison, and record its limits and API access.

## 8. Docker and local environment file

- [ ] Start Docker Desktop and confirm that `docker info` shows a server version. No PostgreSQL account is needed, because the database runs in a container.
- [ ] Copy `.env.example` to `.env` and enter the values there only.
- [ ] Run `git status` and confirm that `.env` is not listed.
- [ ] Record what is available, blocked or limited in the [phase log](../00-phase-log.md).

## Sources

- [Chat apps need a Workspace account](https://developers.google.com/workspace/chat/troubleshoot-chat-apps)
- [Workspace trial terms](https://knowledge.workspace.google.com/admin/getting-started/about-your-google-workspace-free-trial)
- [Meet transcript editions](https://support.google.com/meet/answer/12849897)
- [Fibery pricing](https://fibery.com/pricing)
- [Zoho Projects pricing](https://www.zoho.com/projects/pricing/)
- [Claude API credits](https://support.claude.com/en/articles/8977456)
- [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [GitHub plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)
