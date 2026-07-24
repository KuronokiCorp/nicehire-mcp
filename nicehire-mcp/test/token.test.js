/**
 * Token-forwarding tests for the nicehire-mcp proxy (Phase 2), plus the persona-wrapper smoke
 * test. Same harness pattern as proxy.test.js: a LOCAL mock Streamable HTTP MCP server, the real
 * bin as a child process over stdio, the SDK client driving it — but here the mock also RECORDS
 * the Authorization header of every HTTP request, so the assertions are about what actually went
 * over the wire, not about what the proxy claims to send.
 *
 * Runner: node:test (`npm test` → `node --test test/`). No devDependencies.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'

const CORE_DIR = dirname(dirname(fileURLToPath(import.meta.url)))
const CLI_PATH = join(CORE_DIR, 'cli.js')
const TALENT_WRAPPER_DIR = join(CORE_DIR, '..', 'nicehire-mcp-talent')
const TALENT_CLI_PATH = join(TALENT_WRAPPER_DIR, 'cli.js')

/** Mock remote MCP server with one echo tool (same shape as proxy.test.js). */
function buildMockServer() {
  const server = new Server(
    { name: 'nicehire-mock-remote', version: '9.9.9' },
    { capabilities: { tools: {} } }
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'search_jobs',
        description: 'mock search tool',
        inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      },
    ],
  }))
  server.setRequestHandler(CallToolRequestSchema, async request => ({
    content: [{ type: 'text', text: `results for ${request.params.arguments?.query ?? '(none)'}` }],
  }))
  return server
}

/**
 * Start the mock remote (stateless Streamable HTTP, fresh Server + transport per request) and
 * record the Authorization header of EVERY incoming HTTP request into `authHeaders`.
 */
async function startMockRemote() {
  /** @type {(string | null)[]} */
  const authHeaders = []
  const httpServer = http.createServer(async (req, res) => {
    authHeaders.push(req.headers.authorization ?? null)
    try {
      let body = ''
      for await (const chunk of req) body += chunk
      const parsed = body ? JSON.parse(body) : undefined
      const server = buildMockServer()
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
      res.on('close', () => {
        transport.close()
        server.close()
      })
      await server.connect(transport)
      await transport.handleRequest(req, res, parsed)
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500).end(JSON.stringify({ error: String(err) }))
      }
    }
  })
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve))
  const { port } = httpServer.address()
  return { httpServer, url: `http://127.0.0.1:${port}/mcp`, authHeaders }
}

/** Connect a client to a bin over stdio, collecting the child's stderr. */
async function connectStdio(t, cliPath, { args = [], env = {} } = {}) {
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cliPath, ...args],
    env: { ...process.env, ...env },
    stderr: 'pipe',
  })
  let stderr = ''
  transport.stderr?.on('data', chunk => {
    stderr += chunk
  })
  await client.connect(transport)
  t.after(() => client.close())
  return { client, getStderr: () => stderr }
}

test('--token flag: every upstream request carries Authorization: Bearer <token>', async t => {
  const { httpServer, url, authHeaders } = await startMockRemote()
  t.after(() => httpServer.close())

  const { client } = await connectStdio(t, CLI_PATH, {
    args: ['--url', url, '--token', 'flag-token-123'],
  })

  const { tools } = await client.listTools()
  assert.equal(tools[0].name, 'search_jobs')
  const result = await client.callTool({ name: 'search_jobs', arguments: { query: 'analyst' } })
  assert.equal(result.content[0].text, 'results for analyst')

  // initialize + tools/list + tools/call — the header must be on every single request.
  assert.ok(authHeaders.length >= 3, `expected >=3 requests, saw ${authHeaders.length}`)
  for (const h of authHeaders) {
    assert.equal(h, 'Bearer flag-token-123')
  }
})

test('NICEHIRE_MCP_TOKEN env is forwarded, and the --token flag wins over it', async t => {
  const { httpServer, url, authHeaders } = await startMockRemote()
  t.after(() => httpServer.close())

  // env only
  const envRun = await connectStdio(t, CLI_PATH, {
    args: ['--url', url],
    env: { NICEHIRE_MCP_TOKEN: 'env-token-456' },
  })
  await envRun.client.listTools()
  assert.ok(authHeaders.length > 0)
  for (const h of authHeaders) assert.equal(h, 'Bearer env-token-456')

  // flag beats env
  authHeaders.length = 0
  const bothRun = await connectStdio(t, CLI_PATH, {
    args: ['--url', url, '--token', 'flag-wins-789'],
    env: { NICEHIRE_MCP_TOKEN: 'env-token-456' },
  })
  await bothRun.client.listTools()
  assert.ok(authHeaders.length > 0)
  for (const h of authHeaders) assert.equal(h, 'Bearer flag-wins-789')
})

test('no token: proxy still starts and proxies, sends NO Authorization header, and says where to get a token', async t => {
  const { httpServer, url, authHeaders } = await startMockRemote()
  t.after(() => httpServer.close())

  // Env scrubbed so a developer's real NICEHIRE_MCP_TOKEN cannot leak into the assertion.
  const env = { ...process.env }
  delete env.NICEHIRE_MCP_TOKEN
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI_PATH, '--url', url],
    env,
    stderr: 'pipe',
  })
  let stderr = ''
  transport.stderr?.on('data', chunk => {
    stderr += chunk
  })
  await client.connect(transport)
  t.after(() => client.close())

  const { tools } = await client.listTools()
  assert.equal(tools[0].name, 'search_jobs')

  assert.ok(authHeaders.length > 0)
  for (const h of authHeaders) assert.equal(h, null, 'no Authorization header may be sent without a token')

  assert.match(stderr, /no access token provided/)
  assert.match(stderr, /Settings → MCP access/)
  assert.match(stderr, /NICEHIRE_MCP_TOKEN/)
})

test('wrapper smoke: nicehire-mcp-talent bin round-trips through the core with the env token', async t => {
  // The wrapper depends on `nicehire-mcp@^0.2.0`, which is not published yet — link it the way
  // `npm install` would, with a node_modules symlink into the sibling core package. Node resolves
  // the symlink to its real path, so the core's own node_modules (the SDK) keeps resolving.
  const linkDir = join(TALENT_WRAPPER_DIR, 'node_modules')
  const linkPath = join(linkDir, 'nicehire-mcp')
  if (!existsSync(linkPath)) {
    mkdirSync(linkDir, { recursive: true })
    symlinkSync(CORE_DIR, linkPath, 'dir')
  }

  const { httpServer, url, authHeaders } = await startMockRemote()
  t.after(() => httpServer.close())

  const { client, getStderr } = await connectStdio(t, TALENT_CLI_PATH, {
    args: ['--url', url],
    env: { NICEHIRE_MCP_TOKEN: 'talent-token-abc' },
  })

  // Full round-trip through wrapper bin → core runProxy → HTTP mock.
  const { tools } = await client.listTools()
  assert.equal(tools[0].name, 'search_jobs')
  const result = await client.callTool({ name: 'search_jobs', arguments: { query: 'mentor' } })
  assert.equal(result.content[0].text, 'results for mentor')

  // The token went over the wire on every request.
  assert.ok(authHeaders.length >= 3)
  for (const h of authHeaders) assert.equal(h, 'Bearer talent-token-abc')

  // The wrapper's only contribution — the persona banner — is what stderr reports.
  assert.match(getStderr(), /nicehire-mcp-talent v\d+\.\d+\.\d+: proxying stdio/)
})
