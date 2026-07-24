/**
 * nicehire-mcp — stdio ↔ remote Streamable HTTP proxy for the NiceHire MCP server.
 *
 * MCP clients that only speak stdio (Claude Desktop, Codex CLI, Cursor, `claude mcp add ... npx`)
 * launch a binary built on this module; it connects upstream to the remote NiceHire MCP endpoint
 * over Streamable HTTP and forwards tool traffic both ways:
 *
 *   MCP client ──stdio── [this process] ──Streamable HTTP── https://www.nicehire.ai/mcp
 *
 * What is proxied:
 *   - initialize   — the local server advertises the REMOTE server's name/version, its `tools`
 *                    capability, and its instructions, captured during the upstream handshake.
 *   - tools/list   — forwarded verbatim (including pagination cursors).
 *   - tools/call   — forwarded verbatim.
 *   - ping         — answered locally by the SDK (the remote is stateless HTTP; there is no
 *                    upstream liveness to report beyond per-request errors).
 *
 * Authentication: the remote server requires a personal access token, created in the NiceHire
 * dashboard (Settings → MCP access). The token is read from the `--token` flag or the
 * NICEHIRE_MCP_TOKEN environment variable (flag wins) and forwarded upstream as
 * `Authorization: Bearer <token>` via the transport's `requestInit.headers` — the SDK spreads
 * those over its own headers on every request, GET stream and POST alike. Without a token the
 * proxy prints a stderr note saying where to get one and still attempts the upstream
 * handshake; because the remote endpoint rejects every unauthenticated request, that startup
 * fails with the authentication message below (against an endpoint that does not enforce
 * auth, e.g. a local mock via --url, startup proceeds). The token is never printed and never
 * sent anywhere but the configured endpoint.
 *
 * Reuse: `runProxy({ url?, token?, banner?, pkg? })` is the whole program. The persona wrapper
 * packages (nicehire-mcp-talent / -employer / -mentor) are nothing but a bin that calls it with
 * their own package.json name/version — they contain no proxy logic, so they cannot drift from
 * this file. The passed identity changes only what the stderr lines and `--version` call the
 * process; which tools an account gets is decided by the SERVER from the token's user, never
 * by the wrapper.
 *
 * Error posture: a startup failure prints one clean line to stderr and exits 1 (no stack
 * trace) — an authentication rejection (HTTP 401 / JSON-RPC -32001) says authentication
 * failed and points at where to get a token; any other failure reports the remote as
 * unreachable. A failure during a proxied request is returned to the client as a JSON-RPC
 * error via McpError — the process never crashes on a tool error.
 */
import process from 'node:process'
import { createRequire } from 'node:module'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  McpError,
  ErrorCode,
} from '@modelcontextprotocol/sdk/types.js'

const require = createRequire(import.meta.url)
/** @type {{ name: string, version: string }} */
const pkg = require('./package.json')

const DEFAULT_URL = 'https://www.nicehire.ai/mcp'
const TOKEN_HELP =
  'Create a personal access token in your NiceHire dashboard (Settings → MCP access at https://www.nicehire.ai) ' +
  'and pass it with --token or the NICEHIRE_MCP_TOKEN environment variable.'

/**
 * Print one clean line to stderr and exit non-zero. Never a stack trace: this process's stdout
 * belongs to the MCP stdio protocol and its stderr is what the launching client shows the user.
 * @param {string} banner
 * @param {string} message
 * @returns {never}
 */
function fatal(banner, message) {
  console.error(`${banner}: ${message}`)
  process.exit(1)
}

/**
 * Parse the CLI arguments. Only `--url`, `--token`, `--help`/`-h`, and `--version` exist.
 * Precedence for both url and token: flag > environment variable > programmatic default.
 * @param {string[]} argv
 * @param {{ banner: string, url: string, token: string | undefined }} defaults
 * @returns {{ url: string, token: string | undefined, help: boolean, version: boolean }}
 */
function parseArgs(argv, { banner, url: urlDefault, token: tokenDefault }) {
  let url = process.env.NICEHIRE_MCP_URL || urlDefault
  let token = process.env.NICEHIRE_MCP_TOKEN || tokenDefault
  let help = false
  let version = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--url') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        fatal(banner, '--url requires a value, e.g. --url https://www.nicehire.ai/mcp')
      }
      url = next
      i++
    } else if (arg.startsWith('--url=')) {
      url = arg.slice('--url='.length)
    } else if (arg === '--token') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) {
        fatal(banner, '--token requires a value (a NiceHire personal access token)')
      }
      token = next
      i++
    } else if (arg.startsWith('--token=')) {
      token = arg.slice('--token='.length)
    } else if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--version') {
      version = true
    } else {
      fatal(banner, `unknown argument: ${arg} (see --help)`)
    }
  }
  return { url, token, help, version }
}

/**
 * Convert any upstream failure into a proper JSON-RPC error for the downstream client.
 * An McpError from the remote passes through unchanged; anything else (network failure,
 * malformed response) becomes an InternalError with a short message and no internals.
 * @param {unknown} err
 * @returns {McpError}
 */
function toMcpError(err) {
  if (err instanceof McpError) return err
  const detail = err instanceof Error ? err.message : String(err)
  return new McpError(ErrorCode.InternalError, `Request to the remote NiceHire MCP server failed: ${detail}`)
}

/**
 * Classify a startup (handshake) failure: the enforced endpoint answers a missing or invalid
 * token with HTTP 401 carrying JSON-RPC error -32001. The SDK client surfaces that either as
 * an McpError with the server's code or as a plain Error whose message embeds the HTTP status
 * and response body. Anything else is treated as unreachability.
 * @param {unknown} err
 * @returns {boolean}
 */
function isAuthFailure(err) {
  if (err instanceof McpError && err.code === -32001) return true
  const msg = err instanceof Error ? err.message : String(err)
  return /HTTP 401\b/.test(msg) || msg.includes('-32001') || /\bUnauthorized\b/.test(msg)
}

/**
 * The whole proxy program: parse args, connect upstream (with the token as a Bearer header when
 * present), then serve MCP over stdio. Wrappers call this with their own package identity.
 * @param {{ url?: string, token?: string, banner?: string, pkg?: { name: string, version: string } }} [options]
 *   url    — default endpoint when neither --url nor NICEHIRE_MCP_URL is given.
 *   token  — default token when neither --token nor NICEHIRE_MCP_TOKEN is given.
 *   banner — the name this process reports on stderr (defaults to `pkg.name`).
 *   pkg    — the invoking package's { name, version } (a wrapper passes its own package.json),
 *            reported by `--version`, the stderr banner, and the upstream client handshake.
 *            Defaults to this core package.
 * @returns {Promise<void>} resolves once the stdio server is connected; on any startup error the
 *   process exits 1 after one stderr line (never an unhandled rejection).
 */
export function runProxy({ url: urlDefault = DEFAULT_URL, token: tokenDefault, banner, pkg: pkgInfo = pkg } = {}) {
  const name = banner ?? pkgInfo.name
  return main({ urlDefault, tokenDefault, banner: name, pkgInfo }).catch(err => {
    fatal(name, err instanceof Error ? err.message : String(err))
  })
}

async function main({ urlDefault, tokenDefault, banner, pkgInfo }) {
  const { url, token, help, version } = parseArgs(process.argv.slice(2), {
    banner,
    url: urlDefault,
    token: tokenDefault,
  })

  if (help) {
    console.log(
      `Usage: ${banner} [--url <endpoint>] [--token <access token>]\n\n` +
        `Starts a stdio MCP server that proxies to the remote NiceHire MCP endpoint.\n` +
        `Default endpoint: ${urlDefault}\n` +
        `Override with --url or the NICEHIRE_MCP_URL environment variable.\n\n` +
        `The remote server requires a personal access token on every request.\n${TOKEN_HELP}`
    )
    return
  }
  if (version) {
    // The invoking package's own identity: a wrapper bin reports itself, not the core engine.
    console.log(`${pkgInfo.name} v${pkgInfo.version}`)
    return
  }

  let endpoint
  try {
    endpoint = new URL(url)
  } catch {
    fatal(banner, `invalid endpoint URL: ${url}`)
  }

  if (!token) {
    // Stated up front, where the launching client surfaces stderr to the user: against the
    // enforced NiceHire endpoint the tokenless handshake below will fail with an auth error.
    console.error(`${banner}: no access token provided — the NiceHire MCP server requires one. ${TOKEN_HELP}`)
  }

  // Upstream first: the handshake yields the remote serverInfo/capabilities that the
  // downstream initialize response must advertise. `requestInit.headers` are spread over the
  // SDK's own headers on every upstream request, so the Bearer token rides on all of them.
  const upstream = new Client({ name: pkgInfo.name, version: pkgInfo.version })
  try {
    await upstream.connect(
      new StreamableHTTPClientTransport(
        endpoint,
        token ? { requestInit: { headers: { Authorization: `Bearer ${token}` } } } : undefined
      )
    )
  } catch (err) {
    if (isAuthFailure(err)) {
      console.error(
        `${banner}: authentication failed — the NiceHire MCP server rejected this connection` +
          `${token ? ' (the token may be invalid or revoked)' : ' (no token was provided)'}. ${TOKEN_HELP}`
      )
    } else {
      console.error(`${banner}: unable to reach the remote MCP server at ${endpoint.href}`)
    }
    fatal(banner, err instanceof Error ? err.message : String(err))
  }

  const remoteInfo = upstream.getServerVersion() ?? { name: pkgInfo.name, version: pkgInfo.version }
  const remoteCapabilities = upstream.getServerCapabilities() ?? {}
  const instructions = upstream.getInstructions()

  // Advertise only what this proxy actually forwards: the remote's `tools` capability.
  // Other capabilities (resources, prompts, ...) are not proxied, so advertising them
  // would promise methods that would then fail with MethodNotFound.
  const server = new Server(remoteInfo, {
    capabilities: { tools: remoteCapabilities.tools ?? {} },
    ...(instructions ? { instructions } : {}),
  })

  server.setRequestHandler(ListToolsRequestSchema, async request => {
    try {
      return await upstream.listTools(request.params)
    } catch (err) {
      throw toMcpError(err)
    }
  })

  server.setRequestHandler(CallToolRequestSchema, async request => {
    try {
      return await upstream.callTool(request.params)
    } catch (err) {
      throw toMcpError(err)
    }
  })

  const shutdown = async () => {
    try {
      await server.close()
      await upstream.close()
    } finally {
      process.exit(0)
    }
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  await server.connect(new StdioServerTransport())
  // Startup note goes to stderr: stdout is reserved for the MCP protocol.
  console.error(`${banner} v${pkgInfo.version}: proxying stdio <-> ${endpoint.href}`)
}
