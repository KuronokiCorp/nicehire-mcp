# nicehire-mcp

Official read-only [Model Context Protocol](https://modelcontextprotocol.io) connector for
**NiceHire**, a hiring platform. Connect an AI assistant (Claude Code, Claude Desktop, Codex CLI,
Cursor) to search live job postings and access your own NiceHire data.

This repository holds the **connector packages** — thin stdio↔HTTP proxies to the hosted MCP
endpoint at `https://www.nicehire.ai/mcp`. They contain no business logic and no secrets; the
server runs on the NiceHire platform.

## Packages

| Package | Use |
|---|---|
| [`nicehire-mcp`](https://www.npmjs.com/package/nicehire-mcp) | General connector (all roles) |
| [`nicehire-mcp-talent`](https://www.npmjs.com/package/nicehire-mcp-talent) | Talent / job-seeker tools |
| [`nicehire-mcp-employer`](https://www.npmjs.com/package/nicehire-mcp-employer) | Employer tools |
| [`nicehire-mcp-mentor`](https://www.npmjs.com/package/nicehire-mcp-mentor) | Mentor tools |

All are v0.2.0, MIT-licensed, and depend only on `@modelcontextprotocol/sdk`.

## Install (Claude Code)

```bash
claude mcp add nicehire --env NICEHIRE_MCP_TOKEN=YOUR_TOKEN -- npx -y nicehire-mcp
```

Or connect to the remote endpoint directly:

```bash
claude mcp add --transport http nicehire https://www.nicehire.ai/mcp
```

Get a personal access token from the NiceHire dashboard (Settings → MCP access). Full setup
docs for every client: **https://www.nicehire.ai/mcp/docs**

## Tools

Read-only. Shared: `search_jobs`, `get_job`, `list_companies`, `get_platform_overview`.
Role-scoped (with a token): talent — saved jobs, applications, recommendations; employer — job
postings, applicants; mentor — sessions, availability.

## Safety model

Personal access tokens (shown once, revocable), role-scoped tools, and **no write tools at all** —
the connector cannot apply, message, or modify anything on your behalf.

## License

MIT © Vectech Limited
