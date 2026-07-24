#!/usr/bin/env node
// nicehire-mcp — bin entry. All proxy logic lives in proxy.js (`runProxy`), shared with the
// persona wrapper packages (nicehire-mcp-talent / -employer / -mentor) so it exists in one place.
import { runProxy } from './proxy.js'

runProxy()
