# nicehire-mcp-employer

MCP connector for **employer (organization) accounts** on the [NiceHire](https://www.nicehire.ai)
jobs platform.

This is a thin launcher over the shared [`nicehire-mcp`](https://www.npmjs.com/package/nicehire-mcp)
connector: it runs the same local stdio ↔ Streamable HTTP proxy against the same remote endpoint
(`https://www.nicehire.ai/mcp`). Which tools your assistant sees is decided by the server from
the account your access token belongs to — this package is the employer-labelled way to run it.
The connector performs no writes.

## Access token (required)

The NiceHire MCP server requires a **personal access token** on every request. Log in at
[www.nicehire.ai](https://www.nicehire.ai) with your employer account, open your dashboard
**Settings → MCP access**, and create a token. The token is displayed once at creation — copy
it then. You can revoke it from the same page at any time.

Pass the token with the `NICEHIRE_MCP_TOKEN` environment variable or the `--token` flag (the
flag wins). It is forwarded to the server as an `Authorization: Bearer` header and sent nowhere
else.

## Tools for employer accounts

Shared tools, available to every authenticated account:

| Tool | What it does |
| --- | --- |
| `search_jobs` | Searches live job listings by keyword, location, company, and source, with pagination. |
| `get_job` | Returns the public detail of one job listing by its id, with a link to the posting on nicehire.ai. |
| `list_companies` | Lists hiring companies with a count of their live job listings. |
| `get_platform_overview` | Returns a factual description of the NiceHire platform, its apps, and the current pricing plan names and prices. |

Employer tools (read-only, scoped to the organizations the token's account belongs to):

| Tool | What it does |
| --- | --- |
| `my_job_postings` | Lists your organization's job postings, with pagination. |
| `applicants_for_job` | Lists the applications for one of your organization's job postings, with each applicant's name, title, and application status. |

Employer tools require the account to be a member of at least one organization on NiceHire.

## Install / configure

Requires Node.js 18 or newer for the `npx` variants. Replace `YOUR_TOKEN` with a token from
your employer dashboard (Settings → MCP access).

### Claude Code

```bash
claude mcp add nicehire-employer --env NICEHIRE_MCP_TOKEN=YOUR_TOKEN -- npx -y nicehire-mcp-employer
```

### Claude Desktop

Add to `claude_desktop_config.json` (Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "nicehire-employer": {
      "command": "npx",
      "args": ["-y", "nicehire-mcp-employer"],
      "env": { "NICEHIRE_MCP_TOKEN": "YOUR_TOKEN" }
    }
  }
}
```

### Codex CLI

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.nicehire_employer]
command = "npx"
args = ["-y", "nicehire-mcp-employer"]
env = { "NICEHIRE_MCP_TOKEN" = "YOUR_TOKEN" }
```

### Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{
  "mcpServers": {
    "nicehire-employer": {
      "command": "npx",
      "args": ["-y", "nicehire-mcp-employer"],
      "env": { "NICEHIRE_MCP_TOKEN": "YOUR_TOKEN" }
    }
  }
}
```

## Options

Identical to `nicehire-mcp` — `--token`, `--url`, `--version`, `--help`, and the
`NICEHIRE_MCP_TOKEN` / `NICEHIRE_MCP_URL` environment variables. This package contains no proxy
logic of its own; see the [`nicehire-mcp` README](https://www.npmjs.com/package/nicehire-mcp)
for how the proxy works.

## License

MIT
