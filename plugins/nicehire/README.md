# NiceHire for Codex and Claude Code

Review your hiring activity, search jobs or check a mentoring schedule in your assistant. Both clients connect directly to the NiceHire production MCP service over HTTPS. The plugin contains three skills and no executable scripts or hooks.

## Connect an account

Create a personal token from the MCP access page for your [employer](https://www.nicehire.ai/organization/settings/mcp), [job seeker](https://www.nicehire.ai/talent/settings/mcp) or [mentor](https://www.nicehire.ai/mentor/settings/mcp) account. Use separate tokens for separate clients to revoke them independently. Tools reflect the account's authorized roles.

Start the client from a trusted terminal with `NICEHIRE_MCP_TOKEN` set by your secret manager. For a single session, use a hidden prompt. In macOS zsh run

```zsh
read -rs 'NICEHIRE_MCP_TOKEN?NiceHire token: ' && export NICEHIRE_MCP_TOKEN
echo
```

In Bash run

```bash
read -rs -p 'NiceHire token: ' NICEHIRE_MCP_TOKEN && export NICEHIRE_MCP_TOKEN
echo
```

Keep the token out of chat, command arguments, shared files and source control. Environment variables may be inherited by child processes. Use a trusted workspace. Debug logs or raw MCP configuration and status reports can contain authorization headers. Never share those outputs. Launch the client from this same terminal. A GUI launched separately may not inherit this variable.

## Install in Codex CLI

```sh
codex plugin marketplace add KuronokiCorp/nicehire-mcp
codex plugin add nicehire@nicehire
codex
```

## Install in Claude Code

```sh
claude plugin marketplace add KuronokiCorp/nicehire-mcp
claude plugin install nicehire@nicehire
claude
```

Use the plugin in a new session. If you already configured a NiceHire server manually, use one connection at a time to avoid duplicate tools. Choose the plugin with publisher Vectech Limited from the NiceHire repository. Organization policies may restrict third-party marketplaces.

## Try a workflow

First ask “Use NiceHire to show a platform overview.” Then try one of the requests below. Codex can select a skill by name. In Claude Code you can also invoke the slash command.

| Claude Code skill | Request |
| --- | --- |
| `/nicehire:hiring` | Show my openings. Ask me which one to use before summarizing its applicant activity. |
| `/nicehire:job-search` | Find engineering roles in Hong Kong and compare their location and experience requirements. |
| `/nicehire:mentoring` | Show my upcoming mentoring sessions in Hong Kong time. |

These workflows only read data. The server controls tool visibility and permissions. A missing employer or mentor tool may mean the connected account lacks that role. Complete applications, hiring decisions, pipeline edits, calls and bookings in NiceHire. Review sensitive results before sharing them with anyone. Your AI client may process the data returned by NiceHire according to its own settings.

If you see an authorization error, verify that the terminal running the client has a nonempty token without printing it. Check the account and revocation status in NiceHire and restart the client. See the [MCP guide](https://www.nicehire.ai/mcp/docs), [privacy policy](https://www.nicehire.ai/privacy) and [terms](https://www.nicehire.ai/terms).

## Disconnect

Revoke the token in your NiceHire MCP settings, exit the client and run `unset NICEHIRE_MCP_TOKEN`. To uninstall, use `codex plugin remove nicehire@nicehire` or `claude plugin uninstall nicehire@nicehire`. Removing a plugin alone does not revoke a token.
