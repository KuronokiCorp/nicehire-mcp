# nicehire-mcp

Official [Model Context Protocol](https://modelcontextprotocol.io) connector for
**NiceHire**, a hiring platform. Connect an AI assistant (Claude Code, Claude Desktop, Codex CLI,
Cursor) to search live job postings and access your own NiceHire data.

## Install a plugin

Use the [NiceHire plugin setup guide](plugins/nicehire/README.md) to sign in through your browser, install from this repository and try a hiring, job search or mentoring workflow.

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

## Access and approvals

The 1.1.0 plugins use browser sign-in. The tools available depend on your account, organization and permissions. Start with read access. Eligible employers can opt in to screening summaries, and managers can prepare pipeline changes. Review and confirm each proposed change in NiceHire before it takes effect. The plugin cannot make hiring decisions, contact candidates or place calls.

The standalone packages still use personal access tokens. Revoke any grant or unused token in NiceHire when you no longer need it.

## License

MIT © Vectech Limited
