# nicehire-mcp

Official read-only [Model Context Protocol](https://modelcontextprotocol.io) connector for
**NiceHire**, a hiring platform. Connect an AI assistant (Claude Code, Claude Desktop, Codex CLI,
Cursor) to search live job postings and access your own NiceHire data.

## Install a plugin

Use the [NiceHire plugin setup guide](plugins/nicehire/README.md) to connect a personal token privately, install from this repository and try a hiring, job search or mentoring workflow.

| Client | Add this marketplace | Install |
| --- | --- | --- |
| Codex CLI | `codex plugin marketplace add KuronokiCorp/nicehire-mcp` | `codex plugin add nicehire@nicehire` |
| Claude Code | `claude plugin marketplace add KuronokiCorp/nicehire-mcp` | `claude plugin install nicehire@nicehire` |

Both plugins use the hosted MCP endpoint at `https://www.nicehire.ai/mcp`. The standalone packages below are also available for MCP clients that need a stdio proxy.

## Packages

| Package | Use |
|---|---|
| [`nicehire-mcp`](https://www.npmjs.com/package/nicehire-mcp) | General connector (all roles) |
| [`nicehire-mcp-talent`](https://www.npmjs.com/package/nicehire-mcp-talent) | Talent / job-seeker tools |
| [`nicehire-mcp-employer`](https://www.npmjs.com/package/nicehire-mcp-employer) | Employer tools |
| [`nicehire-mcp-mentor`](https://www.npmjs.com/package/nicehire-mcp-mentor) | Mentor tools |

All are v0.2.0, MIT-licensed, and depend only on `@modelcontextprotocol/sdk`.

## Standalone setup

If you use a standalone client, follow the [connector guide](nicehire-mcp/README.md) or the [NiceHire MCP documentation](https://www.nicehire.ai/mcp/docs). Keep personal access tokens out of chat and command arguments.

## Tools

Read-only. Shared: `search_jobs`, `get_job`, `list_companies`, `get_platform_overview`.
Role-scoped (with a token): talent — saved jobs, applications, recommendations; employer — job
postings, applicants; mentor — sessions, availability.

## Safety model

Personal access tokens (shown once, revocable), role-scoped tools, and **no write tools at all** —
the connector cannot apply, message, or modify anything on your behalf.

## License

MIT © Vectech Limited
