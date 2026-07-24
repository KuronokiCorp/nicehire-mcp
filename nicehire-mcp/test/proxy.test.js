/**
 * Integration test for the nicehire-mcp stdio↔HTTP proxy.
 *
 * Spins up a LOCAL mock Streamable HTTP MCP server (the same stateless per-request pattern the
 * production endpoint uses: fresh Server + fresh transport per POST, no session id), then launches
 * the real `cli.js` as a child process over stdio and drives it with the SDK client — so the whole
 * chain client → stdio → proxy → HTTP → remote is exercised, not a mocked slice of it.
 *
 * Runner: node:test (`npm test` → `node --test test/`). No devDependencies.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'

const CLI_PATH = fileURLToPath(new URL('../cli.js', import.meta.url))

/** Build the mock remote MCP server: one tool that echoes, one that throws. */
function buildMockServer() {
  const server = new Server(
    { name: 'nicehire-mock-remote', version: '9.9.9' },
    { capabilities: { tools: {} }, instructions: 'mock instructions' }
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'search_jobs',
        description: 'mock search tool',
        inputSchema: {
          type: 'object',
          properties: { query: { type: 'string' } },
        },
      },
    ],
  }))
  server.setRequestHandler(CallToolRequestSchema, async request => {
    if (request.params.name === 'boom') {
      throw new Error('deliberate upstream failure')
    }
    return {
      content: [
        { type: 'text', text: `results for ${request.params.arguments?.query ?? '(none)'}` },
      ],
    }
  })
  return server
}

/**
 * Start the mock remote over plain node:http, stateless Streamable HTTP:
 * a fresh Server + transport per request, `sessionIdGenerator: undefined`.
 */
async function startMockRemote() {
  const httpServer = http.createServer(async (req, res) => {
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
  return { httpServer, url: `http://127.0.0.1:${port}/mcp` }
}

test('proxy round-trip: initialize + tools/list + tools/call + ping over stdio', async t => {
  const { httpServer, url } = await startMockRemote()
  t.after(() => httpServer.close())

  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI_PATH, '--url', url],
    stderr: 'ignore',
  })
  await client.connect(transport)
  t.after(() => client.close())

  // initialize — the proxy must advertise the REMOTE server's identity and instructions.
  assert.deepEqual(client.getServerVersion(), { name: 'nicehire-mock-remote', version: '9.9.9' })
  assert.equal(client.getInstructions(), 'mock instructions')
  assert.ok(client.getServerCapabilities().tools, 'tools capability advertised')

  // tools/list — forwarded verbatim.
  const { tools } = await client.listTools()
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, 'search_jobs')
  assert.equal(tools[0].description, 'mock search tool')

  // tools/call — arguments and result cross both hops intact.
  const result = await client.callTool({ name: 'search_jobs', arguments: { query: 'analyst' } })
  assert.equal(result.content[0].type, 'text')
  assert.equal(result.content[0].text, 'results for analyst')

  // ping — answered without error.
  await client.ping()
})

test('an upstream tool failure surfaces as a JSON-RPC error and does not kill the proxy', async t => {
  const { httpServer, url } = await startMockRemote()
  t.after(() => httpServer.close())

  const client = new Client({ name: 'test-client', version: '0.0.0' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [CLI_PATH, '--url', url],
      stderr: 'ignore',
    })
  )
  t.after(() => client.close())

  // The throwing tool must reject with a JSON-RPC error, not crash the child process.
  await assert.rejects(client.callTool({ name: 'boom', arguments: {} }))

  // Proof of life: the same stdio session still answers requests afterwards.
  const { tools } = await client.listTools()
  assert.equal(tools[0].name, 'search_jobs')
})

test('unreachable remote: clean one-line stderr, exit code 1, no stack trace', async () => {
  // Port 9 (discard) on localhost refuses connections immediately.
  const child = spawn(process.execPath, [CLI_PATH, '--url', 'http://127.0.0.1:9/mcp'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let stderr = ''
  child.stderr.on('data', chunk => {
    stderr += chunk
  })
  const code = await new Promise(resolve => child.on('close', resolve))

  assert.equal(code, 1)
  assert.match(stderr, /unable to reach the remote MCP server at http:\/\/127\.0\.0\.1:9\/mcp/)
  assert.doesNotMatch(stderr, /^\s+at /m, 'stderr must not contain a stack trace')
})
