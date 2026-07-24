# Minimal image so directory checkers (e.g. Glama) can start the connector and
# issue an MCP introspection request. The connector is a stdio<->HTTP proxy to the
# hosted NiceHire MCP endpoint (https://www.nicehire.ai/mcp); it holds no secrets.
FROM node:20-slim
WORKDIR /app
COPY nicehire-mcp/package.json nicehire-mcp/package-lock.json ./
RUN npm ci --omit=dev
COPY nicehire-mcp/ ./
# Starts the stdio MCP server (proxies to the remote endpoint; a token is only
# needed to call tools, not to start + answer initialize/tools-list introspection).
ENTRYPOINT ["node", "cli.js"]
