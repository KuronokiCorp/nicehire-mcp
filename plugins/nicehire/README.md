# NiceHire 1.1.0

Search jobs, review hiring activity, check mentoring schedules and inspect screening summaries. Managers can also prepare hiring pipeline changes for review in NiceHire.

## Install

Run the commands for your client in a terminal. For a local installation, extract the marketplace ZIP and replace the repository name with the absolute path of the extracted directory.

### Codex CLI

```sh
codex plugin marketplace add KuronokiCorp/nicehire-mcp
codex plugin add nicehire@nicehire
```

### Claude Code

```sh
claude plugin marketplace add KuronokiCorp/nicehire-mcp
claude plugin install nicehire@nicehire
```

If you already use 1.0.0, refresh the NiceHire marketplace in your client and update the plugin. Restart your client and check that it shows version 1.1.0. This version uses browser sign-in instead of reading `NICEHIRE_MCP_TOKEN`. Revoke the old token once you have checked that no other clients need it.

## Connect

Open NiceHire in your client's MCP settings and sign in on [www.nicehire.ai](https://www.nicehire.ai/mcp/docs). Complete any MFA privately. Check the account, organization and permissions before approving. Never paste a password, token, authorization code or private approval link into chat.

Start with `nicehire:read`. Try “Show my saved jobs”, “Summarize my open jobs” or “List my mentoring sessions this week”. Available tools depend on your role and the access you grant.

- With `pipeline:prepare`, an authorized manager can ask “Prepare a copy of my hiring pipeline for review”. Check the organization, job and stages before confirming in NiceHire. A preview does not change a pipeline.
- With `screening:read`, eligible employers can review summaries and call history where enabled. Private evidence stays in NiceHire. The plugin cannot make hiring decisions, contact candidates or place calls.

## Disconnect

Disconnect in the client and revoke the corresponding grant in NiceHire settings. Uninstalling alone does not revoke access. If you cannot revoke the grant, contact support.

[Help](https://www.nicehire.ai/contact) · [Privacy](https://www.nicehire.ai/privacy) · [Terms](https://www.nicehire.ai/terms)
