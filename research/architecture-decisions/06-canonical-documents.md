# 06. GitHub for approved documents, skills and prompts

**Status:** in use

**Options considered:** GitHub API, GitHub MCP server

**Chosen because:** Pull requests give review, history and approval in one place.

**Rejected because:**

- GitHub MCP server: read in the documentation, not tried. It supports remote and local use and a read-only mode. It also has the tool `merge_pull_request`, and the service should not have one. The API client contains only the five calls that are needed

**Cost:** Free. About 5 hours.

**Risk and mitigation:** GitHub lists protected branches on private repositories only for paid plans. The repository's visibility is decided in Q2, and the service blocks merging in any case.

**Verified on:** 23 December 2026, documentation. 23 and 24 December 2026, tested with one repository. [Plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [MCP server](https://github.com/github/github-mcp-server)

**Open question:** Q2
