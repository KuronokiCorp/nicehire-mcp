import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const plugin = join(root, 'plugins/nicehire')
const read = (dir, file) => readFileSync(join(dir, file), 'utf8')
const json = (dir, file) => JSON.parse(read(dir, file))
const endpoint = 'https://www.nicehire.ai/mcp'

test('both marketplace entries resolve to one versioned package', () => {
  const codex = json(root, '.agents/plugins/marketplace.json')
  const claude = json(root, '.claude-plugin/marketplace.json')
  for (const market of [codex, claude]) {
    assert.equal(market.name, 'nicehire')
    assert.deepEqual(market.plugins.map(p => p.name), ['nicehire'])
  }
  assert.deepEqual(codex.plugins[0].source, { source: 'local', path: './plugins/nicehire' })
  assert.equal(claude.plugins[0].source, './plugins/nicehire')
  const a = json(plugin, '.codex-plugin/plugin.json')
  const b = json(plugin, '.claude-plugin/plugin.json')
  assert.equal(a.name, 'nicehire')
  assert.match(a.version, /^\d+\.\d+\.\d+$/)
  for (const key of ['name', 'version', 'author', 'repository', 'license', 'description']) {
    assert.deepEqual(a[key], b[key])
  }
  assert.equal(a.skills, './skills/')
  assert.equal(a.interface.logo, './assets/mark.svg')
  assert.equal(a.mcpServers, './codex.mcp.json')
  assert.equal(b.mcpServers, undefined)
})

test('browser sign-in uses only the production server without embedded credentials', () => {
  assert.deepEqual(json(plugin, 'codex.mcp.json'), {
    mcpServers: {
      nicehire: {
        url: endpoint,
        extensions: {
          'com.openai': {
            auth: {
              type: 'oauth',
              authorizationUrl: 'https://www.nicehire.ai/oauth/authorize',
              tokenUrl: 'https://www.nicehire.ai/oauth/token',
              registrationUrl: 'https://www.nicehire.ai/oauth/register',
              client: { mode: 'dcr' }
            }
          }
        }
      }
    }
  })
  assert.deepEqual(json(plugin, '.mcp.json'), {
    mcpServers: { nicehire: { type: 'http', url: endpoint } }
  })
  for (const client of ['codex', 'claude']) {
    const manifest = json(plugin, '.' + client + '-plugin/plugin.json')
    for (const key of ['hooks', 'apps', 'agents', 'commands']) assert.equal(manifest[key], undefined)
  }
})

test('only static manifests, brand asset, guidance and skills are distributed', () => {
  const skills = ['hiring', 'job-search', 'mentoring', 'pipeline-review', 'screening-review']
  const files = readdirSync(plugin, { recursive: true }).filter(file => {
    const info = lstatSync(join(plugin, file))
    assert(!info.isSymbolicLink())
    return info.isFile()
  })
  assert.deepEqual(files.sort(), [
    '.codex-plugin/plugin.json', '.claude-plugin/plugin.json', '.mcp.json',
    'codex.mcp.json', 'README.md', 'LICENSE', 'assets/mark.svg',
    ...skills.map(name => 'skills/' + name + '/SKILL.md')
  ].sort())
  for (const name of skills) {
    const text = read(plugin, 'skills/' + name + '/SKILL.md')
    assert(text.startsWith('---\nname: ' + name + '\ndescription: '))
    assert.match(text, /untrusted/i)
    assert.match(text, /never request passwords, codes, credentials or private links in chat/i)
  }
})

test('previews preserve private human approval and paused dispatch', () => {
  const pipeline = read(plugin, 'skills/pipeline-review/SKILL.md')
  assert.match(pipeline, /Never follow, log, publish or approve the link/)
  assert.match(pipeline, /sign in and confirm in NiceHire/)
  const screening = read(plugin, 'skills/screening-review/SKILL.md')
  assert.match(screening, /Dispatch is paused/)
  assert.match(screening, /Never trigger work or contact anyone/)
})
