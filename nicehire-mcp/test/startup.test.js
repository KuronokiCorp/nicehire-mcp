/**
 * Startup-message tests for the nicehire-mcp proxy: the auth-rejection branch of the
 * startup failure (the enforced endpoint answers an unauthenticated/invalid-token handshake
 * with HTTP 401 + JSON-RPC -32001, which must NOT be reported as "unable to reach"), and the
 * `--version` identity (the launching package reports itself — a persona wrapper prints its
 * own name/version, not the core engine's).
 *
 * Runner: node:test (`npm test` → `node --test test/`). No devDependencies.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const CORE_DIR = dirname(dirname(fileURLToPath(import.meta.url)))
const CLI_PATH = join(CORE_DIR, 'cli.js')
const TALENT_WRAPPER_DIR = join(CORE_DIR, '..', 'nicehire-mcp-talent')
const TALENT_CLI_PATH = join(TALENT_WRAPPER_DIR, 'cli.js')

/** Link the unpublished core into the talent wrapper the way `npm install` would (same helper as token.test.js). */
function linkTalentWrapper() {
  const linkDir = join(TALENT_WRAPPER_DIR, 'node_modules')
  const linkPath = join(linkDir, 'nicehire-mcp')
  if (!existsSync(linkPath)) {
    mkdirSync(linkDir, { recursive: true })
    symlinkSync(CORE_DIR, linkPath, 'dir')
  }
}

/** Run a bin to completion, capturing exit code, stdout, and stderr. */
function runCli(cliPath, args, env = {}) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [cliPath, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => {
      stdout += chunk
    })
    child.stderr.on('data', chunk => {
      stderr += chunk
    })
    child.on('close', code => resolve({ code, stdout, stderr }))
  })
}

/** Mock the ENFORCED endpoint: every request gets HTTP 401 + the JSON-RPC -32001 auth error. */
async function startAuthRejectingRemote() {
  const httpServer = http.createServer((req, res) => {
    res.writeHead(401, { 'content-type': 'application/json' })
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message:
            'Authentication required. Create a personal access token in your NiceHire dashboard settings and pass it as a Bearer token.',
        },
        id: null,
      })
    )
  })
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve))
  const { port } = httpServer.address()
  return { httpServer, url: `http://127.0.0.1:${port}/mcp` }
}

test('auth rejection at startup: says authentication failed + where to get a token, not "unable to reach"', async t => {
  const { httpServer, url } = await startAuthRejectingRemote()
  t.after(() => httpServer.close())

  const { code, stderr } = await runCli(CLI_PATH, ['--url', url, '--token', 'nh_mcp_revoked-or-bogus'])

  assert.equal(code, 1)
  assert.match(stderr, /authentication failed/)
  assert.match(stderr, /Settings → MCP access/)
  assert.match(stderr, /invalid or revoked/)
  assert.doesNotMatch(stderr, /unable to reach/, 'an auth rejection is not an unreachable remote')
  assert.doesNotMatch(stderr, /^\s+at /m, 'stderr must not contain a stack trace')
})

test('auth rejection with NO token: the same branch says no token was provided', async t => {
  const { httpServer, url } = await startAuthRejectingRemote()
  t.after(() => httpServer.close())

  const env = { ...process.env }
  delete env.NICEHIRE_MCP_TOKEN
  const child = spawn(process.execPath, [CLI_PATH, '--url', url], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env,
  })
  let stderr = ''
  child.stderr.on('data', chunk => {
    stderr += chunk
  })
  const code = await new Promise(resolve => child.on('close', resolve))

  assert.equal(code, 1)
  assert.match(stderr, /no access token provided/, 'the up-front note still prints')
  assert.match(stderr, /authentication failed/)
  assert.match(stderr, /no token was provided/)
  assert.doesNotMatch(stderr, /unable to reach/)
})

test('--version on the core bin prints the core package name and version', async () => {
  const { code, stdout } = await runCli(CLI_PATH, ['--version'])
  assert.equal(code, 0)
  assert.match(stdout.trim(), /^nicehire-mcp v\d+\.\d+\.\d+$/)
})

test('--version on a persona wrapper prints the WRAPPER package name and version, not the core', async () => {
  linkTalentWrapper()
  const { code, stdout } = await runCli(TALENT_CLI_PATH, ['--version'])
  assert.equal(code, 0)
  assert.match(stdout.trim(), /^nicehire-mcp-talent v\d+\.\d+\.\d+$/)
})
