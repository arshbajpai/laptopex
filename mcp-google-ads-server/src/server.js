// Read-only Google Ads MCP server (Streamable HTTP transport).
// Access to /mcp is gated by OAuth 2.1 access tokens (see oauth.js) — the flow
// claude.ai's custom-connector UI requires. There is no static bearer anymore.
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import dotenv from "dotenv";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { registerTools } from "./tools.js";
import { registerWriteTools } from "./writeTools.js";
import { registerOAuth, validateAccessToken } from "./oauth.js";
import { config } from "./googleAds.js";

// Reuse the existing laptopex Google Ads credentials, all living in
// /var/www/laptopex/.env (one level up from this folder).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const PORT = Number(process.env.MCP_SERVER_PORT || 3009);
const HOST = process.env.MCP_SERVER_HOST || "127.0.0.1";
const PUBLIC_ORIGIN = (process.env.MCP_PUBLIC_ORIGIN || "https://ads-mcp.laptopex.com").trim();

// Fresh MCP server instance (with all tools) per session/transport.
//
// Write tools are registered only when GOOGLE_ADS_ENABLE_WRITES=true. This
// endpoint is publicly reachable, so shipping the mutate code must not be the
// same act as exposing it — flipping the flag is a separate, deliberate step.
function buildServer() {
  const writes = config.writesEnabled;
  const server = new McpServer(
    { name: writes ? "google-ads" : "google-ads-readonly", version: "2.0.0" },
    { capabilities: { tools: {} } },
  );
  registerTools(server);
  if (writes) registerWriteTools(server);
  return server;
}

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false })); // for /token (form-encoded)

// Unauthenticated liveness probe (no data, safe to expose).
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "google-ads-mcp", transport: "streamable-http" });
});

// OAuth 2.1 authorization-server + discovery endpoints (public).
registerOAuth(app, PUBLIC_ORIGIN);

// OAuth Bearer gate on every MCP request. On failure, point the client at the
// protected-resource metadata via WWW-Authenticate so it can start the flow.
app.use("/mcp", (req, res, next) => {
  const header = req.headers["authorization"] || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const valid = match && validateAccessToken(match[1].trim());
  if (!valid) {
    res.set(
      "WWW-Authenticate",
      `Bearer resource_metadata="${PUBLIC_ORIGIN}/.well-known/oauth-protected-resource"`,
    );
    return res
      .status(401)
      .json({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null });
  }
  next();
});

// Session store: session id -> transport (stateful Streamable HTTP).
const transports = {};

app.post("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  let transport;

  if (sessionId && transports[sessionId]) {
    transport = transports[sessionId];
  } else if (!sessionId && isInitializeRequest(req.body)) {
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sid) => {
        transports[sid] = transport;
      },
    });
    transport.onclose = () => {
      if (transport.sessionId) delete transports[transport.sessionId];
    };
    const server = buildServer();
    await server.connect(transport);
  } else {
    return res.status(400).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Bad Request: No valid session ID" },
      id: null,
    });
  }

  await transport.handleRequest(req, res, req.body);
});

// GET (SSE stream) + DELETE (session teardown) reuse the same session lookup.
async function handleSessionRequest(req, res) {
  const sessionId = req.headers["mcp-session-id"];
  if (!sessionId || !transports[sessionId]) {
    return res.status(400).send("Invalid or missing session ID");
  }
  await transports[sessionId].handleRequest(req, res);
}
app.get("/mcp", handleSessionRequest);
app.delete("/mcp", handleSessionRequest);

app.listen(PORT, HOST, () => {
  console.log(`Google Ads MCP server listening on http://${HOST}:${PORT} (transport: streamable-http)`);
  console.log(
    config.writesEnabled
      ? `WRITES ENABLED — mutate tools are live. Daily budget ceiling: ${config.maxDailyBudget}, max CPC bid: ${config.maxCpcBid}.`
      : `Writes disabled (read-only). Set GOOGLE_ADS_ENABLE_WRITES=true to expose mutate tools.`,
  );
});
