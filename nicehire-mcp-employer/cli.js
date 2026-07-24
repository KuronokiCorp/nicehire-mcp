#!/usr/bin/env node
// nicehire-mcp-employer — employer-persona launcher for the shared NiceHire MCP connector.
// All proxy logic lives in the core `nicehire-mcp` package (drift rule: one implementation);
// this bin only passes its own package identity (stderr banner + --version). The tool set
// comes from the token's account, server-side.
import { createRequire } from 'node:module'
import { runProxy } from 'nicehire-mcp'

const pkg = createRequire(import.meta.url)('./package.json')

runProxy({ banner: pkg.name, pkg })
